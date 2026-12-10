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
import {
  btnForest,
  catalogHeader,
  catalogResults,
  pageContainer,
  textLink,
  tripInput,
  tripNotice,
  tripPanel,
  tripSelect,
} from '@/utils/ui'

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
  const hasPreview = response?.status === 'draft' && Boolean(account)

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
      <header className={catalogHeader}>
        <div className={`${pageContainer} motion-safe:animate-fade-up`}>
          <Link className={`group ${textLink}`} to={withDestinationState('/trips', state)}>
            <ArrowLeft className="transition-transform duration-200 group-hover:-translate-x-0.5" size={17} aria-hidden="true" /> All trips
          </Link>
          <h1>Draft a trip</h1>
          <p className="mt-2 text-muted">Tell Travel Buddy where you want to go, then review the stops before saving.</p>
        </div>
      </header>
      <div
        className={`${pageContainer} ${catalogResults} grid grid-cols-1 items-start gap-[clamp(1.1rem,4vw,3rem)] ${
          hasPreview
            ? 'min-[721px]:grid-cols-[minmax(16rem,0.75fr)_minmax(0,1fr)]'
            : 'min-[721px]:grid-cols-[minmax(0,41rem)] min-[721px]:justify-center'
        }`}
      >
        <section className={`${tripPanel} block`} aria-labelledby="trip-preferences">
          <h2 className="flex items-center gap-[0.45rem] text-[1.5rem]" id="trip-preferences">Trip preferences</h2>
          <form className="mt-[0.9rem] grid grid-cols-1 justify-items-start gap-[0.7rem]" onSubmit={(event) => void generate(event)}>
            <label className="grid w-full grid-cols-1 gap-[0.35rem] font-semibold">
              What would you like to plan?
              <textarea
                className="textarea textarea-bordered w-full resize-y rounded-lg border-rule bg-paper px-[0.7rem] py-[0.6rem] text-base font-medium text-brand-900 transition-[border-color,box-shadow] duration-200 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 focus:outline-none"
                value={prompt}
                onChange={(event) => setPrompt(event.currentTarget.value)}
                maxLength={500}
                rows={4}
                placeholder="Plan a 3-day Kerala trip using my saved places"
              />
            </label>
            <label className="grid w-full grid-cols-1 gap-[0.35rem] font-semibold">
              State or union territory
              <select
                className={`${tripSelect} w-full min-w-0`}
                value={validRegion}
                onChange={(event) => setSelectedRegion(event.currentTarget.value)}
              >
                <option value="">Use the region in my request</option>
                {regions?.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
              </select>
            </label>
            <label className="grid w-full grid-cols-1 gap-[0.35rem] font-semibold">
              Days
              <input className={`${tripInput} w-24`} name="day_count" type="number" min={1} max={7} placeholder="1 to 7" />
            </label>
            <label className="flex min-h-11 w-full cursor-pointer items-center gap-[0.55rem] font-semibold">
              <input
                className="checkbox checkbox-sm checkbox-primary rounded border-rule"
                type="checkbox"
                checked={savedOnly ?? inferredSaved}
                onChange={(event) => setSavedOnly(event.currentTarget.checked)}
              />
              Use only my saved places
            </label>
            {account ? (
              <button className={btnForest} type="submit" disabled={pending}>
                <Sparkles size={17} aria-hidden="true" /> {pending ? 'Drafting itinerary…' : 'Generate draft'}
              </button>
            ) : (
              <Link className={btnForest} to={signInFor(tripDraftPath)} state={{ prompt }}>
                Sign in to generate a draft
              </Link>
            )}
            {pending && <span className="sr-only" role="status">Drafting your itinerary</span>}
            {error && (
              <p role="alert">
                {error === 401 ? <Link className={textLink} to={signInFor(tripDraftPath)} state={{ prompt }}>Sign in again to draft a trip</Link>
                  : 'Couldn’t generate the draft. Try again, or create a trip manually.'}
              </p>
            )}
          </form>
        </section>
        {hasPreview && account
          ? <TripDraftPreview key={requestId} draft={response} username={account.username} headingRef={heading} />
          : response?.status === 'needs_input' && <p className={tripNotice} role="status">{response.message}</p>}
      </div>
    </>
  )
}
