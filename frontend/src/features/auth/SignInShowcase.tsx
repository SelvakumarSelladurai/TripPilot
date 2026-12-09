import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'

import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'

const slides = [
  { slug: 'mahabalipuram', title: 'Shore Temple', place: 'Mahabalipuram' },
  { slug: 'ooty', title: 'Ooty Lake', place: 'the Nilgiris' },
  { slug: 'valparai', title: 'Tea estates', place: 'Valparai' },
  { slug: 'kanyakumari', title: 'Vivekananda Rock Memorial', place: 'Kanyakumari' },
]

const positionClasses = [
  'left-[48%] top-[47%] -rotate-3 scale-105 z-4 bg-paper',
  'left-[68%] top-[53%] rotate-9 scale-[0.92] z-3 bg-brand-100',
  'left-[79%] top-[47%] rotate-15 scale-[0.79] z-1 bg-saffron-100',
  'left-[23%] top-[55%] -rotate-12 scale-[0.91] z-2 bg-brand-100',
] as const

const rotationMs = 6000
const motionQuery = '(prefers-reduced-motion: reduce)'

function subscribeToMotion(callback: () => void) {
  const media = window.matchMedia(motionQuery)
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}

function prefersReducedMotion() {
  return window.matchMedia(motionQuery).matches
}

export function SignInShowcase() {
  const reducedMotion = useSyncExternalStore(subscribeToMotion, prefersReducedMotion)
  const [autoplay, setAutoplay] = useState<boolean | null>(null)
  const [active, setActive] = useState(0)
  const playing = autoplay ?? !reducedMotion

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => setActive((current) => (current + 1) % slides.length), rotationMs)
    return () => window.clearInterval(timer)
  }, [playing])

  function select(index: number) {
    setAutoplay(false)
    setActive((index + slides.length) % slides.length)
  }

  return (
    <section aria-label="Tamil Nadu photo carousel">
      <div className="relative isolate aspect-16/11 max-[760px]:aspect-16/12" aria-live={playing ? 'off' : 'polite'}>
        {slides.map(({ slug, title, place }, index) => {
          const position = (index - active + slides.length) % slides.length
          return (
            <figure
              className={`auth-carousel-slide absolute m-0 grid h-[78%] w-[39%] -translate-x-1/2 -translate-y-1/2 grid-rows-[minmax(0,1fr)_auto] overflow-hidden rounded-[clamp(0.55rem,1.5vw,1rem)] border border-paper/48 p-[clamp(0.32rem,1vw,0.7rem)] text-brand-900 shadow-[0_1rem_2.2rem_rgb(5_16_9/35%)] transition-[left,top,transform,background-color] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:duration-0 ${positionClasses[position]}`}
              key={slug}
              aria-label={`${title}, ${place}`}
              aria-hidden={index !== active}
            >
              <div className="min-h-0 overflow-hidden rounded-lg">
                <DestinationPhoto slug={slug} variant="detail" />
              </div>
              <figcaption className="grid gap-[0.1rem] px-[0.15rem] pt-[clamp(0.35rem,1vw,0.65rem)] pb-[0.1rem] leading-[1.15]">
                <strong className="font-display text-[clamp(0.78rem,1.7vw,1.3rem)] font-semibold">{title}</strong>
                <span className="text-[clamp(0.66rem,1.15vw,0.88rem)] text-brand-700">{place}</span>
              </figcaption>
            </figure>
          )
        })}
      </div>
      <div className="mt-[0.45rem] flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex items-center" role="group" aria-label="Choose a photo">
          {slides.map(({ slug, title, place }, index) => (
            <button
              className="group grid h-10 w-9 place-items-center rounded-[0.4rem] text-paper hover:bg-paper/14 focus-visible:outline-saffron-400 focus-visible:outline-offset-2"
              type="button"
              key={slug}
              aria-label={`${title}, ${place}`}
              aria-current={index === active ? 'true' : undefined}
              onClick={() => select(index)}
            >
              <span
                className="block h-[0.45rem] w-[0.45rem] rounded-2xl bg-brand-100 transition-[width,background-color] duration-200 ease-out motion-reduce:transition-none group-aria-[current=true]:w-[1.15rem] group-aria-[current=true]:bg-saffron-400"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
        <div className="flex items-center" role="group" aria-label="Photo playback">
          <button
            className="grid h-10 w-9 place-items-center rounded-[0.4rem] text-paper hover:bg-paper/14 focus-visible:outline-saffron-400 focus-visible:outline-offset-2"
            type="button"
            aria-label="Previous photo"
            onClick={() => select(active - 1)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            className="grid h-10 w-9 place-items-center rounded-[0.4rem] text-paper hover:bg-paper/14 focus-visible:outline-saffron-400 focus-visible:outline-offset-2"
            type="button"
            aria-label={playing ? 'Pause photo rotation' : 'Play photo rotation'}
            onClick={() => setAutoplay(!playing)}
          >
            {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          </button>
          <button
            className="grid h-10 w-9 place-items-center rounded-[0.4rem] text-paper hover:bg-paper/14 focus-visible:outline-saffron-400 focus-visible:outline-offset-2"
            type="button"
            aria-label="Next photo"
            onClick={() => select(active + 1)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  )
}
