import { Copy, Link2 } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Link } from 'react-router'

import { signInFor } from '@/features/auth/signInNavigation'

import { useGetTripShareQuery, useSetTripSharingMutation } from './tripsApi'
import { btnForest, btnNav, textLink, tripInput, tripPanel } from '@/utils/ui'

export function TripSharing({ id, username }: { id: string; username: string }) {
  const heading = useId()
  const [copyStatus, setCopyStatus] = useState('')
  const [optimisticFlags, setOptimisticFlags] = useState<{
    token: string | null
    share_notes: boolean
    share_checklist: boolean
  } | null>(null)
  const linkField = useRef<HTMLInputElement>(null)
  const key = { id, username }
  const { currentData, isFetching, isError, error, refetch } = useGetTripShareQuery(key)
  const [setSharing, sharing] = useSetTripSharingMutation()
  const pending = isFetching || sharing.isLoading
  const failure = sharing.error ?? error
  const signedOut = failure && 'status' in failure && failure.status === 401
  const path = currentData?.token ? '/shared-trip#' + currentData.token : ''
  const url = path ? new URL(path, window.location.origin).href : ''
  const shareNotes = optimisticFlags && optimisticFlags.token === currentData?.token
    ? optimisticFlags.share_notes
    : (currentData?.share_notes ?? false)
  const shareChecklist = optimisticFlags && optimisticFlags.token === currentData?.token
    ? optimisticFlags.share_checklist
    : (currentData?.share_checklist ?? false)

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
    setOptimisticFlags(null)
    void setSharing({ ...key, enabled })
  }

  async function updateShareFlags(nextNotes: boolean, nextChecklist: boolean) {
    if (!currentData) return
    setOptimisticFlags({
      token: currentData.token,
      share_notes: nextNotes,
      share_checklist: nextChecklist,
    })
    try {
      await setSharing({
        ...key,
        enabled: true,
        share_notes: nextNotes,
        share_checklist: nextChecklist,
      })
    } finally {
      setOptimisticFlags(null)
    }
  }

  return (
    <section
      id="trip-sharing"
      tabIndex={-1}
      className={`${tripPanel} grid scroll-mt-[5.6rem] grid-cols-1 justify-items-start gap-[0.65rem]`}
      aria-labelledby={heading}
    >
      <h2 className="flex items-center gap-[0.45rem] text-[1.5rem]" id={heading}>
        <Link2 className="shrink-0 text-brand-700" size={20} aria-hidden="true" /> Share trip
      </h2>
      <p>Anyone with the link can view the itinerary and future edits. Personal notes and checklists stay private unless you include them.</p>
      {isError ? (
        <div role="alert">
          <p>Couldn’t load sharing settings.</p>
          {signedOut ? <Link className={textLink} to={signInFor('/trips/' + id)}>Sign in again</Link>
            : <button className={textLink} type="button" onClick={refetch}>Try again</button>}
        </div>
      ) : !currentData ? <p role="status">Checking sharing settings…</p>
        : url ? (
          <>
            <label className="grid w-full min-w-0 gap-[0.35rem] font-semibold">
              Share link
              <input
                className={`${tripInput} w-full`}
                ref={linkField}
                type="text"
                value={url}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-[0.4rem]">
              <button className={btnNav} type="button" disabled={pending} onClick={() => void copy()}>
                <Copy size={16} aria-hidden="true" /> Copy link
              </button>
              <Link className={textLink} to={path} target="_blank" rel="noopener noreferrer">Preview shared trip</Link>
            </div>
            <fieldset className="grid w-full gap-1.5 border-t border-rule pt-2.5">
              <legend className="text-sm font-semibold text-brand-900">Private details on share link</legend>
              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                <input
                  className="checkbox checkbox-sm checkbox-primary rounded border-rule"
                  type="checkbox"
                  checked={shareNotes}
                  disabled={pending}
                  onChange={(event) => void updateShareFlags(event.currentTarget.checked, shareChecklist)}
                />
                Include personal stop notes
              </label>
              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                <input
                  className="checkbox checkbox-sm checkbox-primary rounded border-rule"
                  type="checkbox"
                  checked={shareChecklist}
                  disabled={pending}
                  onChange={(event) => void updateShareFlags(shareNotes, event.currentTarget.checked)}
                />
                Include trip checklist
              </label>
            </fieldset>
            <button className={textLink} type="button" disabled={pending} onClick={() => changeSharing(false)}>
              Turn off sharing
            </button>
            {copyStatus && <p className="motion-safe:animate-scale-in" role="status">{copyStatus}</p>}
          </>
        ) : (
          <>
            <p role="status">This trip is private.</p>
            <button className={btnForest} type="button" disabled={pending} onClick={() => changeSharing(true)}>
              Create share link
            </button>
          </>
        )}
      {sharing.isError && (
        <div className="motion-safe:animate-scale-in" role="alert">
          <p>Couldn’t update trip sharing.</p>
          {signedOut && <Link className={textLink} to={signInFor('/trips/' + id)}>Sign in again</Link>}
        </div>
      )}
    </section>
  )
}
