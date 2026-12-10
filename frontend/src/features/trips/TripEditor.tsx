import { ArrowDown, ArrowLeft, ArrowUp, CalendarDays, Link2, LogOut, MapPin, Plus, Printer, Shield, Trash2, UserPlus } from 'lucide-react'
import { useRef, useState, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router'

import { signInFor } from '@/features/auth/signInNavigation'
import { withDestinationState } from '@/features/destinations/search'
import type { TripDetail } from '@/types/trips'
import {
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

import { TripCollaborators } from './TripCollaborators'
import { TripDestinationPicker } from './TripDestinationPicker'
import { TripRouteMap } from './TripRouteMap'
import { TripSharing } from './TripSharing'
import { useDeleteTripMutation, useLeaveOrDeclineTripMutation, useUpdateTripMutation } from './tripsApi'

export function TripEditor({ trip, username, state, refreshing }: {
  trip: TripDetail
  username: string
  state: string
  refreshing: boolean
}) {
  const [day, setDay] = useState(0)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const dayHeading = useRef<HTMLHeadingElement>(null)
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
  const tripsUrl = withDestinationState('/trips', state)
  const error = leaveState.error ?? deleteState.error ?? updateState.error
  const status = error && 'status' in error ? error.status : undefined

  function draft() {
    return trip.days.map((places) => places.map(({ slug }) => slug))
  }

  async function save(days: string[][], title = trip.title) {
    if (pending || !canEdit) return false
    deleteState.reset()
    leaveState.reset()
    const result = await update({ ...key, plan: { days, title, revision: trip.revision } })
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
      await save(draft(), title)
    }
  }

  async function addDay() {
    if (await save([...draft(), []])) setDay(trip.days.length)
  }

  async function addStop(slug: string) {
    if (!canEdit) return false
    const days = draft()
    const selectedDay = days[activeDay]
    if (!selectedDay || selectedDay.length >= 30 || selectedDay.includes(slug)) return false
    selectedDay.push(slug)
    return save(days)
  }

  async function removeStop(index: number) {
    const days = draft()
    days[activeDay]?.splice(index, 1)
    if (await save(days)) dayHeading.current?.focus()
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
    if (!current || !target || !stop || target.includes(stop) || target.length >= 30) return
    current.splice(index, 1)
    target.push(stop)
    if (await save(days)) {
      setDay(nextDay)
      dayHeading.current?.focus()
    }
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
            {trip.day_count} {trip.day_count === 1 ? 'day' : 'days'} · {trip.stop_count} {trip.stop_count === 1 ? 'stop' : 'stops'}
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
                {trip.days.map((_, index) => (
                  <button
                    className={`${btnNav} aria-pressed:border-brand-700 aria-pressed:bg-brand-700 aria-pressed:text-paper aria-pressed:hover:border-brand-700 aria-pressed:hover:bg-brand-700 aria-pressed:hover:text-paper`}
                    type="button"
                    key={index}
                    aria-pressed={index === activeDay}
                    onClick={() => setDay(index)}
                  >
                    Day {index + 1}
                  </button>
                ))}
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
                <h2 id="trip-day-title" ref={dayHeading} tabIndex={-1}>Day {activeDay + 1}</h2>
                {pending && <span role="status">Updating trip…</span>}
              </div>
              {stops.length ? (
                <ol className="grid gap-[0.8rem]">
                  {stops.map(({ slug, name_en, state: stopState }, index) => (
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
                      <div className="min-w-0">
                        <Link className={`${textLink} wrap-anywhere`} to={withDestinationState('/destinations/' + slug, stopState)}>
                          {name_en}
                        </Link>
                        {canEdit && (
                          <div className="mt-[0.3rem] flex flex-wrap gap-[0.45rem]">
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
                                {trip.days.map((other, otherIndex) => otherIndex !== activeDay && (
                                  <option
                                    key={otherIndex}
                                    value={otherIndex}
                                    disabled={other.length >= 30 || other.some((stop) => stop.slug === slug)}
                                  >
                                    Day {otherIndex + 1}
                                  </option>
                                ))}
                              </select>
                            )}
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
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="mt-4 flex items-center gap-[0.6rem] rounded-panel border border-rule bg-sand p-[1.2rem] text-muted [&>svg]:shrink-0 [&>svg]:text-brand-700">
                  <MapPin size={22} aria-hidden="true" /><p>No stops planned for this day.</p>
                </div>
              )}
            </section>
            <TripRouteMap days={trip.days} activeDay={activeDay} />
          </div>
          <aside className="grid gap-[0.8rem]">
            {canEdit && (
              <TripDestinationPicker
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
            {canEdit && (
              <section className={`${tripPanel} block`} aria-labelledby="trip-settings">
                <h2 className="flex items-center gap-[0.45rem] text-[1.5rem]" id="trip-settings">
                  <CalendarDays className="shrink-0 text-brand-700" size={20} aria-hidden="true" /> Trip settings
                </h2>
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
                <div className="mt-[0.65rem] flex flex-wrap gap-x-[0.9rem] gap-y-[0.3rem] empty:hidden">
                  {trip.days.length > 1 && trip.days.at(-1)?.length === 0 && (
                    <button
                      className={textLink}
                      type="button"
                      disabled={pending}
                      onClick={() => void save(draft().slice(0, -1))}
                    >
                      Remove empty last day
                    </button>
                  )}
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
              </section>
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
