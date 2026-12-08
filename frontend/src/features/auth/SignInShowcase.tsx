import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'

import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'

const slides = [
  { slug: 'mahabalipuram', title: 'Shore Temple', place: 'Mahabalipuram' },
  { slug: 'ooty', title: 'Ooty Lake', place: 'the Nilgiris' },
  { slug: 'valparai', title: 'Tea estates', place: 'Valparai' },
  { slug: 'kanyakumari', title: 'Vivekananda Rock Memorial', place: 'Kanyakumari' },
]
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
    <section className="auth-carousel" aria-label="Tamil Nadu photo carousel">
      <div className="auth-carousel-viewport" aria-live={playing ? 'off' : 'polite'}>
        {slides.map(({ slug, title, place }, index) => (
          <figure className="auth-carousel-slide" key={slug} aria-label={`${title}, ${place}`}
            aria-hidden={index !== active} data-position={(index - active + slides.length) % slides.length}>
            <DestinationPhoto slug={slug} variant="detail" />
            <figcaption><strong>{title}</strong><span>{place}</span></figcaption>
          </figure>
        ))}
      </div>
      <div className="auth-carousel-controls">
        <div className="auth-carousel-picker" role="group" aria-label="Choose a photo">
          {slides.map(({ slug, title, place }, index) => (
            <button type="button" key={slug} aria-label={`${title}, ${place}`}
              aria-current={index === active ? 'true' : undefined} onClick={() => select(index)}>
              <span aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="auth-carousel-navigation" role="group" aria-label="Photo playback">
          <button type="button" aria-label="Previous photo" onClick={() => select(active - 1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button type="button" aria-label={playing ? 'Pause photo rotation' : 'Play photo rotation'}
            onClick={() => setAutoplay(!playing)}>
            {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          </button>
          <button type="button" aria-label="Next photo" onClick={() => select(active + 1)}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  )
}
