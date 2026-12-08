import { ArrowUpRight, MapPin } from 'lucide-react'
import { Link } from 'react-router'

import type { Destination } from '@/types/destinations'

import { DestinationPhoto } from './DestinationPhoto'

export function DestinationCard({ destination }: { destination: Destination }) {
  return (
    <li className="destination-card">
      <div className="destination-card__image">
        <DestinationPhoto slug={destination.slug} variant="card" />
      </div>
      <div className="destination-card__body">
        <p className="place-label"><MapPin size={15} aria-hidden="true" /> {destination.district}</p>
        <div className="destination-card__heading">
          <div>
            <h3><Link to={`/destinations/${destination.slug}`}>{destination.name_en}</Link></h3>
            <p className="tamil" lang="ta">{destination.name_ta}</p>
          </div>
          <span className="card-arrow"><ArrowUpRight size={20} aria-hidden="true" /></span>
        </div>
      </div>
    </li>
  )
}
