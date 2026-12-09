import { Copy, Link2 } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Link } from 'react-router'

import { signInFor } from '@/features/auth/signInNavigation'

import { useGetTripShareQuery, useSetTripSharingMutation } from './tripsApi'

export function TripSharing({ id, username }: { id: string; username: string }) {
  const heading = useId()
  const [copyStatus, setCopyStatus] = useState('')
  const linkField = useRef<HTMLInputElement>(null)
  const key = { id, username }
  const { currentData, isFetching, isError, error, refetch } = useGetTripShareQuery(key)
  const [setSharing, sharing] = useSetTripSharingMutation()
  const pending = isFetching || sharing.isLoading
  const failure = sharing.error ?? error
  const signedOut = failure && 'status' in failure && failure.status === 401
  const path = currentData?.token ? '/shared-trip#' + currentData.token : ''
  const url = path ? new URL(path, window.location.origin).href : ''

  async function copy() {
    if (!url || pending) return
    try {
      await navigator.clipboard.writeText(url)
      setCopyStatus('Link copied.')
    } catch {
      linkField.current?.focus()
      linkField.current?.select()
      setCopyStatus('Link selected. Copy it to share.')
    }
  }

  function changeSharing(enabled: boolean) {
    setCopyStatus('')
    void setSharing({ ...key, enabled })
  }

  return (
    <section id="trip-sharing" tabIndex={-1} className="trip-panel trip-sharing" aria-labelledby={heading}>
      <h2 id={heading}><Link2 size={20} aria-hidden="true" /> Share trip</h2>
      <p>Anyone with the link can view the trip title and itinerary, including future edits.</p>
      {isError ? (
        <div role="alert">
          <p>Couldn’t load sharing settings.</p>
          {signedOut ? <Link className="text-link" to={signInFor('/trips/' + id)}>Sign in again</Link>
            : <button className="text-link" type="button" onClick={refetch}>Try again</button>}
        </div>
      ) : !currentData ? <p role="status">Checking sharing settings…</p>
        : url ? (
          <>
            <label>Share link <input ref={linkField} type="text" value={url} readOnly
              onFocus={(event) => event.currentTarget.select()} /></label>
            <div className="trip-share-actions">
              <button className="button button--nav" type="button" disabled={pending} onClick={() => void copy()}>
                <Copy size={16} aria-hidden="true" /> Copy link
              </button>
              <Link className="text-link" to={path} target="_blank" rel="noopener noreferrer">Preview shared trip</Link>
            </div>
            <button className="text-link" type="button" disabled={pending} onClick={() => changeSharing(false)}>
              Turn off sharing
            </button>
            {copyStatus && <p role="status">{copyStatus}</p>}
          </>
        ) : (
          <>
            <p role="status">This trip is private.</p>
            <button className="button button--forest" type="button" disabled={pending} onClick={() => changeSharing(true)}>
              Create share link
            </button>
          </>
        )}
      {sharing.isError && (
        <div role="alert">
          <p>Couldn’t update trip sharing.</p>
          {signedOut && <Link className="text-link" to={signInFor('/trips/' + id)}>Sign in again</Link>}
        </div>
      )}
    </section>
  )
}
