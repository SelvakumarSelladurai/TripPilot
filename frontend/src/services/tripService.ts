import { apiRequest } from '@/services/apiClient'
import { authHeaders } from '@/services/authService'
import type { ExpenseUpdate, ExpenseSummary } from '@/types/expenses'
import type { JourneyRoute, TransportSettings } from '@/types/transport'
import type {
  CollaboratorRole,
  TripCollaborator,
  TripCreate,
  TripDetail,
  TripDraftRequest,
  TripDraftResponse,
  TripInvitation,
  SharedItinerary,
  TripShare,
  TripShareUpdate,
  TripSummary,
  TripUpdate,
} from '@/types/trips'

const tripPath = (id: string) => '/trips/' + encodeURIComponent(id)

export function fetchTrips(signal: AbortSignal) {
  return apiRequest<TripSummary[]>('/trips', { signal })
}

export function fetchTripInvitations(signal: AbortSignal) {
  return apiRequest<TripInvitation[]>('/trips/invitations', { signal })
}

export function acceptTripInvitation(tripId: string, signal: AbortSignal) {
  return apiRequest<void>(`/trips/invitations/${encodeURIComponent(tripId)}/accept`, {
    method: 'POST', headers: authHeaders, signal,
  })
}

export function leaveOrDeclineTrip(tripId: string, signal: AbortSignal) {
  return apiRequest<void>(`/trips/invitations/${encodeURIComponent(tripId)}`, {
    method: 'DELETE', headers: authHeaders, signal,
  })
}

export function fetchTrip(id: string, signal: AbortSignal) {
  return apiRequest<TripDetail>(tripPath(id), { signal })
}

export function fetchTripRoute(id: string, signal: AbortSignal, day?: number) {
  const query = new URLSearchParams({ journey: 'true' })
  if (day !== undefined) query.set('day', String(day))
  return apiRequest<JourneyRoute>(tripPath(id) + '/route?' + query, { signal })
}

export function updateTripTransport(id: string, body: TransportSettings & { revision: number }, signal: AbortSignal) {
  return apiRequest<void>(tripPath(id) + '/transport', { method: 'PUT', headers: authHeaders, body, signal })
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

export function fetchTripCollaborators(id: string, signal: AbortSignal) {
  return apiRequest<TripCollaborator[]>(tripPath(id) + '/collaborators', { signal })
}

export function inviteTripCollaborator(
  id: string,
  body: { username: string; role: CollaboratorRole },
  signal: AbortSignal,
) {
  return apiRequest<TripCollaborator>(tripPath(id) + '/collaborators', {
    method: 'POST', headers: authHeaders, body, signal,
  })
}

export function updateTripCollaboratorRole(
  id: string,
  username: string,
  body: { role: CollaboratorRole },
  signal: AbortSignal,
) {
  return apiRequest<TripCollaborator>(`${tripPath(id)}/collaborators/${encodeURIComponent(username)}`, {
    method: 'PATCH', headers: authHeaders, body, signal,
  })
}

export function revokeTripCollaborator(id: string, username: string, signal: AbortSignal) {
  return apiRequest<void>(`${tripPath(id)}/collaborators/${encodeURIComponent(username)}`, {
    method: 'DELETE', headers: authHeaders, signal,
  })
}

export function resolveTripShare(token: string, signal: AbortSignal) {
  return apiRequest<SharedItinerary>('/shared-trips/resolve', {
    method: 'POST', body: { token }, credentials: 'omit', cache: 'no-store', signal,
  })
}

export function fetchExpenses(id: string, signal: AbortSignal) {
  return apiRequest<ExpenseSummary>(`${tripPath(id)}/expenses`, { signal })
}

export function saveExpenses(id: string, body: ExpenseUpdate, signal: AbortSignal) {
  return apiRequest<ExpenseSummary>(`${tripPath(id)}/expenses`, {
    method: 'PUT', headers: authHeaders, body, signal,
  })
}
