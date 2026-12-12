import { WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLoaderData, useParams, useRevalidator } from 'react-router'

import { withDestinationState } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import { OfflineTripView } from '@/features/trips/OfflineTripView'
import {
  clearAllOfflineTrips,
  removeOfflineTrip,
} from '@/features/trips/offlineTripsStorage'
import { TripEditor } from '@/features/trips/TripEditor'
import { TripFailure } from '@/features/trips/TripFeedback'
import { useGetTripQuery } from '@/features/trips/tripsApi'
import { useOfflineSnapshot } from '@/features/trips/useOfflineSnapshot'
import { usePageTitle } from '@/hooks/usePageTitle'
import type { Account } from '@/types/auth'
import { btnForest, btnNav, feedbackBox, pageContainer, sectionSpace } from '@/utils/ui'

export function TripDetailPage() {
  const { username, offline: sessionOffline } = useLoaderData<Account>()
  const { id = '' } = useParams()
  const { state } = useDestinationRegion()
  const revalidator = useRevalidator()
  const { currentData: trip, isFetching, isError, error, refetch } = useGetTripQuery({ username, id })
  const [snapshot, setSnapshot] = useOfflineSnapshot(username, id)
  const [removingOffline, setRemovingOffline] = useState(false)

  const status = error && 'status' in error ? error.status : undefined
  const networkUnavailable = Boolean(sessionOffline && !trip) || (isError && status === 'network')

  useEffect(() => {
    if (!isError) return
    let cancelled = false
    if (status === 401) {
      void clearAllOfflineTrips().then(() => {
        if (!cancelled) setSnapshot(null)
      })
    } else if (status === 404) {
      void removeOfflineTrip(id, username).then(() => {
        if (!cancelled) setSnapshot(null)
      })
    }
    return () => {
      cancelled = true
    }
  }, [isError, status, id, username, setSnapshot])

  const offlineTripTitle = networkUnavailable ? snapshot?.trip.title : undefined
  usePageTitle(trip?.title ?? offlineTripTitle ?? 'Trip planner')

  function retryConnection() {
    void revalidator.revalidate()
    void refetch()
  }

  async function handleRemoveOffline() {
    if (removingOffline) return
    setRemovingOffline(true)
    try {
      await removeOfflineTrip(id, username)
      setSnapshot(null)
    } finally {
      setRemovingOffline(false)
    }
  }

  if (trip && !isError) {
    return <TripEditor key={trip.id} trip={trip} username={username} state={state} refreshing={isFetching} />
  }

  if (networkUnavailable) {
    if (snapshot === undefined) {
      return <p className={`${pageContainer} ${sectionSpace}`} role="status">Loading offline trip…</p>
    }
    if (snapshot) {
      return (
        <OfflineTripView
          snapshot={snapshot}
          state={state}
          onRetry={retryConnection}
          onRemove={() => void handleRemoveOffline()}
          removing={removingOffline}
        />
      )
    }
    const tripsUrl = withDestinationState('/trips', state)
    return (
      <div className={`${pageContainer} ${sectionSpace}`}>
        <div className={feedbackBox} role="alert">
          <WifiOff aria-hidden="true" />
          <h1>This trip isn’t available offline</h1>
          <p>
            Connect to the internet to open this itinerary, or open a trip that was previously saved on this device.
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Link className={btnForest} to={tripsUrl}>All trips</Link>
            <button type="button" className={btnNav} onClick={retryConnection}>Try reconnecting</button>
          </div>
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className={`${pageContainer} ${sectionSpace}`}>
        <TripFailure
          heading={status === 404 || status === 422 ? 'Trip not found' : 'Couldn’t load this trip'}
          status={status}
          retry={retryConnection}
          tripsUrl={withDestinationState('/trips', state)}
        />
      </div>
    )
  }

  if (!trip) return <p className={`${pageContainer} ${sectionSpace}`} role="status">Loading trip…</p>
  return <TripEditor key={trip.id} trip={trip} username={username} state={state} refreshing={isFetching} />
}
