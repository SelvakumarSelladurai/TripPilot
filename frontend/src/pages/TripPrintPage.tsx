import { useLoaderData, useLocation, useParams } from 'react-router'

import { ItineraryView } from '@/features/trips/ItineraryView'
import { TripFailure } from '@/features/trips/TripFeedback'
import { useGetTripQuery } from '@/features/trips/tripsApi'
import { usePageTitle } from '@/hooks/usePageTitle'
import type { Account } from '@/types/auth'
import { pageContainer, sectionSpace } from '@/utils/ui'

export function TripPrintPage() {
  const { username } = useLoaderData<Account>()
  const { id = '' } = useParams()
  const { search } = useLocation()
  const { currentData: trip, isError, error, refetch } = useGetTripQuery({ username, id })
  usePageTitle(trip ? `Print ${trip.title}` : 'Print trip')

  if (isError) {
    const status = 'status' in error ? error.status : undefined
    return (
      <main className={`${pageContainer} ${sectionSpace}`}>
        <TripFailure heading={status === 404 || status === 422 ? 'Trip not found' : 'Couldn’t load this trip'}
          status={status} retry={refetch} />
      </main>
    )
  }
  if (!trip) return <p className={`${pageContainer} ${sectionSpace}`} role="status">Loading trip…</p>
  return <ItineraryView trip={trip} backTo={`/trips/${trip.id}${search}`} />
}
