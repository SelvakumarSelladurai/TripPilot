import { CircleAlert, MapPin, RotateCw } from 'lucide-react'
import { Link } from 'react-router'

export function DestinationSkeleton({ detail = false, count = 3 }: { detail?: boolean; count?: number }) {
  return (
    <div role="status">
      <span className="sr-only">Loading {detail ? 'destination' : 'destinations'}…</span>
      {detail ? (
        <div className="container section-space detail-skeleton" aria-hidden="true">
          <div className="skeleton skeleton--line" />
          <div className="skeleton skeleton--detail" />
          <div className="skeleton skeleton--line" />
        </div>
      ) : (
        <div className="card-grid" aria-hidden="true">
          {Array.from({ length: count }, (_, index) => (
            <div className="skeleton-card" key={index}>
              <div className="skeleton skeleton--image" />
              <div className="skeleton skeleton--line" />
              <div className="skeleton skeleton--short" />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function DestinationFailure({
  retry, detail = false, invalidSearch = false, resetUrl = '/destinations',
}: { retry: () => void; detail?: boolean; invalidSearch?: boolean; resetUrl?: string }) {
  return (
    <div className="feedback" role="alert">
      <CircleAlert aria-hidden="true" />
      <h2>{invalidSearch ? 'Search term is invalid' : detail ? 'Couldn’t load this destination' : 'Couldn’t load destinations'}</h2>
      <p>{invalidSearch ? 'Try a place name or alias up to 100 characters.' : 'Check your connection and try again.'}</p>
      {invalidSearch ? (
        <Link className="button button--forest" to={resetUrl}>Clear search</Link>
      ) : (
        <button type="button" className="button button--forest" onClick={retry}>
          <RotateCw size={16} aria-hidden="true" /> Try again
        </button>
      )}
    </div>
  )
}

export function DestinationEmpty({ query, resetUrl = '/destinations' }: { query: string; resetUrl?: string }) {
  return (
    <div className="feedback">
      <MapPin aria-hidden="true" />
      <h2>{query ? 'No destinations found' : 'No destinations in this view'}</h2>
      <p>{query ? `No places matched “${query}”. Try a different name or alias.` : 'Browse the full catalog to find another place.'}</p>
      <Link className="button button--forest" to={resetUrl}>View all destinations</Link>
    </div>
  )
}
