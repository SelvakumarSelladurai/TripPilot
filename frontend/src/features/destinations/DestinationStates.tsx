import { CircleAlert, MapPin, RotateCw } from 'lucide-react'
import { Link } from 'react-router'

import { btnForest, cardGrid, feedbackBox, pageContainer, sectionSpace } from '@/utils/ui'

export function DestinationSkeleton({ detail = false, count = 3 }: { detail?: boolean; count?: number }) {
  return (
    <div role="status">
      <span className="sr-only">Loading {detail ? 'destination' : 'destinations'}…</span>
      {detail ? (
        <div className={`${pageContainer} ${sectionSpace}`} aria-hidden="true">
          <div className="skeleton m-4 h-4 max-w-40 rounded bg-sand" />
          <div className="skeleton h-[clamp(15rem,43vw,31rem)] rounded-panel bg-sand" />
          <div className="skeleton m-4 h-4 max-w-40 rounded bg-sand" />
        </div>
      ) : (
        <div className={cardGrid} aria-hidden="true">
          {Array.from({ length: count }, (_, index) => (
            <div className="skeleton-card overflow-hidden rounded-panel border border-rule bg-paper" key={index}>
              <div className="skeleton aspect-[1.57] rounded-none bg-sand" />
              <div className="skeleton m-4 h-4 max-w-40 rounded bg-sand" />
              <div className="skeleton m-4 h-4 max-w-20 rounded bg-sand" />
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
    <div className={feedbackBox} role="alert">
      <CircleAlert aria-hidden="true" />
      <h2>{invalidSearch ? 'Search term is invalid' : detail ? 'Couldn’t load this destination' : 'Couldn’t load destinations'}</h2>
      <p>{invalidSearch ? 'Try a place name or alias up to 100 characters.' : 'Check your connection and try again.'}</p>
      {invalidSearch ? (
        <Link className={`${btnForest} mt-[0.35rem]`} to={resetUrl}>Clear search</Link>
      ) : (
        <button type="button" className={`${btnForest} mt-[0.35rem]`} onClick={retry}>
          <RotateCw size={16} aria-hidden="true" /> Try again
        </button>
      )}
    </div>
  )
}

export function DestinationEmpty({ query, resetUrl = '/destinations' }: { query: string; resetUrl?: string }) {
  return (
    <div className={feedbackBox}>
      <MapPin aria-hidden="true" />
      <h2>{query ? 'No destinations found' : 'No destinations in this view'}</h2>
      <p>{query ? `No places matched “${query}”. Try a different name or alias.` : 'Browse the full catalog to find another place.'}</p>
      <Link className={`${btnForest} mt-[0.35rem]`} to={resetUrl}>View all destinations</Link>
    </div>
  )
}
