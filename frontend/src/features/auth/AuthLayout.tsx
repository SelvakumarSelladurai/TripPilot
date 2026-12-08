import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { BrandLogo } from '@/components/BrandLogo'
import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'

import { SignInShowcase } from './SignInShowcase'
import './auth.css'

export function AuthLayout({ children, animatedShowcase = false }: {
  children: ReactNode
  animatedShowcase?: boolean
}) {
  return (
    <div className="auth-shell">
      <header className="container auth-header">
        <Link to="/" aria-label="TripPilot home"><BrandLogo /></Link>
        <Link className="auth-home-link" to="/"><ArrowLeft size={16} aria-hidden="true" /> Back to home</Link>
      </header>
      <main className={`container auth-layout${animatedShowcase ? ' auth-layout--animated' : ''}`}>
        <section className="auth-panel" aria-labelledby="auth-title">{children}</section>
        <div className="auth-showcase">
          <h2>Explore Tamil Nadu.</h2>
          {animatedShowcase ? <SignInShowcase /> : (
            <figure className="auth-photo">
              <DestinationPhoto slug="mahabalipuram" variant="detail" />
              <figcaption>Shore Temple, Mahabalipuram</figcaption>
            </figure>
          )}
        </div>
      </main>
    </div>
  )
}
