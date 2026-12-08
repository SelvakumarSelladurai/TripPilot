import { apiRequest } from '@/services/apiClient'
import type { BuddyRequest, BuddyResponse } from '@/types/buddy'

export function askBuddy(body: BuddyRequest, signal: AbortSignal) {
  return apiRequest<BuddyResponse>('/buddy/chat', { method: 'POST', body, signal })
}
