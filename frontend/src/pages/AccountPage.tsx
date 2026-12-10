import { Link, useLoaderData } from 'react-router'

import { usePageTitle } from '@/hooks/usePageTitle'
import type { Account } from '@/types/auth'
import { btnForest, pageContainer, sectionSpace } from '@/utils/ui'

export function AccountPage() {
  usePageTitle('Your account')
  const account = useLoaderData<Account>()

  return (
    <section className={`${pageContainer} ${sectionSpace} max-w-[33rem]`}>
      <div className="card grid gap-5 rounded-panel border border-rule bg-paper p-[clamp(1rem,5vw,2.5rem)] wrap-anywhere motion-safe:animate-scale-in">
        <h1 className="text-[clamp(2rem,6vw,3.25rem)]">Your account</h1>
        <dl>
          <dt className="font-semibold">Username</dt>
          <dd>{account.username}</dd>
        </dl>
        <Link className={`${btnForest} justify-self-start`} to="/sign-out">Sign out</Link>
      </div>
    </section>
  )
}
