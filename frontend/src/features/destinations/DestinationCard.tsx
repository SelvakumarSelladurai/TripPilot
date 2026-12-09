import { ArrowUpRight, MapPin } from 'lucide-react'
import { Link } from 'react-router'

import { SaveDestinationButton } from '@/features/savedDestinations/SaveDestinationButton'
import { AddToTripLink } from '@/features/trips/AddToTripLink'
import type { DestinationSummary } from '@/types/destinations'

import { DestinationPhoto } from './DestinationPhoto'
import { getPhoto } from './destinationPhotos'
import { placeLabel } from '@/utils/ui'

export function DestinationCard({ destination, regionName, onRemoved }: {
  destination: DestinationSummary
  regionName?: string
  onRemoved?: () => void
}) {
  const hasPhoto = Boolean(getPhoto(destination.slug))

  return (
    <li className="group card relative overflow-hidden rounded-panel border border-rule bg-paper hover:border-brand-500 has-[h3_a:focus-visible]:outline-3 has-[h3_a:focus-visible]:outline-brand-600 has-[h3_a:focus-visible]:outline-offset-4">
      {hasPhoto && (
        <div className="aspect-[1.57] bg-brand-100">
          <DestinationPhoto slug={destination.slug} variant="card" />
        </div>
      )}
      <div className="card-body block p-[clamp(0.95rem,2.2vw,1.4rem)]">
        <p className={placeLabel}>
          <MapPin size={15} aria-hidden="true" /> {regionName ? `${destination.district} · ${regionName}` : destination.district}
        </p>
        <div className="mt-[0.55rem] flex items-start justify-between gap-2">
          <div>
            <h3>
              <Link className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none" to={`/destinations/${destination.slug}`}>
                {destination.name_en}
              </Link>
            </h3>
            {destination.name_ta && <p className="font-tamil mt-[0.45rem] text-[0.9rem] text-muted" lang="ta">{destination.name_ta}</p>}
          </div>
          <span className="grid size-10 shrink-0 place-items-center rounded-full border border-rule text-brand-700 group-hover:bg-brand-100">
            <ArrowUpRight size={20} aria-hidden="true" />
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
