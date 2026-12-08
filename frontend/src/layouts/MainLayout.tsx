import { LogOut, Menu, Sparkles, X } from 'lucide-react'
import { Suspense, useEffect, useRef, useState } from 'react'
import { Await, Link, NavLink, Outlet, ScrollRestoration, useLoaderData, useLocation } from 'react-router'

import { BrandLogo } from '@/components/BrandLogo'
import { BuddyWidget } from '@/features/buddy/BuddyWidget'
import type { Account } from '@/types/auth'

const navigation = [
  { to: '/', label: 'Home' },
  { to: '/destinations', label: 'Destinations' },
  { to: '/about', label: 'About' },
]

function SiteHeader() {
  const { account } = useLoaderData<{ account: Promise<Account | null> }>()
  const [expanded, setExpanded] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)

  return (
    <header className="site-header" onKeyDown={(event) => {
      if (event.key === 'Escape' && expanded) {
        setExpanded(false)
        menuButton.current?.focus()
      }
    }}>
      <div className="container site-header__inner">
        <Link to="/" aria-label="TripPilot home" onClick={() => setExpanded(false)}><BrandLogo /></Link>
        <button
          ref={menuButton}
          className="nav-toggle"
          type="button"
          aria-label={expanded ? 'Close navigation' : 'Open navigation'}
          aria-controls="site-navigation"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <nav id="site-navigation" aria-label="Main navigation" className={`site-nav${expanded ? ' site-nav--open' : ''}`}>
          <div className="site-nav__links">
            {navigation.map(({ label, to }) => (
              <NavLink key={to} to={to} end={to === '/'} onClick={() => setExpanded(false)}>{label}</NavLink>
            ))}
          </div>
          <div className="site-nav__actions">
            <NavLink to="/buddy" className="button button--nav" onClick={() => setExpanded(false)}>
              <Sparkles size={17} aria-hidden="true" /> AI Travel Buddy
            </NavLink>
            <Suspense fallback={null}>
              <Await resolve={account}>
                {(session: Account | null) => session && (
                  <Link to="/sign-out" className="button button--nav" onClick={() => setExpanded(false)}>
                    <LogOut size={17} aria-hidden="true" /> Sign out
                  </Link>
                )}
              </Await>
            </Suspense>
          </div>
        </nav>
      </div>
    </header>
  )
}

export function MainLayout() {
  const { pathname, hash } = useLocation()
  const previousPath = useRef(pathname)
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    if (previousPath.current !== pathname && !hash) main.current?.focus({ preventScroll: true })
    previousPath.current = pathname
  }, [pathname, hash])

  return (
    <div className="site-frame">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <SiteHeader />
      <main id="main-content" tabIndex={-1} ref={main}>
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            <Link to="/" aria-label="TripPilot home"><BrandLogo /></Link>
            <p>A travel guide to Tamil Nadu.</p>
          </div>
          <nav aria-label="Footer navigation">
            <Link to="/destinations">Destinations</Link>
            <Link to="/about">About</Link>
            <Link to="/about#photography">Photo credits</Link>
            <Link to="/buddy">AI Travel Buddy</Link>
          </nav>
          <small>© {new Date().getFullYear()} TripPilot</small>
        </div>
      </footer>
      <BuddyWidget />
      <ScrollRestoration />
    </div>
  )
}
