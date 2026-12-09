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
      <section className="home-hero" aria-labelledby="home-title">
        {hero && (
          <div className="home-hero__photo" style={{
            '--hero-desktop-position': hero.desktopPosition,
            '--hero-mobile-position': hero.mobilePosition,
          } as CSSProperties}>
            <DestinationPhoto slug={hero.slug} variant="hero" />
          </div>
        )}
        <div className="container home-hero__content">
          {isTamilNadu && <p className="home-hero__region tamil" lang="ta">தமிழ்நாடு</p>}
          <h1 id="home-title">
            Find your way to<br />
            <em className={titleRegion.length > 24 ? 'home-hero__long-name' : undefined}>{titleRegion}.</em>
          </h1>
          <p className="home-hero__intro">
            {isTamilNadu ? 'From misty tea hills to temple towns and sunlit shores, find a place to go and make the trip your own.'
              : 'Browse destination guides or search by place name or alias.'}
          </p>
          <DestinationSearch key={state} state={state} hero />
        </div>
        {hero && (
          <div className="container home-hero__caption">
            <Link to={withDestinationState(`/about#photo-${hero.slug}`, state)}
              aria-label={`Photo credit for ${hero.caption}`}>
              <MapPin size={15} aria-hidden="true" /> {hero.caption}
            </Link>
          </div>
        )}
      </section>

      <section className="container section-space" aria-labelledby="featured-title">
        <div className="section-heading">
          <h2 id="featured-title">Places worth the journey</h2>
          <Link className="text-link" to={catalogUrl}>All destinations <ArrowRight size={18} aria-hidden="true" /></Link>
        </div>
        {waitingForRegions || (catalog.isFetching && !catalog.currentData) ? <DestinationSkeleton /> : catalog.isError ? (
          <DestinationFailure retry={catalog.refetch} />
        ) : featured.length ? (
          <ul className="card-grid">{featured.map((destination) => <DestinationCard key={destination.slug} destination={destination} />)}</ul>
        ) : <DestinationEmpty query="" resetUrl={catalogUrl} />}
      </section>

      {isTamilNadu && <section className="collections section-space" aria-labelledby="collections-title">
        <div className="container">
          <div className="section-heading"><h2 id="collections-title">Explore by interest</h2></div>
          <ul className="collection-grid">
            {collections.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <Link to={destinationSearchUrl('', id)}>
                  <Icon aria-hidden="true" size={25} />
                  <span>{label}</span>
                  <ArrowUpRight className="collection-arrow" aria-hidden="true" size={17} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>}

      {isTamilNadu && <section className="container section-space" aria-labelledby="prompts-title">
        <div className="prompt-panel">
          <div>
            <h2 id="prompts-title">Where to begin?</h2>
            <p>Start with a question and find the place that answers it.</p>
          </div>
          <ul>
            {travelPrompts.map(({ slug, section, label }) => (
              <li key={label}>
                <Link to={`/destinations/${slug}#${section}`}>{label}<ArrowRight size={19} aria-hidden="true" /></Link>
              </li>
            ))}
          </ul>
        </div>
      </section>}
    </>
  )
}
