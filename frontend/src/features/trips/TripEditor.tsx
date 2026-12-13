import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, Clock, Link2, LogOut, MapPin, Plus, Printer, Search, Settings, Shield, Trash2, UserPlus } from 'lucide-react'
import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router'

import { signInFor } from '@/features/auth/signInNavigation'
import { withDestinationState } from '@/features/destinations/search'
import type { TripChecklistItem, TripDetail, TripStopInput } from '@/types/trips'
import { formatDateRange, formatDayDate, formatPlannedTime } from '@/utils/tripDates'
import {
  btnForest,
  btnNav,
  catalogHeader,
  catalogResults,
  pageContainer,
  sectionHeading,
  textLink,
  tripInput,
  tripNotice,
  tripPanel,
  tripSelect,
} from '@/utils/ui'

import { TripCalendar } from './TripCalendar'
import { DaySchedule } from './DaySchedule'
import { hasDaySchedule } from './calculateSchedule'
import { formatDuration } from './journeyPresentation'
import { TripChecklist } from './TripChecklist'
import { TripExpenses } from './TripExpenses'
import { TripCollaborators } from './TripCollaborators'
import { TripDestinationPicker, type TripDestinationPickerHandle } from './TripDestinationPicker'
import { TripOfflineControl } from './TripOfflineControl'
import { TripRouteMap } from './TripRouteMap'
import { TripSharing } from './TripSharing'
import { useDeleteTripMutation, useGetTripRouteQuery, useLeaveOrDeclineTripMutation, useUpdateTripMutation } from './tripsApi'

