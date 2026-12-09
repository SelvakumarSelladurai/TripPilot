import { ListPlus } from 'lucide-react'
import { Suspense } from 'react'
import { Await, Link, useOutletContext } from 'react-router'

import { withDestinationState } from '@/features/destinations/search'
import type { Account } from '@/types/auth'
import { btnNav } from '@/utils/ui'

export function AddToTripLink({ slug, name, state }: { slug: string; name: string; state: string }) {
  const account = useOutletContext<Promise<Account | null>>()
  const path = withDestinationState('/trips?' + new URLSearchParams({ add: slug }), state)

  return (
    <Suspense fallback={null}>
      <Await resolve={account}>
        {(session: Account | null) => session && (
          <Link className={btnNav} to={path} aria-label={`Add ${name} to a trip`}>
            <ListPlus size={17} aria-hidden="true" /> Add to trip
          </Link>
        )}
      </Await>
    </Suspense>
  )
}
