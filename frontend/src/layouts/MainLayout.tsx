import { LogOut, Menu, Sparkles, X } from 'lucide-react'
import { Suspense, useEffect, useRef, useState } from 'react'
import { Await, Link, NavLink, Outlet, ScrollRestoration, useLoaderData, useLocation, useMatch } from 'react-router'

import { BrandLogo } from '@/components/BrandLogo'
import { BuddyWidget } from '@/features/buddy/BuddyWidget'
import { useGetDestinationQuery } from '@/features/destinations/destinationsApi'
import { withDestinationState } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import type { Account } from '@/types/auth'

function SiteHeader({ locationFor, account }: {
  locationFor: (path: string) => string
  account: Promise<Account | null>
}) {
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
        <Link to={locationFor('/')} aria-label="TripPilot home" onClick={() => setExpanded(false)}><BrandLogo /></Link>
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
            <NavLink to={locationFor('/')} end onClick={() => setExpanded(false)}>Home</NavLink>
            <NavLink to={locationFor('/destinations')} onClick={() => setExpanded(false)}>Destinations</NavLink>
            <NavLink to={locationFor('/states')} onClick={() => setExpanded(false)}>States &amp; Territories</NavLink>
            <Suspense fallback={null}>
              <Await resolve={account}>
                {(session: Account | null) => session && (
                  <>
                    <NavLink to={locationFor('/saved')} onClick={() => setExpanded(false)}>Saved</NavLink>
                    <NavLink to={locationFor('/trips')} onClick={() => setExpanded(false)}>Trips</NavLink>
                  </>
                )}
              </Await>
            </Suspense>
            <NavLink to={locationFor('/about')} onClick={() => setExpanded(false)}>About</NavLink>
          </div>
          <div className="site-nav__actions">
            <NavLink to={locationFor('/buddy')} className="button button--nav" onClick={() => setExpanded(false)}>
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
  const { account } = useLoaderData<{ account: Promise<Account | null> }>()
  const { pathname, hash } = useLocation()
  const destinationSlug = useMatch('/destinations/:slug')?.params.slug
  const { currentData: destination } = useGetDestinationQuery(destinationSlug ?? '', { skip: !destinationSlug })
  const region = useDestinationRegion(destination?.state)
  const locationFor = (path: string) => withDestinationState(path, region.state)
  const previousPath = useRef(pathname)
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    if (previousPath.current !== pathname && !hash) main.current?.focus({ preventScroll: true })
    previousPath.current = pathname
  }, [pathname, hash])

  return (
    <div className="site-frame">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <SiteHeader locationFor={locationFor} account={account} />
      <main id="main-content" tabIndex={-1} ref={main}>
        <Outlet context={account} />
      </main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            <Link to={locationFor('/')} aria-label="TripPilot home"><BrandLogo /></Link>
            <p>A travel guide to India.</p>
          </div>
          <nav aria-label="Footer navigation">
            <Link to={locationFor('/destinations')}>Destinations</Link>
            <Link to={locationFor('/about')}>About</Link>
            <Link to={locationFor('/about#photography')}>Photo credits</Link>
            <Link to={locationFor('/buddy')}>AI Travel Buddy</Link>
          </nav>
          <small>© {new Date().getFullYear()} TripPilot</small>
        </div>
      </footer>
      <BuddyWidget />
      <ScrollRestoration />
    </div>
  )
}
