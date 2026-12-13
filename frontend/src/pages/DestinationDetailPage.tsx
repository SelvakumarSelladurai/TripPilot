import { ArrowLeft, CalendarDays, Compass, Landmark, MapPin, ShoppingBag, Sparkles, TicketCheck, Utensils, Waypoints } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useLocation, useParams } from 'react-router'

import { DestinationMap } from '@/features/destinations/DestinationMap'
import { PhotoSource } from '@/features/destinations/PhotoSource'
import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'
import { DestinationFailure, DestinationSkeleton } from '@/features/destinations/DestinationStates'
import { useGetDestinationQuery } from '@/features/destinations/destinationsApi'
import { getPhoto } from '@/features/destinations/destinationPhotos'
import { destinationSearchUrl } from '@/features/destinations/search'
import { SaveDestinationButton } from '@/features/savedDestinations/SaveDestinationButton'
import { AddToTripLink } from '@/features/trips/AddToTripLink'
import { usePageTitle } from '@/hooks/usePageTitle'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { cardHover, pageContainer, placeLabel, sectionSpace, textLink } from '@/utils/ui'

const sections = [
  { key: 'top_attractions', title: 'Top attractions', icon: Compass },
  { key: 'local_food', title: 'Local food', icon: Utensils },
  { key: 'temples_and_heritage', title: 'Temples & heritage', icon: Landmark },
  { key: 'shopping', title: 'Shopping', icon: ShoppingBag },
  { key: 'festivals', title: 'Festivals', icon: Sparkles },
  { key: 'local_experiences', title: 'Local experiences', icon: TicketCheck },
  { key: 'practical_travel_tips', title: 'Practical travel tips', icon: Waypoints },
] as const

