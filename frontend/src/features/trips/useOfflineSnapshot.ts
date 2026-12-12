import { useEffect, useState, useSyncExternalStore } from 'react'

import type { OfflineTripSnapshot } from '@/types/trips'

import { getOfflineTrip, observeDownloads } from './offlineTripsStorage'

function subscribe(listener: () => void) {
  window.addEventListener('offline', listener)
  window.addEventListener('online', listener)
  return () => {
    window.removeEventListener('offline', listener)
    window.removeEventListener('online', listener)
  }
}

export function useDisconnected() {
  return useSyncExternalStore(subscribe, () => !navigator.onLine)
}

export function useOfflineSnapshot(username: string, id: string) {
  const key = `${username}\0${id}`
  const [loaded, setLoaded] = useState<{ key: string; snapshot: OfflineTripSnapshot | null } | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = () => {
      void getOfflineTrip(username, id).then((snapshot) => {
        if (!cancelled) setLoaded({ key, snapshot })
      })
    }
    const unsubscribe = observeDownloads(load)
    load()
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [username, id, key])

  return loaded?.key === key ? loaded.snapshot : undefined
}
