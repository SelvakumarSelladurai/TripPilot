import { ArrowRight, CalendarDays, Check, ListPlus, Map, Plus, Sparkles, UserPlus, X } from 'lucide-react'
import type { SubmitEvent } from 'react'
import { Link, useLoaderData, useNavigate, useSearchParams } from 'react-router'

import { tripDraftPath } from '@/features/auth/signInNavigation'
import { useGetDestinationQuery } from '@/features/destinations/destinationsApi'
import { withDestinationState } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import { TripFailure } from '@/features/trips/TripFeedback'
import {
  useAcceptTripInvitationMutation,
  useCreateTripMutation,
  useGetTripInvitationsQuery,
  useGetTripsQuery,
  useLeaveOrDeclineTripMutation,
} from '@/features/trips/tripsApi'
import { usePageTitle } from '@/hooks/usePageTitle'
import type { Account } from '@/types/auth'
import { formatDateRange } from '@/utils/tripDates'
import {
  btnForest,
  btnNav,
  cardHover,
  catalogHeader,
  catalogResults,
  pageContainer,
  textLink,
  tripInput,
  tripNotice,
  tripPanel,
} from '@/utils/ui'

export function TripsPage() {
  const { username } = useLoaderData<Account>()
  const { state } = useDestinationRegion()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const adding = params.get('add') ?? ''
  const { currentData: destination } = useGetDestinationQuery(adding, { skip: !adding })
  const { currentData: trips, isError, error, refetch } = useGetTripsQuery(username)
  const {
    currentData: invitations,
    isError: invitationsError,
    error: invitationLoadError,
    refetch: refetchInvitations,
  } = useGetTripInvitationsQuery(username)
  const [create, creation] = useCreateTripMutation()
  const [acceptInvitation, acceptState] = useAcceptTripInvitationMutation()
  const [declineInvitation, declineState] = useLeaveOrDeclineTripMutation()
  const invitationPending = acceptState.isLoading || declineState.isLoading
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
    const startDate = String(fields.get('start_date') ?? '').trim()
    const result = await create({
      username,
      plan: {
        title,
        day_count: Number(fields.get('day_count')),
        ...(startDate ? { start_date: startDate } : {}),
      },
    })
    if (result.data) await navigate(tripUrl(result.data.id))
  }

  return (
    <>
      <header className={catalogHeader}>
        <div className={`${pageContainer} motion-safe:animate-fade-up`}>
          <h1>Your trips</h1>
          <p className="mt-2 text-muted">Organize destinations into day-by-day itineraries.</p>
          <Link className={`${textLink} mt-3`} to={withDestinationState(tripDraftPath, state)}>
            <Sparkles size={17} aria-hidden="true" /> Draft with Travel Buddy
          </Link>
        </div>
      </header>
      <div className={`${pageContainer} ${catalogResults}`}>
        {destination && (
          <div className={tripNotice}>
            <ListPlus size={20} aria-hidden="true" />
            <p>Choose or create a trip for <strong>{destination.name_en}</strong>.</p>
            <Link className={`${textLink} ms-auto`} to={withDestinationState('/trips', state)}>Clear selection</Link>
          </div>
        )}
        {(invitationsError || Boolean(invitations?.length)) && (
          <section className="mb-8" aria-labelledby="trip-invitations-title">
            <h2 id="trip-invitations-title" className="flex items-center gap-2">
              <UserPlus size={21} className="shrink-0 text-brand-700" aria-hidden="true" /> Trip invitations
            </h2>
            {(acceptState.isError || declineState.isError) && (
              <p className="mt-2 text-sm text-[#922e24]" role="alert">Couldn’t update invitation. Try again.</p>
            )}
            {invitationsError ? (
              <TripFailure
                heading="Couldn’t load trip invitations"
                status={'status' in invitationLoadError ? invitationLoadError.status : undefined}
                retry={refetchInvitations}
              />
            ) : (
              <ul className="mt-4 grid gap-[0.8rem]">
                {invitations?.map((invitation) => (
                  <li
                    key={invitation.trip_id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-rule bg-paper px-4 py-[0.95rem] motion-safe:animate-card-enter"
                  >
                    <div className="min-w-0">
                      <strong className="block text-[1.08rem] wrap-anywhere text-brand-900">{invitation.title}</strong>
                      <small className="text-muted">
                        Invited by @{invitation.owner_username} · {invitation.role === 'editor' ? 'Editor access' : 'Viewer access'}
                        {' · '}{invitation.day_count} {invitation.day_count === 1 ? 'day' : 'days'}
                        {' · '}{invitation.stop_count} {invitation.stop_count === 1 ? 'stop' : 'stops'}
                      </small>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={btnForest}
                        disabled={invitationPending}
                        aria-label={`Accept invitation to ${invitation.title}`}
                        onClick={() => void acceptInvitation({ username, id: invitation.trip_id })}
                      >
                        <Check size={16} aria-hidden="true" /> Accept
                      </button>
                      <button
                        type="button"
                        className={btnNav}
                        disabled={invitationPending}
                        aria-label={`Decline invitation to ${invitation.title}`}
                        onClick={() => void declineInvitation({ username, id: invitation.trip_id })}
                      >
                        <X size={16} aria-hidden="true" /> Decline
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        <div className="grid grid-cols-1 items-start gap-[clamp(1.2rem,4vw,3.25rem)] min-[721px]:grid-cols-[minmax(0,1fr)_minmax(16rem,0.49fr)]">
          <section aria-labelledby="trip-list-title">
            <h2 id="trip-list-title">Itineraries</h2>
            {isError ? (
              <TripFailure heading="Couldn’t load trips" status={'status' in error ? error.status : undefined} retry={refetch} />
            ) : !trips ? (
              <p className="mt-4 flex items-center gap-[0.6rem] rounded-panel border border-rule bg-sand p-[1.2rem] text-muted" role="status">
                Loading trips…
              </p>
            ) : trips.length ? (
              <ul className="mt-4 grid gap-[0.8rem]">
                {trips.map((trip, index) => {
                  const dateRange = formatDateRange(trip.start_date, trip.day_count)
                  return (
                    <li key={trip.id} style={{ animationDelay: `${Math.min(index, 8) * 50}ms` }} className="motion-safe:animate-card-enter">
                      <Link
                        className={`group card grid min-h-[5.2rem] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-[0.85rem] rounded-panel border border-rule bg-paper px-4 py-[0.95rem] text-brand-900 ${cardHover} hover:bg-brand-50/70`}
                        to={tripUrl(trip.id)}
                      >
                        <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-700 transition-[background-color,color,transform] duration-250 group-hover:scale-105 group-hover:bg-brand-700 group-hover:text-paper">
                          <CalendarDays size={22} aria-hidden="true" />
                        </span>
                        <span>
                          <strong className="block text-[1.1rem] transition-colors duration-200 wrap-anywhere group-hover:text-brand-700">{trip.title}</strong>
                          <small className="text-muted">
                            {trip.day_count} {trip.day_count === 1 ? 'day' : 'days'}
                            {dateRange ? ` (${dateRange})` : ''} · {trip.stop_count} {trip.stop_count === 1 ? 'stop' : 'stops'}
                            {trip.access_role !== 'owner' && ` · Shared by @${trip.owner_username} (${trip.access_role === 'editor' ? 'Editor' : 'Viewer'})`}
                          </small>
                        </span>
                        <ArrowRight className="transition-transform duration-200 group-hover:translate-x-1" size={19} aria-hidden="true" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <div className="mt-4 flex items-center gap-[0.6rem] rounded-panel border border-rule bg-sand p-[1.2rem] text-muted motion-safe:animate-scale-in [&>svg]:shrink-0 [&>svg]:text-brand-700">
                <Map size={24} aria-hidden="true" />
                <p>No trips yet. Create one to start planning.</p>
              </div>
            )}
          </section>
          <section className={`${tripPanel} block`} aria-labelledby="create-trip-title">
            <h2 className="flex items-center gap-[0.45rem] text-[1.5rem]" id="create-trip-title">New trip</h2>
            <form className="mt-[0.9rem] grid justify-items-start gap-[0.7rem]" onSubmit={(event) => void createTrip(event)}>
              <label className="grid w-full gap-[0.35rem] font-semibold">
                Trip name
                <input
                  className={`${tripInput} w-full`}
                  name="title"
                  placeholder="Weekend in the Nilgiris"
                  required
                  maxLength={80}
                  onInput={(event) => event.currentTarget.setCustomValidity('')}
                />
              </label>
              <label className="grid w-full gap-[0.35rem] font-semibold">
                Days
                <input
                  className={`${tripInput} w-24`}
                  name="day_count"
                  type="number"
                  min={1}
                  max={30}
                  required
                  defaultValue={1}
                />
              </label>
              <label className="grid w-full gap-[0.35rem] font-semibold">
                Start date (optional)
                <input
                  className={`${tripInput} w-full max-w-[13rem]`}
                  name="start_date"
                  type="date"
                  min="1900-01-01"
                  max="2100-12-31"
                />
              </label>
              <button className={btnForest} type="submit" disabled={creation.isLoading}>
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
