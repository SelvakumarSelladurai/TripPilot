import { ArrowRight, Compass } from 'lucide-react'
import { Link } from 'react-router'

import { usePageTitle } from '@/hooks/usePageTitle'
import { btnForest, feedbackBox, pageContainer, placeLabel, sectionSpace } from '@/utils/ui'

export function NotFoundPage({ destination = false }: { destination?: boolean }) {
  usePageTitle(destination ? 'Destination not found' : 'Page not found')

  return (
    <section className={`${pageContainer} ${sectionSpace}`}>
      <div className={`${feedbackBox} min-h-[26rem]`}>
        <Compass className="motion-safe:animate-float-soft" size={40} aria-hidden="true" />
        <p className={placeLabel}>404</p>
        <h1>{destination ? 'Destination not found' : 'You’ve taken a wrong turn'}</h1>
        <p>{destination ? 'Explore the catalog to find a destination.' : 'We couldn’t find this page. Pick another place to start.'}</p>
        <Link className={`group ${btnForest} mt-[0.35rem]`} to={destination ? '/destinations' : '/'}>
          {destination ? 'All destinations' : 'Back to home'} <ArrowRight className="transition-transform duration-200 group-hover:translate-x-0.5" size={18} aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}
