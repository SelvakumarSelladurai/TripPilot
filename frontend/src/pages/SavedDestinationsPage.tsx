import { ArrowRight, Bookmark, CircleAlert } from 'lucide-react'
import { useRef } from 'react'
import { Link, useLoaderData } from 'react-router'

import { savedDestinationsSignIn } from '@/features/auth/signInNavigation'
import { DestinationCard } from '@/features/destinations/DestinationCard'
import { DestinationSkeleton } from '@/features/destinations/DestinationStates'
import { destinationSearchUrl } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import { useGetSavedDestinationsQuery } from '@/features/savedDestinations/savedDestinationsApi'
import { usePageTitle } from '@/hooks/usePageTitle'
import type { Account } from '@/types/auth'

export function SavedDestinationsPage() {
  const { username } = useLoaderData<Account>()
  const { state, regions } = useDestinationRegion()
  const { currentData, isError, error, refetch } = useGetSavedDestinationsQuery(username)
  const heading = useRef<HTMLHeadingElement>(null)
  const browseUrl = destinationSearchUrl('', undefined, state)
  usePageTitle('Saved destinations')

  return (
    <>
      <header className="catalog-header">
        <div className="container">
          <h1 ref={heading} tabIndex={-1}>Saved destinations</h1>
          {currentData && !isError && (
            <p role="status">{currentData.length} {currentData.length === 1 ? 'saved place' : 'saved places'}</p>
          )}
        </div>
      </header>
      <div className="container catalog-results">
        {isError ? (
          <div className="feedback" role="alert">
            <CircleAlert aria-hidden="true" />
            <h2>Couldn’t load saved destinations</h2>
            {'status' in error && error.status === 401 ? (
              <Link className="button button--forest" to={savedDestinationsSignIn}>Sign in again</Link>
            ) : <button className="button button--forest" type="button" onClick={refetch}>Try again</button>}
          </div>
        ) : !currentData ? <DestinationSkeleton /> : currentData.length ? (
          <ul className="card-grid">
            {currentData.map((destination) => (
              <DestinationCard key={destination.slug} destination={destination}
                regionName={regions?.find(({ slug }) => slug === destination.state)?.name}
                onRemoved={() => heading.current?.focus()} />
            ))}
          </ul>
        ) : (
          <div className="feedback">
            <Bookmark aria-hidden="true" />
            <h2>No saved destinations yet</h2>
            <p>Save places from the catalog or from a destination guide to find them here.</p>
            <Link className="button button--forest" to={browseUrl}>
              Browse destinations <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </>
  )
}
