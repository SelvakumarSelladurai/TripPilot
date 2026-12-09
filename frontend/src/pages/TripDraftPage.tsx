import { ArrowLeft, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { Link, useLoaderData, useLocation } from 'react-router'

import { draftPromptFrom, signInFor, tripDraftPath } from '@/features/auth/signInNavigation'
import { withDestinationState } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import { TripDraftPreview } from '@/features/trips/TripDraftPreview'
import { usePageTitle } from '@/hooks/usePageTitle'
import { ApiError } from '@/services/apiClient'
import { draftTrip } from '@/services/tripService'
import type { Account } from '@/types/auth'
import type { TripDraftResponse } from '@/types/trips'

import '@/features/trips/trips.css'
import '@/features/trips/tripDraft.css'

export function TripDraftPage() {
  const { state, key } = useLocation()
  const initialPrompt = draftPromptFrom(state)
  return <TripDraftWorkspace key={key} initialPrompt={initialPrompt} />
}

function TripDraftWorkspace({ initialPrompt }: { initialPrompt: string }) {
  const account = useLoaderData<Account | null>()
  const { search } = useLocation()
  const { state, regions } = useDestinationRegion()
  const [prompt, setPrompt] = useState(initialPrompt)
  const [savedOnly, setSavedOnly] = useState<boolean>()
  const [selectedRegion, setSelectedRegion] = useState(initialPrompt ? '' : new URLSearchParams(search).get('state') ?? '')
  const [response, setResponse] = useState<TripDraftResponse>()
  const [requestId, setRequestId] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<number | 'network'>()
  const heading = useRef<HTMLHeadingElement>(null)
  const active = useRef<AbortController | null>(null)
  usePageTitle('Draft a trip')

  const inferredSaved = /\b(?:saved|bookmarked)\s+(?:places|destinations)\b|\bmy\s+bookmarks\b/i.test(prompt)
  const validRegion = regions?.some(({ slug }) => slug === selectedRegion) ? selectedRegion : ''

  useEffect(() => () => active.current?.abort(), [])
  useEffect(() => {
    if (response?.status === 'draft') heading.current?.focus()
  }, [response])

  async function generate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!account || active.current) return
    const dayCount = new FormData(event.currentTarget).get('day_count')
    const controller = new AbortController()
    active.current = controller
    setError(undefined)
    setPending(true)

    try {
      const result = await draftTrip({
        prompt: prompt.trim(),
        state: validRegion || undefined,
        day_count: dayCount ? Number(dayCount) : undefined,
        saved_only: savedOnly,
      }, controller.signal)
      setRequestId((current) => current + 1)
      setResponse(result)
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof ApiError ? failure.status : 'network')
    } finally {
      active.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return (
    <>
      <header className="catalog-header">
        <div className="container">
          <Link className="text-link" to={withDestinationState('/trips', state)}><ArrowLeft size={17} aria-hidden="true" /> All trips</Link>
          <h1>Draft a trip</h1>
          <p>Tell Travel Buddy where you want to go, then review the stops before saving.</p>
        </div>
      </header>
      <div className="container catalog-results trip-draft-layout">
        <section className="trip-panel" aria-labelledby="trip-preferences">
          <h2 id="trip-preferences">Trip preferences</h2>
          <form className="trip-form" onSubmit={(event) => void generate(event)}>
            <label>
              What would you like to plan?
              <textarea value={prompt} onChange={(event) => setPrompt(event.currentTarget.value)}
                maxLength={500} rows={4} placeholder="Plan a 3-day Kerala trip using my saved places" />
            </label>
            <label>
              State or union territory
              <select value={validRegion} onChange={(event) => setSelectedRegion(event.currentTarget.value)}>
                <option value="">Use the region in my request</option>
                {regions?.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
              </select>
            </label>
            <label>
              Days
              <input name="day_count" type="number" min={1} max={7} placeholder="1 to 7" />
            </label>
            <label className="trip-draft-checkbox">
              <input type="checkbox" checked={savedOnly ?? inferredSaved}
                onChange={(event) => setSavedOnly(event.currentTarget.checked)} />
              Use only my saved places
            </label>
            {account ? (
              <button className="button button--forest" type="submit" disabled={pending}>
                <Sparkles size={17} aria-hidden="true" /> {pending ? 'Drafting itinerary…' : 'Generate draft'}
              </button>
            ) : (
              <Link className="button button--forest" to={signInFor(tripDraftPath)} state={{ prompt }}>
                Sign in to generate a draft
              </Link>
            )}
            {pending && <span className="sr-only" role="status">Drafting your itinerary</span>}
            {error && (
              <p role="alert">
                {error === 401 ? <Link className="text-link" to={signInFor(tripDraftPath)} state={{ prompt }}>Sign in again to draft a trip</Link>
                  : 'Couldn’t generate the draft. Try again, or create a trip manually.'}
              </p>
            )}
          </form>
        </section>
        {response?.status === 'draft' && account
          ? <TripDraftPreview key={requestId} draft={response} username={account.username} headingRef={heading} />
          : response?.status === 'needs_input' && <p className="trip-notice" role="status">{response.message}</p>}
      </div>
    </>
  )
}