const anchorPillClass =
  'inline-flex min-h-[2.4rem] items-center rounded-full border border-rule px-[0.95rem] py-[0.45rem] text-[0.83rem] font-bold text-brand-700 transition-[background-color,border-color,transform] duration-200 hover:border-brand-600 hover:bg-brand-50 motion-safe:active:scale-[0.97]'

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
    return <div className={`${pageContainer} ${sectionSpace}`}><DestinationFailure detail retry={refetch} /></div>
  }
  if (!destination) return null
  const availableSections = sections.filter(({ key }) => destination.highlights[key].length > 0)
  const hasVisitPanel = Boolean(destination.best_time_to_visit || destination.aliases.length)
  const photo = getPhoto(slug)

  return (
    <>
      <div className={`${pageContainer} pt-[1.45rem]`}>
        <Link to={destinationSearchUrl('', undefined, destination.state)} className={`group ${textLink}`}>
          <ArrowLeft className="transition-transform duration-200 group-hover:-translate-x-0.5" size={18} aria-hidden="true" /> All destinations
        </Link>
        <div className="motion-safe:animate-fade-up">
          <p className={`${placeLabel} mt-[1.45rem]`}><MapPin size={16} aria-hidden="true" /> {destination.district}</p>
          <h1 className="mt-[0.45rem] wrap-anywhere">{destination.name_en}</h1>
          {destination.name_ta && <p className="font-tamil mt-[0.42rem] text-[clamp(1.05rem,2vw,1.5rem)] text-muted" lang="ta">{destination.name_ta}</p>}
          <div className="mt-[0.85rem] flex w-fit flex-wrap items-start gap-[0.55rem]">
            <SaveDestinationButton key={destination.slug} destination={destination} className="m-0" />
            <AddToTripLink slug={destination.slug} name={destination.name_en} state={destination.state} />
          </div>
        </div>
        {photo && (
          <figure className="mt-[1.45rem] motion-safe:animate-fade-in">
            <div className="h-[clamp(15rem,43vw,31rem)] overflow-hidden rounded-panel bg-brand-100">
              <DestinationPhoto slug={slug} variant="detail" imgClassName="transition-transform duration-700 ease-out hover:scale-[1.02]" />
            </div>
            <figcaption className="mt-2 flex justify-end text-muted">
              <PhotoSource slug={slug} />
            </figcaption>
          </figure>
        )}
      </div>
      <article className={`${pageContainer} grid grid-cols-1 items-start gap-x-[clamp(1rem,4vw,3.25rem)] gap-y-6 pt-[clamp(1.2rem,3vw,3rem)] pb-section min-[921px]:grid-cols-[minmax(0,1fr)_minmax(16rem,0.39fr)] min-[921px]:grid-rows-[auto_1fr]`}>
        <div className="min-w-0">
          <p className="max-w-[49rem] text-[clamp(1.1rem,2vw,1.44rem)] leading-[1.55] text-ink">{destination.description}</p>
          <nav className="mt-[1.35rem] flex flex-wrap gap-[0.45rem]" aria-label="On this page">
            <Link className={anchorPillClass} to="#destination-map">Map</Link>
            {destination.best_time_to_visit && <Link className={anchorPillClass} to="#best-time">Best time to visit</Link>}
            {availableSections.map(({ key, title }) => <Link className={anchorPillClass} key={key} to={`#${key}`}>{title}</Link>)}
          </nav>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-4 min-[601px]:grid-cols-2 min-[921px]:col-start-1 min-[921px]:row-start-2">
          {availableSections.map(({ key, title, icon: Icon }, index) => (
            <section
              key={key}
              id={key}
              tabIndex={-1}
              style={{ animationDelay: `${Math.min(index, 6) * 55}ms` }}
              aria-labelledby={`heading-${key}`}
              className={`group card relative block scroll-mt-4 overflow-hidden rounded-panel border border-rule bg-paper p-[clamp(1.25rem,2.4vw,1.8rem)] ${cardHover} motion-safe:animate-card-enter`}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-linear-to-r from-brand-700 to-saffron-400 transition-transform duration-300 ease-out group-hover:scale-x-100"
              />
              <span className="inline-grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600 transition-[background-color,color,transform] duration-300 ease-out group-hover:scale-110 group-hover:-rotate-6 group-hover:bg-brand-700 group-hover:text-paper">
                <Icon size={21} aria-hidden="true" />
              </span>
              <h2 className="mt-[0.8rem] mb-[0.7rem] text-[clamp(1.5rem,2.2vw,2rem)] transition-colors duration-200 group-hover:text-brand-700" id={`heading-${key}`}>{title}</h2>
              <ul className="list-disc space-y-[0.42rem] pl-[1.15rem] text-muted">
                {destination.highlights[key].map((item) => <li key={item}>{item}</li>)}
              </ul>
            </section>
          ))}
        </div>
        <aside aria-label="Map and visit information"
          className="grid min-w-0 gap-4 min-[921px]:sticky min-[921px]:top-4 min-[921px]:col-start-2 min-[921px]:row-span-2 min-[921px]:row-start-1">
          <DestinationMap destination={destination} />
          {hasVisitPanel && (
            <section
              className={`group card block scroll-mt-4 rounded-panel border border-rule bg-brand-50 p-[clamp(1.25rem,2.4vw,1.8rem)] ${cardHover} motion-safe:animate-card-enter [animation-delay:80ms]`}
              id="best-time"
              tabIndex={-1}
              aria-labelledby="visit-panel-title"
            >
              {destination.best_time_to_visit && (
                <>
                  <CalendarDays className="text-brand-600 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6" size={26} aria-hidden="true" />
                  <h2 className="mt-[0.8rem] mb-[0.7rem] text-[clamp(1.5rem,2.2vw,2rem)]" id="visit-panel-title">Best time to visit</h2>
                  <p>{destination.best_time_to_visit}</p>
                </>
              )}
              {destination.aliases.length > 0 && (
                <>
                  {destination.best_time_to_visit ? (
                    <h3 className="mt-6 mb-[0.7rem] font-sans text-[0.95rem] font-extrabold">Also known as</h3>
                  ) : (
                    <h2 className="mt-[0.8rem] mb-[0.7rem] text-[clamp(1.5rem,2.2vw,2rem)]" id="visit-panel-title">Also known as</h2>
                  )}
                  <ul className="flex flex-wrap gap-[0.35rem]">
                    {destination.aliases.map((alias) => {
                      const tamil = /\p{Script=Tamil}/u.test(alias)
                      return (
                        <li
                          key={alias}
                          lang={tamil ? 'ta' : undefined}
                          className={`badge h-auto rounded-[0.3rem] border border-rule bg-paper px-[0.55rem] py-[0.3rem] text-[0.85rem] font-normal text-ink transition-[transform,border-color,background-color] duration-200 hover:border-brand-500 hover:bg-white motion-safe:hover:-translate-y-0.5 ${tamil ? 'font-tamil' : ''}`}
                        >
                          {alias}
                        </li>
                      )
                    })}
                  </ul>
                </>
              )}
            </section>
          )}
        </aside>
      </article>
    </>
  )
}
