import { Link, useSearchParams } from 'react-router'

import { DestinationCard } from '@/features/destinations/DestinationCard'
import { DestinationSearch } from '@/features/destinations/DestinationSearch'
import { DestinationEmpty, DestinationFailure, DestinationSkeleton } from '@/features/destinations/DestinationStates'
import { collections } from '@/features/destinations/collections'
import { useGetDestinationsQuery } from '@/features/destinations/destinationsApi'
import { destinationSearchUrl, normalizeSearch } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import { usePageTitle } from '@/hooks/usePageTitle'
import { cardGrid, catalogHeader, catalogResults, pageContainer, sectionHeading, textLink } from '@/utils/ui'

const filterPillClass =
  'inline-flex min-h-11 items-center rounded-full border border-rule px-[0.95rem] py-[0.45rem] text-[0.91rem] font-bold text-brand-700 transition-[background-color,border-color,color,transform] duration-200 ease-out hover:border-brand-600 hover:bg-brand-50 motion-safe:active:scale-[0.97] aria-[current=true]:border-brand-700 aria-[current=true]:bg-brand-700 aria-[current=true]:text-paper'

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
      <header className={catalogHeader}>
        <div className={`${pageContainer} motion-safe:animate-fade-up`}>
          <h1>Explore destinations</h1>
          <p className="mt-3 text-[1.08rem] text-muted">Browse a region’s guides or search for a destination by name or alias.</p>
          <DestinationSearch key={`${state}:${query}`} query={query} collection={collection?.id} state={state} />
          {regionsError && (
            <button className={textLink} type="button" onClick={refetchRegions}>Retry loading regions</button>
          )}
        </div>
      </header>
      <section className={`${pageContainer} ${catalogResults}`} aria-labelledby="destination-results">
        {isTamilNadu && <nav className="mb-[2.1rem] flex flex-wrap gap-[0.55rem]" aria-label="Destination collections">
          <Link className={filterPillClass} to={destinationSearchUrl(query)} aria-current={!collection ? 'true' : undefined}>All places</Link>
          {collections.map(({ id, label }) => (
            <Link className={filterPillClass} key={id} to={destinationSearchUrl(query, id)} aria-current={collection?.id === id ? 'true' : undefined}>
              {label}
            </Link>
          ))}
        </nav>}
        <div className={sectionHeading}>
          <h2 id="destination-results">
            {collection?.label ?? (query ? 'Search results' : regionName ? `Destinations in ${regionName}` : 'Destinations')}
          </h2>
          {destinations && !isError && (
            <p className="text-muted" role="status">{destinations.length} {destinations.length === 1 ? 'destination' : 'destinations'}</p>
          )}
        </div>
        {waitingForRegions || (isFetching && !currentData) ? <DestinationSkeleton count={6} /> : isError ? (
          <DestinationFailure retry={refetch} resetUrl={resetUrl}
            invalidSearch={error && 'status' in error && error.status === 422} />
        ) : destinations?.length ? (
          <ul className={cardGrid}>{destinations.map((destination, index) => <DestinationCard key={destination.slug} destination={destination} index={index} />)}</ul>
        ) : <DestinationEmpty query={query} resetUrl={resetUrl} />}
      </section>
    </>
  )
}
