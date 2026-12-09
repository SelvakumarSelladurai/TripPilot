import { useLoaderData, useParams } from 'react-router'

import { withDestinationState } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import { TripEditor } from '@/features/trips/TripEditor'
import { TripFailure } from '@/features/trips/TripFeedback'
import { useGetTripQuery } from '@/features/trips/tripsApi'
import { usePageTitle } from '@/hooks/usePageTitle'
import type { Account } from '@/types/auth'
import { pageContainer, sectionSpace } from '@/utils/ui'

export function TripDetailPage() {
  const { username } = useLoaderData<Account>()
  const { id = '' } = useParams()
  const { state } = useDestinationRegion()
  const { currentData: trip, isFetching, isError, error, refetch } = useGetTripQuery({ username, id })
  usePageTitle(trip?.title ?? 'Trip planner')

  if (isError) {
    const status = 'status' in error ? error.status : undefined
    return (
      <div className={`${pageContainer} ${sectionSpace}`}>
        <TripFailure heading={status === 404 || status === 422 ? 'Trip not found' : 'Couldn’t load this trip'}
          status={status} retry={refetch} tripsUrl={withDestinationState('/trips', state)} />
      </div>
    )
  }
  if (!trip) return <p className={`${pageContainer} ${sectionSpace}`} role="status">Loading trip…</p>
  return <TripEditor key={trip.id} trip={trip} username={username} state={state} refreshing={isFetching} />
}
