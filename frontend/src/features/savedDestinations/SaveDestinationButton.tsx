import { Bookmark, BookmarkCheck, Trash2 } from 'lucide-react'
import { Suspense } from 'react'
import { Await, Link, useOutletContext } from 'react-router'

import { savedDestinationsSignIn } from '@/features/auth/signInNavigation'
import type { Account } from '@/types/auth'
import type { DestinationSummary } from '@/types/destinations'

import { useGetSavedDestinationsQuery, useSetSavedDestinationMutation } from './savedDestinationsApi'
import { btnNav, textLink } from '@/utils/ui'

interface SaveDestinationButtonProps {
  destination: DestinationSummary
  onRemoved?: () => void
  className?: string
}

export function SaveDestinationButton(props: SaveDestinationButtonProps) {
  const account = useOutletContext<Promise<Account | null>>()
  return (
    <Suspense fallback={null}>
      <Await resolve={account}>
        {(session: Account | null) => session && <AccountSaveButton {...props} username={session.username} />}
      </Await>
    </Suspense>
  )
}

function AccountSaveButton({ username, destination, onRemoved, className = 'mt-[0.85rem]' }: SaveDestinationButtonProps & { username: string }) {
  const { saved, isFetching, isError, refetch } = useGetSavedDestinationsQuery(username, {
    selectFromResult: ({ currentData, isFetching, isError }) => ({
      saved: currentData?.some(({ slug }) => slug === destination.slug) ?? false,
      isFetching,
      isError,
    }),
  })
  const [setSaved, mutation] = useSetSavedDestinationMutation()
  const pending = isFetching || mutation.isLoading
  const removing = Boolean(onRemoved) || saved
  const Icon = onRemoved ? Trash2 : saved ? BookmarkCheck : Bookmark

  async function toggle() {
    if (pending) return
    if (isError) {
      void refetch()
      return
    }
    const result = await setSaved({ username, slug: destination.slug, saved: !removing })
    if ('data' in result) onRemoved?.()
  }

  return (
    <div className={`w-fit ${className}`.trim()}>
      <button
        type="button"
        className={`${btnNav} aria-pressed:border-brand-600 aria-pressed:bg-brand-50 aria-disabled:cursor-wait aria-disabled:opacity-65`}
        aria-disabled={pending || undefined}
        aria-label={isError ? `Retry loading bookmark for ${destination.name_en}`
          : onRemoved ? `Remove ${destination.name_en} from saved destinations` : `Save ${destination.name_en}`}
        aria-pressed={onRemoved || isError ? undefined : saved}
        onClick={() => void toggle()}
      >
        <Icon size={17} aria-hidden="true" /> {isError ? 'Try again' : onRemoved ? 'Remove' : saved ? 'Saved' : 'Save'}
      </button>
      {mutation.isError && (
        <p className="mt-[0.4rem] text-[0.86rem] text-muted motion-safe:animate-scale-in" role="alert">
          {'status' in mutation.error && mutation.error.status === 401
            ? <Link className={textLink} to={savedDestinationsSignIn}>Sign in again to save destinations</Link>
            : `Couldn’t ${removing ? 'remove' : 'save'} this destination. Try again.`}
        </p>
      )}
    </div>
  )
}
