import { MapPin } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'

import { ItineraryView } from '@/features/trips/ItineraryView'
import { usePageTitle } from '@/hooks/usePageTitle'
import { ApiError } from '@/services/apiClient'
import { resolveTripShare } from '@/services/tripService'
import type { SharedItinerary } from '@/types/trips'
import { btnForest, feedbackBox, pageContainer, sectionSpace } from '@/utils/ui'

type SharedTripResult =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'error' }
  | { status: 'ready'; trip: SharedItinerary }

export function SharedTripPage() {
  const { hash } = useLocation()
  const token = hash.slice(1)
  return <SharedTrip key={token} token={token} />
}

function SharedTrip({ token }: { token: string }) {
  const valid = /^[A-Za-z0-9_-]{43}$/.test(token)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<SharedTripResult>({ status: valid ? 'loading' : 'unavailable' })
  const retry = useCallback(() => {
    setResult({ status: 'loading' })
    setAttempt((current) => current + 1)
  }, [])
  usePageTitle(result.status === 'ready' ? result.trip.title : 'Shared trip')

  useEffect(() => {
    if (!valid) return
    const controller = new AbortController()
    void resolveTripShare(token, controller.signal).then(
      (trip) => { if (!controller.signal.aborted) setResult({ status: 'ready', trip }) },
      (failure: unknown) => {
        if (controller.signal.aborted) return
        const unavailable = failure instanceof ApiError && (failure.status === 404 || failure.status === 422)
        setResult({ status: unavailable ? 'unavailable' : 'error' })
      },
    )
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) retry() }
    window.addEventListener('pageshow', onPageShow)
    return () => {
      controller.abort()
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [attempt, retry, token, valid])

  if (result.status === 'ready') return <ItineraryView trip={result.trip} budget={result.trip.budget} />
  if (result.status === 'loading') return <p className={`${pageContainer} ${sectionSpace}`} role="status">Loading shared trip…</p>

  return (
    <main className={`${pageContainer} ${sectionSpace}`}>
      <div className={feedbackBox} role="alert">
        <MapPin aria-hidden="true" />
        {result.status === 'unavailable' ? (
          <>
            <h1>Shared trip unavailable</h1>
            <p>The link may have been turned off or the trip deleted.</p>
            <Link className={btnForest} to="/destinations">Browse destinations</Link>
          </>
        ) : (
          <>
            <h1>Couldn’t load the shared trip</h1>
            <button className={btnForest} type="button" onClick={retry}>Try again</button>
          </>
        )}
      </div>
    </main>
  )
}
