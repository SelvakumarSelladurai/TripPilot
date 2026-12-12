import { CheckCircle2, HardDriveDownload, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'

import { tripsApi } from '@/features/trips/tripsApi'
import { useAppDispatch } from '@/hooks/store'
import { ApiError } from '@/services/apiClient'
import { fetchTrip } from '@/services/tripService'
import type { TripDetail } from '@/types/trips'
import { formatRefreshTimestamp } from '@/utils/tripDates'
import { btnNav, tripPanel } from '@/utils/ui'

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
  const dispatch = useAppDispatch()
  const [snapshot, setSnapshot] = useOfflineSnapshot(username, trip.id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!snapshot) return
    if (
      snapshot.trip.revision === trip.revision
      && snapshot.trip.title === trip.title
      && snapshot.trip.stop_count === trip.stop_count
    ) {
      return
    }
    let cancelled = false
    void saveOfflineTrip(username, trip).then((updated) => {
      if (!cancelled) setSnapshot(updated)
    }).catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [snapshot, trip, username, setSnapshot])

  async function saveCurrentTrip() {
    if (busy || disabled) return
    setBusy(true)
    setError('')
    try {
      await ensureOfflineAppShellReady()
      const saved = await saveOfflineTrip(username, trip)
      setSnapshot(saved)
    } catch {
      setError('Couldn’t save this trip on your device. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function refreshOfflineCopy() {
    if (busy || disabled) return
    setBusy(true)
    setError('')
    const controller = new AbortController()
    try {
      const latest = await fetchTrip(trip.id, controller.signal)
      await ensureOfflineAppShellReady()
      const saved = await saveOfflineTrip(username, latest)
      setSnapshot(saved)
      if (latest.revision !== trip.revision) {
        dispatch(
          tripsApi.util.invalidateTags([
            { type: 'Trip', id: `${username}/${trip.id}` },
            { type: 'TripList', id: username },
          ]),
        )
      }
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
        await removeOfflineTrip(trip.id, username)
        setSnapshot(null)
        setError(err.status === 401 ? 'Your session expired.' : 'This trip is no longer available.')
      } else {
        setError('Couldn’t refresh the offline copy. Check your connection and try again.')
      }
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
      setSnapshot(null)
    } finally {
      setBusy(false)
    }
  }

  const loading = snapshot === undefined

  return (
    <section className={`${tripPanel} block`} aria-labelledby="trip-offline-access">
      <h2 className="flex items-center gap-[0.45rem] text-[1.5rem]" id="trip-offline-access">
        <HardDriveDownload className="shrink-0 text-brand-700" size={20} aria-hidden="true" /> Offline access
      </h2>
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
              onClick={() => void refreshOfflineCopy()}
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
