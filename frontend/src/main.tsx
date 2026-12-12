import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from '@/app/App'
import { router } from '@/app/router'
import { store } from '@/app/store'
import { getOfflineAccount, listOfflineTrips } from '@/features/trips/offlineTripsStorage'
import { tripsApi } from '@/features/trips/tripsApi'
import { getCurrentAccount } from '@/services/authService'
import '@/index.css'

const container = document.getElementById('root')
if (!container) throw new Error('Root element #root not found')

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
}

// A revoked trip might not be the one currently open (or the app may have been closed).
async function checkDownloads() {
  const saved = await getOfflineAccount()
  if (!saved || !(await listOfflineTrips(saved.username)).length) return
  const account = await getCurrentAccount(new AbortController().signal)
  if (account?.username === saved.username) {
    await store.dispatch(tripsApi.endpoints.getTrips.initiate(account.username, {
      subscribe: false, forceRefetch: true,
    }))
  }
}

if (navigator.onLine) void checkDownloads().catch(() => undefined)
window.addEventListener('online', () => {
  void router.revalidate()
  void checkDownloads().catch(() => undefined)
})

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
