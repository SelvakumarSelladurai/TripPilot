import { useState } from 'react'
import { Link, useLoaderData } from 'react-router'

import { AuthLayout } from '@/features/auth/AuthLayout'
import { savedDestinationsApi } from '@/features/savedDestinations/savedDestinationsApi'
import { clearAllOfflineTrips } from '@/features/trips/offlineTripsStorage'
import { tripsApi } from '@/features/trips/tripsApi'
import { useAppDispatch } from '@/hooks/store'
import { usePageTitle } from '@/hooks/usePageTitle'
import { signOut } from '@/services/authService'
import type { Account } from '@/types/auth'
import { btnForest, textLink } from '@/utils/ui'

export function SignOutPage() {
  const account = useLoaderData<Account | null>()
  const dispatch = useAppDispatch()
  const [completed, setCompleted] = useState(false)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const signedOut = completed || account === null
  const title = signedOut ? 'You’re signed out' : 'Sign out'
  usePageTitle(title)

  async function confirmSignOut() {
    if (pending) return
    setPending(true)
    setFailed(false)
    try {
      await signOut()
      await clearAllOfflineTrips()
      dispatch(savedDestinationsApi.util.resetApiState())
      dispatch(tripsApi.util.resetApiState())
      setCompleted(true)
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout>
      <h1 id="auth-title" aria-live="polite">{title}</h1>
      {signedOut ? (
        <>
          <p>You can still browse destinations and use Travel Buddy as a guest.</p>
          <div className="flex flex-wrap items-center gap-x-[1.1rem] gap-y-[0.65rem]">
            <Link className={btnForest} to="/login" replace>Sign in</Link>
            <Link className={textLink} to="/destinations">Browse destinations</Link>
          </div>
        </>
      ) : (
        <>
          <p>Sign out of <strong>{account.username}</strong> on this device?</p>
          <div className="flex flex-wrap items-center gap-x-[1.1rem] gap-y-[0.65rem]">
            <button type="button" className={`${btnForest} disabled:cursor-wait disabled:opacity-70`} disabled={pending}
              onClick={() => void confirmSignOut()}>
              {pending ? 'Signing out…' : 'Sign out'}
            </button>
            <Link className={textLink} to="/account">Cancel</Link>
          </div>
          {failed && <p className="!text-[#8b2d20]" role="alert">Couldn’t sign out. Try again.</p>}
        </>
      )}
    </AuthLayout>
  )
}
