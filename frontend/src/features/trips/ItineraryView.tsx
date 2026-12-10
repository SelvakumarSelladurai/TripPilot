import { ArrowLeft, Printer } from 'lucide-react'
import { Link } from 'react-router'

import { BrandLogo } from '@/components/BrandLogo'
import type { TripItinerary } from '@/types/trips'
import { btnNav, cardHover, pageContainer, textLink } from '@/utils/ui'

export function ItineraryView({ trip, backTo }: { trip: TripItinerary; backTo?: string }) {
  return (
    <main className={`${pageContainer} max-w-[59rem] pt-[clamp(1.3rem,4vw,3.2rem)] pb-section print:w-full print:max-w-none print:bg-white print:p-0`}>
      <header className="flex flex-wrap items-center justify-between gap-x-[1.05rem] gap-y-[0.6rem] border-b border-rule pb-[1.05rem] print:pb-[0.45rem] [&_img]:print:hidden">
        <BrandLogo />
        <div className="flex flex-wrap items-center gap-x-[1.05rem] gap-y-[0.6rem] print:hidden">
          {backTo ? (
            <Link className={textLink} to={backTo}><ArrowLeft size={17} aria-hidden="true" /> Back to trip</Link>
          ) : (
            <Link className={textLink} to="/destinations">Browse destination guides</Link>
          )}
          <button className={btnNav} type="button" onClick={() => window.print()}>
            <Printer size={17} aria-hidden="true" /> Print itinerary
          </button>
        </div>
      </header>
      <div className="pt-[clamp(1.7rem,5vw,3rem)] pb-[1.55rem] motion-safe:animate-fade-up print:animate-none print:py-[0.9rem]">
        <h1 className="wrap-anywhere print:text-[2rem]">{trip.title}</h1>
        <p className="mt-2 text-muted print:text-[#202020]">
          {trip.day_count} {trip.day_count === 1 ? 'day' : 'days'} · {trip.stop_count} {trip.stop_count === 1 ? 'stop' : 'stops'}
        </p>
      </div>
      <div className="grid gap-3 print:block">
        {trip.days.map((stops, index) => (
          <section
            style={{ animationDelay: `${Math.min(index, 8) * 50}ms` }}
            className={`card block rounded-panel border border-rule bg-paper p-[clamp(0.9rem,3vw,1.35rem)] ${cardHover} motion-safe:animate-card-enter print:mb-[0.65rem] print:animate-none print:transform-none print:rounded-none print:border-0 print:border-b print:border-[#aaa] print:bg-transparent print:px-0 print:pt-[0.3rem] print:pb-2 print:shadow-none`}
            aria-labelledby={`itinerary-day-${index}`}
            key={index}
          >
            <h2 className="text-[1.55rem] print:break-after-avoid print:text-[1.2rem]" id={`itinerary-day-${index}`}>Day {index + 1}</h2>
            {stops.length ? (
              <ol className="mt-[0.35rem] list-decimal ps-7">
                {stops.map(({ slug, name_en }) => (
                  <li className="print:break-inside-avoid" key={slug}>
                    <Link className={`${textLink} wrap-anywhere print:text-[#202020]`} to={'/destinations/' + slug}>{name_en}</Link>
                  </li>
                ))}
              </ol>
            ) : <p className="mt-2 text-muted print:text-[#202020]">No stops planned for this day.</p>}
          </section>
        ))}
      </div>
    </main>
  )
}
