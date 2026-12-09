import { apiRequest } from '@/services/apiClient'
import { authHeaders } from '@/services/authService'
import type { DestinationSummary } from '@/types/destinations'

export function fetchSavedDestinations(signal: AbortSignal) {
  return apiRequest<DestinationSummary[]>('/saved-destinations', { signal })
}

export function setSavedDestination(slug: string, saved: boolean, signal: AbortSignal) {
  return apiRequest<void>('/saved-destinations/' + encodeURIComponent(slug), {
    method: saved ? 'PUT' : 'DELETE', headers: authHeaders, signal,
  })
}
