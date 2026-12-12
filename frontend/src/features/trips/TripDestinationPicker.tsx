import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Compass,
  ListPlus,
  Plus,
  RotateCw,
  Search,
  X,
} from 'lucide-react'
import {
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
  type SubmitEvent,
} from 'react'
import { Link, useSearchParams } from 'react-router'

import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'
import {
  useGetDestinationQuery,
  useGetDestinationRegionsQuery,
  useGetDestinationsQuery,
} from '@/features/destinations/destinationsApi'
import { destinationSearchUrl, normalizeSearch, withDestinationState } from '@/features/destinations/search'
import { useGetSavedDestinationsQuery } from '@/features/savedDestinations/savedDestinationsApi'
import type { DestinationRegion } from '@/types/destinations'
import { btnForest, btnNav, textLink, tripInput, tripPanel, tripSelect } from '@/utils/ui'

type PickerTab = 'search' | 'saved'

export interface TripDestinationPickerHandle {
  focusSearch: () => void
}

const SEARCH_DEBOUNCE_MS = 350

function formatRegionSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function TripDestinationPicker({
  ref,
  username,
  state,
  day,
  stops,
  pending,
  add,
}: {
  ref?: Ref<TripDestinationPickerHandle>
  username: string
  state: string
  day: number
  stops: string[]
  pending: boolean
  add: (slug: string) => Promise<boolean>
}) {
  const [params, setParams] = useSearchParams()
  const [activeTab, setActiveTab] = useState<PickerTab>('search')
  const [rawQuery, setRawQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [stateFilter, setStateFilter] = useState('all')
  const [selectedSaved, setSelectedSaved] = useState('')
  const [addingSlug, setAddingSlug] = useState<string | null>(null)
  const [addSuccess, setAddSuccess] = useState<{ name: string; day: number } | null>(null)

  const searchTabRef = useRef<HTMLButtonElement>(null)
  const savedTabRef = useRef<HTMLButtonElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const pendingFocusRef = useRef(false)

  const searchTabId = useId()
  const savedTabId = useId()
  const searchPanelId = useId()
  const savedPanelId = useId()
  const searchInputId = useId()
  const stateSelectId = useId()

  const normalizedQuery = normalizeSearch(rawQuery)
  const isDebouncing = normalizedQuery !== debouncedQuery

  useEffect(() => {
    if (!normalizedQuery) return
    const timer = window.setTimeout(() => {
      setDebouncedQuery(normalizedQuery)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [normalizedQuery])

  useImperativeHandle(ref, () => ({
    focusSearch() {
      const input = searchInputRef.current
      if (activeTab === 'search' && input) {
        input.scrollIntoView({ behavior: 'smooth', block: 'center' })
        input.focus({ preventScroll: true })
        return
      }
      pendingFocusRef.current = true
      setActiveTab('search')
    },
  }), [activeTab])

  useEffect(() => {
    if (activeTab !== 'search' || !pendingFocusRef.current) return
    pendingFocusRef.current = false
    const input = searchInputRef.current
    if (!input) return
    input.scrollIntoView({ behavior: 'smooth', block: 'center' })
    input.focus({ preventScroll: true })
  }, [activeTab])

  const adding = params.get('add') ?? ''
  const { currentData: destination, isError: missingDestination } = useGetDestinationQuery(adding, {
    skip: !adding,
  })
  const {
    data: regions,
    isError: regionsError,
    refetch: refetchRegions,
  } = useGetDestinationRegionsQuery()
  const {
    currentData: saved,
    isLoading: savedLoading,
    isError: savedError,
    refetch: refetchSaved,
  } = useGetSavedDestinationsQuery(username)

  const hasActiveFilter = Boolean(debouncedQuery || stateFilter !== 'all')
  const {
    currentData: searchResults,
    isFetching: isSearching,
    isError: searchFailed,
    error: searchError,
    refetch: refetchSearch,
  } = useGetDestinationsQuery(
    {
      query: debouncedQuery || undefined,
      state: stateFilter,
    },
    { skip: !hasActiveFilter },
  )

  const regionsBySlug = useMemo(() => {
    const map = new Map<string, DestinationRegion>()
    for (const region of regions ?? []) {
      map.set(region.slug, region)
    }
    return map
  }, [regions])

  const stateOptions = useMemo(() => {
    const states = (regions ?? []).filter((region) => region.kind === 'state')
    const territories = (regions ?? []).filter((region) => region.kind === 'union-territory')
    return { states, territories }
  }, [regions])

  const savedOptions = saved?.filter(({ slug }) => !stops.includes(slug))
  const savedSelection = savedOptions?.some(({ slug }) => slug === selectedSaved) ? selectedSaved : ''
  const full = stops.length >= 30
  const searchStatus = searchError && 'status' in searchError ? searchError.status : undefined
  const selectedRegionName =
    stateFilter === 'all' ? undefined : (regionsBySlug.get(stateFilter)?.name ?? formatRegionSlug(stateFilter))

  function clearUrlSelection() {
    const next = new URLSearchParams(params)
    next.delete('add')
    setParams(next, { replace: true, preventScrollReset: true })
  }

  async function handleAdd(slug: string, name: string) {
    if (pending || full || addingSlug !== null || stops.includes(slug)) return false
    setAddSuccess(null)
    setAddingSlug(slug)
    try {
      const ok = await add(slug)
      if (ok) {
        setAddSuccess({ name, day })
      }
      return ok
    } finally {
      setAddingSlug(null)
    }
  }

  async function addSaved(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const match = savedOptions?.find(({ slug }) => slug === savedSelection)
    if (!match) return
    if (await handleAdd(match.slug, match.name_en)) {
      setSelectedSaved('')
    }
  }

  function submitSearch(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setDebouncedQuery(normalizedQuery)
  }

  function handleSearchChange(value: string) {
    setRawQuery(value)
    if (!normalizeSearch(value)) {
      setDebouncedQuery('')
    }
  }

  function clearSearch() {
    setRawQuery('')
    setDebouncedQuery('')
    searchInputRef.current?.focus()
  }

  function resetSearchAndFilter() {
    setRawQuery('')
    setDebouncedQuery('')
    setStateFilter('all')
    searchInputRef.current?.focus()
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, current: PickerTab) {
    if (
      event.key !== 'ArrowLeft' &&
      event.key !== 'ArrowRight' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return
    }
    event.preventDefault()
    const next: PickerTab =
      event.key === 'Home'
        ? 'search'
        : event.key === 'End'
          ? 'saved'
          : current === 'search'
            ? 'saved'
            : 'search'
    setActiveTab(next)
    if (next === 'search') {
      searchTabRef.current?.focus()
    } else {
      savedTabRef.current?.focus()
    }
  }

  const showSearchLoading = isDebouncing || (hasActiveFilter && isSearching && !searchResults)

  return (
    <section className={`${tripPanel} block`} aria-labelledby="trip-add-title">
      <h2 className="flex items-center gap-[0.45rem] text-[1.5rem]" id="trip-add-title">
        Add to Day {day}
      </h2>

      {destination ? (
        <div className="mt-[0.9rem] grid justify-items-start gap-[0.7rem] border-b border-rule pb-3">
          <strong>{destination.name_en}</strong>
          <button
            className={btnForest}
            type="button"
            disabled={pending || full || addingSlug !== null || stops.includes(destination.slug)}
            onClick={async () => {
              if (await handleAdd(destination.slug, destination.name_en)) {
                clearUrlSelection()
              }
            }}
          >
            <ListPlus size={17} aria-hidden="true" />
            {stops.includes(destination.slug) ? 'Already on this day' : 'Add selected destination'}
          </button>
          <button className={textLink} type="button" onClick={clearUrlSelection}>
            Clear selection
          </button>
        </div>
      ) : (
        missingDestination && (
          <div className="mt-[0.9rem] grid justify-items-start gap-[0.7rem] border-b border-rule pb-3">
            <p role="status">This destination couldn’t be loaded.</p>
            <button className={textLink} type="button" onClick={clearUrlSelection}>
              Clear selection
            </button>
          </div>
        )
      )}

      {addSuccess && (
        <div
          className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-brand-600/35 bg-brand-50 px-3 py-2 text-sm font-medium text-brand-900 motion-safe:animate-pop-in"
          role="status"
          aria-live="polite"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="shrink-0 text-brand-700" size={16} aria-hidden="true" />
            <span>
              Added <strong>{addSuccess.name}</strong> to Day {addSuccess.day}.
            </span>
          </span>
          <button
            type="button"
            className="grid size-7 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-brand-100 hover:text-brand-900"
            aria-label="Dismiss notification"
            onClick={() => setAddSuccess(null)}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {full && (
        <p className="mt-3 text-sm font-medium text-muted" role="status">
          Day {day} is full. Choose another day to add a destination.
        </p>
      )}

      <div
        role="tablist"
        aria-label="Add destination options"
        className="mt-3.5 grid grid-cols-2 gap-1 rounded-xl border border-rule bg-sand p-1"
      >
        <button
          ref={searchTabRef}
          id={searchTabId}
          type="button"
          role="tab"
          aria-selected={activeTab === 'search'}
          aria-controls={searchPanelId}
          tabIndex={activeTab === 'search' ? 0 : -1}
          onKeyDown={(event) => handleTabKeyDown(event, 'search')}
          onClick={() => setActiveTab('search')}
          className={`min-h-10 rounded-lg border px-2.5 py-1.5 text-sm font-bold transition-[background-color,color,border-color] duration-150 ${
            activeTab === 'search'
              ? 'border-rule bg-paper text-brand-900 shadow-xs'
              : 'border-transparent text-muted hover:text-brand-900'
          }`}
        >
          Search destinations
        </button>
        <button
          ref={savedTabRef}
          id={savedTabId}
          type="button"
          role="tab"
          aria-selected={activeTab === 'saved'}
          aria-controls={savedPanelId}
          tabIndex={activeTab === 'saved' ? 0 : -1}
          onKeyDown={(event) => handleTabKeyDown(event, 'saved')}
          onClick={() => setActiveTab('saved')}
          className={`min-h-10 rounded-lg border px-2.5 py-1.5 text-sm font-bold transition-[background-color,color,border-color] duration-150 ${
            activeTab === 'saved'
              ? 'border-rule bg-paper text-brand-900 shadow-xs'
              : 'border-transparent text-muted hover:text-brand-900'
          }`}
        >
          Saved destinations
        </button>
      </div>

      {activeTab === 'search' && (
        <div
          id={searchPanelId}
          role="tabpanel"
          aria-labelledby={searchTabId}
          className="mt-3.5 grid gap-3"
        >
          <form className="grid gap-2.5" role="search" onSubmit={submitSearch}>
            <div className="grid gap-1.5">
              <label className="text-sm font-semibold text-ink" htmlFor={searchInputId}>
                Destination name or alias
              </label>
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3 text-muted"
                  size={16}
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  id={searchInputId}
                  type="search"
                  className={`${tripInput} w-full pr-9 pl-9 text-sm`}
                  value={rawQuery}
                  maxLength={100}
                  placeholder="Search destinations (e.g. Kovai)"
                  onChange={(event) => handleSearchChange(event.currentTarget.value)}
                />
                {rawQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={clearSearch}
                    className="absolute right-2 grid size-7 place-items-center rounded-md text-muted transition-colors hover:bg-sand hover:text-brand-900"
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-1.5">
              <label className="text-sm font-semibold text-ink" htmlFor={stateSelectId}>
                State or union territory
              </label>
              <select
                id={stateSelectId}
                className={`${tripSelect} w-full text-sm`}
                value={stateFilter}
                onChange={(event) => setStateFilter(event.currentTarget.value)}
              >
                <option value="all">All states &amp; territories</option>
                {stateOptions.states.length > 0 && (
                  <optgroup label="States">
                    {stateOptions.states.map((region) => (
                      <option key={region.slug} value={region.slug}>
                        {region.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {stateOptions.territories.length > 0 && (
                  <optgroup label="Union Territories">
                    {stateOptions.territories.map((region) => (
                      <option key={region.slug} value={region.slug}>
                        {region.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              {regionsError && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span>Couldn’t load state filters.</span>
                  <button className={textLink} type="button" onClick={() => void refetchRegions()}>
                    Retry
                  </button>
                </div>
              )}
            </div>
          </form>

          {showSearchLoading ? (
            <div className="grid gap-2" role="status">
              <span className="sr-only">Searching destinations…</span>
              {[0, 1, 2].map((item) => (
                <div
                  key={item}
                  aria-hidden="true"
                  className="flex items-center gap-2.5 rounded-xl border border-rule bg-sand/50 p-2.5"
                >
                  <div className="skeleton h-12 w-16 shrink-0 rounded-lg bg-sand" />
                  <div className="grid flex-1 gap-1.5">
                    <div className="skeleton h-3.5 w-2/3 rounded bg-sand" />
                    <div className="skeleton h-3 w-1/2 rounded bg-sand" />
                  </div>
                </div>
              ))}
            </div>
          ) : hasActiveFilter && searchFailed ? (
            <div
              className="grid justify-items-start gap-2 rounded-xl border border-rule bg-sand p-3 text-sm"
              role="alert"
            >
              <p className="font-semibold text-ink">
                {searchStatus === 422
                  ? 'Enter a valid destination name or alias up to 100 characters.'
                  : 'Couldn’t search destinations right now.'}
              </p>
              {searchStatus === 422 ? (
                <button type="button" className={btnNav} onClick={clearSearch}>
                  Clear search
                </button>
              ) : (
                <button type="button" className={btnNav} onClick={() => void refetchSearch()}>
                  <RotateCw size={15} aria-hidden="true" /> Retry
                </button>
              )}
            </div>
          ) : !hasActiveFilter ? (
            <div className="grid gap-1.5 rounded-xl border border-rule bg-sand/65 p-3 text-sm text-muted">
              <p className="flex items-center gap-1.5 font-semibold text-brand-900">
                <Compass size={16} className="shrink-0 text-brand-700" aria-hidden="true" />
                Discover places across India
              </p>
              <p>
                Type a destination name or alias (like Kovai, Trichy, Madras, or Jaipur), or pick a state above.
              </p>
            </div>
          ) : searchResults && searchResults.length > 0 ? (
            <div className="grid gap-2">
              <p className="text-xs font-semibold text-muted" role="status">
                {searchResults.length} {searchResults.length === 1 ? 'destination' : 'destinations'} found
              </p>
              <ul
                className="grid max-h-[25rem] gap-2 overflow-y-auto p-0.5"
                aria-label="Destination search results"
              >
                {searchResults.map((place) => {
                  const regionLabel =
                    regionsBySlug.get(place.state)?.name ?? formatRegionSlug(place.state)
                  const alreadyAdded = stops.includes(place.slug)
                  const isAddingThis = addingSlug === place.slug

                  return (
                    <li
                      key={place.slug}
                      className="rounded-xl border border-rule bg-ivory/60 p-2.5 transition-[border-color,background-color] duration-150 hover:border-brand-600 hover:bg-paper"
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-rule bg-brand-100">
                          <DestinationPhoto slug={place.slug} variant="card" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold leading-snug text-ink wrap-anywhere">{place.name_en}</p>
                          <p className="mt-0.5 text-xs font-medium text-muted wrap-anywhere">
                            {place.district}, {regionLabel}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          className={
                            alreadyAdded
                              ? `${btnNav} min-h-9 px-3 py-1 text-xs`
                              : `${btnForest} min-h-9 px-3 py-1 text-xs`
                          }
                          disabled={pending || full || alreadyAdded || addingSlug !== null}
                          aria-label={
                            alreadyAdded
                              ? `${place.name_en} already on Day ${day}`
                              : `Quick add ${place.name_en} to Day ${day}`
                          }
                          onClick={() => void handleAdd(place.slug, place.name_en)}
                        >
                          {alreadyAdded ? (
                            <>
                              <Check size={14} aria-hidden="true" /> On Day {day}
                            </>
                          ) : (
                            <>
                              <Plus size={14} aria-hidden="true" /> {isAddingThis ? 'Adding…' : 'Quick add'}
                            </>
                          )}
                        </button>
                        <Link
                          className={`${textLink} min-h-8 text-xs`}
                          to={withDestinationState(`/destinations/${place.slug}`, place.state)}
                          aria-label={`View ${place.name_en} details`}
                        >
                          Details <ArrowUpRight size={14} aria-hidden="true" />
                        </Link>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : (
            <div className="grid justify-items-start gap-2 rounded-xl border border-rule bg-sand/70 p-3 text-sm">
              <p className="font-semibold text-ink">No destinations found</p>
              <p className="text-muted wrap-anywhere">
                {debouncedQuery
                  ? `No places matched “${debouncedQuery}”${selectedRegionName ? ` in ${selectedRegionName}` : ''}.`
                  : `No places found in ${selectedRegionName ?? 'this selection'}.`}
              </p>
              <div className="flex flex-wrap gap-2">
                {debouncedQuery && (
                  <button type="button" className={btnNav} onClick={clearSearch}>
                    Clear search
                  </button>
                )}
                {stateFilter !== 'all' && (
                  <button
                    type="button"
                    className={textLink}
                    onClick={() => setStateFilter('all')}
                  >
                    Search all states
                  </button>
                )}
                {debouncedQuery && stateFilter !== 'all' && (
                  <button type="button" className={textLink} onClick={resetSearchAndFilter}>
                    Reset filters
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'saved' && (
        <div
          id={savedPanelId}
          role="tabpanel"
          aria-labelledby={savedTabId}
          className="mt-3.5"
        >
          {savedLoading ? (
            <p className="text-sm text-muted" role="status">
              Loading saved destinations…
            </p>
          ) : savedError ? (
            <div className="grid justify-items-start gap-[0.7rem] border-b border-rule pb-3">
              <p>Couldn’t load saved destinations.</p>
              <button className={textLink} type="button" onClick={() => void refetchSaved()}>
                Try again
              </button>
            </div>
          ) : savedOptions?.length ? (
            <form className="grid justify-items-start gap-[0.7rem]" onSubmit={(event) => void addSaved(event)}>
              <label className="grid w-full gap-[0.35rem] text-sm font-semibold">
                Choose a saved destination
                <select
                  className={`${tripSelect} w-full text-sm`}
                  value={savedSelection}
                  onChange={(event) => setSelectedSaved(event.currentTarget.value)}
                  required
                >
                  <option value="">Choose a destination</option>
                  {savedOptions.map(({ slug, name_en }) => (
                    <option key={slug} value={slug}>
                      {name_en}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className={btnNav}
                type="submit"
                disabled={pending || full || !savedSelection || addingSlug !== null}
              >
                <ListPlus size={17} aria-hidden="true" /> Add saved destination
              </button>
            </form>
          ) : (
            saved && (
              <p className="text-sm text-muted">
                {saved.length ? 'Your saved places are already on this day.' : 'Save a place to add it here.'}
              </p>
            )
          )}
        </div>
      )}

      <Link
        className={`${textLink} mt-3.5 text-sm`}
        to={destinationSearchUrl('', undefined, state)}
      >
        Browse destination guides
      </Link>
    </section>
  )
}
