import { divIcon, latLng, latLngBounds, map, marker, polyline, tileLayer } from 'leaflet'
import { ArrowUpRight, Route } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import 'leaflet/dist/leaflet.css'

import { destinationLocations } from '@/features/destinations/destinationLocations'
import type { TripStop } from '@/types/trips'
import { formatDayDate } from '@/utils/tripDates'
import { btnNav, textLink } from '@/utils/ui'

function directions(from: TripStop, to: TripStop) {
  const address = (stop: TripStop) => `${stop.name_en}, ${stop.state.replaceAll('-', ' ')}, India`
  const params = new URLSearchParams({ api: '1', origin: address(from), destination: address(to), travelmode: 'driving' })
  return 'https://www.google.com/maps/dir/?' + params
}

export function TripRouteMap({ days, activeDay, startDate }: {
  days: TripStop[][]
  activeDay: number
  startDate?: string | null
}) {
  const [dayOnly, setDayOnly] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const scopedDay = dayOnly ? activeDay : null
  const stops = useMemo(() => days.flatMap((day, index) => scopedDay !== null && index !== scopedDay
    ? []
    : day.map((stop) => ({ ...stop, day: index + 1 })),
  ).map((stop, index) => {
    const location = Object.hasOwn(destinationLocations, stop.slug) ? destinationLocations[stop.slug] : undefined
    return { ...stop, number: index + 1, point: location ? latLng(location.latitude, location.longitude) : undefined }
  }), [days, scopedDay])
  const hasPoints = stops.some(({ point }) => point)
  const hasLegs = stops.some(({ point }, index) => point && stops[index - 1]?.point)

  useEffect(() => {
    const element = container.current
    if (!element) return

    const routeMap = map(element, { scrollWheelZoom: false })
    tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(routeMap)

    const bounds = latLngBounds([])
    stops.forEach(({ point, number, name_en, day }, index) => {
      if (!point) return
      bounds.extend(point)
      const previous = stops[index - 1]?.point
      if (previous) polyline([previous, point], { color: '#294735', weight: 4, opacity: 0.9, dashArray: '8 7' }).addTo(routeMap)

      const label = `${number}. ${name_en} · Day ${day}`
      const popup = document.createElement('span')
      popup.textContent = label
      marker(point, {
        title: label,
        icon: divIcon({
          className: 'rounded-full border-2 border-white bg-brand-900 text-xs font-bold text-white shadow-md',
          html: `<span class="grid size-full place-items-center">${number}</span>`,
          iconSize: [30, 30],
        }),
      }).bindPopup(popup).addTo(routeMap)
    })

    routeMap.fitBounds(bounds, { padding: [36, 36], maxZoom: 12, animate: false })
    return () => { routeMap.remove() }
  }, [stops])

  return (
    <section className="mt-6 min-w-0 overflow-hidden rounded-panel border border-rule bg-paper motion-safe:animate-fade-up" aria-labelledby="trip-route-title">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
        <h2 id="trip-route-title" className="flex items-center gap-2 text-[1.5rem]">
          <Route size={21} className="shrink-0 text-brand-700" aria-hidden="true" /> Trip route
        </h2>
        {days.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Map scope">
            {['Whole trip', `Day ${activeDay + 1} only`].map((label, index) => (
              <button key={index} type="button" aria-pressed={dayOnly === Boolean(index)}
                className={`${btnNav} aria-[pressed=true]:border-brand-600 aria-[pressed=true]:bg-brand-50`}
                onClick={() => setDayOnly(Boolean(index))}>{label}</button>
            ))}
          </div>
        )}
      </header>
      {hasPoints && (
        <div ref={container} className="isolate h-[clamp(17rem,42vw,26rem)] bg-brand-50"
          role="region" aria-label="Interactive trip route map" />
      )}
      {hasLegs && <p className="border-b border-rule px-4 py-2 text-sm text-muted sm:px-5">Dashed lines show the order of your stops. Open Directions for driving routes.</p>}
      {stops.length ? (
        <ol className="max-h-56 divide-y divide-rule overflow-y-auto px-4 sm:px-5" aria-label="Route stops in order">
          {stops.map((stop, index) => {
            const previous = stops[index - 1]
            const dayDate = formatDayDate(startDate, stop.day - 1)
            return (
              <li className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2" key={`${stop.day}-${stop.slug}`}>
                <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{stop.number}</span>
                <span className="min-w-0 flex-1 text-sm font-semibold wrap-anywhere text-brand-900">
                  {stop.name_en} <span className="font-normal text-muted">· Day {stop.day}{dayDate ? ` (${dayDate})` : ''}{!stop.point && ' · No map pin'}</span>
                </span>
                {previous && (
                  <a className={`${textLink} text-sm`} href={directions(previous, stop)} target="_blank" rel="noopener noreferrer"
                    aria-label={`Driving directions from ${previous.name_en} to ${stop.name_en} (opens Google Maps)`}>
                    Directions <ArrowUpRight size={15} aria-hidden="true" />
                  </a>
                )}
              </li>
            )
          })}
        </ol>
      ) : <p className="px-4 pb-4 text-sm text-muted sm:px-5">Add a stop to show it on the map.</p>}
    </section>
  )
}
