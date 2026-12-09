import { ArrowLeft, Printer } from 'lucide-react'
import { Link } from 'react-router'

import { BrandLogo } from '@/components/BrandLogo'
import type { TripItinerary } from '@/types/trips'

import './itinerary.css'

export function ItineraryView({ trip, backTo }: { trip: TripItinerary; backTo?: string }) {
  return (
    <main className="container itinerary-page">
      <header className="itinerary-masthead">
        <BrandLogo />
        <div className="itinerary-controls">
          {backTo ? (
            <Link className="text-link" to={backTo}><ArrowLeft size={17} aria-hidden="true" /> Back to trip</Link>
          ) : (
            <Link className="text-link" to="/destinations">Browse destination guides</Link>
          )}
          <button className="button button--nav" type="button" onClick={() => window.print()}>
            <Printer size={17} aria-hidden="true" /> Print itinerary
          </button>
        </div>
      </header>
      <div className="itinerary-heading">
        <h1>{trip.title}</h1>
        <p>{trip.day_count} {trip.day_count === 1 ? 'day' : 'days'} · {trip.stop_count} {trip.stop_count === 1 ? 'stop' : 'stops'}</p>
      </div>
      <div className="itinerary-days">
        {trip.days.map((stops, index) => (
          <section className="itinerary-day" aria-labelledby={`itinerary-day-${index}`} key={index}>
            <h2 id={`itinerary-day-${index}`}>Day {index + 1}</h2>
            {stops.length ? (
              <ol>
                {stops.map(({ slug, name_en }) => (
                  <li key={slug}><Link className="text-link" to={'/destinations/' + slug}>{name_en}</Link></li>
                ))}
              </ol>
            ) : <p>No stops planned for this day.</p>}
          </section>
        ))}
      </div>
    </main>
  )
}
