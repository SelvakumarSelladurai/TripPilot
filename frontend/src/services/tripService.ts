import { apiRequest } from '@/services/apiClient'
import { authHeaders } from '@/services/authService'
import type { TripCreate, TripDetail, TripDraftRequest, TripDraftResponse, TripSummary, TripUpdate } from '@/types/trips'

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
