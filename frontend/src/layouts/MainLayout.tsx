import { LogOut, Menu, Sparkles, X } from 'lucide-react'
import { Suspense, useEffect, useRef, useState } from 'react'
import { Await, Link, NavLink, Outlet, ScrollRestoration, useLoaderData, useLocation, useMatch } from 'react-router'

import { BrandLogo } from '@/components/BrandLogo'
import { BuddyConversationProvider } from '@/features/buddy/BuddyConversationProvider'
import { BuddyWidget } from '@/features/buddy/BuddyWidget'
import { useGetDestinationQuery } from '@/features/destinations/destinationsApi'
import { withDestinationState } from '@/features/destinations/search'
import { useDestinationRegion } from '@/features/destinations/useDestinationRegion'
import type { Account } from '@/types/auth'
import { btnNav, pageContainer } from '@/utils/ui'

const navLinkClass =
  'inline-flex min-h-11 items-center border-b-2 border-transparent transition-[border-color,color] duration-200 ease-out hover:border-brand-600 hover:text-ink aria-[current=page]:border-brand-600 aria-[current=page]:text-ink'
const actionBtnClass =
  `${btnNav} min-[801px]:max-[1020px]:gap-[0.4rem] min-[801px]:max-[1020px]:px-[0.65rem] min-[801px]:max-[1020px]:text-[0.81rem] aria-[current=page]:border-brand-600 aria-[current=page]:bg-brand-50`

