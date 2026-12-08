import type { ReactNode } from 'react'

import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'

import './auth.css'

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <section className="container section-space auth-layout" aria-labelledby="auth-title">
      <div className="account-card auth-panel">{children}</div>
      <figure className="auth-photo">
        <DestinationPhoto slug="mahabalipuram" variant="detail" />
        <figcaption>Shore Temple, Mahabalipuram</figcaption>
      </figure>
    </section>
  )
}
