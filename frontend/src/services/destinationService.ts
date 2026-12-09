import { apiRequest } from '@/services/apiClient'
import type { Destination, DestinationRegion } from '@/types/destinations'

export function fetchDestinations({ query, state }: { query?: string; state?: string }, signal: AbortSignal) {
  const params = new URLSearchParams()
  if (query) params.set('q', query)
  if (state) params.set('state', state)
  const suffix = params.size ? '?' + params : ''
  return apiRequest<Destination[]>('/destinations' + suffix, { signal })
}

export function fetchDestinationRegions(signal: AbortSignal) {
  return apiRequest<DestinationRegion[]>('/destinations/states', { signal })
}

export function fetchDestination(slug: string, signal: AbortSignal) {
  return apiRequest<Destination>('/destinations/' + encodeURIComponent(slug), { signal })
}
