import { isRouteErrorResponse, Link, useRouteError } from 'react-router'

/** Rendered by the router when a route throws or fails to load. */
export function RouteErrorPage() {
  const error = useRouteError()
  const status = isRouteErrorResponse(error) ? error.status : null

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-semibold text-brand-700">{status ?? 'Error'}</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Something went wrong</h1>
      <p className="mt-2 text-slate-600">Please try again in a moment.</p>
      <Link to="/" className="mt-6 font-medium text-brand-700 hover:text-brand-900">
        Back to home
      </Link>
    </div>
  )
}
