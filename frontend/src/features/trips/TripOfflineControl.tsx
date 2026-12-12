import { CheckCircle2, HardDriveDownload, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { useLazyGetTripQuery, useLazyGetTripRouteQuery } from '@/features/trips/tripsApi'
import type { TripDetail } from '@/types/trips'
import { formatRefreshTimestamp } from '@/utils/tripDates'
import { btnNav } from '@/utils/ui'

import {
  ensureOfflineAppShellReady,
  removeOfflineTrip,
  saveOfflineTrip,
} from './offlineTripsStorage'
import { useOfflineSnapshot } from './useOfflineSnapshot'

export function TripOfflineControl({
  trip,
  username,
  disabled = false,
}: {
  trip: TripDetail
  username: string
  disabled?: boolean
}) {
  const [loadTrip] = useLazyGetTripQuery()
  const [loadRoute] = useLazyGetTripRouteQuery()
  const snapshot = useOfflineSnapshot(username, trip.id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function saveCurrentTrip() {
    if (busy || disabled) return
    setBusy(true)
    setError('')
    try {
      await ensureOfflineAppShellReady()
      // Never create a new download from stale editor props after access changes.
      const latest = await loadTrip({ username, id: trip.id }).unwrap()
      let journey = snapshot?.trip.revision === latest.revision ? snapshot.journey : undefined
      const route = await loadRoute({ username, id: trip.id, revision: latest.revision }, true)
      const status = route.error && 'status' in route.error ? route.error.status : undefined
      if (status === 401 || status === 403 || status === 404) {
        throw new Error('Trip access changed')
      }
      if (route.data?.revision === latest.revision && route.data.summary && route.data.transport) {
        journey = {
          totals: route.data.summary,
          fuel: route.data.transport.fuel_type,
          scheduleLegs: route.data.legs.map(({ from_day, from_slug, to_day, to_slug, duration_seconds, duration_source }) => ({
            from_day, from_slug, to_day, to_slug, duration_seconds, duration_source,
          })),
        }
      }
      await saveOfflineTrip(username, latest, journey)
    } catch {
      setError('Couldn’t save this trip. Check your connection and device storage, then try again.')
    } finally {
      setBusy(false)
    }
  }

  async function deleteDownload() {
    if (busy || disabled) return
    setBusy(true)
    setError('')
    try {
      await removeOfflineTrip(trip.id, username)
    } finally {
      setBusy(false)
    }
  }

  const loading = snapshot === undefined

  return (
    <section className="mt-3" aria-labelledby="trip-offline-access">
      <h3 className="flex items-center gap-[0.45rem] text-[1.2rem]" id="trip-offline-access">
        <HardDriveDownload className="shrink-0 text-brand-700" size={20} aria-hidden="true" /> Offline access
      </h3>
      {trip.access_role !== 'owner' && (
        <p className="mt-2 text-sm text-muted">
          We’ll check your access when you reconnect and remove this copy if sharing has ended.
        </p>
      )}
      {loading ? (
        <p className="mt-2 text-sm text-muted" role="status">Checking offline storage…</p>
      ) : snapshot ? (
        <div className="mt-[0.75rem] grid gap-3">
          <div className="rounded-lg border border-rule bg-sand px-3 py-2.5 text-sm">
            <p className="flex items-center gap-1.5 font-semibold text-brand-900">
              <CheckCircle2 className="shrink-0 text-brand-700" size={16} aria-hidden="true" />
              Saved on this device (read-only)
            </p>
            <p className="mt-1 text-muted">
              Last refreshed <time dateTime={snapshot.refreshedAt}>{formatRefreshTimestamp(snapshot.refreshedAt)}</time>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className={btnNav}
              type="button"
              disabled={busy || disabled}
              onClick={() => void saveCurrentTrip()}
            >
              <RefreshCw size={16} aria-hidden="true" /> {busy ? 'Refreshing…' : 'Refresh offline copy'}
            </button>
            <button
              className={`${btnNav} text-[#922e24]`}
              type="button"
              disabled={busy || disabled}
              onClick={() => void deleteDownload()}
            >
              <Trash2 size={16} aria-hidden="true" /> Remove download
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-[0.75rem] grid justify-items-start gap-3">
          <p className="text-sm text-muted">
            Save a read-only copy on this device to view dates and stops without an internet connection. Offline copies clear when you sign out.
          </p>
          <button
            className={btnNav}
            type="button"
            disabled={busy || disabled}
            onClick={() => void saveCurrentTrip()}
          >
            <HardDriveDownload size={16} aria-hidden="true" /> {busy ? 'Saving…' : 'Save for offline'}
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-[#8b2d20]" role="alert">{error}</p>}
    </section>
  )
}
