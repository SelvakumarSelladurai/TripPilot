import { ArrowRight, Sparkles } from 'lucide-react'
import { Link } from 'react-router'

import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'
import { usePageTitle } from '@/hooks/usePageTitle'

export function BuddyPage() {
  usePageTitle('AI Travel Buddy')

  return (
    <div className="container section-space">
      <section className="editorial-page">
        <div>
          <p className="place-label"><Sparkles size={17} aria-hidden="true" /> Coming soon</p>
          <h1>AI Travel Buddy</h1>
          <p className="editorial-lead">A companion for planning your Tamil Nadu trip.</p>
          <p>While the travel buddy is in development, explore the destination guides to find places to visit, food to try, and the best season to go.</p>
          <Link className="button button--forest" to="/destinations">Browse the travel guides <ArrowRight size={18} aria-hidden="true" /></Link>
        </div>
        <div className="editorial-page__photo"><DestinationPhoto slug="kanyakumari" variant="detail" /></div>
      </section>
    </div>
  )
}
