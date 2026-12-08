import { CircleAlert } from 'lucide-react'
import { Link } from 'react-router'

import { usePageTitle } from '@/hooks/usePageTitle'

export function RouteErrorPage() {
  usePageTitle('Something went wrong')

  return (
    <main className="container section-space">
      <div className="feedback feedback--page">
        <CircleAlert aria-hidden="true" />
        <h1>Something went wrong</h1>
        <p>Try opening the page again.</p>
        <Link to="/" className="button button--forest">Back to home</Link>
      </div>
    </main>
  )
}
