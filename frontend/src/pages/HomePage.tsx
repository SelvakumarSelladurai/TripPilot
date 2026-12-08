import { SystemStatus } from '@/features/health/SystemStatus'

const upcoming = [
  { title: 'Discover destinations', text: 'Temples, hill stations, beaches and heritage towns across Tamil Nadu.' },
  { title: 'Ask the AI companion', text: 'Plan routes, timings and local tips in a conversation.' },
  { title: 'Travel with context', text: 'Answers grounded in curated destination knowledge.' },
]

export function HomePage() {
  return (
    <div className="bg-linear-to-b from-brand-50 via-white to-white">
      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.4fr_1fr] lg:items-center lg:py-24">
        <div>
          <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">
            AI Travel Companion
          </p>
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Explore Tamil Nadu with <span className="text-brand-700">TripPilot</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-slate-600">
            From the shores of Kanyakumari to the hills of Ooty — discover places worth the journey
            and plan your trip with an AI guide that knows the way.
          </p>
          <p className="mt-6 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">
            Coming soon
          </p>
        </div>
        <div className="flex justify-center lg:justify-end">
          <SystemStatus />
        </div>
      </section>

      <section aria-label="What's coming" className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <ul className="grid gap-4 sm:grid-cols-3">
          {upcoming.map((item) => (
            <li key={item.title} className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-semibold text-slate-900">{item.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{item.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
