import { CircleAlert } from 'lucide-react'
import { Link, useLocation } from 'react-router'

import { signInFor } from '@/features/auth/signInNavigation'

export function TripFailure({ heading, status, retry, tripsUrl = '/trips' }: {
  heading: string
  status?: number | 'network'
  retry: () => void
  tripsUrl?: string
}) {
  const { pathname } = useLocation()
  return (
    <div className="feedback" role="alert">
      <CircleAlert aria-hidden="true" />
      <h2>{heading}</h2>
      {status === 401 ? <Link className="button button--forest" to={signInFor(pathname)}>Sign in again</Link>
        : status === 404 || status === 422 ? <Link className="button button--forest" to={tripsUrl}>All trips</Link>
        : <button type="button" className="button button--forest" onClick={retry}>Try again</button>}
    </div>
  )
}
