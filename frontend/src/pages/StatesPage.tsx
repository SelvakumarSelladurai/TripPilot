import { ArrowUpRight, Check } from 'lucide-react'
import { Link } from 'react-router'

import { destinationSearchUrl } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import { usePageTitle } from '@/hooks/usePageTitle'
import { btnForest, cardHover, catalogHeader, catalogResults, feedbackBox, pageContainer } from '@/utils/ui'

const groups = [
  { kind: 'state', title: 'States' },
  { kind: 'union-territory', title: 'Union Territories' },
] as const

export function StatesPage() {
  usePageTitle('States & Territories')
  const { state, regions, isError, refetch } = useDestinationRegion()

  return (
    <>
      <header className={catalogHeader}>
        <div className={`${pageContainer} motion-safe:animate-fade-up`}>
          <h1>States &amp; Territories</h1>
          <p className="mt-3 text-[1.08rem] text-muted">Choose a state or union territory to explore its destination guides.</p>
        </div>
      </header>
      <div className={`${pageContainer} ${catalogResults}`}>
        {isError ? (
          <div className={feedbackBox} role="alert">
            <h2>Couldn’t load states and territories</h2>
            <button type="button" className={`${btnForest} mt-[0.35rem]`} onClick={refetch}>Try again</button>
          </div>
        ) : !regions ? (
          <p role="status">Loading states and territories…</p>
        ) : groups.map(({ kind, title }) => (
          <section className="mt-10 first:mt-0 motion-safe:animate-fade-up" key={kind} aria-labelledby={`region-group-${kind}`}>
            <h2 id={`region-group-${kind}`}>{title}</h2>
            <ul className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-[0.65rem]" aria-labelledby={`region-group-${kind}`}>
              {regions.filter((region) => region.kind === kind).map(({ name, slug }, index) => (
                <li key={slug} style={{ animationDelay: `${Math.min(index, 12) * 25}ms` }} className="motion-safe:animate-card-enter">
                  <Link
                    className={`group flex h-full min-h-[3.4rem] items-center justify-between gap-[0.65rem] rounded-[0.7rem] border border-rule bg-paper px-[0.9rem] py-[0.7rem] font-bold text-brand-900 ${cardHover} hover:bg-brand-50 aria-[current=true]:border-brand-600 aria-[current=true]:bg-brand-50`}
                    to={destinationSearchUrl('', undefined, slug)}
                    aria-current={state === slug ? 'true' : undefined}
                  >
                    <span>{name}</span>
                    {state === slug ? <Check className="shrink-0 text-brand-600" size={18} aria-hidden="true" />
                      : <ArrowUpRight className="shrink-0 text-brand-600 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" size={18} aria-hidden="true" />}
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