function StopDetailsForm({
  initialTime,
  initialNote,
  initialVisitDuration,
  pending,
  onSave,
  onCancel,
}: {
  initialTime: string | null | undefined
  initialNote: string | null | undefined
  initialVisitDuration: number | null | undefined
  pending: boolean
  onSave: (planned_time: string | null, note: string | null, visitDuration: number | null) => Promise<void>
  onCancel: () => void
}) {
  const [plannedTime, setPlannedTime] = useState(initialTime ?? '')
  const [note, setNote] = useState(initialNote ?? '')

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanTime = plannedTime.trim() || null
    const cleanNote = note.trim() || null
    const duration = new FormData(event.currentTarget).get('visit_duration')
    await onSave(cleanTime, cleanNote, duration === '' || duration === null ? null : Number(duration))
  }

  return (
    <form className="mt-3 grid gap-2.5 rounded-xl border border-rule bg-sand p-3" onSubmit={(event) => void submit(event)}>
      <div className="grid gap-1">
        <label className="grid gap-1 text-sm font-semibold">
          Planned time
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={`${tripInput} w-40`}
              type="time"
              value={plannedTime}
              disabled={pending}
              onChange={(event) => setPlannedTime(event.currentTarget.value)}
            />
            {plannedTime && (
              <button
                className={textLink}
                type="button"
                disabled={pending}
                onClick={() => setPlannedTime('')}
              >
                Clear time
              </button>
            )}
          </div>
        </label>
      </div>
      <label className="grid gap-1 text-sm font-semibold">
        Visit duration (minutes)
        <input name="visit_duration" className={`${tripInput} w-40`} type="number" min={0} max={1440}
          step={1} defaultValue={initialVisitDuration ?? ''} disabled={pending} />
      </label>
      <label className="grid gap-1 text-sm font-semibold">
        Personal note (private unless shared)
        <textarea
          className="textarea textarea-bordered w-full resize-y rounded-lg border-rule bg-paper px-3 py-2 text-sm font-medium text-brand-900 transition-[border-color,box-shadow] duration-200 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 focus:outline-none"
          maxLength={500}
          rows={2}
          value={note}
          disabled={pending}
          placeholder="Booking reference, opening tips, or reminders…"
          onChange={(event) => setNote(event.currentTarget.value)}
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button className={btnNav} type="submit" disabled={pending}>Save details</button>
        <button className={textLink} type="button" disabled={pending} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

export function TripEditor({ trip, username, state, refreshing }: {
  trip: TripDetail
  username: string
  state: string
  refreshing: boolean
}) {
  const [day, setDay] = useState(0)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [dayDeletion, setDayDeletion] = useState<{ index: number; revision: number } | null>(null)
  const dayHeading = useRef<HTMLHeadingElement>(null)
  const deleteDayButton = useRef<HTMLButtonElement>(null)
  const cancelDayDeletion = useRef<HTMLButtonElement>(null)
  const pickerRef = useRef<TripDestinationPickerHandle>(null)
  const navigate = useNavigate()
  const [update, updateState] = useUpdateTripMutation()
  const [removeTrip, deleteState] = useDeleteTripMutation()
  const [leaveTrip, leaveState] = useLeaveOrDeclineTripMutation()
  const isOwner = trip.access_role === 'owner'
  const canEdit = trip.access_role === 'owner' || trip.access_role === 'editor'
  const activeDay = Math.min(day, trip.days.length - 1)
  const stops = trip.days[activeDay] ?? []
  const pending = refreshing || updateState.isLoading || deleteState.isLoading || leaveState.isLoading
  const key = { username, id: trip.id }
  const route = useGetTripRouteQuery({ ...key, revision: trip.revision }, { skip: trip.stop_count < 2 })
  const scheduleLegs = !route.isError && route.currentData?.revision === trip.revision
    ? route.currentData?.legs : undefined
  const showSchedule = hasDaySchedule(trip, activeDay)
  const tripsUrl = withDestinationState('/trips', state)
  const error = leaveState.error ?? deleteState.error ?? updateState.error
  const status = error && 'status' in error ? error.status : undefined
  const dateRange = formatDateRange(trip.start_date, trip.day_count)
  const activeDayDate = formatDayDate(trip.start_date, activeDay)
  const confirmDayDeletion = canEdit && trip.days.length > 1
    && dayDeletion?.index === activeDay && dayDeletion.revision === trip.revision

  useEffect(() => {
    if (confirmDayDeletion) cancelDayDeletion.current?.focus()
  }, [confirmDayDeletion])

  function draft(): TripStopInput[][] {
    return trip.days.map((places) => places.map(({ slug, planned_time, note, visit_duration_minutes }) => ({
      slug,
      planned_time: planned_time ?? null,
      note: note ?? null,
      visit_duration_minutes: visit_duration_minutes ?? null,
    })))
  }

  async function save(
    days: TripStopInput[][],
    options?: {
      title?: string
      start_date?: string | null
      checklist?: TripChecklistItem[]
      dayStartTimes?: (string | null)[]
    },
  ) {
    if (pending || !canEdit) return false
    deleteState.reset()
    leaveState.reset()
    const result = await update({
      ...key,
      plan: {
        days,
        title: options?.title ?? trip.title,
        revision: trip.revision,
        start_date: options && 'start_date' in options ? options.start_date : (trip.start_date ?? null),
        checklist: options?.checklist ?? trip.checklist,
        day_start_times: options?.dayStartTimes ?? days.map((_, index) => trip.day_start_times?.[index] ?? null),
      },
    })
    return 'data' in result
  }

  async function rename(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canEdit) return
    const input = event.currentTarget.elements.namedItem('title') as HTMLInputElement
    const title = input.value.trim()
    if (!title) {
      input.setCustomValidity('Enter a trip name.')
      input.reportValidity()
    } else if (title !== trip.title) {
      await save(draft(), { title })
    }
  }

  async function saveStartDate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = event.currentTarget.elements.namedItem('start_date') as HTMLInputElement
    const nextDate = input.value.trim() || null
    if (nextDate !== (trip.start_date ?? null)) {
      await save(draft(), { start_date: nextDate })
    }
  }

  async function addDay() {
    if (await save([...draft(), []])) setDay(trip.days.length)
  }

  async function saveDayStart(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const start = String(new FormData(event.currentTarget).get('day_start') ?? '') || null
    const times = trip.days.map((_, index) => trip.day_start_times?.[index] ?? null)
    if (start === times[activeDay]) return
    times[activeDay] = start
    await save(draft(), { dayStartTimes: times })
  }

  async function deleteSelectedDay() {
    if (pending || !confirmDayDeletion) return
    const days = draft()
    days.splice(activeDay, 1)
    const times = trip.days.map((_, index) => trip.day_start_times?.[index] ?? null)
    times.splice(activeDay, 1)
    if (await save(days, { dayStartTimes: times })) {
      setDay(Math.min(activeDay, days.length - 1))
      setDayDeletion(null)
      setEditingKey(null)
      dayHeading.current?.focus()
    }
  }

  async function addStop(slug: string) {
    if (!canEdit) return false
    const days = draft()
    const selectedDay = days[activeDay]
    if (!selectedDay || selectedDay.length >= 30 || selectedDay.some((stop) => stop.slug === slug)) return false
    selectedDay.push({ slug })
    return save(days)
  }

  async function removeStop(index: number) {
    const days = draft()
    days[activeDay]?.splice(index, 1)
    if (await save(days)) {
      setEditingKey(null)
      dayHeading.current?.focus()
    }
  }

  async function reorderStop(index: number, direction: -1 | 1) {
    const days = draft()
    const selectedDay = days[activeDay]
    const nextIndex = index + direction
    const stop = selectedDay?.[index]
    const neighbor = selectedDay?.[nextIndex]
    if (!selectedDay || !stop || !neighbor) return
    selectedDay[index] = neighbor
    selectedDay[nextIndex] = stop
    await save(days)
  }

  async function moveStop(index: number, nextDay: number) {
    const days = draft()
    const current = days[activeDay]
    const target = days[nextDay]
    const stop = current?.[index]
    if (!current || !target || !stop || target.some((item) => item.slug === stop.slug) || target.length >= 30) return
    current.splice(index, 1)
    target.push(stop)
    if (await save(days)) {
      setEditingKey(null)
      setDay(nextDay)
      dayHeading.current?.focus()
    }
  }

  async function saveStopDetails(
    index: number, planned_time: string | null, note: string | null, visit_duration_minutes: number | null,
  ) {
    const days = draft()
    const currentDay = days[activeDay]
    const stop = currentDay?.[index]
    if (!stop) return
    currentDay[index] = { ...stop, planned_time, note, visit_duration_minutes }
    if (await save(days)) setEditingKey(null)
  }

  async function confirmRemoval() {
    if (pending || !isOwner) return
    updateState.reset()
    leaveState.reset()
    const result = await removeTrip(key)
    if ('data' in result) await navigate(tripsUrl, { replace: true })
  }

  async function leaveSharedTrip() {
    if (pending || isOwner) return
    updateState.reset()
    deleteState.reset()
    const result = await leaveTrip(key)
    if ('data' in result) await navigate(tripsUrl, { replace: true })
  }

  return (
    <>
      <header className={catalogHeader}>
        <div className={`${pageContainer} motion-safe:animate-fade-up`}>
          <Link to={tripsUrl} className={`group ${textLink}`}>
            <ArrowLeft className="transition-transform duration-200 group-hover:-translate-x-0.5" size={17} aria-hidden="true" /> All trips
          </Link>
          <h1 className="wrap-anywhere">{trip.title}</h1>
          <p className="mt-2 text-muted">
            {trip.day_count} {trip.day_count === 1 ? 'day' : 'days'}
            {dateRange ? ` (${dateRange})` : ''} · {trip.stop_count} {trip.stop_count === 1 ? 'stop' : 'stops'}
            {!isOwner && ` · Shared by @${trip.owner_username} (${canEdit ? 'Editor access' : 'View only'})`}
          </p>
          <div className="mt-[0.7rem] flex flex-wrap items-center gap-x-4 gap-y-[0.4rem]">
            {isOwner && (
              <>
                <a className={textLink} href="#trip-collaborators"><UserPlus size={17} aria-hidden="true" /> Collaborators</a>
                <a className={textLink} href="#trip-sharing"><Link2 size={17} aria-hidden="true" /> Share trip</a>
              </>
            )}
            <Link className={textLink} to={withDestinationState(`/trips/${trip.id}/print`, state)}>
              <Printer size={17} aria-hidden="true" /> Print view
            </Link>
            <TripCalendar trip={trip} legs={scheduleLegs} pending={pending || route.isFetching} />
          </div>
        </div>
      </header>
      <div className={`${pageContainer} ${catalogResults}`}>
        {error && (
          <div className={tripNotice} role="alert">
            <p>{status === 409 ? 'This trip changed. Review the refreshed itinerary before trying again.'
              : status === 403 ? 'You don’t have permission for that change.'
              : status === 401 ? 'Your session expired.'
              : status === 422 ? 'The change contains an unavailable destination or exceeds the trip limits.'
              : leaveState.isError ? 'Couldn’t leave this trip. Try again.'
              : deleteState.isError ? 'Couldn’t delete this trip. Try again.' : 'Couldn’t save the change. Try again.'}</p>
            {status === 401 && <Link className={`${textLink} ms-auto`} to={signInFor('/trips/' + trip.id)}>Sign in again</Link>}
          </div>
        )}
        {!canEdit && (
          <div className={tripNotice} role="status">
            <Shield size={18} aria-hidden="true" />
            <p>View-only access — @{trip.owner_username} granted you permission to view this itinerary.</p>
          </div>
        )}
        <div className="grid grid-cols-1 items-start gap-[clamp(1.2rem,4vw,3.25rem)] min-[721px]:grid-cols-[minmax(0,1fr)_minmax(16rem,0.49fr)]">
          <div className="min-w-0">
            <section aria-labelledby="trip-day-title">
              <div className="mb-[1.15rem] flex flex-wrap gap-2" role="group" aria-label="Itinerary days">
                {trip.days.map((_, index) => {
                  const dayDate = formatDayDate(trip.start_date, index)
                  return (
                    <button
                      className={`${btnNav} ${dayDate ? 'flex-col items-start gap-0 py-1.5 text-left leading-tight' : ''} aria-pressed:border-brand-700 aria-pressed:bg-brand-700 aria-pressed:text-paper aria-pressed:hover:border-brand-700 aria-pressed:hover:bg-brand-700 aria-pressed:hover:text-paper`}
                      type="button"
                      key={index}
                      aria-pressed={index === activeDay}
                      onClick={() => {
                        setEditingKey(null)
                        setDayDeletion(null)
                        setDay(index)
                      }}
                    >
                      <span>Day {index + 1}</span>
                      {dayDate && <span className="text-[0.75rem] font-normal opacity-85">{dayDate}</span>}
                    </button>
                  )
                })}
                {canEdit && (
                  <button
                    className={btnNav}
                    type="button"
                    disabled={pending || trip.days.length >= 30}
                    onClick={() => void addDay()}
                  >
                    <Plus size={16} aria-hidden="true" /> Add day
                  </button>
                )}
              </div>
              <div className={sectionHeading}>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h2 id="trip-day-title" ref={dayHeading} tabIndex={-1}>Day {activeDay + 1}</h2>
                  {activeDayDate && <span className="text-[1rem] font-medium text-muted">{activeDayDate}</span>}
                  <span className="text-sm font-medium text-muted">
                    {stops.length} {stops.length === 1 ? 'stop' : 'stops'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {pending && <span role="status">Updating trip…</span>}
                  {canEdit && trip.days.length > 1 && (
                    <button className={`${btnNav} text-[#922e24]`} type="button" ref={deleteDayButton}
                      disabled={pending} aria-expanded={confirmDayDeletion}
                      onClick={() => {
                        if (confirmDayDeletion) setDayDeletion(null)
                        else setDayDeletion({ index: activeDay, revision: trip.revision })
                      }}>
                      <Trash2 size={16} aria-hidden="true" /> Delete day
                    </button>
                  )}
                </div>
              </div>
              {confirmDayDeletion && (
                <div className={tripNotice} role="group" aria-labelledby="confirm-delete-day">
                  <p id="confirm-delete-day">
                    Delete Day {activeDay + 1}{stops.length ? ` and its ${stops.length} ${stops.length === 1 ? 'stop' : 'stops'}` : ''}?
                    {activeDay < trip.days.length - 1 && ' Later days shift one day earlier.'}
                  </p>
                  <button className={`${btnNav} text-[#922e24]`} type="button" disabled={pending}
                    onClick={() => void deleteSelectedDay()}>Confirm day deletion</button>
                  <button className={btnNav} type="button" disabled={pending} ref={cancelDayDeletion}
                    onClick={() => {
                      setDayDeletion(null)
                      deleteDayButton.current?.focus()
                    }}>Keep day</button>
                </div>
              )}
              {stops.length ? (
                <ol className="grid gap-[0.8rem]">
                  {stops.map(({ slug, name_en, state: stopState, planned_time, note, visit_duration_minutes }, index) => {
                    const stopKey = `${activeDay}:${slug}`
                    const isEditing = editingKey === stopKey
                    const formattedTime = formatPlannedTime(planned_time)
                    return (
                      <li
                        style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
                        className="group card flex-row items-start gap-3 rounded-panel border border-rule bg-paper p-3 transition-[transform,border-color,box-shadow] duration-250 ease-out hover:border-brand-600 hover:shadow-[0_0.75rem_1.7rem_-0.4rem_rgb(25_47_36/12%)] motion-safe:animate-card-enter motion-safe:hover:-translate-y-0.5"
                        key={slug}
                      >
                        <span
                          className="grid size-[2.1rem] shrink-0 place-items-center rounded-full bg-brand-50 text-[0.9rem] font-bold text-brand-700 transition-[background-color,color,transform] duration-200 group-hover:scale-105 group-hover:bg-brand-700 group-hover:text-paper"
                          aria-hidden="true"
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <Link className={`${textLink} wrap-anywhere`} to={withDestinationState('/destinations/' + slug, stopState)}>
                            {name_en}
                          </Link>
                          {!isEditing && formattedTime && (
                            <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-brand-700">
                              <Clock size={14} aria-hidden="true" /> {formattedTime}
                            </p>
                          )}
                          {!isEditing && visit_duration_minutes != null && (
                            <p className="mt-1 text-sm text-muted">Visit duration · {formatDuration(visit_duration_minutes * 60)}</p>
                          )}
                          {!isEditing && note && (
                            <p className="mt-1 whitespace-pre-line text-sm wrap-anywhere text-muted">{note}</p>
                          )}
                          {canEdit && (
                            <div className="mt-[0.35rem] flex flex-wrap gap-[0.45rem]">
                              <button
                                className={`${btnNav} w-11 justify-center px-0`}
                                type="button"
                                aria-label={`Move ${name_en} up`}
                                disabled={pending || index === 0}
                                onClick={() => void reorderStop(index, -1)}
                              >
                                <ArrowUp size={16} aria-hidden="true" />
                              </button>
                              <button
                                className={`${btnNav} w-11 justify-center px-0`}
                                type="button"
                                aria-label={`Move ${name_en} down`}
                                disabled={pending || index === stops.length - 1}
                                onClick={() => void reorderStop(index, 1)}
                              >
                                <ArrowDown size={16} aria-hidden="true" />
                              </button>
                              {trip.days.length > 1 && (
                                <select
                                  className={`${tripSelect} w-auto`}
                                  aria-label={`Move ${name_en} to another day`}
                                  value={activeDay}
                                  disabled={pending}
                                  onChange={(event) => void moveStop(index, Number(event.currentTarget.value))}
                                >
                                  <option value={activeDay}>Move to day</option>
                                  {trip.days.map((other, otherIndex) => {
                                    if (otherIndex === activeDay) return null
                                    const otherDate = formatDayDate(trip.start_date, otherIndex)
                                    return (
                                      <option
                                        key={otherIndex}
                                        value={otherIndex}
                                        disabled={other.length >= 30 || other.some((stop) => stop.slug === slug)}
                                      >
                                        Day {otherIndex + 1}{otherDate ? ` (${otherDate})` : ''}
                                      </option>
                                    )
                                  })}
                                </select>
                              )}
                              <button
                                className={btnNav}
                                type="button"
                                aria-expanded={isEditing}
                                aria-label={`Schedule and note for ${name_en}`}
                                disabled={pending}
                                onClick={() => setEditingKey(isEditing ? null : stopKey)}
                              >
                                <Clock size={15} aria-hidden="true" />
                                {planned_time || note || visit_duration_minutes != null ? 'Edit details' : 'Time & note'}
                              </button>
                              <button
                                className={`${btnNav} w-11 justify-center px-0`}
                                type="button"
                                aria-label={`Remove ${name_en} from Day ${activeDay + 1}`}
                                disabled={pending}
                                onClick={() => void removeStop(index)}
                              >
                                <Trash2 size={16} aria-hidden="true" />
                              </button>
                            </div>
                          )}
                          {canEdit && isEditing && (
                            <StopDetailsForm
                              key={`${trip.revision}-${stopKey}`}
                              initialTime={planned_time}
                              initialNote={note}
                              initialVisitDuration={visit_duration_minutes}
                              pending={pending}
                              onSave={(nextTime, nextNote, duration) => saveStopDetails(index, nextTime, nextNote, duration)}
                              onCancel={() => setEditingKey(null)}
                            />
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              ) : (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-panel border border-rule bg-sand p-[1.2rem] text-muted">
                  <div className="flex items-center gap-[0.6rem] [&>svg]:shrink-0 [&>svg]:text-brand-700">
                    <MapPin size={22} aria-hidden="true" />
                    <p>No stops planned for this day.</p>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      className={btnForest}
                      disabled={pending}
                      onClick={() => pickerRef.current?.focusSearch()}
                    >
                      <Search size={16} aria-hidden="true" /> Add your first destination
                    </button>
                  )}
                </div>
              )}
            </section>
            {(canEdit || showSchedule) && (
              <section className={`${tripPanel} mt-6 block`} aria-labelledby="day-schedule-title">
                <h2 id="day-schedule-title" className="flex items-center gap-2 text-[1.5rem]">
                  <Clock size={20} className="text-brand-700" aria-hidden="true" /> Day schedule
                </h2>
                {canEdit && (
                  <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => void saveDayStart(event)}>
                    <label className="grid gap-1 text-sm font-semibold">
                      Day start time
                      <input key={`${activeDay}:${trip.day_start_times?.[activeDay] ?? ''}`}
                        className={`${tripInput} w-40`} type="time" name="day_start"
                        defaultValue={trip.day_start_times?.[activeDay] ?? ''} disabled={pending} />
                    </label>
                    <button className={btnNav} type="submit" disabled={pending}>Save start time</button>
                  </form>
                )}
                {canEdit && !showSchedule && (
                  <p className="mt-3 text-sm text-muted">Set a day start time and add planned arrivals or visit durations in your stop details.</p>
                )}
                {showSchedule && (
                  <div className="mt-3 border-t border-rule">
                    {route.isFetching && !scheduleLegs && <p className="pt-3 text-sm text-muted" role="status">Loading travel times…</p>}
                    <DaySchedule trip={trip} day={activeDay} legs={scheduleLegs} />
                  </div>
                )}
              </section>
            )}
            <TripRouteMap
              days={trip.days}
              activeDay={activeDay}
              startDate={trip.start_date}
              tripId={trip.id}
              username={username}
              revision={trip.revision}
              canEdit={canEdit}
              pending={pending}
            />
            <TripExpenses
              key={JSON.stringify([username, trip.id, trip.access_role])}
              id={trip.id} username={username} canEdit={canEdit}
              estimate={scheduleLegs ? route.currentData?.summary : undefined}
            />
            <TripChecklist
              items={trip.checklist}
              pending={pending}
              readOnly={!canEdit}
              onSave={(checklist) => save(draft(), { checklist })}
            />
          </div>
          <aside className="grid gap-[0.8rem]">
            <section className={`${tripPanel} block`} aria-labelledby="trip-settings-heading">
              <h2 id="trip-settings-heading">
                <button
                  className="flex min-h-11 w-full items-center gap-2 rounded-lg text-start text-[1.5rem] text-brand-900 hover:text-brand-700"
                  type="button"
                  aria-expanded={settingsOpen}
                  aria-controls="trip-settings-panel"
                  onClick={() => {
                    setSettingsOpen(!settingsOpen)
                    setConfirmDelete(false)
                  }}
                >
                  <Settings className="shrink-0 text-brand-700" size={20} aria-hidden="true" />
                  Trip settings
                  <ChevronDown className={`ms-auto shrink-0 ${settingsOpen ? 'rotate-180' : ''}`} size={18} aria-hidden="true" />
                </button>
              </h2>
              <div id="trip-settings-panel" hidden={!settingsOpen}>
                <TripOfflineControl trip={trip} username={username} disabled={pending} />
                {canEdit && (
                  <div className="mt-4 border-t border-rule pt-1">
                    <form className="mt-[0.9rem] grid justify-items-start gap-[0.7rem]" onSubmit={(event) => void rename(event)}>
                      <label className="grid w-full gap-[0.35rem] font-semibold">
                        Trip name
                        <input
                          className={`${tripInput} w-full`}
                          name="title"
                          key={trip.title}
                          defaultValue={trip.title}
                          required
                          maxLength={80}
                          onInput={(event) => event.currentTarget.setCustomValidity('')}
                        />
                      </label>
                      <button className={btnNav} type="submit" disabled={pending}>Rename trip</button>
                    </form>
                    <form className="mt-4 grid justify-items-start gap-[0.7rem] border-t border-rule pt-3" onSubmit={(event) => void saveStartDate(event)}>
                      <label className="grid w-full gap-[0.35rem] font-semibold">
                        Start date (optional)
                        <input
                          className={`${tripInput} w-full max-w-[13rem]`}
                          name="start_date"
                          type="date"
                          min="1900-01-01"
                          max="2100-12-31"
                          key={trip.start_date ?? 'unset'}
                          defaultValue={trip.start_date ?? ''}
                          disabled={pending}
                        />
                      </label>
                      <div className="flex flex-wrap items-center gap-3">
                        <button className={btnNav} type="submit" disabled={pending}>Save date</button>
                        {trip.start_date && (
                          <button
                            className={textLink}
                            type="button"
                            disabled={pending}
                            onClick={() => void save(draft(), { start_date: null })}
                          >
                            Clear date
                          </button>
                        )}
                      </div>
                    </form>
                    <div className="mt-[0.65rem] flex flex-wrap gap-x-[0.9rem] gap-y-[0.3rem] empty:hidden">
                      {isOwner && !confirmDelete && (
                        <button
                          type="button"
                          className={`${textLink} text-[#922e24]`}
                          disabled={pending}
                          onClick={() => setConfirmDelete(true)}
                        >
                          Delete trip
                        </button>
                      )}
                    </div>
                    {isOwner && confirmDelete && (
                      <div className="mt-[0.65rem] border-b border-rule pb-3" role="group" aria-label="Confirm trip deletion">
                        <p className="mb-2">Delete this trip and all of its stops?</p>
                        <button
                          className={`${btnNav} mr-[0.7rem] text-[#922e24]`}
                          type="button"
                          disabled={pending}
                          onClick={() => void confirmRemoval()}
                        >
                          Delete permanently
                        </button>
                        <button className={textLink} type="button" disabled={pending} onClick={() => setConfirmDelete(false)}>
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
            {canEdit && (
              <TripDestinationPicker
                ref={pickerRef}
                username={username}
                state={state}
                day={activeDay + 1}
                stops={stops.map(({ slug }) => slug)}
                pending={pending}
                add={addStop}
              />
            )}
            {isOwner && (
              <>
                <TripCollaborators id={trip.id} username={username} />
                <TripSharing id={trip.id} username={username} />
              </>
            )}
            {!isOwner && (
              <section className={`${tripPanel} grid justify-items-start gap-[0.65rem]`} aria-labelledby="trip-access-info">
                <h2 className="flex items-center gap-[0.45rem] text-[1.5rem]" id="trip-access-info">
                  <Shield className="shrink-0 text-brand-700" size={20} aria-hidden="true" /> Shared access
                </h2>
                <p>
                  Owned by <strong>@{trip.owner_username}</strong>. Your role is{' '}
                  <strong>{canEdit ? 'Editor' : 'Viewer'}</strong>.
                </p>
                <button
                  type="button"
                  className={btnNav}
                  disabled={pending}
                  onClick={() => void leaveSharedTrip()}
                >
                  <LogOut size={16} aria-hidden="true" /> Leave shared trip
                </button>
              </section>
            )}
          </aside>
        </div>
      </div>
    </>
  )
}
