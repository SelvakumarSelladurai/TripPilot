import { apiRequest } from '@/services/apiClient'
import type { Destination } from '@/types/destinations'

export function fetchDestinations(query: string, signal: AbortSignal) {
  const suffix = query ? '?' + new URLSearchParams({ q: query }) : ''
  return apiRequest<Destination[]>('/destinations' + suffix, { signal })
}

export function fetchDestination(slug: string, signal: AbortSignal) {
  return apiRequest<Destination>('/destinations/' + encodeURIComponent(slug), { signal })
}
