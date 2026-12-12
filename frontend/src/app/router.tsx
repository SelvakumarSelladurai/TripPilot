import { createBrowserRouter, redirect } from 'react-router'

import { afterSignIn, savedDestinationsSignIn, signInFor } from '@/features/auth/signInNavigation'
import { MainLayout } from '@/layouts/MainLayout'
import { AboutPage } from '@/pages/AboutPage'
import { AccountPage } from '@/pages/AccountPage'
import { BuddyPage } from '@/pages/BuddyPage'
import { DestinationDetailPage } from '@/pages/DestinationDetailPage'
import { DestinationsPage } from '@/pages/DestinationsPage'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { RouteErrorPage } from '@/pages/RouteErrorPage'
import { SavedDestinationsPage } from '@/pages/SavedDestinationsPage'
import { SignInPage } from '@/pages/SignInPage'
import { SignOutPage } from '@/pages/SignOutPage'
import { StatesPage } from '@/pages/StatesPage'
import { getCurrentAccount, resolveSession } from '@/services/authService'

async function requireTripAccount({ request }: { request: Request }) {
  return await resolveSession(request.signal) ?? redirect(signInFor(new URL(request.url).pathname))
}

export const router = createBrowserRouter([
  {
    errorElement: <RouteErrorPage />,
    children: [
      {
        path: 'login',
        element: <SignInPage key="login" />,
        async loader({ request }) {
          return await resolveSession(request.signal).catch(() => null)
            ? redirect(afterSignIn(new URL(request.url).search))
            : null
        },
      },
      { path: 'sign-in', loader: () => redirect('/login') },
      { path: 'register', element: <SignInPage key="register" creating /> },
      {
        path: 'shared-trip',
        lazy: async () => ({ Component: (await import('@/pages/SharedTripPage')).SharedTripPage }),
        hydrateFallbackElement: <p className="mx-auto w-full max-w-page px-gutter py-section" role="status">Loading shared trip…</p>,
      },
      {
        path: 'trips/:id/print',
        lazy: async () => ({ Component: (await import('@/pages/TripPrintPage')).TripPrintPage }),
        loader: requireTripAccount,
        hydrateFallbackElement: <p className="mx-auto w-full max-w-page px-gutter py-section" role="status">Checking your session…</p>,
      },
      {
        path: 'sign-out',
        element: <SignOutPage />,
        loader: ({ request }) => resolveSession(request.signal).catch(() => null),
        hydrateFallbackElement: <p className="mx-auto w-full max-w-page px-gutter py-section" role="status">Checking your session…</p>,
      },
    ],
  },
  {
    path: '/',
    element: <MainLayout />,
    loader: ({ request }) => ({ account: resolveSession(request.signal).catch(() => null) }),
    errorElement: <RouteErrorPage />,
    children: [
      {
        index: true,
        element: <HomePage />,
        async loader({ request }) {
          return await getCurrentAccount(request.signal) ? null : redirect('/login')
        },
        hydrateFallbackElement: <p className="mx-auto w-full max-w-page px-gutter py-section" role="status">Checking your session…</p>,
      },
      { path: 'destinations', element: <DestinationsPage /> },
      { path: 'destinations/:slug', element: <DestinationDetailPage /> },
      { path: 'states', element: <StatesPage /> },
      {
        path: 'saved',
        element: <SavedDestinationsPage />,
        async loader({ request }) {
          return await getCurrentAccount(request.signal) ?? redirect(savedDestinationsSignIn)
        },
        hydrateFallbackElement: <p className="mx-auto w-full max-w-page px-gutter py-section" role="status">Checking your session…</p>,
      },
      {
        path: 'trips',
        lazy: async () => ({ Component: (await import('@/pages/TripsPage')).TripsPage }),
        loader: requireTripAccount,
        hydrateFallbackElement: <p className="mx-auto w-full max-w-page px-gutter py-section" role="status">Checking your session…</p>,
      },
      {
        path: 'trips/draft',
        lazy: async () => ({ Component: (await import('@/pages/TripDraftPage')).TripDraftPage }),
        loader: ({ request }) => getCurrentAccount(request.signal),
        hydrateFallbackElement: <p className="mx-auto w-full max-w-page px-gutter py-section" role="status">Checking your session…</p>,
      },
      {
        path: 'trips/:id',
        lazy: async () => ({ Component: (await import('@/pages/TripDetailPage')).TripDetailPage }),
        loader: requireTripAccount,
        hydrateFallbackElement: <p className="mx-auto w-full max-w-page px-gutter py-section" role="status">Checking your session…</p>,
      },
      { path: 'about', element: <AboutPage /> },
      { path: 'buddy', element: <BuddyPage /> },
      {
        path: 'account',
        element: <AccountPage />,
        async loader({ request }) {
          return await getCurrentAccount(request.signal) ?? redirect('/login')
        },
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
