import { ArrowRight, Search } from 'lucide-react'
import { useId, useState } from 'react'
import type { SubmitEvent } from 'react'
import { useNavigate } from 'react-router'

import { defaultDestinationState, destinationSearchUrl, normalizeSearch } from './search'

interface DestinationSearchProps {
  query?: string
  collection?: string
  state?: string
  hero?: boolean
}

export function DestinationSearch({ query = '', collection, state, hero }: DestinationSearchProps) {
  const [value, setValue] = useState(query)
  const id = useId()
  const navigate = useNavigate()

  function search(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    navigate(destinationSearchUrl(normalizeSearch(value), collection, state))
  }

  return (
    <form className={`search-box${hero ? ' search-box--hero' : ''}`} role="search" onSubmit={search}>
      <label className="sr-only" htmlFor={id}>Search destinations</label>
      <Search size={22} aria-hidden="true" />
      <input
        id={id}
        type="search"
        name="q"
        maxLength={100}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={state && state !== defaultDestinationState ? 'Search places in this region' : 'Search a place, e.g. Kovai'}
      />
      <button className="button button--forest" type="submit">
        Search <ArrowRight size={17} aria-hidden="true" />
      </button>
    </form>
  )
}
