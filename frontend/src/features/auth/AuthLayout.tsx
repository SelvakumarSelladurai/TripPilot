import type { ReactNode } from 'react'

import { BrandLogo } from '@/components/BrandLogo'
import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'
import { pageContainer } from '@/utils/ui'

import { SignInShowcase } from './SignInShowcase'

export function AuthLayout({ children, animatedShowcase = false }: {
  children: ReactNode
  animatedShowcase?: boolean
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#142820] bg-[radial-gradient(ellipse_at_top_left,#2d5140,transparent_65%)] text-paper">
      <header className={`${pageContainer} py-[clamp(1rem,3vw,2rem)]`}>
        <BrandLogo light />
      </header>
      <main
        className={`${pageContainer} grid flex-1 items-center ${animatedShowcase ? 'max-[760px]:items-start max-[760px]:gap-6' : ''} max-[760px]:max-w-[31rem] max-[760px]:grid-cols-1 max-[760px]:py-4 max-[760px]:pb-8 min-[761px]:max-w-[75rem] min-[761px]:grid-cols-[minmax(0,1fr)_minmax(18rem,27rem)] min-[761px]:gap-[clamp(1.75rem,6vw,6rem)] min-[761px]:py-[clamp(1rem,4vw,3.25rem)] min-[761px]:pb-[clamp(2rem,6vw,5rem)]`}
      >
        <section
          className="card grid min-w-0 gap-[1.35rem] rounded-3xl border border-rule bg-paper p-[clamp(1.3rem,3.5vw,2.5rem)] text-ink shadow-[0_1.25rem_3.5rem_rgb(8_19_13/24%)] wrap-anywhere motion-safe:animate-auth-panel-enter min-[761px]:order-2 [&_h1]:text-[clamp(2.05rem,4vw,3.5rem)] [&_p]:text-muted"
          aria-labelledby="auth-title"
        >
          {children}
        </section>
        <div className={`${animatedShowcase ? 'block' : 'hidden min-[761px]:block'} min-w-0 min-[761px]:order-1`}>
          <h2 className={`mb-[1.1rem] text-saffron-100 motion-safe:animate-fade-up ${animatedShowcase ? 'max-[760px]:text-[1.8rem]' : ''} text-[clamp(2.6rem,5.25vw,4.65rem)]`}>
            Explore Tamil Nadu.
          </h2>
          {animatedShowcase ? <SignInShowcase /> : (
            <figure className="relative m-0 aspect-16/10 overflow-hidden rounded-2xl border border-paper/22 bg-brand-900 motion-safe:animate-scale-in">
              <DestinationPhoto slug="mahabalipuram" variant="detail" imgClassName="transition-transform duration-700 ease-out hover:scale-[1.03]" />
              <figcaption className="absolute inset-x-0 bottom-0 bg-[linear-gradient(transparent,rgb(15_31_24/90%))] px-4 pt-9 pb-[0.9rem] text-[0.9rem] text-paper">
                Shore Temple, Mahabalipuram
              </figcaption>
            </figure>
          )}
        </div>
      </main>
    </div>
  )
}
