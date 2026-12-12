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
  if (!import.meta.env.PROD) return
  if (!navigator.onLine || !('serviceWorker' in navigator) || !('caches' in window)) {
    throw new Error('Offline storage unavailable')
  }
  await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Service worker unavailable')), 5000)),
  ])

  // Load the lazy trip routes before collecting their hashed JS and CSS resources.
  await Promise.all([
    import('@/pages/TripsPage'),
    import('@/pages/TripDetailPage'),
    import('@/pages/TripPrintPage'),
  ])
  const cache = await caches.open(SHELL_CACHE_NAME)
  const urls = new Set<string>()
  for (const entry of performance.getEntriesByType('resource')) {
    const url = new URL(entry.name, window.location.href)
    if (url.origin === window.location.origin && STATIC_ASSET_RE.test(url.pathname)) {
      urls.add(url.pathname)
    }
  }
  await Promise.all([...urls].map(async (url) => {
    if (!(await cache.match(url))) await cache.add(url)
  }))
  // Refresh the entry point after its versioned dependencies are available.
  await cache.add('/index.html')
}

// Notify other tabs without broadcasting itinerary data.
const changes = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('trippilot-offline')
const listeners = new Set<() => void>()

function notifyListeners() {
  for (const listener of listeners) listener()
}

if (changes) changes.onmessage = notifyListeners

export function observeDownloads(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

async function transaction<T>(
  mode: IDBTransactionMode,
  run: (trips: IDBObjectStore, meta: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const db = await openOfflineDb()
  try {
    const tx = db.transaction([TRIPS_STORE, META_STORE], mode)
    const result = await run(tx.objectStore(TRIPS_STORE), tx.objectStore(META_STORE))
    await awaitTransaction(tx)
    return result
  } finally {
    db.close()
  }
}

// Cleanup must not turn an otherwise successful online operation into a failure.
async function cleanup(run: (trips: IDBObjectStore, meta: IDBObjectStore) => Promise<boolean>) {
  const changed = await transaction('readwrite', run).catch(() => false)
  if (changed) {
    notifyListeners()
    changes?.postMessage('changed')
  }
}

function readAccount(meta: IDBObjectStore) {
  return awaitRequest<AccountMetaRecord | undefined>(meta.get(ACCOUNT_META_KEY))
}

export function getOfflineAccount(): Promise<Account | null> {
  return transaction('readonly', async (_, meta) => {
    const record = await readAccount(meta)
    return record ? { username: record.username } : null
  }).catch(() => null)
}

export function syncOfflineAccount(username: string) {
  return cleanup(async (trips, meta) => {
    if ((await readAccount(meta))?.username === username) return false
    trips.clear()
    meta.put({ key: ACCOUNT_META_KEY, username } satisfies AccountMetaRecord)
    return true
  })
}

export async function saveOfflineTrip(
  username: string,
  trip: TripDetail,
  journey?: OfflineTripSnapshot['journey'],
): Promise<OfflineTripSnapshot> {
  const snapshot = { id: trip.id, username, refreshedAt: new Date().toISOString(), trip, journey }
  await transaction('readwrite', async (trips, meta) => {
    // A delayed save must never restore a signed-out or replaced account.
    if ((await readAccount(meta))?.username !== username) throw new Error('Account changed')
    trips.put(snapshot)
  })
  notifyListeners()
  changes?.postMessage('changed')
  return snapshot
}

export function getOfflineTrip(username: string, id: string): Promise<OfflineTripSnapshot | null> {
  return transaction('readonly', async (trips) => {
    const record = await awaitRequest<OfflineTripSnapshot | undefined>(trips.get(id))
    return record?.username === username ? record : null
  }).catch(() => null)
}

export function listOfflineTrips(username: string): Promise<OfflineTripSnapshot[]> {
  return transaction('readonly', async (trips) => {
    const records = await awaitRequest<OfflineTripSnapshot[]>(trips.index('by_username').getAll(username))
    return records.sort((a, b) => b.refreshedAt.localeCompare(a.refreshedAt))
  }).catch(() => [])
}

export function removeOfflineTrip(id: string, username: string) {
  return cleanup(async (trips) => {
    const existing = await awaitRequest<OfflineTripSnapshot | undefined>(trips.get(id))
    if (existing?.username !== username) return false
    trips.delete(id)
    return true
  })
}

// Only the complete, authenticated trip list can establish absence.
export function reconcileOfflineTrips(username: string, accessible: { id: string }[]) {
  const ids = new Set(accessible.map(({ id }) => id))
  return cleanup(async (trips) => {
    const keys = await awaitRequest(trips.index('by_username').getAllKeys(username))
    const revoked = keys.filter((key) => !ids.has(String(key)))
    for (const key of revoked) trips.delete(key)
    return revoked.length > 0
  })
}

export function clearAllOfflineTrips() {
  return cleanup(async (trips, meta) => {
    if (!(await readAccount(meta))) return false
    trips.clear()
    meta.clear()
    return true
  })
}
