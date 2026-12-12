import { Shield, UserPlus, X } from 'lucide-react'
import { useId, useState, type SubmitEvent } from 'react'
import { Link } from 'react-router'

import { signInFor } from '@/features/auth/signInNavigation'
import type { CollaboratorRole } from '@/types/trips'
import { btnForest, btnNav, textLink, tripInput, tripPanel, tripSelect } from '@/utils/ui'

import {
  useGetTripCollaboratorsQuery,
  useInviteTripCollaboratorMutation,
  useRevokeTripCollaboratorMutation,
  useUpdateTripCollaboratorRoleMutation,
} from './tripsApi'

export function TripCollaborators({ id, username }: { id: string; username: string }) {
  const heading = useId()
  const [inviteUsername, setInviteUsername] = useState('')
  const [inviteRole, setInviteRole] = useState<CollaboratorRole>('editor')
  const key = { id, username }
  const { currentData: collaborators, isFetching, isError, error, refetch } = useGetTripCollaboratorsQuery(key)
  const [invite, inviteState] = useInviteTripCollaboratorMutation()
  const [updateRole, roleState] = useUpdateTripCollaboratorRoleMutation()
  const [revoke, revokeState] = useRevokeTripCollaboratorMutation()

  const pending = isFetching || inviteState.isLoading || roleState.isLoading || revokeState.isLoading
  const actionError = inviteState.error ?? roleState.error ?? revokeState.error ?? error
  const errorStatus = actionError && 'status' in actionError ? actionError.status : undefined
  const signedOut = errorStatus === 401

  function resetMutationErrors() {
    inviteState.reset()
    roleState.reset()
    revokeState.reset()
  }

  async function submitInvite(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    resetMutationErrors()
    const normalized = inviteUsername.trim().toLowerCase()
    const input = event.currentTarget.elements.namedItem('collaborator_username') as HTMLInputElement
    if (!/^[a-z0-9_]{3,32}$/.test(normalized)) {
      input.setCustomValidity('Enter a TripPilot username (3–32 letters, numbers, or underscores).')
      input.reportValidity()
      return
    }
    const result = await invite({ ...key, collaborator: { username: normalized, role: inviteRole } })
    if ('data' in result) {
      setInviteUsername('')
    }
  }

  return (
    <section
      id="trip-collaborators"
      tabIndex={-1}
      className={`${tripPanel} grid scroll-mt-[5.6rem] grid-cols-1 justify-items-start gap-[0.65rem]`}
      aria-labelledby={heading}
    >
      <h2 className="flex items-center gap-[0.45rem] text-[1.5rem]" id={heading}>
        <UserPlus className="shrink-0 text-brand-700" size={20} aria-hidden="true" /> Collaborators
      </h2>
      <p>Invite existing TripPilot accounts to view or edit this itinerary privately.</p>
      <form className="grid w-full gap-[0.65rem]" onSubmit={(event) => void submitInvite(event)}>
        <label className="grid w-full gap-[0.35rem] font-semibold">
          Collaborator username
          <input
            className={`${tripInput} w-full`}
            name="collaborator_username"
            type="text"
            value={inviteUsername}
            maxLength={32}
            placeholder="travel_partner"
            disabled={pending}
            onChange={(event) => {
              event.currentTarget.setCustomValidity('')
              setInviteUsername(event.currentTarget.value)
            }}
            required
          />
        </label>
        <label className="grid w-full gap-[0.35rem] font-semibold">
          Access level
          <select
            className={`${tripSelect} w-full`}
            value={inviteRole}
            disabled={pending}
            onChange={(event) => setInviteRole(event.currentTarget.value as CollaboratorRole)}
          >
            <option value="editor">Editor (view and edit stops)</option>
            <option value="viewer">Viewer (view only)</option>
          </select>
        </label>
        <button className={btnForest} type="submit" disabled={pending}>
          <UserPlus size={16} aria-hidden="true" /> {inviteState.isLoading ? 'Sending invite…' : 'Send invite'}
        </button>
      </form>

      {(inviteState.isError || roleState.isError || revokeState.isError) && (
        <div className="motion-safe:animate-scale-in text-sm text-[#922e24]" role="alert">
          <p>
            {errorStatus === 404
              ? 'No TripPilot account found with that username.'
              : errorStatus === 409
                ? 'That account already has access or a pending invitation.'
                : errorStatus === 422
                  ? 'Enter another valid TripPilot username.'
                  : errorStatus === 401
                    ? 'Your session expired.'
                    : 'Couldn’t update collaborators. Try again.'}
          </p>
          {signedOut && <Link className={textLink} to={signInFor('/trips/' + id)}>Sign in again</Link>}
        </div>
      )}

      {isError ? (
        <div role="alert">
          <p>Couldn’t load collaborators.</p>
          {signedOut ? <Link className={textLink} to={signInFor('/trips/' + id)}>Sign in again</Link>
            : <button className={textLink} type="button" onClick={refetch}>Try again</button>}
        </div>
      ) : !collaborators ? (
        <p role="status">Loading collaborators…</p>
      ) : collaborators.length ? (
        <ul className="mt-1 grid w-full gap-2 border-t border-rule pt-3" aria-label="Trip collaborators">
          {collaborators.map((collab) => (
            <li
              key={collab.username}
              className="grid gap-2 rounded-xl border border-rule bg-sand/70 p-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-brand-900 wrap-anywhere">
                  <Shield size={15} className="shrink-0 text-brand-700" aria-hidden="true" />
                  @{collab.username}
                </span>
                <span className="text-xs font-medium text-muted">
                  {collab.status === 'pending' ? 'Pending invite' : 'Active'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  className={`${tripSelect} flex-1`}
                  aria-label={`Role for ${collab.username}`}
                  value={collab.role}
                  disabled={pending}
                  onChange={(event) => {
                    resetMutationErrors()
                    void updateRole({
                      ...key,
                      collaboratorUsername: collab.username,
                      role: event.currentTarget.value as CollaboratorRole,
                    })
                  }}
                >
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  type="button"
                  className={btnNav}
                  aria-label={`Revoke access for ${collab.username}`}
                  disabled={pending}
                  onClick={() => {
                    resetMutationErrors()
                    void revoke({ ...key, collaboratorUsername: collab.username })
                  }}
                >
                  <X size={15} aria-hidden="true" /> Revoke
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No collaborators invited yet.</p>
      )}
    </section>
  )
}
