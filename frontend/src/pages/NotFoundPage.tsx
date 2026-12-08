import { ArrowRight, Compass } from 'lucide-react'
import { Link } from 'react-router'

import { usePageTitle } from '@/hooks/usePageTitle'

export function NotFoundPage({ destination = false }: { destination?: boolean }) {
  usePageTitle(destination ? 'Destination not found' : 'Page not found')

  return (
    <section className="container section-space">
      <div className="feedback feedback--page">
        <Compass size={40} aria-hidden="true" />
        <p className="place-label">404</p>
        <h1>{destination ? 'Destination not found' : 'You’ve taken a wrong turn'}</h1>
        <p>{destination ? 'Explore the catalog to find a destination.' : 'We couldn’t find this page. Pick another place to start.'}</p>
        <Link className="button button--forest" to={destination ? '/destinations' : '/'}>
          {destination ? 'All destinations' : 'Back to home'} <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}
