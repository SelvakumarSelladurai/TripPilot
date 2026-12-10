import { ArrowUpRight, MapPin } from 'lucide-react'
import { Link } from 'react-router'

import { SaveDestinationButton } from '@/features/savedDestinations/SaveDestinationButton'
import { AddToTripLink } from '@/features/trips/AddToTripLink'
import type { DestinationSummary } from '@/types/destinations'

import { DestinationPhoto } from './DestinationPhoto'
import { getPhoto } from './destinationPhotos'
import { cardHover, placeLabel } from '@/utils/ui'

export function DestinationCard({ destination, regionName, onRemoved, index = 0 }: {
  destination: DestinationSummary
  regionName?: string
  onRemoved?: () => void
  index?: number
}) {
  const hasPhoto = Boolean(getPhoto(destination.slug))
  const delayStyle = index > 0 ? { animationDelay: `${Math.min(index, 8) * 45}ms` } : undefined

  return (
    <li
      style={delayStyle}
      className={`group card relative overflow-hidden rounded-panel border border-rule bg-paper ${cardHover} motion-safe:animate-card-enter has-[h3_a:focus-visible]:outline-3 has-[h3_a:focus-visible]:outline-brand-600 has-[h3_a:focus-visible]:outline-offset-4`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-2 h-[3px] origin-left scale-x-0 bg-linear-to-r from-brand-700 via-brand-500 to-saffron-400 transition-transform duration-300 ease-out group-hover:scale-x-100"
      />
      {hasPhoto && (
        <div className="relative aspect-[1.57] overflow-hidden bg-brand-100 after:pointer-events-none after:absolute after:inset-0 after:bg-linear-to-t after:from-brand-900/25 after:via-transparent after:to-transparent after:opacity-0 after:transition-opacity after:duration-300 group-hover:after:opacity-100">
          <DestinationPhoto
            slug={destination.slug}
            variant="card"
            imgClassName="transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.07]"
          />
        </div>
      )}
      <div className="card-body block p-[clamp(0.95rem,2.2vw,1.4rem)]">
        <p className={placeLabel}>
          <MapPin className="transition-transform duration-200 group-hover:scale-110" size={15} aria-hidden="true" /> {regionName ? `${destination.district} · ${regionName}` : destination.district}
        </p>
        <div className="mt-[0.55rem] flex items-start justify-between gap-2">
          <div>
            <h3>
              <Link className="transition-colors duration-200 after:absolute after:inset-0 after:content-[''] group-hover:text-brand-700 focus-visible:outline-none" to={`/destinations/${destination.slug}`}>
                {destination.name_en}
              </Link>
            </h3>
            {destination.name_ta && <p className="font-tamil mt-[0.45rem] text-[0.9rem] text-muted" lang="ta">{destination.name_ta}</p>}
          </div>
          <span className="grid size-10 shrink-0 place-items-center rounded-full border border-rule text-brand-700 transition-[background-color,border-color,color,transform] duration-250 ease-out group-hover:scale-105 group-hover:border-brand-700 group-hover:bg-brand-700 group-hover:text-paper">
            <ArrowUpRight className="transition-transform duration-250 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" size={20} aria-hidden="true" />
          </span>
        </div>
        {!hasPhoto && <p className="mt-3 text-muted">{destination.description}</p>}
        {onRemoved ? (
          <div className="relative z-1 mt-[0.85rem] flex w-fit flex-wrap items-start gap-[0.55rem]">
            <SaveDestinationButton destination={destination} onRemoved={onRemoved} className="m-0" />
            <AddToTripLink slug={destination.slug} name={destination.name_en} state={destination.state} />
          </div>
        ) : <SaveDestinationButton destination={destination} className="relative z-1 mt-[0.85rem]" />}
      </div>
    </li>
  )
}
