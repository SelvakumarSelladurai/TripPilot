import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { useState, type SubmitEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { AuthLayout } from '@/features/auth/AuthLayout'
import { afterSignIn, draftPromptFrom, tripDraftPath } from '@/features/auth/signInNavigation'
import { savedDestinationsApi } from '@/features/savedDestinations/savedDestinationsApi'
import { tripsApi } from '@/features/trips/tripsApi'
import { useAppDispatch } from '@/hooks/store'
import { usePageTitle } from '@/hooks/usePageTitle'
import { ApiError } from '@/services/apiClient'
import { register, signIn } from '@/services/authService'

function accountError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Check your username and password and try again.'
    if (error.status === 409) return 'That username is already in use.'
    if (error.status === 422) return 'Check the username and password requirements and try again.'
    if (error.status === 429) return 'Too many attempts. Wait a minute and try again.'
  }
  return 'The account service is unavailable. Try again shortly.'
}

export function SignInPage({ creating = false }: { creating?: boolean }) {
  const title = creating ? 'Create an account' : 'Sign in'
  usePageTitle(title)
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const { search, state } = useLocation()
  const next = afterSignIn(search)
  const continuation = next === '/account' ? '' : '?' + new URLSearchParams({ next })
  const continuationState = next === tripDraftPath ? { prompt: draftPromptFrom(state) } : undefined
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const credentials = {
      username: String(fields.get('username') ?? ''),
      password: String(fields.get('password') ?? ''),
    }
    setPending(true)
    setError('')
    try {
      if (creating) await register(credentials)
      try {
        await signIn(credentials)
      } catch (error) {
        if (!creating) throw error
        await navigate('/login' + continuation, { replace: true, state: continuationState })
        return
      }
      form.reset()
      dispatch(savedDestinationsApi.util.resetApiState())
      dispatch(tripsApi.util.resetApiState())
      await navigate(next, { replace: true, state: continuationState })
    } catch (error) {
      setError(accountError(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout animatedShowcase={!creating}>
      <h1 id="auth-title">{title}</h1>
      <form className="account-form" method="post" onSubmit={submit}>
        <div className="auth-field">
          <label htmlFor="account-username">Username</label>
          <input id="account-username" name="username" autoComplete="username" required
            minLength={3} maxLength={32} pattern="[A-Za-z0-9_]{3,32}"
            autoCapitalize="none" spellCheck={false} aria-describedby={creating ? 'username-hint' : undefined} />
          {creating && <small id="username-hint">3 to 32 letters, digits, or underscores.</small>}
        </div>
        <div className="auth-field">
          <label htmlFor="account-password">Password</label>
          <div className="auth-password-field">
            <input id="account-password" name="password" type={showPassword ? 'text' : 'password'} required
              autoComplete={creating ? 'new-password' : 'current-password'}
              minLength={creating ? 15 : undefined} maxLength={128}
              aria-describedby={creating ? 'password-hint' : undefined} />
            <button type="button" aria-controls="account-password"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
            </button>
          </div>
          {creating && <small id="password-hint">Use at least 15 characters.</small>}
        </div>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" className="button button--forest" disabled={pending}>
          {pending ? (creating ? 'Creating account…' : 'Signing in…') : title}
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </form>
      <div className="auth-secondary">
        <Link className="button button--nav" to={(creating ? '/login' : '/register') + continuation}
          state={continuationState}>
          {creating ? 'Already have an account? Sign in' : 'Create an account'}
        </Link>
        {!creating && <Link className="text-link" to="/destinations">Continue as a guest</Link>}
      </div>
    </AuthLayout>
  )
}
