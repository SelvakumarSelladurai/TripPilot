import { ArrowUpRight, MapPin } from 'lucide-react'
import { Link } from 'react-router'

import { SaveDestinationButton } from '@/features/savedDestinations/SaveDestinationButton'
import { AddToTripLink } from '@/features/trips/AddToTripLink'
import type { DestinationSummary } from '@/types/destinations'

import { DestinationPhoto } from './DestinationPhoto'
import { getPhoto } from './destinationPhotos'

export function DestinationCard({ destination, regionName, onRemoved }: {
  destination: DestinationSummary
  regionName?: string
  onRemoved?: () => void
}) {
  const hasPhoto = Boolean(getPhoto(destination.slug))

  return (
    <li className="destination-card">
      {hasPhoto && (
        <div className="destination-card__image">
          <DestinationPhoto slug={destination.slug} variant="card" />
        </div>
      )}
      <div className="destination-card__body">
        <p className="place-label">
          <MapPin size={15} aria-hidden="true" /> {regionName ? `${destination.district} · ${regionName}` : destination.district}
        </p>
        <div className="destination-card__heading">
          <div>
            <h3><Link to={`/destinations/${destination.slug}`}>{destination.name_en}</Link></h3>
            {destination.name_ta && <p className="tamil" lang="ta">{destination.name_ta}</p>}
          </div>
          <span className="card-arrow"><ArrowUpRight size={20} aria-hidden="true" /></span>
        </div>
        {!hasPhoto && <p className="destination-card__description">{destination.description}</p>}
        {onRemoved ? (
          <div className="destination-actions">
            <SaveDestinationButton destination={destination} onRemoved={onRemoved} />
            <AddToTripLink slug={destination.slug} name={destination.name_en} state={destination.state} />
          </div>
        ) : <SaveDestinationButton destination={destination} />}
      </div>
    </li>
  )
}
