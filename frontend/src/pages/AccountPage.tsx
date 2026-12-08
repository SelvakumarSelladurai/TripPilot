import { Link, useLoaderData } from 'react-router'

import { usePageTitle } from '@/hooks/usePageTitle'
import type { Account } from '@/types/auth'

import '@/features/auth/auth.css'

export function AccountPage() {
  usePageTitle('Your account')
  const account = useLoaderData<Account>()

  return (
    <section className="container section-space account-layout">
      <div className="account-card">
        <h1>Your account</h1>
        <dl>
          <dt>Username</dt>
          <dd>{account.username}</dd>
        </dl>
        <Link className="button button--forest" to="/sign-out">Sign out</Link>
      </div>
    </section>
  )
}
