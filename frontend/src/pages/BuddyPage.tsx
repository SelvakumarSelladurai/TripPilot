import { ArrowUpRight, BookOpen, MapPin } from 'lucide-react'
import { Link } from 'react-router'

import { BuddyChat } from '@/features/buddy/BuddyChat'
import { useBuddyConversation } from '@/features/buddy/conversation'
import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'
import { withDestinationState } from '@/features/destinations/search'
import { usePageTitle } from '@/hooks/usePageTitle'
import { pageContainer, textLink } from '@/utils/ui'

export function BuddyPage() {
  usePageTitle('AI Travel Buddy')
  const { state } = useBuddyConversation()

  return (
    <div className={`${pageContainer} grid grid-cols-1 items-start gap-5 pt-5 pb-8 sm:pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.1fr)] lg:gap-7 lg:py-9`}>
      <div className="min-w-0 motion-safe:animate-fade-up lg:pt-4">
        <h1 className="max-w-[10ch] text-[clamp(2.25rem,5.8vw,4.6rem)] leading-[0.99] text-brand-900">AI Travel Buddy</h1>
        <p className="mt-2 max-w-[29rem] text-sm leading-relaxed text-muted sm:text-base lg:mt-4">
          Explore India with TripPilot’s destination guides. Ask what to see, what to eat, or when to go.
        </p>

        <figure className="relative mt-6 hidden aspect-[1.2] overflow-hidden rounded-panel bg-brand-100 lg:block">
          <DestinationPhoto slug="kanyakumari" variant="detail" imgClassName="transition-transform duration-700 ease-out hover:scale-[1.03]" />
          <figcaption className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-linear-to-t from-brand-900/95 to-transparent px-4 pt-6 pb-3 text-sm font-semibold text-paper">
            <MapPin size={15} aria-hidden="true" /> Kanyakumari, Tamil Nadu
          </figcaption>
        </figure>

        <Link className={`group ${textLink} mt-2 text-sm lg:mt-4`} to={withDestinationState('/destinations', state)}>
          <BookOpen size={17} aria-hidden="true" /> Browse the travel guides <ArrowUpRight className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" size={15} aria-hidden="true" />
        </Link>
      </div>
      <div className="h-[max(32rem,calc(100dvh-15rem))] max-h-[52rem] min-w-0 overflow-hidden rounded-[1.25rem] border border-rule shadow-[0_0.65rem_2rem_rgb(25_47_36/8%)] motion-safe:animate-scale-in lg:h-[max(37rem,calc(100dvh-9.25rem))]">
        <BuddyChat />
      </div>
    </div>
  )
}
