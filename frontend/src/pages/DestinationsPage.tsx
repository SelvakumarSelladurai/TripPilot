import { Link, useSearchParams } from 'react-router'

import { DestinationCard } from '@/features/destinations/DestinationCard'
import { DestinationSearch } from '@/features/destinations/DestinationSearch'
import { DestinationEmpty, DestinationFailure, DestinationSkeleton } from '@/features/destinations/DestinationStates'
import { collections } from '@/features/destinations/collections'
import { useGetDestinationsQuery } from '@/features/destinations/destinationsApi'
import { destinationSearchUrl, normalizeSearch } from '@/features/destinations/search'
import { usePageTitle } from '@/hooks/usePageTitle'

export function DestinationsPage() {
  usePageTitle('Destinations')
  const [params] = useSearchParams()
  const query = normalizeSearch(params.get('q') ?? '')
  const collection = collections.find(({ id }) => id === params.get('collection'))
  const { currentData, isFetching, isError, error, refetch } = useGetDestinationsQuery(query)
  const destinations = collection
    ? currentData?.filter(({ slug }) => collection.slugs.includes(slug))
    : currentData

  return (
    <>
      <header className="catalog-header">
        <div className="container">
          <h1>Explore destinations</h1>
          <p>Search by place name or alias, or browse a collection to find your next stop.</p>
          <DestinationSearch key={query} query={query} collection={collection?.id} />
        </div>
      </header>
      <section className="container catalog-results" aria-labelledby="destination-results">
        <nav className="collection-filters" aria-label="Destination collections">
          <Link to={destinationSearchUrl(query)} aria-current={!collection ? 'true' : undefined}>All places</Link>
          {collections.map(({ id, label }) => (
            <Link key={id} to={destinationSearchUrl(query, id)} aria-current={collection?.id === id ? 'true' : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="section-heading results-heading">
          <h2 id="destination-results">{collection?.label ?? (query ? 'Search results' : 'All destinations')}</h2>
          {destinations && !isError && (
            <p role="status">{destinations.length} {destinations.length === 1 ? 'destination' : 'destinations'}</p>
          )}
        </div>
        {isFetching && !currentData ? <DestinationSkeleton count={6} /> : isError ? (
          <DestinationFailure retry={refetch} invalidSearch={error && 'status' in error && error.status === 422} />
        ) : destinations?.length ? (
          <ul className="card-grid">{destinations.map((destination) => <DestinationCard key={destination.slug} destination={destination} />)}</ul>
        ) : <DestinationEmpty query={query} />}
      </section>
    </>
  )
}
