import { ApiError, apiRequest } from '@/services/apiClient'
import type { Account, Credentials } from '@/types/auth'

export const authHeaders = { 'X-TripPilot-Auth': '1' }

export function register(credentials: Credentials) {
  return apiRequest<Account>('/auth/register', {
    method: 'POST', headers: authHeaders, body: credentials,
  })
}

export function signIn(credentials: Credentials) {
  return apiRequest<Account>('/auth/login', {
    method: 'POST', headers: authHeaders, body: credentials,
  })
}

export async function getCurrentAccount(signal: AbortSignal): Promise<Account | null> {
  try {
    return await apiRequest<Account>('/auth/me', { signal })
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

export function signOut() {
  return apiRequest<void>('/auth/logout', { method: 'POST', headers: authHeaders })
}
