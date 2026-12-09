import { ArrowLeft, CalendarDays, Compass, Landmark, MapPin, ShoppingBag, Sparkles, TicketCheck, Utensils, Waypoints } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useLocation, useParams } from 'react-router'

import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'
import { DestinationFailure, DestinationSkeleton } from '@/features/destinations/DestinationStates'
import { useGetDestinationQuery } from '@/features/destinations/destinationsApi'
import { getPhoto } from '@/features/destinations/destinationPhotos'
import { destinationSearchUrl } from '@/features/destinations/search'
import { SaveDestinationButton } from '@/features/savedDestinations/SaveDestinationButton'
import { AddToTripLink } from '@/features/trips/AddToTripLink'
import { usePageTitle } from '@/hooks/usePageTitle'
import { NotFoundPage } from '@/pages/NotFoundPage'

const sections = [
  { key: 'top_attractions', title: 'Top attractions', icon: Compass },
  { key: 'local_food', title: 'Local food', icon: Utensils },
  { key: 'temples_and_heritage', title: 'Temples & heritage', icon: Landmark },
  { key: 'shopping', title: 'Shopping', icon: ShoppingBag },
  { key: 'festivals', title: 'Festivals', icon: Sparkles },
  { key: 'local_experiences', title: 'Local experiences', icon: TicketCheck },
  { key: 'practical_travel_tips', title: 'Practical travel tips', icon: Waypoints },
] as const

export function DestinationDetailPage() {
  const { slug = '' } = useParams()
  const { hash } = useLocation()
  const { currentData: destination, isFetching, isError, error, refetch } = useGetDestinationQuery(slug)
  usePageTitle(destination?.name_en ?? 'Destination')

  useEffect(() => {
    if (!destination || !hash) return
    const anchor = document.getElementById(hash.slice(1))
    if (anchor) {
      anchor.scrollIntoView()
      anchor.focus({ preventScroll: true })
    }
  }, [destination, hash])

  if (isFetching && !destination) return <DestinationSkeleton detail />
  if (isError) {
    if (error && 'status' in error && (error.status === 404 || error.status === 422)) {
      return <NotFoundPage destination />
    }
    return <div className="container section-space"><DestinationFailure detail retry={refetch} /></div>
  }
  if (!destination) return null
  const availableSections = sections.filter(({ key }) => destination.highlights[key].length > 0)
  const hasVisitPanel = Boolean(destination.best_time_to_visit || destination.aliases.length)
  const photo = getPhoto(slug)

  return (
    <>
      <div className="container detail-top">
        <Link to={destinationSearchUrl('', undefined, destination.state)} className="text-link">
          <ArrowLeft size={18} aria-hidden="true" /> All destinations
        </Link>
        <p className="place-label"><MapPin size={16} aria-hidden="true" /> {destination.district}</p>
        <h1>{destination.name_en}</h1>
        {destination.name_ta && <p className="tamil detail-tamil" lang="ta">{destination.name_ta}</p>}
        <div className="destination-actions">
          <SaveDestinationButton key={destination.slug} destination={destination} />
          <AddToTripLink slug={destination.slug} name={destination.name_en} state={destination.state} />
        </div>
        {photo && (
          <figure className="detail-photo">
            <div className="detail-photo__image"><DestinationPhoto slug={slug} variant="detail" /></div>
            <figcaption><Link to={`/about#photo-${slug}`} className="text-link">Photo credit</Link></figcaption>
          </figure>
        )}
      </div>
      <div className="container detail-body">
        <article>
          <p className="detail-intro">{destination.description}</p>
          <nav className="detail-links" aria-label="On this page">
            {destination.best_time_to_visit && <Link to="#best-time">Best time to visit</Link>}
            {availableSections.map(({ key, title }) => <Link key={key} to={`#${key}`}>{title}</Link>)}
          </nav>
          <div className="highlight-grid">
            {availableSections.map(({ key, title, icon: Icon }) => (
              <section key={key} id={key} tabIndex={-1} aria-labelledby={`heading-${key}`} className="highlight-panel">
                <Icon size={23} aria-hidden="true" />
                <h2 id={`heading-${key}`}>{title}</h2>
                <ul>{destination.highlights[key].map((item) => <li key={item}>{item}</li>)}</ul>
              </section>
            ))}
          </div>
        </article>
        {hasVisitPanel && <aside className="visit-panel" id="best-time" tabIndex={-1} aria-labelledby="visit-panel-title">
          {destination.best_time_to_visit && (
            <>
              <CalendarDays size={26} aria-hidden="true" />
              <h2 id="visit-panel-title">Best time to visit</h2>
              <p>{destination.best_time_to_visit}</p>
            </>
          )}
          {destination.aliases.length > 0 && (
            <>
              {destination.best_time_to_visit ? <h3>Also known as</h3> : <h2 id="visit-panel-title">Also known as</h2>}
              <ul className="alias-list">
                {destination.aliases.map((alias) => {
                  const tamil = /\p{Script=Tamil}/u.test(alias)
                  return <li key={alias} lang={tamil ? 'ta' : undefined} className={tamil ? 'tamil' : undefined}>{alias}</li>
                })}
              </ul>
            </>
          )}
        </aside>}
      </div>
    </>
  )
}
