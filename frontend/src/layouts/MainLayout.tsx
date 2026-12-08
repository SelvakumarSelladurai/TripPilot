import { Link, Outlet } from 'react-router'

import { BrandLogo } from '@/components/BrandLogo'

export function MainLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-slate-200/70 bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" aria-label="TripPilot home">
            <BrandLogo />
          </Link>
          <span className="rounded-full bg-saffron-100 px-3 py-1 text-xs font-medium text-amber-800">
            Early preview
          </span>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200/70 py-6 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} TripPilot · AI Travel Companion
      </footer>
    </div>
  )
}
