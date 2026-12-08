import { ArrowRight, ArrowUpRight, MapPin } from 'lucide-react'
import { Link } from 'react-router'

import { DestinationCard } from '@/features/destinations/DestinationCard'
import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'
import { DestinationSearch } from '@/features/destinations/DestinationSearch'
import { DestinationEmpty, DestinationFailure, DestinationSkeleton } from '@/features/destinations/DestinationStates'
import { collections, featuredSlugs, travelPrompts } from '@/features/destinations/collections'
import { useGetDestinationsQuery } from '@/features/destinations/destinationsApi'
import { destinationSearchUrl } from '@/features/destinations/search'
import { usePageTitle } from '@/hooks/usePageTitle'

export function HomePage() {
  usePageTitle('Explore Tamil Nadu')
  const catalog = useGetDestinationsQuery('')
  const featured = featuredSlugs
    .map((slug) => catalog.data?.find((destination) => destination.slug === slug))
    .filter((destination) => destination !== undefined)

  return (
    <>
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero__photo">
          <DestinationPhoto slug="valparai" variant="hero" />
        </div>
        <div className="container home-hero__content">
          <p className="home-hero__region tamil" lang="ta">தமிழ்நாடு</p>
          <h1 id="home-title">Find your way to<br /><em>Tamil Nadu.</em></h1>
          <p className="home-hero__intro">From misty tea hills to temple towns and sunlit shores, find a place to go and make the trip your own.</p>
          <DestinationSearch hero />
        </div>
        <div className="container home-hero__caption">
          <span><MapPin size={15} aria-hidden="true" /> Valparai, Western Ghats</span>
        </div>
      </section>

      <section className="container section-space" aria-labelledby="featured-title">
        <div className="section-heading">
          <h2 id="featured-title">Places worth the journey</h2>
          <Link className="text-link" to="/destinations">All destinations <ArrowRight size={18} aria-hidden="true" /></Link>
        </div>
        {catalog.isFetching && !catalog.data ? <DestinationSkeleton /> : catalog.isError ? (
          <DestinationFailure retry={catalog.refetch} />
        ) : featured.length ? (
          <ul className="card-grid">{featured.map((destination) => <DestinationCard key={destination.slug} destination={destination} />)}</ul>
        ) : <DestinationEmpty query="" />}
      </section>

      <section className="collections section-space" aria-labelledby="collections-title">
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
      </section>

      <section className="container section-space" aria-labelledby="prompts-title">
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
      </section>
    </>
  )
}
