import { ArrowDown, ArrowLeft, ArrowUp, CalendarDays, Link2, MapPin, Plus, Printer, Trash2 } from 'lucide-react'
import { useRef, useState, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router'

import { signInFor } from '@/features/auth/signInNavigation'
import { withDestinationState } from '@/features/destinations/search'
import type { TripDetail } from '@/types/trips'

import { TripDestinationPicker } from './TripDestinationPicker'
import { TripSharing } from './TripSharing'
import { useDeleteTripMutation, useUpdateTripMutation } from './tripsApi'

import './trips.css'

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
  const activeDay = Math.min(day, trip.days.length - 1)
  const stops = trip.days[activeDay] ?? []
  const pending = refreshing || updateState.isLoading || deleteState.isLoading
  const key = { username, id: trip.id }
  const tripsUrl = withDestinationState('/trips', state)
  const error = deleteState.error ?? updateState.error
  const status = error && 'status' in error ? error.status : undefined

  function draft() {
    return trip.days.map((places) => places.map(({ slug }) => slug))
  }

  async function save(days: string[][], title = trip.title) {
    if (pending) return false
    deleteState.reset()
    const result = await update({ ...key, plan: { days, title, revision: trip.revision } })
    return 'data' in result
  }

  async function rename(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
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
    if (pending) return
    updateState.reset()
    const result = await removeTrip(key)
    if ('data' in result) await navigate(tripsUrl, { replace: true })
  }

  return (
    <>
      <header className="catalog-header trip-header">
        <div className="container">
          <Link to={tripsUrl} className="text-link"><ArrowLeft size={17} aria-hidden="true" /> All trips</Link>
          <h1>{trip.title}</h1>
          <p>{trip.day_count} {trip.day_count === 1 ? 'day' : 'days'} · {trip.stop_count} {trip.stop_count === 1 ? 'stop' : 'stops'}</p>
          <div className="trip-header-actions">
            <a className="text-link" href="#trip-sharing"><Link2 size={17} aria-hidden="true" /> Share trip</a>
            <Link className="text-link" to={withDestinationState(`/trips/${trip.id}/print`, state)}>
              <Printer size={17} aria-hidden="true" /> Print view
            </Link>
          </div>
        </div>
      </header>
      <div className="container catalog-results">
        {error && (
          <div className="trip-notice" role="alert">
            <p>{status === 409 ? 'This trip changed. Review the refreshed itinerary before trying again.'
              : status === 401 ? 'Your session expired.'
              : status === 422 ? 'The change contains an unavailable destination or exceeds the trip limits.'
              : deleteState.isError ? 'Couldn’t delete this trip. Try again.' : 'Couldn’t save the change. Try again.'}</p>
            {status === 401 && <Link className="text-link" to={signInFor('/trips/' + trip.id)}>Sign in again</Link>}
          </div>
        )}
        <div className="trip-layout">
          <section aria-labelledby="trip-day-title">
            <div className="trip-days" role="group" aria-label="Itinerary days">
              {trip.days.map((_, index) => (
                <button className="button button--nav" type="button" key={index}
                  aria-pressed={index === activeDay} onClick={() => setDay(index)}>
                  Day {index + 1}
                </button>
              ))}
              <button className="button button--nav" type="button" disabled={pending || trip.days.length >= 30}
                onClick={() => void addDay()}><Plus size={16} aria-hidden="true" /> Add day</button>
            </div>
            <div className="section-heading">
              <h2 id="trip-day-title" ref={dayHeading} tabIndex={-1}>Day {activeDay + 1}</h2>
              {pending && <span role="status">Updating trip…</span>}
            </div>
            {stops.length ? (
              <ol className="trip-stops">
                {stops.map(({ slug, name_en, state: stopState }, index) => (
                  <li className="trip-stop" key={slug}>
                    <span className="trip-stop__position" aria-hidden="true">{index + 1}</span>
                    <div className="trip-stop__body">
                      <Link className="text-link" to={withDestinationState('/destinations/' + slug, stopState)}>{name_en}</Link>
                      <div className="trip-stop__actions">
                        <button className="button button--nav" type="button" aria-label={`Move ${name_en} up`}
                          disabled={pending || index === 0} onClick={() => void reorderStop(index, -1)}>
                          <ArrowUp size={16} aria-hidden="true" />
                        </button>
                        <button className="button button--nav" type="button" aria-label={`Move ${name_en} down`}
                          disabled={pending || index === stops.length - 1} onClick={() => void reorderStop(index, 1)}>
                          <ArrowDown size={16} aria-hidden="true" />
                        </button>
                        {trip.days.length > 1 && (
                          <select aria-label={`Move ${name_en} to another day`} value={activeDay} disabled={pending}
                            onChange={(event) => void moveStop(index, Number(event.currentTarget.value))}>
                            <option value={activeDay}>Move to day</option>
                            {trip.days.map((other, otherIndex) => otherIndex !== activeDay && (
                              <option key={otherIndex} value={otherIndex}
                                disabled={other.length >= 30 || other.some((stop) => stop.slug === slug)}>
                                Day {otherIndex + 1}
                              </option>
                            ))}
                          </select>
                        )}
                        <button className="button button--nav" type="button" aria-label={`Remove ${name_en} from Day ${activeDay + 1}`}
                          disabled={pending} onClick={() => void removeStop(index)}>
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="trip-empty"><MapPin size={22} aria-hidden="true" /><p>No stops planned for this day.</p></div>
            )}
          </section>
          <aside className="trip-sidebar">
            <TripDestinationPicker username={username} state={state} day={activeDay + 1}
              stops={stops.map(({ slug }) => slug)} pending={pending} add={addStop} />
            <TripSharing id={trip.id} username={username} />
            <section className="trip-panel" aria-labelledby="trip-settings">
              <h2 id="trip-settings"><CalendarDays size={20} aria-hidden="true" /> Trip settings</h2>
              <form className="trip-form" onSubmit={(event) => void rename(event)}>
                <label>Trip name <input name="title" key={trip.title} defaultValue={trip.title}
                  required maxLength={80} onInput={(event) => event.currentTarget.setCustomValidity('')} /></label>
                <button className="button button--nav" type="submit" disabled={pending}>Rename trip</button>
              </form>
              <div className="trip-settings-actions">
                {trip.days.length > 1 && trip.days.at(-1)?.length === 0 && (
                  <button className="text-link" type="button" disabled={pending}
                    onClick={() => void save(draft().slice(0, -1))}>Remove empty last day</button>
                )}
                {!confirmDelete && (
                  <button type="button" className="text-link trip-danger" disabled={pending}
                    onClick={() => setConfirmDelete(true)}>Delete trip</button>
                )}
              </div>
              {confirmDelete && (
                <div className="trip-delete" role="group" aria-label="Confirm trip deletion">
                  <p>Delete this trip and all of its stops?</p>
                  <button className="button button--nav" type="button" disabled={pending}
                    onClick={() => void confirmRemoval()}>Delete permanently</button>
                  <button className="text-link" type="button" disabled={pending} onClick={() => setConfirmDelete(false)}>Cancel</button>
                </div>
              )}
            </section>
          </aside>
        </div>
      </div>
    </>
  )
}
