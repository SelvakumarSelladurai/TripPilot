import { ArrowUpRight, MapPin } from 'lucide-react'

import type { Destination } from '@/types/destinations'
import { textLink } from '@/utils/ui'

import { destinationLocations } from './destinationLocations'

const openStreetMap = 'https://www.openstreetmap.org'

export function DestinationMap({ destination }: { destination: Destination }) {
  const { slug, name_en: name, state } = destination
  const location = Object.hasOwn(destinationLocations, slug) ? destinationLocations[slug] : undefined
  let embedUrl: string | undefined
  let fullUrl: string

  if (location) {
    const { latitude, longitude } = location
    const latitudeRadius = 0.045
    const longitudeRadius = latitudeRadius / Math.cos(latitude * Math.PI / 180)
    const bounds = [
      longitude - longitudeRadius,
      latitude - latitudeRadius,
      longitude + longitudeRadius,
      latitude + latitudeRadius,
    ].map((coordinate) => coordinate.toFixed(5)).join(',')
    const embed = new URLSearchParams({ bbox: bounds, layer: 'mapnik', marker: `${latitude},${longitude}` })
    const marker = new URLSearchParams({ mlat: String(latitude), mlon: String(longitude) })
    embedUrl = `${openStreetMap}/export/embed.html?${embed}`
    fullUrl = `${openStreetMap}/?${marker}#map=13/${latitude}/${longitude}`
  } else {
    const search = new URLSearchParams({ query: `${name}, ${state.replaceAll('-', ' ')}, India` })
    fullUrl = `${openStreetMap}/search?${search}`
  }

  return (
    <section id="destination-map" tabIndex={-1} aria-labelledby="destination-map-title"
      className="card min-w-0 scroll-mt-4 overflow-hidden rounded-panel border border-rule bg-paper transition-[border-color,box-shadow] duration-200 hover:border-brand-500 motion-safe:animate-fade-up">
      <h2 id="destination-map-title" className="flex items-center gap-2 px-4 py-3.5 text-[1.5rem]">
        <MapPin size={20} className="shrink-0 text-brand-600" aria-hidden="true" /> Location map
      </h2>
      {embedUrl && (
        <iframe
          title={`OpenStreetMap of ${name}`}
          src={embedUrl}
          loading="lazy"
          className="block h-[clamp(15rem,24vw,19rem)] w-full border-0 bg-brand-50"
        />
      )}
      <div className="px-4 py-2 text-sm">
        <a className={textLink} href={fullUrl} target="_blank" rel="noopener noreferrer">
          {embedUrl ? 'Open full map' : 'Find on OpenStreetMap'} <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}
