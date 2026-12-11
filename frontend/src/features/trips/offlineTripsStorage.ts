import type { Account } from '@/types/auth'
import type { OfflineTripSnapshot, TripDetail } from '@/types/trips'

const DB_NAME = 'trippilot-offline'
const DB_VERSION = 1
const TRIPS_STORE = 'trips'
const META_STORE = 'meta'
const ACCOUNT_META_KEY = 'account'

interface AccountMetaRecord {
  key: string
  username: string
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined'
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(TRIPS_STORE)) {
        const trips = db.createObjectStore(TRIPS_STORE, { keyPath: 'id' })
        trips.createIndex('by_username', 'username', { unique: false })
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Unable to open offline trip database.'))
  })
}

function awaitRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Offline storage request failed.'))
  })
}

function awaitTransaction(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('Offline storage transaction failed.'))
    transaction.onabort = () => reject(transaction.error ?? new Error('Offline storage transaction aborted.'))
  })
}

const SHELL_CACHE_NAME = 'trippilot-shell-v1'
const STATIC_ASSET_RE = /^\/assets\/[^/]+\.(?:js|css|woff2|svg)$/

export async function ensureOfflineAppShellReady(): Promise<void> {
  if (typeof navigator === 'undefined') return
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    try {
      await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<void>((resolve) => setTimeout(resolve, 1500)),
      ])
    } catch {
      // Ignore SW readiness failures; IndexedDB persistence still succeeds.
    }
  }
  if (!navigator.onLine) return

  await Promise.allSettled([
    import('@/pages/TripsPage'),
    import('@/pages/TripDetailPage'),
    import('@/pages/TripPrintPage'),
    import('@/features/trips/OfflineTripView'),
  ])

  if (typeof window === 'undefined' || !('caches' in window)) return
  try {
    const cache = await caches.open(SHELL_CACHE_NAME)
    const urls = new Set<string>(['/index.html', '/favicon.svg'])
    const resources = typeof performance !== 'undefined'
      ? performance.getEntriesByType('resource')
      : []
    for (const entry of resources) {
      try {
        const parsed = new URL(entry.name)
        if (parsed.origin === window.location.origin && STATIC_ASSET_RE.test(parsed.pathname)) {
          urls.add(parsed.pathname)
        }
      } catch {
        // Ignore invalid resource URLs.
      }
    }
    await Promise.allSettled(
      [...urls].map(async (url) => {
        const existing = await cache.match(url)
        if (!existing) await cache.add(url)
      }),
    )
  } catch {
    // Ignore CacheStorage failures; IndexedDB snapshot is still stored.
  }
}

export async function getOfflineAccount(): Promise<Account | null> {
  if (!hasIndexedDb()) return null
  let db: IDBDatabase | undefined
  try {
    db = await openOfflineDb()
    const tx = db.transaction(META_STORE, 'readonly')
    const record = await awaitRequest<AccountMetaRecord | undefined>(
      tx.objectStore(META_STORE).get(ACCOUNT_META_KEY),
    )
    await awaitTransaction(tx)
    return record?.username ? { username: record.username } : null
  } catch {
    return null
  } finally {
    db?.close()
  }
}

export async function syncOfflineAccount(username: string): Promise<void> {
  if (!hasIndexedDb()) return
  let db: IDBDatabase | undefined
  try {
    db = await openOfflineDb()
    const tx = db.transaction([TRIPS_STORE, META_STORE], 'readwrite')
    const tripsStore = tx.objectStore(TRIPS_STORE)
    const metaStore = tx.objectStore(META_STORE)
    const existingMeta = await awaitRequest<AccountMetaRecord | undefined>(
      metaStore.get(ACCOUNT_META_KEY),
    )
    const allTrips = await awaitRequest<OfflineTripSnapshot[]>(tripsStore.getAll())
    if (existingMeta?.username && existingMeta.username !== username) {
      await awaitRequest(tripsStore.clear())
    } else {
      for (const entry of allTrips) {
        if (entry.username !== username) {
          await awaitRequest(tripsStore.delete(entry.id))
        }
      }
    }
    await awaitRequest(metaStore.put({ key: ACCOUNT_META_KEY, username } satisfies AccountMetaRecord))
    await awaitTransaction(tx)
  } catch {
    // Non-fatal: online session proceeds normally.
  } finally {
    db?.close()
  }
}

