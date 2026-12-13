import { WifiOff } from 'lucide-react'
import { useState } from 'react'
import { Link, useLoaderData, useLocation, useParams, useRevalidator } from 'react-router'

import { ItineraryView } from '@/features/trips/ItineraryView'
import { hasDaySchedule } from '@/features/trips/calculateSchedule'
import { TripFailure } from '@/features/trips/TripFeedback'
import { tripsApi, useGetTripQuery, useGetTripRouteQuery } from '@/features/trips/tripsApi'
import { useDisconnected, useOfflineSnapshot } from '@/features/trips/useOfflineSnapshot'
import { usePageTitle } from '@/hooks/usePageTitle'
import type { Account } from '@/types/auth'
import { btnForest, btnNav, feedbackBox, pageContainer, sectionSpace } from '@/utils/ui'

export function TripPrintPage() {
  const disconnected = useDisconnected()
  const { username } = useLoaderData<Account>()
  const { id = '' } = useParams()
  const { search } = useLocation()
  const revalidator = useRevalidator()
  const { currentData: trip, isError, error, refetch } = useGetTripQuery({ username, id }, { skip: disconnected, refetchOnMountOrArgChange: true })
  const snapshot = useOfflineSnapshot(username, id)

  const status = error && 'status' in error ? error.status : undefined
  const networkUnavailable = disconnected || (isError && status === 'network')
  const timed = trip?.days.some((_, index) => hasDaySchedule(trip, index))
  const route = useGetTripRouteQuery({ username, id, revision: trip?.revision ?? 0 }, {
    skip: networkUnavailable || isError || !trip || !timed || trip.stop_count < 2,
  })
  const scheduleLegs = route.currentData?.revision === trip?.revision && !route.isError
    ? route.currentData?.legs : undefined
  const activeTrip = networkUnavailable ? snapshot?.trip : isError ? undefined : trip
  const [printBudgetFor, setPrintBudgetFor] = useState<string>()
  const budgetKey = JSON.stringify([username, id])
  const includeBudget = printBudgetFor === budgetKey && !networkUnavailable && !!trip && !isError
  const expenses = tripsApi.useGetExpensesQuery({ username, id }, {
    skip: !includeBudget, refetchOnMountOrArgChange: true,
  })
  usePageTitle(activeTrip ? `Print ${activeTrip.title}` : 'Print trip')

  function retryConnection() {
    void revalidator.revalidate()
    if (!disconnected) void refetch()
  }

  if (trip && !networkUnavailable && !isError) {
    return <ItineraryView trip={trip} backTo={`/trips/${trip.id}${search}`}
      budget={includeBudget && !expenses.isError && !expenses.isFetching ? expenses.currentData : undefined}
      printOptions={<>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="checkbox checkbox-sm checkbox-primary"
            checked={includeBudget} onChange={event => setPrintBudgetFor(event.target.checked ? budgetKey : undefined)} />
          Include budget and balances
        </label>
        {includeBudget && expenses.isFetching && <span role="status">Loading budget…</span>}
        {includeBudget && expenses.isError && <span role="alert">Budget unavailable.{' '}
          <button className={btnNav} onClick={() => void expenses.refetch()}>Retry</button>
        </span>}
      </>}
      scheduleLegs={scheduleLegs ?? []} loadingSchedule={route.isFetching && !scheduleLegs}
      printDisabled={includeBudget && (expenses.isError || expenses.isFetching || !expenses.currentData)} />
  }

  if (networkUnavailable) {
    if (snapshot === undefined) {
      return <p className={`${pageContainer} ${sectionSpace}`} role="status">Loading offline trip…</p>
    }
    if (snapshot) {
      return (
        <ItineraryView
          trip={snapshot.trip}
          backTo={`/trips/${snapshot.id}${search}`}
          offlineRefreshedAt={snapshot.refreshedAt}
          journey={snapshot.journey}
          scheduleLegs={snapshot.journey?.scheduleLegs ?? []}
        />
      )
    }
    return (
      <main className={`${pageContainer} ${sectionSpace}`}>
        <div className={feedbackBox} role="alert">
          <WifiOff aria-hidden="true" />
          <h1>This trip isn’t available offline</h1>
          <p>Connect to the internet or open a trip that was saved for offline viewing.</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Link className={btnForest} to="/trips">All trips</Link>
            <button type="button" className={btnNav} onClick={retryConnection}>Try reconnecting</button>
          </div>
        </div>
      </main>
    )
  }

  if (isError) {
    return (
      <main className={`${pageContainer} ${sectionSpace}`}>
        <TripFailure
          heading={status === 404 || status === 422 ? 'Trip not found' : 'Couldn’t load this trip'}
          status={status}
          retry={retryConnection}
        />
      </main>
    )
  }
  return <p className={`${pageContainer} ${sectionSpace}`} role="status">Loading trip…</p>
}
