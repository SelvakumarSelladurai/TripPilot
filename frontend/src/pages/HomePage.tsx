import { ArrowRight, ArrowUpRight, MapPin } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router'

import { DestinationCard } from '@/features/destinations/DestinationCard'
import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'
import { DestinationSearch } from '@/features/destinations/DestinationSearch'
import { DestinationEmpty, DestinationFailure, DestinationSkeleton } from '@/features/destinations/DestinationStates'
import { collections, featuredSlugs, travelPrompts } from '@/features/destinations/collections'
import { useGetDestinationsQuery } from '@/features/destinations/destinationsApi'
import { regionHeroes } from '@/features/destinations/regionHeroes'
import { destinationSearchUrl, withDestinationState } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import { usePageTitle } from '@/hooks/usePageTitle'
import { cardGrid, cardHover, pageContainer, sectionHeading, sectionSpace, textLink } from '@/utils/ui'

export function HomePage() {
  const { state, regionName, isTamilNadu, waitingForRegions } = useDestinationRegion()
  const titleRegion = regionName ?? 'India'
  usePageTitle(`Explore ${titleRegion}`)
  const catalog = useGetDestinationsQuery({ state: isTamilNadu ? undefined : state }, { skip: waitingForRegions })
  const featured = isTamilNadu
    ? featuredSlugs.map((slug) => catalog.currentData?.find((destination) => destination.slug === slug))
      .filter((destination) => destination !== undefined)
    : catalog.currentData?.slice(0, 3) ?? []
  const catalogUrl = destinationSearchUrl('', undefined, state)
  const hero = regionName ? regionHeroes[state] : undefined

  return (
    <>
      <section
        className="home-hero relative isolate grid min-h-[35rem] items-center overflow-hidden bg-brand-900 text-paper min-[711px]:min-h-[clamp(35rem,47vw,46rem)]"
        aria-labelledby="home-title"
      >
        {hero && (
          <div
            className="absolute inset-0 -z-1 overflow-hidden after:absolute after:inset-0 after:z-0 after:bg-[linear-gradient(90deg,rgb(15_31_24/87%),rgb(15_31_24/57%)),linear-gradient(0deg,rgb(15_31_24/43%),transparent_40%)] after:content-[''] min-[711px]:after:bg-[linear-gradient(90deg,rgb(15_31_24/87%),rgb(15_31_24/54%)_43%,rgb(15_31_24/7%)_100%),linear-gradient(0deg,rgb(15_31_24/63%),transparent_22%)]"
            style={{
              '--hero-desktop-position': hero.desktopPosition,
              '--hero-mobile-position': hero.mobilePosition,
            } as CSSProperties}
          >
            <DestinationPhoto
              slug={hero.slug}
              variant="hero"
              imgClassName="motion-safe:animate-hero-pan [object-position:var(--hero-mobile-position,60%_center)] min-[601px]:[object-position:var(--hero-desktop-position,center_55%)]"
            />
          </div>
        )}
        <div className={`${pageContainer} pt-[3.3rem] pb-[5.2rem] min-[711px]:py-[clamp(3rem,6.6vw,6rem)] min-[711px]:pb-[5.2rem]`}>
          {isTamilNadu && <p className="font-tamil mb-[0.85rem] inline-block text-[1.1rem] font-semibold text-saffron-100 motion-safe:animate-fade-up" lang="ta">தமிழ்நாடு</p>}
          <h1
            className="text-[clamp(2.35rem,12vw,4.4rem)] leading-[0.98] tracking-[-0.055em] wrap-anywhere motion-safe:animate-fade-up [animation-delay:60ms] min-[601px]:text-[clamp(3.4rem,8vw,7.25rem)]"
            id="home-title"
          >
            Find your way to<br />
            <em className={`text-saffron-100 ${titleRegion.length > 24 ? 'inline-block max-w-[21ch] text-[0.74em] leading-[1.06]' : ''}`}>{titleRegion}.</em>
          </h1>
          <p className="mt-5 max-w-[31rem] text-[clamp(1rem,1.55vw,1.2rem)] leading-[1.6] text-paper motion-safe:animate-fade-up [animation-delay:120ms]">
            {isTamilNadu ? 'From misty tea hills to temple towns and sunlit shores, find a place to go and make the trip your own.'
              : 'Browse destination guides or search by place name or alias.'}
          </p>
          <div className="motion-safe:animate-fade-up [animation-delay:180ms]">
            <DestinationSearch key={state} state={state} hero />
          </div>
        </div>
        {hero && (
          <div className={`${pageContainer} absolute right-0 bottom-[1.15rem] left-0 flex`}>
            <Link
              className="inline-flex items-center gap-[0.35rem] rounded-[0.32rem] bg-[rgb(16_32_22/82%)] px-[0.7rem] py-[0.32rem] text-[0.83rem] text-paper transition-colors duration-200 hover:bg-[rgb(16_32_22/94%)] hover:underline"
              to={withDestinationState(`/about#photo-${hero.slug}`, state)}
              aria-label={`Photo credit for ${hero.caption}`}
            >
              <MapPin size={15} aria-hidden="true" /> {hero.caption}
            </Link>
          </div>
        )}
      </section>

      <section className={`${pageContainer} ${sectionSpace}`} aria-labelledby="featured-title">
        <div className={sectionHeading}>
          <h2 id="featured-title">Places worth the journey</h2>
          <Link className={`group ${textLink}`} to={catalogUrl}>
            All destinations <ArrowRight className="transition-transform duration-200 group-hover:translate-x-0.5" size={18} aria-hidden="true" />
          </Link>
        </div>
        {waitingForRegions || (catalog.isFetching && !catalog.currentData) ? <DestinationSkeleton /> : catalog.isError ? (
          <DestinationFailure retry={catalog.refetch} />
        ) : featured.length ? (
          <ul className={cardGrid}>{featured.map((destination, index) => <DestinationCard key={destination.slug} destination={destination} index={index} />)}</ul>
        ) : <DestinationEmpty query="" resetUrl={catalogUrl} />}
      </section>

      {isTamilNadu && <section className={`bg-sand ${sectionSpace}`} aria-labelledby="collections-title">
        <div className={pageContainer}>
          <div className={sectionHeading}><h2 id="collections-title">Explore by interest</h2></div>
          <ul className="grid grid-cols-2 gap-4 min-[921px]:grid-cols-4">
            {collections.map(({ id, label, icon: Icon }, index) => (
              <li key={id} style={{ animationDelay: `${index * 60}ms` }} className="motion-safe:animate-card-enter">
                <Link
                  className={`group card relative grid h-full min-h-[7.45rem] content-between gap-[1.1rem] overflow-hidden rounded-panel border border-rule bg-paper p-[1.15rem] font-bold text-brand-700 ${cardHover} hover:bg-brand-50/55`}
                  to={destinationSearchUrl('', id)}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] origin-left scale-x-0 bg-linear-to-r from-brand-700 to-saffron-400 transition-transform duration-300 ease-out group-hover:scale-x-100"
                  />
                  <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-700 transition-[background-color,color,transform] duration-300 ease-out group-hover:scale-110 group-hover:-rotate-6 group-hover:bg-brand-700 group-hover:text-paper">
                    <Icon aria-hidden="true" size={23} />
                  </span>
                  <span className="transition-colors duration-200 group-hover:text-brand-900">{label}</span>
                  <ArrowUpRight className="absolute top-[1.2rem] right-[1.15rem] transition-transform duration-250 group-hover:translate-x-1 group-hover:-translate-y-1 group-hover:text-brand-900" aria-hidden="true" size={17} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>}

      {isTamilNadu && <section className={`${pageContainer} ${sectionSpace}`} aria-labelledby="prompts-title">
        <div className="grid grid-cols-1 gap-[clamp(1.4rem,5vw,4rem)] rounded-panel bg-brand-900 p-[clamp(1.6rem,5vw,3.5rem)] text-paper transition-shadow duration-300 hover:shadow-[0_1.25rem_2.75rem_-0.6rem_rgb(15_31_24/28%)] motion-safe:animate-fade-up min-[711px]:grid-cols-[0.85fr_1.15fr]">
          <div>
            <h2 id="prompts-title">Where to begin?</h2>
            <p className="mt-[0.65rem] text-brand-100">Start with a question and find the place that answers it.</p>
          </div>
          <ul className="divide-y divide-paper/25">
            {travelPrompts.map(({ slug, section, label }) => (
              <li key={label}>
                <Link
                  className="group -mx-3 flex min-h-[3.35rem] items-center justify-between gap-[0.7rem] rounded-lg px-3 transition-[background-color,color] duration-200 hover:bg-paper/8 hover:text-saffron-100 focus-visible:outline-saffron-100"
                  to={`/destinations/${slug}#${section}`}
                >
                  {label}<ArrowRight className="shrink-0 transition-transform duration-200 group-hover:translate-x-1.5" size={19} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>}
    </>
  )
}
