import { ArrowRight, CalendarDays, ListPlus, Map, Plus, Sparkles } from 'lucide-react'
import type { SubmitEvent } from 'react'
import { Link, useLoaderData, useNavigate, useSearchParams } from 'react-router'

import { tripDraftPath } from '@/features/auth/signInNavigation'
import { useGetDestinationQuery } from '@/features/destinations/destinationsApi'
import { withDestinationState } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import { TripFailure } from '@/features/trips/TripFeedback'
import { useCreateTripMutation, useGetTripsQuery } from '@/features/trips/tripsApi'
import { usePageTitle } from '@/hooks/usePageTitle'
import type { Account } from '@/types/auth'

import '@/features/trips/trips.css'

export function TripsPage() {
  const { username } = useLoaderData<Account>()
  const { state } = useDestinationRegion()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const adding = params.get('add') ?? ''
  const { currentData: destination } = useGetDestinationQuery(adding, { skip: !adding })
  const { currentData: trips, isError, error, refetch } = useGetTripsQuery(username)
  const [create, creation] = useCreateTripMutation()
  usePageTitle('Your trips')

  function tripUrl(id: string) {
    const suffix = adding ? '?' + new URLSearchParams({ add: adding }) : ''
    return withDestinationState('/trips/' + id + suffix, state)
  }

  async function createTrip(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creation.isLoading) return
    const fields = new FormData(event.currentTarget)
    const title = String(fields.get('title') ?? '').trim()
    if (!title) {
      const input = event.currentTarget.elements.namedItem('title') as HTMLInputElement
      input.setCustomValidity('Enter a trip name.')
      input.reportValidity()
      return
    }
    const result = await create({ username, plan: { title, day_count: Number(fields.get('day_count')) } })
    if (result.data) await navigate(tripUrl(result.data.id))
  }

  return (
    <>
      <header className="catalog-header">
        <div className="container">
          <h1>Your trips</h1>
          <p>Organize destinations into day-by-day itineraries.</p>
          <Link className="text-link trip-draft-entry" to={withDestinationState(tripDraftPath, state)}>
            <Sparkles size={17} aria-hidden="true" /> Draft with Travel Buddy
          </Link>
        </div>
      </header>
      <div className="container catalog-results">
        {destination && (
          <div className="trip-notice">
            <ListPlus size={20} aria-hidden="true" />
            <p>Choose or create a trip for <strong>{destination.name_en}</strong>.</p>
            <Link className="text-link" to={withDestinationState('/trips', state)}>Clear selection</Link>
          </div>
        )}
        <div className="trip-layout">
          <section aria-labelledby="trip-list-title">
            <h2 id="trip-list-title">Itineraries</h2>
            {isError ? (
              <TripFailure heading="Couldn’t load trips" status={'status' in error ? error.status : undefined} retry={refetch} />
            ) : !trips ? <p className="trip-empty" role="status">Loading trips…</p>
              : trips.length ? (
                <ul className="trip-list">
                  {trips.map((trip) => (
                    <li key={trip.id}>
                      <Link className="trip-card" to={tripUrl(trip.id)}>
                        <CalendarDays size={24} aria-hidden="true" />
                        <span>
                          <strong>{trip.title}</strong>
                          <small>{trip.day_count} {trip.day_count === 1 ? 'day' : 'days'} · {trip.stop_count} {trip.stop_count === 1 ? 'stop' : 'stops'}</small>
                        </span>
                        <ArrowRight size={19} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="trip-empty">
                  <Map size={24} aria-hidden="true" />
                  <p>No trips yet. Create one to start planning.</p>
                </div>
              )}
          </section>
          <section className="trip-panel" aria-labelledby="create-trip-title">
            <h2 id="create-trip-title">New trip</h2>
            <form className="trip-form" onSubmit={(event) => void createTrip(event)}>
              <label>Trip name <input name="title" placeholder="Weekend in the Nilgiris" required maxLength={80}
                onInput={(event) => event.currentTarget.setCustomValidity('')} /></label>
              <label>Days <input name="day_count" type="number" min={1} max={30} required defaultValue={1} /></label>
              <button className="button button--forest" type="submit" disabled={creation.isLoading}>
                <Plus size={17} aria-hidden="true" /> {creation.isLoading ? 'Creating trip…' : 'Create trip'}
              </button>
              {creation.isError && <p role="alert">Couldn’t create the trip. Try again.</p>}
            </form>
          </section>
        </div>
      </div>
    </>
  )
}
