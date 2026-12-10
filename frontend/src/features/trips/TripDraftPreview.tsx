import { ArrowDown, ArrowUp, ExternalLink, Save, Trash2 } from 'lucide-react'
import { useState, type Ref, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router'

import { signInFor, tripDraftPath } from '@/features/auth/signInNavigation'
import { withDestinationState } from '@/features/destinations/search'
import type { TripDraft, TripStop } from '@/types/trips'
import { btnForest, btnNav, textLink, tripInput, tripNotice, tripPanel, tripSelect } from '@/utils/ui'

import { useCreateTripMutation } from './tripsApi'

export function TripDraftPreview({ draft, username, headingRef }: {
  draft: TripDraft
  username: string
  headingRef: Ref<HTMLHeadingElement>
}) {
  const [days, setDays] = useState(draft.days)
  const [create, creation] = useCreateTripMutation()
  const navigate = useNavigate()
  const selected = new Set(days.flatMap((stops) => stops.map(({ slug }) => slug)))
  const available = draft.options.filter(({ slug }) => !selected.has(slug))
  const status = creation.error && 'status' in creation.error ? creation.error.status : undefined

  function updateDay(index: number, update: (stops: TripStop[]) => TripStop[]) {
    setDays((current) => current.map((day, dayIndex) => index === dayIndex ? update(day) : day))
  }

  function move(day: number, index: number, direction: -1 | 1) {
    updateDay(day, (stops) => {
      const ordered = [...stops]
      const stop = ordered[index]
      const neighbor = ordered[index + direction]
      if (!stop || !neighbor) return stops
      ordered[index] = neighbor
      ordered[index + direction] = stop
      return ordered
    })
  }

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creation.isLoading || !selected.size) return
    const name = event.currentTarget.elements.namedItem('title') as HTMLInputElement
    const title = name.value.trim()
    if (!title) {
      name.setCustomValidity('Enter a trip name.')
      name.reportValidity()
      return
    }
    const result = await create({
      username,
      plan: { title, day_count: days.length, days: days.map((day) => day.map(({ slug }) => slug)) },
    })
    if (result.data) await navigate(withDestinationState('/trips/' + result.data.id, draft.state))
  }

  return (
    <section className="motion-safe:animate-fade-up" aria-labelledby="draft-preview-title">
      <h2 id="draft-preview-title" tabIndex={-1} ref={headingRef}>Review your draft</h2>
      <p className="mt-[0.4rem] text-muted" role="status">
        {draft.source === 'gemini' ? 'Arranged by Gemini from TripPilot guides.' : 'Catalog draft from TripPilot guides.'}
        {draft.saved_only && ' Uses your saved destinations only.'}
      </p>
      <form className="mt-[0.9rem] grid grid-cols-1 justify-items-start gap-[0.7rem]" onSubmit={(event) => void save(event)}>
        <label className="grid w-full grid-cols-1 gap-[0.35rem] font-semibold">
          Trip name
          <input
            className={`${tripInput} w-full`}
            name="title"
            required
            maxLength={80}
            defaultValue={draft.title}
            onInput={(event) => event.currentTarget.setCustomValidity('')}
            disabled={creation.isLoading}
          />
        </label>
        {days.map((stops, day) => (
          <section key={day} className={`${tripPanel} grid w-full gap-[0.65rem]`} aria-labelledby={`draft-day-${day}`}>
            <h3 className="text-[1.45rem]" id={`draft-day-${day}`}>Day {day + 1}</h3>
            {stops.length ? (
              <ol className="grid gap-[0.35rem]">
                {stops.map(({ slug, name_en }, index) => (
                  <li className="flex flex-wrap items-center justify-between gap-[0.45rem] border-b border-rule pb-[0.35rem]" key={slug}>
                    <Link className={`${textLink} wrap-anywhere`} to={`/destinations/${slug}`} target="_blank" rel="noopener noreferrer">
                      {name_en} <ExternalLink size={14} aria-hidden="true" />
                    </Link>
                    <div className="flex flex-wrap gap-[0.45rem]">
                      <button
                        className={`${btnNav} w-11 justify-center px-0`}
                        type="button"
                        aria-label={`Move ${name_en} up`}
                        disabled={creation.isLoading || index === 0}
                        onClick={() => move(day, index, -1)}
                      >
                        <ArrowUp size={16} aria-hidden="true" />
                      </button>
                      <button
                        className={`${btnNav} w-11 justify-center px-0`}
                        type="button"
                        aria-label={`Move ${name_en} down`}
                        disabled={creation.isLoading || index === stops.length - 1}
                        onClick={() => move(day, index, 1)}
                      >
                        <ArrowDown size={16} aria-hidden="true" />
                      </button>
                      <button
                        className={`${btnNav} w-11 justify-center px-0`}
                        type="button"
                        aria-label={`Remove ${name_en} from Day ${day + 1}`}
                        disabled={creation.isLoading}
                        onClick={() => updateDay(day, (places) => places.filter((place) => place.slug !== slug))}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            ) : <p className="text-muted">No stops planned for this day.</p>}
            {available.length > 0 && stops.length < 3 && (
              <label className="grid w-full grid-cols-1 gap-[0.35rem] font-semibold">
                Add stop to Day {day + 1}
                <select
                  className={`${tripSelect} w-full min-w-0`}
                  value=""
                  disabled={creation.isLoading}
                  onChange={(event) => {
                    const place = available.find(({ slug }) => slug === event.currentTarget.value)
                    if (place) updateDay(day, (current) => [...current, place])
                  }}
                >
                  <option value="">Choose a destination</option>
                  {available.map(({ slug, name_en }) => <option key={slug} value={slug}>{name_en}</option>)}
                </select>
              </label>
            )}
          </section>
        ))}
        {creation.isError && (
          <div className={tripNotice} role="alert">
            {status === 401 ? <Link className={`${textLink} ms-auto`} to={signInFor(tripDraftPath)}>Sign in again</Link>
              : 'Couldn’t save this trip. Check the stops and try again.'}
          </div>
        )}
        <button className={btnForest} type="submit" disabled={creation.isLoading || !selected.size}>
          <Save size={17} aria-hidden="true" /> {creation.isLoading ? 'Saving trip…' : 'Save as new trip'}
        </button>
      </form>
    </section>
  )
}
