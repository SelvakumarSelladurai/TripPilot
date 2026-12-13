import { ArrowRight, ChevronDown, MapPin, Sparkles } from 'lucide-react'
import { Link } from 'react-router'

import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'
import { withDestinationState } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import { usePageTitle } from '@/hooks/usePageTitle'
import { btnForest, pageContainer, sectionSpace, textLink } from '@/utils/ui'

const weekend = [
  {
    title: 'Friday evening in Madurai',
    text: 'Start with a question for Travel Buddy. “What should we eat in Madurai?” Follow the guide links, save the places that sound good and invite a friend to help plan the weekend.',
  },
  {
    title: 'Saturday on the way to Kodaikanal',
    text: 'Add Kodaikanal to the next day and choose how you’ll travel. Compare the route estimate with your planned arrival. If a long lunch makes the afternoon too tight, move a stop to Sunday.',
  },
  {
    title: 'Sunday by the lake',
    text: 'Open your saved itinerary if the signal drops. Once you’re back online, add the cab fare and lunch bill. Split the ride equally, enter what each person spent on food and see who owes whom.',
  },
]

const questions = [
  {
    title: 'Can I explore without an account?',
    answer: 'Yes. Browse destination guides and ask Travel Buddy questions as a guest. Sign in to save places, return to conversations, build itineraries and plan with friends.',
  },
  {
    title: 'Where do Travel Buddy’s answers come from?',
    answer: 'Travel Buddy draws on the TripPilot destination guides. When AI assistance is enabled, Gemini can help turn guide material into a reply or a draft itinerary. Follow the linked guides for context and confirm opening hours, fares and local conditions before you leave.',
  },
  {
    title: 'How does TripPilot estimate travel time?',
    answer: 'When a route is available, TripPilot uses the journey between stops to estimate travel time. A straight-line distance is labeled separately. You can enter a duration yourself, for example from a train timetable. The daily schedule flags late arrivals and shows gaps where timing is unknown.',
  },
  {
    title: 'Who can see my plans and expenses?',
    answer: 'Trips start private. Invite a viewer to read the plan or an editor to make changes. Both can see the expense ledger. A public link is read-only. Notes, checklists and a budget summary with traveler names stay off the link unless the owner includes them. Individual expense descriptions and payment history stay private to trip members.',
  },
  {
    title: 'What works without a connection?',
    answer: 'Before you leave, open Trip settings and choose Save for offline. You can read the saved itinerary on that device, including dates, stops and saved schedule details. Refresh it after changes. Editing, live maps, expenses and Travel Buddy need a connection.',
  },
  {
    title: 'Can I book tickets or send money?',
    answer: 'TripPilot helps you plan and keep track of costs. Book directly with your chosen provider. When someone pays you back, record the repayment in TripPilot to update the group balances. The app does not transfer money.',
  },
]

const eyebrow = 'mb-3 text-xs font-bold uppercase tracking-[0.16em] text-brand-700'

export function AboutPage() {
  usePageTitle('About TripPilot')
  const { state } = useDestinationRegion()

  return (
    <>
      <section className={`${pageContainer} ${sectionSpace} grid items-center gap-8 lg:grid-cols-2 lg:gap-16`} aria-labelledby="about-title">
        <div className="motion-safe:animate-fade-up">
          <p className={eyebrow}>A travel companion for India</p>
          <h1 id="about-title" className="text-[clamp(2.65rem,6vw,5.7rem)]">About TripPilot</h1>
          <p className="mt-5 max-w-lg text-xl leading-relaxed text-ink sm:text-2xl">
            Which places fit into a weekend? How much time should you leave between stops? Who paid for the ride?
          </p>
          <p className="mt-4 max-w-xl leading-7 text-muted">
            TripPilot brings those decisions into one shared itinerary. Explore India through local food, festivals and heritage, then turn the places you like into a plan that fits your time and budget.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link className={btnForest} to={withDestinationState('/destinations', state)}>
              Explore destinations <ArrowRight size={17} aria-hidden />
            </Link>
            <Link className={textLink} to={withDestinationState('/buddy', state)}>
              <Sparkles size={17} aria-hidden /> Ask Travel Buddy
            </Link>
          </div>
        </div>
        <figure className="relative aspect-[1.38] overflow-hidden rounded-panel bg-brand-100 motion-safe:animate-scale-in">
          <DestinationPhoto slug="kodaikanal" variant="detail" />
          <figcaption className="absolute bottom-4 left-4">
            <Link to="/destinations/kodaikanal" className="inline-flex items-center gap-2 rounded-full bg-brand-900/90 px-4 py-2 text-sm text-paper hover:underline">
              <MapPin size={15} aria-hidden /> Kodaikanal, Tamil Nadu
            </Link>
          </figcaption>
        </figure>
      </section>

      <section className="bg-brand-900 text-paper" aria-labelledby="weekend-title">
        <div className={`${pageContainer} ${sectionSpace} grid gap-10 md:grid-cols-[2fr_3fr] lg:gap-24`}>
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-saffron-400">A sample itinerary</p>
            <h2 id="weekend-title" className="max-w-sm text-paper">A weekend from Madurai to the hills</h2>
            <p className="mt-5 max-w-sm leading-7 text-paper/85">
              One friend wants to try local food. Another wants a quiet morning by the water. Here’s how a group could plan for both.
            </p>
            <Link className="mt-6 inline-flex items-center gap-2 font-bold text-saffron-100 hover:underline" to="/destinations/madurai">
              Open the Madurai guide <ArrowRight size={17} aria-hidden />
            </Link>
          </div>
          <ol>
            {weekend.map(({ title, text }, index) => (
              <li className="relative ps-12 pb-8 last:pb-0 before:absolute before:inset-y-0 before:start-4 before:border-s before:border-dashed before:border-saffron-100/50 last:before:hidden" key={title}>
                <span className="absolute start-0 top-0 grid size-8 place-items-center rounded-full bg-saffron-100 text-sm font-bold text-brand-900" aria-hidden>{index + 1}</span>
                <h3 className="text-2xl text-paper">{title}</h3>
                <p className="mt-2 max-w-prose leading-7 text-paper/85">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={`${pageContainer} ${sectionSpace} grid items-start gap-8 md:grid-cols-[2fr_3fr] lg:gap-24`} aria-labelledby="guide-title">
        <div>
          <p className={eyebrow}>Finding your way</p>
          <h2 id="guide-title">How TripPilot works</h2>
          <p className="mt-4 max-w-sm leading-7 text-muted">
            Know a place by another name? Search for Kovai or Trichy in Tamil Nadu. Guides include English and Tamil place names where available.
          </p>
          <Link className={`${textLink} mt-4`} to={withDestinationState('/states', state)}>
            Browse states and union territories <ArrowRight size={17} aria-hidden />
          </Link>
        </div>
        <div className="divide-y divide-rule border-y border-rule">
          {questions.map(({ title, answer }) => (
            <details key={title} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-bold text-brand-900 [&::-webkit-details-marker]:hidden">
                {title}
                <ChevronDown aria-hidden size={20} className="shrink-0 motion-safe:transition-transform group-open:rotate-180" />
              </summary>
              <p className="max-w-prose pb-6 leading-7 text-muted">{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  )
}
