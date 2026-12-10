import { ArrowRight, Search } from 'lucide-react'
import { useId, useState } from 'react'
import type { SubmitEvent } from 'react'
import { useNavigate } from 'react-router'

import { defaultDestinationState, destinationSearchUrl, normalizeSearch } from './search'
import { btnForest } from '@/utils/ui'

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
    <form
      className={`flex min-h-15 w-full max-w-[37rem] items-center gap-[0.65rem] rounded-[0.65rem] border border-rule bg-paper p-[0.4rem] pl-4 text-brand-700 transition-[border-color,box-shadow] duration-200 focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-100 max-[600px]:gap-2 max-[600px]:pl-[0.68rem] ${hero ? 'mt-[1.9rem] shadow-[0_0.55rem_2rem_rgb(9_26_18/23%)]' : 'mt-6'}`}
      role="search"
      onSubmit={search}
    >
      <label className="sr-only" htmlFor={id}>Search destinations</label>
      <Search className="shrink-0 max-[600px]:w-4" size={22} aria-hidden="true" />
      <input
        className="min-h-[2.7rem] w-full min-w-0 border-0 bg-transparent text-base text-ink placeholder:text-muted focus-visible:outline-offset-2"
        id={id}
        type="search"
        name="q"
        maxLength={100}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={state && state !== defaultDestinationState ? 'Search places in this region' : 'Search a place, e.g. Kovai'}
      />
      <button
        className={`${btnForest} shrink-0 max-[600px]:px-[0.66rem] ${hero ? 'focus-visible:outline-offset-1' : ''}`}
        type="submit"
      >
        Search <ArrowRight className="max-[600px]:hidden" size={17} aria-hidden="true" />
      </button>
    </form>
  )
}
