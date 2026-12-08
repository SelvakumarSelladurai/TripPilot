import { createBrowserRouter } from 'react-router'

import { MainLayout } from '@/layouts/MainLayout'
import { AboutPage } from '@/pages/AboutPage'
import { BuddyPage } from '@/pages/BuddyPage'
import { DestinationDetailPage } from '@/pages/DestinationDetailPage'
import { DestinationsPage } from '@/pages/DestinationsPage'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { RouteErrorPage } from '@/pages/RouteErrorPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <MainLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'destinations', element: <DestinationsPage /> },
      { path: 'destinations/:slug', element: <DestinationDetailPage /> },
      { path: 'about', element: <AboutPage /> },
      { path: 'buddy', element: <BuddyPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
