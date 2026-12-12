import { useCallback, useEffect, useState } from 'react'

import type { OfflineTripSnapshot } from '@/types/trips'

import { getOfflineTrip } from './offlineTripsStorage'

export function useOfflineSnapshot(username: string, id: string) {
  const key = `${username}\0${id}`
  const [loaded, setLoaded] = useState<{ key: string; snapshot: OfflineTripSnapshot | null } | null>(null)

  useEffect(() => {
    let cancelled = false
    void getOfflineTrip(username, id).then((snapshot) => {
      if (!cancelled) setLoaded({ key, snapshot })
    })
    return () => {
      cancelled = true
    }
  }, [username, id, key])

  const setSnapshot = useCallback((snapshot: OfflineTripSnapshot | null) => {
    setLoaded({ key, snapshot })
  }, [key])

  const snapshot = loaded?.key === key ? loaded.snapshot : undefined
  return [snapshot, setSnapshot] as const
}
