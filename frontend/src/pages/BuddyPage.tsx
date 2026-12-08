import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'

import { BuddyChat } from '@/features/buddy/BuddyChat'
import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'
import { usePageTitle } from '@/hooks/usePageTitle'

import '@/features/buddy/buddy.css'

export function BuddyPage() {
  usePageTitle('AI Travel Buddy')

  return (
    <div className="container section-space buddy-layout">
      <div className="buddy-intro">
        <h1>AI Travel Buddy</h1>
        <p>Ask about what to see, what to eat, or when to go. Answers come from TripPilot’s Tamil Nadu destination guides.</p>
        <Link className="text-link" to="/destinations">Browse the travel guides <ArrowRight size={18} aria-hidden="true" /></Link>
        <div className="editorial-page__photo"><DestinationPhoto slug="kanyakumari" variant="detail" /></div>
      </div>
      <BuddyChat />
    </div>
  )
}