export async function saveOfflineTrip(username: string, trip: TripDetail): Promise<OfflineTripSnapshot> {
  const snapshot: OfflineTripSnapshot = {
    id: trip.id,
    username,
    refreshedAt: new Date().toISOString(),
    trip,
  }
  if (!hasIndexedDb()) return snapshot
  let db: IDBDatabase | undefined
  try {
    db = await openOfflineDb()
    const tx = db.transaction([TRIPS_STORE, META_STORE], 'readwrite')
    const tripsStore = tx.objectStore(TRIPS_STORE)
    const metaStore = tx.objectStore(META_STORE)
    const existingMeta = await awaitRequest<AccountMetaRecord | undefined>(
      metaStore.get(ACCOUNT_META_KEY),
    )
    if (existingMeta?.username && existingMeta.username !== username) {
      await awaitRequest(tripsStore.clear())
    }
    await awaitRequest(metaStore.put({ key: ACCOUNT_META_KEY, username } satisfies AccountMetaRecord))
    await awaitRequest(tripsStore.put(snapshot))
    await awaitTransaction(tx)
    return snapshot
  } finally {
    db?.close()
  }
}

export async function getOfflineTrip(username: string, id: string): Promise<OfflineTripSnapshot | null> {
  if (!hasIndexedDb() || !id) return null
  let db: IDBDatabase | undefined
  try {
    db = await openOfflineDb()
    const tx = db.transaction(TRIPS_STORE, 'readonly')
    const record = await awaitRequest<OfflineTripSnapshot | undefined>(
      tx.objectStore(TRIPS_STORE).get(id),
    )
    await awaitTransaction(tx)
    if (!record || record.username !== username) return null
    return record
  } catch {
    return null
  } finally {
    db?.close()
  }
}

export async function listOfflineTrips(username: string): Promise<OfflineTripSnapshot[]> {
  if (!hasIndexedDb()) return []
  let db: IDBDatabase | undefined
  try {
    db = await openOfflineDb()
    const tx = db.transaction(TRIPS_STORE, 'readonly')
    const records = await awaitRequest<OfflineTripSnapshot[]>(tx.objectStore(TRIPS_STORE).getAll())
    await awaitTransaction(tx)
    return records
      .filter((entry) => entry.username === username)
      .sort((a, b) => b.refreshedAt.localeCompare(a.refreshedAt))
  } catch {
    return []
  } finally {
    db?.close()
  }
}

export async function removeOfflineTrip(id: string, username?: string): Promise<void> {
  if (!hasIndexedDb() || !id) return
  let db: IDBDatabase | undefined
  try {
    db = await openOfflineDb()
    const tx = db.transaction(TRIPS_STORE, 'readwrite')
    const tripsStore = tx.objectStore(TRIPS_STORE)
    if (username) {
      const existing = await awaitRequest<OfflineTripSnapshot | undefined>(tripsStore.get(id))
      if (!existing || existing.username !== username) {
        await awaitTransaction(tx)
        return
      }
    }
    await awaitRequest(tripsStore.delete(id))
    await awaitTransaction(tx)
  } catch {
    // Ignore cleanup errors.
  } finally {
    db?.close()
  }
}

export async function clearAllOfflineTrips(): Promise<void> {
  if (!hasIndexedDb()) return
  let db: IDBDatabase | undefined
  try {
    db = await openOfflineDb()
    const tx = db.transaction([TRIPS_STORE, META_STORE], 'readwrite')
    await awaitRequest(tx.objectStore(TRIPS_STORE).clear())
    await awaitRequest(tx.objectStore(META_STORE).clear())
    await awaitTransaction(tx)
  } catch {
    // Ignore cleanup errors.
  } finally {
    db?.close()
  }
}
