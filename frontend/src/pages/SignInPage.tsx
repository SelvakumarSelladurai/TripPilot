import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { useState, type SubmitEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { AuthLayout } from '@/features/auth/AuthLayout'
import { afterSignIn, draftPromptFrom, tripDraftPath } from '@/features/auth/signInNavigation'
import { savedDestinationsApi } from '@/features/savedDestinations/savedDestinationsApi'
import { syncOfflineAccount } from '@/features/trips/offlineTripsStorage'
import { tripsApi } from '@/features/trips/tripsApi'
import { useAppDispatch } from '@/hooks/store'
import { usePageTitle } from '@/hooks/usePageTitle'
import { ApiError } from '@/services/apiClient'
import { register, signIn } from '@/services/authService'
import { btnNav, textLink } from '@/utils/ui'

const authInputClass =
  'input input-bordered box-border min-h-[3.1rem] w-full min-w-0 rounded-xl border-[#c8d2c6] bg-white px-[0.8rem] py-[0.65rem] text-base text-ink transition-[border-color,box-shadow] duration-200 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 focus-visible:outline-offset-2'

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
      let account
      try {
        account = await signIn(credentials)
      } catch (error) {
        if (!creating) throw error
        await navigate('/login' + continuation, { replace: true, state: continuationState })
        return
      }
      await syncOfflineAccount(account.username)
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
      <form className="grid gap-4" method="post" onSubmit={submit}>
        <div className="grid gap-[0.4rem]">
          <label className="font-bold" htmlFor="account-username">Username</label>
          <input className={authInputClass} id="account-username" name="username" autoComplete="username" required
            minLength={3} maxLength={32} pattern="[A-Za-z0-9_]{3,32}"
            autoCapitalize="none" spellCheck={false} aria-describedby={creating ? 'username-hint' : undefined} />
          {creating && <small className="text-muted" id="username-hint">3 to 32 letters, digits, or underscores.</small>}
        </div>
        <div className="grid gap-[0.4rem]">
          <label className="font-bold" htmlFor="account-password">Password</label>
          <div className="relative">
            <input className={`${authInputClass} pe-[3.2rem]`} id="account-password" name="password" type={showPassword ? 'text' : 'password'} required
              autoComplete={creating ? 'new-password' : 'current-password'}
              minLength={creating ? 15 : undefined} maxLength={128}
              aria-describedby={creating ? 'password-hint' : undefined} />
            <button
              className="absolute inset-y-0 end-[0.2rem] grid w-11 place-items-center text-brand-700 transition-colors duration-200 hover:text-brand-900 focus-visible:rounded-[0.6rem] focus-visible:outline-offset-[-4px]"
              type="button" aria-controls="account-password"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
            </button>
          </div>
          {creating && <small className="text-muted" id="password-hint">Use at least 15 characters.</small>}
        </div>
        {error && <p className="!text-[#8b2d20] motion-safe:animate-scale-in" role="alert">{error}</p>}
        <button
          type="submit"
          className="group btn btn-secondary h-auto min-h-[3.2rem] w-full justify-center gap-[0.55rem] rounded-lg border-transparent bg-saffron-400 px-4 py-[0.65rem] font-bold text-brand-900 shadow-none transition-[background-color,transform,box-shadow] duration-200 ease-out hover:border-transparent hover:bg-saffron-100 motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 disabled:cursor-wait disabled:opacity-70 disabled:transform-none"
          disabled={pending}
        >
          {pending ? (creating ? 'Creating account…' : 'Signing in…') : title}
          <ArrowRight className="transition-transform duration-200 group-hover:translate-x-0.5" size={17} aria-hidden="true" />
        </button>
      </form>
      <div className="grid justify-items-center gap-[0.85rem] border-t border-rule pt-[1.1rem]">
        <Link className={`${btnNav} w-full justify-center rounded-xl`} to={(creating ? '/login' : '/register') + continuation}
          state={continuationState}>
          {creating ? 'Already have an account? Sign in' : 'Create an account'}
        </Link>
        {!creating && <Link className={textLink} to="/destinations">Continue as a guest</Link>}
      </div>
    </AuthLayout>
  )
}
