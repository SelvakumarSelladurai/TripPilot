import { CircleAlert } from 'lucide-react'
import { Link } from 'react-router'

import { usePageTitle } from '@/hooks/usePageTitle'
import { btnForest, feedbackBox, pageContainer, sectionSpace } from '@/utils/ui'

export function RouteErrorPage() {
  usePageTitle('Something went wrong')

  return (
    <main className={`${pageContainer} ${sectionSpace}`}>
      <div className={`${feedbackBox} min-h-[26rem]`}>
        <CircleAlert aria-hidden="true" />
        <h1>Something went wrong</h1>
        <p>Try opening the page again.</p>
        <Link to="/" className={`${btnForest} mt-[0.35rem]`}>Back to home</Link>
      </div>
    </main>
  )
}