function SiteHeader({ locationFor, account }: {
  locationFor: (path: string) => string
  account: Promise<Account | null>
}) {
  const [expanded, setExpanded] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)

  return (
    <header className="site-header relative z-2 border-b border-rule bg-paper" onKeyDown={(event) => {
      if (event.key === 'Escape' && expanded) {
        setExpanded(false)
        menuButton.current?.focus()
      }
    }}>
      <div className={`${pageContainer} flex min-h-[4.2rem] items-center justify-between gap-6 min-[801px]:min-h-[4.75rem] min-[801px]:max-[1020px]:gap-[0.85rem]`}>
        <Link to={locationFor('/')} aria-label="TripPilot home" onClick={() => setExpanded(false)}><BrandLogo /></Link>
        <button
          ref={menuButton}
          className="btn btn-ghost btn-square grid h-11 min-h-0 w-11 place-items-center rounded-lg border border-rule p-0 text-brand-700 transition-[background-color,border-color,transform] duration-200 hover:border-brand-500 hover:bg-brand-50 active:scale-95 min-[801px]:hidden"
          type="button"
          aria-label={expanded ? 'Close navigation' : 'Open navigation'}
          aria-controls="site-navigation"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <nav
          id="site-navigation"
          aria-label="Main navigation"
          className={`${expanded
            ? 'motion-safe:animate-slide-down absolute inset-x-0 top-full grid justify-items-start gap-[0.35rem] border-b border-rule bg-paper px-gutter pt-3 pb-[1.1rem] min-[801px]:static min-[801px]:flex min-[801px]:animate-none min-[801px]:border-0 min-[801px]:p-0'
            : 'hidden min-[801px]:flex'} min-[801px]:flex-1 min-[801px]:items-center text-[0.96rem] font-semibold text-muted min-[801px]:max-[1020px]:text-[0.88rem]`}
        >
          <div className="grid justify-items-start gap-[0.35rem] min-[801px]:mx-auto min-[801px]:flex min-[801px]:items-center min-[801px]:gap-[clamp(1.3rem,3vw,2.5rem)] min-[801px]:max-[1020px]:gap-[0.8rem]">
            <NavLink className={navLinkClass} to={locationFor('/')} end onClick={() => setExpanded(false)}>Home</NavLink>
            <NavLink className={navLinkClass} to={locationFor('/destinations')} onClick={() => setExpanded(false)}>Destinations</NavLink>
            <Suspense fallback={null}>
              <Await resolve={account}>
                {(session: Account | null) => session && (
                  <NavLink className={navLinkClass} to={locationFor('/trips')} onClick={() => setExpanded(false)}>Trips</NavLink>
                )}
              </Await>
            </Suspense>
            <NavLink className={navLinkClass} to={locationFor('/states')} onClick={() => setExpanded(false)}>States &amp; Territories</NavLink>
            <Suspense fallback={null}>
              <Await resolve={account}>
                {(session: Account | null) => session && (
                  <NavLink className={navLinkClass} to={locationFor('/saved')} onClick={() => setExpanded(false)}>Saved</NavLink>
                )}
              </Await>
            </Suspense>
            <NavLink className={navLinkClass} to={locationFor('/about')} onClick={() => setExpanded(false)}>About</NavLink>
          </div>
          <div className="site-nav__actions flex flex-wrap items-center gap-2 whitespace-nowrap max-[800px]:[&>.btn]:mt-[0.3rem]">
            <NavLink to={locationFor('/buddy')} className={actionBtnClass} onClick={() => setExpanded(false)}>
              <Sparkles size={17} aria-hidden="true" /> AI Travel Buddy
            </NavLink>
            <Suspense fallback={null}>
              <Await resolve={account}>
                {(session: Account | null) => session && (
                  <Link to="/sign-out" className={actionBtnClass} onClick={() => setExpanded(false)}>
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
  const [showBuddyHint, setShowBuddyHint] = useState(true)
  const previousPath = useRef(pathname)
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    if (previousPath.current !== pathname && !hash) main.current?.focus({ preventScroll: true })
    previousPath.current = pathname
  }, [pathname, hash])

  return (
    <BuddyConversationProvider account={account} state={region.state} regionName={region.regionName} destination={destination}>
      <div className="flex min-h-dvh flex-col">
        <a className="fixed top-4 left-4 z-5 -translate-y-[180%] rounded-lg bg-paper px-4 py-[0.65rem] text-brand-900 transition-transform duration-200 focus:translate-y-0" href="#main-content">Skip to main content</a>
        <SiteHeader locationFor={locationFor} account={account} />
        <main id="main-content" tabIndex={-1} ref={main} className="flex-1 focus:outline-none">
          <div key={pathname} className="motion-safe:animate-fade-in">
            <Outlet context={account} />
          </div>
        </main>
        <footer className="site-footer border-t border-rule bg-sand text-muted">
          <div className={`${pageContainer} grid grid-cols-1 justify-between gap-[1.2rem] pt-[2.15rem] pb-6 min-[711px]:grid-cols-[1fr_auto]`}>
            <div>
              <Link to={locationFor('/')} aria-label="TripPilot home"><BrandLogo /></Link>
              <p className="mt-[0.4rem]">A travel guide to India.</p>
            </div>
            <nav aria-label="Footer navigation" className="mt-[0.2rem] flex flex-wrap content-start gap-x-6 gap-y-[0.4rem] min-[711px]:mt-0">
              <Link className="inline-flex min-h-11 items-center text-[0.95rem] font-semibold text-brand-700 hover:underline hover:underline-offset-[0.25em]" to={locationFor('/destinations')}>Destinations</Link>
              <Link className="inline-flex min-h-11 items-center text-[0.95rem] font-semibold text-brand-700 hover:underline hover:underline-offset-[0.25em]" to={locationFor('/about')}>About</Link>
              <Link className="inline-flex min-h-11 items-center text-[0.95rem] font-semibold text-brand-700 hover:underline hover:underline-offset-[0.25em]" to={locationFor('/about#photography')}>Photo credits</Link>
              <Link className="inline-flex min-h-11 items-center text-[0.95rem] font-semibold text-brand-700 hover:underline hover:underline-offset-[0.25em]" to={locationFor('/buddy')}>AI Travel Buddy</Link>
            </nav>
            <small className="col-span-full border-t border-rule pt-[0.9rem]">© {new Date().getFullYear()} TripPilot</small>
          </div>
        </footer>
        <BuddyWidget key={pathname} showHint={showBuddyHint} dismissHint={() => setShowBuddyHint(false)} />
        <ScrollRestoration />
      </div>
    </BuddyConversationProvider>
  )
}
