import { useState } from 'react'
import { Link, useLoaderData } from 'react-router'

import { AuthLayout } from '@/features/auth/AuthLayout'
import { savedDestinationsApi } from '@/features/savedDestinations/savedDestinationsApi'
import { tripsApi } from '@/features/trips/tripsApi'
import { useAppDispatch } from '@/hooks/store'
import { usePageTitle } from '@/hooks/usePageTitle'
import { signOut } from '@/services/authService'
import type { Account } from '@/types/auth'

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
          <div className="auth-actions">
            <Link className="button button--forest" to="/login" replace>Sign in</Link>
            <Link className="text-link" to="/destinations">Browse destinations</Link>
          </div>
        </>
      ) : (
        <>
          <p>Sign out of <strong>{account.username}</strong> on this device?</p>
          <div className="auth-actions">
            <button type="button" className="button button--forest" disabled={pending}
              onClick={() => void confirmSignOut()}>
              {pending ? 'Signing out…' : 'Sign out'}
            </button>
            <Link className="text-link" to="/account">Cancel</Link>
          </div>
          {failed && <p className="auth-error" role="alert">Couldn’t sign out. Try again.</p>}
        </>
      )}
    </AuthLayout>
  )
}
