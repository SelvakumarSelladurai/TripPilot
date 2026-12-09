import { ArrowUpRight, Check } from 'lucide-react'
import { Link } from 'react-router'

import { destinationSearchUrl } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import { usePageTitle } from '@/hooks/usePageTitle'

const groups = [
  { kind: 'state', title: 'States' },
  { kind: 'union-territory', title: 'Union Territories' },
] as const

export function StatesPage() {
  usePageTitle('States & Territories')
  const { state, regions, isError, refetch } = useDestinationRegion()

  return (
    <>
      <header className="catalog-header">
        <div className="container">
          <h1>States &amp; Territories</h1>
          <p>Choose a state or union territory to explore its destination guides.</p>
        </div>
      </header>
      <div className="container catalog-results">
        {isError ? (
          <div className="feedback" role="alert">
            <h2>Couldn’t load states and territories</h2>
            <button type="button" className="button button--forest" onClick={refetch}>Try again</button>
          </div>
        ) : !regions ? (
          <p role="status">Loading states and territories…</p>
        ) : groups.map(({ kind, title }) => (
          <section className="region-directory" key={kind} aria-labelledby={`region-group-${kind}`}>
            <h2 id={`region-group-${kind}`}>{title}</h2>
            <ul className="region-grid" aria-labelledby={`region-group-${kind}`}>
              {regions.filter((region) => region.kind === kind).map(({ name, slug }) => (
                <li key={slug}>
                  <Link className="region-card" to={destinationSearchUrl('', undefined, slug)}
                    aria-current={state === slug ? 'true' : undefined}>
                    <span>{name}</span>
                    {state === slug ? <Check size={18} aria-hidden="true" />
                      : <ArrowUpRight size={18} aria-hidden="true" />}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}
