import { apiRequest } from '@/services/apiClient'
import { authHeaders } from '@/services/authService'
import type { TripCreate, TripDetail, TripDraftRequest, TripDraftResponse, TripItinerary, TripShare, TripShareUpdate, TripSummary, TripUpdate } from '@/types/trips'

const tripPath = (id: string) => '/trips/' + encodeURIComponent(id)

export function fetchTrips(signal: AbortSignal) {
  return apiRequest<TripSummary[]>('/trips', { signal })
}

export function fetchTrip(id: string, signal: AbortSignal) {
  return apiRequest<TripDetail>(tripPath(id), { signal })
}

export function createTrip(body: TripCreate, signal: AbortSignal) {
  return apiRequest<TripSummary>('/trips', { method: 'POST', headers: authHeaders, body, signal })
}

export function draftTrip(body: TripDraftRequest, signal: AbortSignal) {
  return apiRequest<TripDraftResponse>('/trips/draft', { method: 'POST', headers: authHeaders, body, signal })
}

export function updateTrip(id: string, body: TripUpdate, signal: AbortSignal) {
  return apiRequest<void>(tripPath(id), { method: 'PUT', headers: authHeaders, body, signal })
}

export function deleteTrip(id: string, signal: AbortSignal) {
  return apiRequest<void>(tripPath(id), { method: 'DELETE', headers: authHeaders, signal })
}

export function fetchTripShare(id: string, signal: AbortSignal) {
  return apiRequest<TripShare>(tripPath(id) + '/share', { signal })
}

export function enableTripShare(id: string, signal: AbortSignal, options?: TripShareUpdate) {
  return apiRequest<TripShare>(tripPath(id) + '/share', {
    method: 'PUT', headers: authHeaders, ...(options ? { body: options } : {}), signal,
  })
}

export function disableTripShare(id: string, signal: AbortSignal) {
  return apiRequest<void>(tripPath(id) + '/share', { method: 'DELETE', headers: authHeaders, signal })
}

export function resolveTripShare(token: string, signal: AbortSignal) {
  return apiRequest<TripItinerary>('/shared-trips/resolve', {
    method: 'POST', body: { token }, credentials: 'omit', cache: 'no-store', signal,
  })
}
