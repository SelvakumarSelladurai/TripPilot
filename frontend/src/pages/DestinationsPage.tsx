import { Link, useSearchParams } from 'react-router'

import { DestinationCard } from '@/features/destinations/DestinationCard'
import { DestinationSearch } from '@/features/destinations/DestinationSearch'
import { DestinationEmpty, DestinationFailure, DestinationSkeleton } from '@/features/destinations/DestinationStates'
import { collections } from '@/features/destinations/collections'
import { useGetDestinationsQuery } from '@/features/destinations/destinationsApi'
import { destinationSearchUrl, normalizeSearch } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import { usePageTitle } from '@/hooks/usePageTitle'

export function DestinationsPage() {
  usePageTitle('Destinations')
  const [params] = useSearchParams()
  const { state, regionName, isTamilNadu, waitingForRegions, isError: regionsError, refetch: refetchRegions } = useDestinationRegion()
  const query = normalizeSearch(params.get('q') ?? '')
  const collection = isTamilNadu ? collections.find(({ id }) => id === params.get('collection')) : undefined
  const { currentData, isFetching, isError, error, refetch } = useGetDestinationsQuery({
    query: query || undefined, state: isTamilNadu ? undefined : state,
  }, { skip: waitingForRegions })
  const resetUrl = destinationSearchUrl('', undefined, state)
  const destinations = collection
    ? currentData?.filter(({ slug }) => collection.slugs.includes(slug))
    : currentData

  return (
    <>
      <header className="catalog-header">
        <div className="container">
          <h1>Explore destinations</h1>
          <p>Browse a region’s guides or search for a destination by name or alias.</p>
          <DestinationSearch key={`${state}:${query}`} query={query} collection={collection?.id} state={state} />
          {regionsError && (
            <button className="text-link" type="button" onClick={refetchRegions}>Retry loading regions</button>
          )}
        </div>
      </header>
      <section className="container catalog-results" aria-labelledby="destination-results">
        {isTamilNadu && <nav className="collection-filters" aria-label="Destination collections">
          <Link to={destinationSearchUrl(query)} aria-current={!collection ? 'true' : undefined}>All places</Link>
          {collections.map(({ id, label }) => (
            <Link key={id} to={destinationSearchUrl(query, id)} aria-current={collection?.id === id ? 'true' : undefined}>
              {label}
            </Link>
          ))}
        </nav>}
        <div className="section-heading results-heading">
          <h2 id="destination-results">
            {collection?.label ?? (query ? 'Search results' : regionName ? `Destinations in ${regionName}` : 'Destinations')}
          </h2>
          {destinations && !isError && (
            <p role="status">{destinations.length} {destinations.length === 1 ? 'destination' : 'destinations'}</p>
          )}
        </div>
        {waitingForRegions || (isFetching && !currentData) ? <DestinationSkeleton count={6} /> : isError ? (
          <DestinationFailure retry={refetch} resetUrl={resetUrl}
            invalidSearch={error && 'status' in error && error.status === 422} />
        ) : destinations?.length ? (
          <ul className="card-grid">{destinations.map((destination) => <DestinationCard key={destination.slug} destination={destination} />)}</ul>
        ) : <DestinationEmpty query={query} resetUrl={resetUrl} />}
      </section>
    </>
  )
}
