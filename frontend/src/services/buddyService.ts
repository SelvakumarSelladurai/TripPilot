import { apiRequest } from '@/services/apiClient'
import { authHeaders } from '@/services/authService'
import type {
  BuddyConversationDetail,
  BuddyConversationSummary,
  BuddyRequest,
  BuddyResponse,
  BuddyTurnResult,
} from '@/types/buddy'

export function askBuddy(body: BuddyRequest, signal: AbortSignal) {
  return apiRequest<BuddyResponse>('/buddy/chat', { method: 'POST', body, signal })
}

export function fetchBuddyConversations(signal?: AbortSignal) {
  return apiRequest<BuddyConversationSummary[]>('/buddy/conversations', { signal })
}

export function fetchBuddyConversation(conversationId: string, signal?: AbortSignal) {
  return apiRequest<BuddyConversationDetail>(`/buddy/conversations/${conversationId}`, { signal })
}

export function createBuddyConversation(
  body: BuddyRequest & { id?: string; turn_id?: string; title?: string },
  signal: AbortSignal,
) {
  return apiRequest<BuddyTurnResult>('/buddy/conversations', {
    method: 'POST',
    headers: authHeaders,
    body,
    signal,
  })
}

export function sendBuddyConversationTurn(
  conversationId: string,
  body: BuddyRequest & { turn_id?: string },
  signal: AbortSignal,
) {
  return apiRequest<BuddyTurnResult>(`/buddy/conversations/${conversationId}/turns`, {
    method: 'POST',
    headers: authHeaders,
    body,
    signal,
  })
}

export function renameBuddyConversation(conversationId: string, title: string, signal?: AbortSignal) {
  return apiRequest<BuddyConversationSummary>(`/buddy/conversations/${conversationId}`, {
    method: 'PATCH',
    headers: authHeaders,
    body: { title },
    signal,
  })
}

export function deleteBuddyConversation(conversationId: string, signal?: AbortSignal) {
  return apiRequest<void>(`/buddy/conversations/${conversationId}`, {
    method: 'DELETE',
    headers: authHeaders,
    signal,
  })
}
