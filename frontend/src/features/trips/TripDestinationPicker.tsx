import { ListPlus } from 'lucide-react'
import { useState, type SubmitEvent } from 'react'
import { Link, useSearchParams } from 'react-router'

import { useGetDestinationQuery } from '@/features/destinations/destinationsApi'
import { destinationSearchUrl } from '@/features/destinations/search'
import { useGetSavedDestinationsQuery } from '@/features/savedDestinations/savedDestinationsApi'

export function TripDestinationPicker({ username, state, day, stops, pending, add }: {
  username: string
  state: string
  day: number
  stops: string[]
  pending: boolean
  add: (slug: string) => Promise<boolean>
}) {
  const [params, setParams] = useSearchParams()
  const [selected, setSelected] = useState('')
  const adding = params.get('add') ?? ''
  const { currentData: destination, isError: missingDestination } = useGetDestinationQuery(adding, { skip: !adding })
  const { currentData: saved, isError, refetch } = useGetSavedDestinationsQuery(username)
  const options = saved?.filter(({ slug }) => !stops.includes(slug))
  const selection = options?.some(({ slug }) => slug === selected) ? selected : ''
  const full = stops.length >= 30

  function clearSelection() {
    const next = new URLSearchParams(params)
    next.delete('add')
    setParams(next, { replace: true, preventScrollReset: true })
  }

  async function addSaved(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (selection && await add(selection)) setSelected('')
  }

  return (
    <section className="trip-panel" aria-labelledby="trip-add-title">
      <h2 id="trip-add-title">Add to Day {day}</h2>
      {destination ? (
        <div className="trip-pick">
          <strong>{destination.name_en}</strong>
          <button className="button button--forest" type="button"
            disabled={pending || full || stops.includes(destination.slug)} onClick={async () => {
              if (await add(destination.slug)) clearSelection()
            }}>
            <ListPlus size={17} aria-hidden="true" />
            {stops.includes(destination.slug) ? 'Already on this day' : 'Add selected destination'}
          </button>
          <button className="text-link" type="button" onClick={clearSelection}>Clear selection</button>
        </div>
      ) : missingDestination && (
        <div className="trip-pick">
          <p role="status">This destination couldn’t be loaded.</p>
          <button className="text-link" type="button" onClick={clearSelection}>Clear selection</button>
        </div>
      )}
      {full && <p role="status">Day {day} is full. Choose another day to add a destination.</p>}
      {isError ? (
        <div className="trip-pick">
          <p>Couldn’t load saved destinations.</p>
          <button className="text-link" type="button" onClick={refetch}>Try again</button>
        </div>
      ) : options?.length ? (
        <form className="trip-form" onSubmit={(event) => void addSaved(event)}>
          <label>
            Saved destinations
            <select value={selection} onChange={(event) => setSelected(event.currentTarget.value)} required>
              <option value="">Choose a destination</option>
              {options.map(({ slug, name_en }) => <option key={slug} value={slug}>{name_en}</option>)}
            </select>
          </label>
          <button className="button button--nav" type="submit" disabled={pending || full || !selection}>
            <ListPlus size={17} aria-hidden="true" /> Add saved destination
          </button>
        </form>
      ) : saved && <p className="trip-picker-help">{saved.length ? 'Your saved places are already on this day.' : 'Save a place to add it here.'}</p>}
      <Link className="text-link" to={destinationSearchUrl('', undefined, state)}>Browse destination guides</Link>
    </section>
  )
}
