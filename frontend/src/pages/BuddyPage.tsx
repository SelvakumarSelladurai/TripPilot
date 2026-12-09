import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'

import { BuddyChat } from '@/features/buddy/BuddyChat'
import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'
import { usePageTitle } from '@/hooks/usePageTitle'
import { pageContainer, sectionSpace, textLink } from '@/utils/ui'

export function BuddyPage() {
  usePageTitle('AI Travel Buddy')

  return (
    <div className={`${pageContainer} ${sectionSpace} grid grid-cols-1 items-start gap-[clamp(1.5rem,5vw,4rem)] min-[741px]:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]`}>
      <div>
        <h1>AI Travel Buddy</h1>
        <p className="my-4 text-[1.1rem] text-muted">
          Ask about what to see, what to eat, or when to go. Answers come from TripPilot’s Tamil Nadu destination guides.
        </p>
        <Link className={textLink} to="/destinations">
          Browse the travel guides <ArrowRight size={18} aria-hidden="true" />
        </Link>
        <div className="mt-5 hidden aspect-[1.24] overflow-hidden rounded-panel bg-brand-100 min-[741px]:block">
          <DestinationPhoto slug="kanyakumari" variant="detail" />
        </div>
      </div>
      <BuddyChat />
    </div>
  )
}
