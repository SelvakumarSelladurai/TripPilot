import { clearAllOfflineTrips, getOfflineAccount, syncOfflineAccount } from '@/features/trips/offlineTripsStorage'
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
    const account = await apiRequest<Account>('/auth/me', { signal })
    await syncOfflineAccount(account.username)
    return account
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      await clearAllOfflineTrips()
      return null
    }
    throw error
  }
}

export async function resolveSession(signal: AbortSignal): Promise<Account | null> {
  try {
    return await getCurrentAccount(signal)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    const offlineAccount = await getOfflineAccount()
    if (offlineAccount) return { ...offlineAccount, offline: true }
    if (error instanceof ApiError && error.status < 500) throw error
    return null
  }
}

export function signOut() {
  return apiRequest<void>('/auth/logout', { method: 'POST', headers: authHeaders })
}
