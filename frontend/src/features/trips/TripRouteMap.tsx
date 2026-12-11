import { divIcon, latLng, latLngBounds, map, marker, polyline, tileLayer } from 'leaflet'
import { ArrowUpRight, RotateCw, Route } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import 'leaflet/dist/leaflet.css'

import { destinationLocations } from '@/features/destinations/destinationLocations'
import type { TripRouteLeg, TripStop } from '@/types/trips'
import { formatDayDate } from '@/utils/tripDates'
import { btnNav, textLink } from '@/utils/ui'

import { useGetTripRouteQuery } from './tripsApi'

function directions(from: TripStop, to: TripStop) {
  const address = (stop: TripStop) => `${stop.name_en}, ${stop.state.replaceAll('-', ' ')}, India`
  const params = new URLSearchParams({ api: '1', origin: address(from), destination: address(to), travelmode: 'driving' })
  return 'https://www.google.com/maps/dir/?' + params
}

function formatDistance(meters: number) {
  if (meters < 1000) return `${Math.round(meters)} m`
  const km = meters / 1000
  return km >= 100 ? `${Math.round(km)} km` : `${Number(km.toFixed(1))} km`
}

function formatDuration(seconds: number) {
  if (seconds < 60) return '< 1 min'
  const totalMinutes = Math.round(seconds / 60)
  if (totalMinutes < 60) return `${totalMinutes} min`
  const hours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`
}

export function TripRouteMap({
  days,
  activeDay,
  startDate,
  tripId,
  username,
  revision = 0,
}: {
  days: TripStop[][]
  activeDay: number
  startDate?: string | null
  tripId?: string
  username?: string
  revision?: number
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
  const hasLegs = stops.some(({ point }, index) => Boolean(point && stops[index - 1]?.point))

  const routeQuery = useGetTripRouteQuery(
    {
      username: username ?? '',
      id: tripId ?? '',
      revision,
      day: scopedDay !== null ? scopedDay + 1 : undefined,
    },
    { skip: !tripId || !username || !hasLegs },
  )

  const routeData = routeQuery.isError ? undefined : routeQuery.data

  const matchedLegs = useMemo(() => {
    const mapByStopIndex = new Map<number, TripRouteLeg>()
    if (!routeData) return mapByStopIndex
    let cursor = 0
    for (let index = 1; index < stops.length; index++) {
      const previous = stops[index - 1]
      const current = stops[index]
      if (!previous?.point || !current?.point) continue
      const candidate = routeData.legs[cursor]
      cursor++
      if (
        candidate
        && candidate.from_slug === previous.slug
        && candidate.to_slug === current.slug
        && candidate.from_day === previous.day
        && candidate.to_day === current.day
      ) {
        mapByStopIndex.set(index, candidate)
      }
    }
    return mapByStopIndex
  }, [routeData, stops])

  const routedTotals = useMemo(() => {
    let okCount = 0
    let distance = 0
    let duration = 0
    for (const leg of matchedLegs.values()) {
      if (leg.status === 'ok' && leg.distance_meters !== null && leg.duration_seconds !== null) {
        okCount++
        distance += leg.distance_meters
        duration += leg.duration_seconds
      }
    }
    return { okCount, distance, duration }
  }, [matchedLegs])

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
      if (previous) {
        const leg = matchedLegs.get(index)
        if (leg?.status === 'ok' && leg.geometry && leg.geometry.length >= 2) {
          const roadLine = polyline(
            leg.geometry.map(([lat, lng]) => latLng(lat, lng)),
            { color: '#294735', weight: 4, opacity: 0.92 },
          ).addTo(routeMap)
          bounds.extend(roadLine.getBounds())
        } else {
          polyline([previous, point], { color: '#294735', weight: 4, opacity: 0.85, dashArray: '8 7' }).addTo(routeMap)
        }
      }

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
  }, [matchedLegs, stops])

  const providerStatus = routeData?.provider_status
  const showAttribution = routeData?.provider === 'openrouteservice' && routedTotals.okCount > 0
  const showRetry = hasLegs && !routeQuery.isFetching && (routeQuery.isError || providerStatus === 'unavailable')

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
      {hasLegs && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-2 text-sm text-muted sm:px-5">
          <p>
            {routeQuery.isFetching
              ? 'Loading road route estimates… Dashed lines show stop order.'
              : routeQuery.isError || providerStatus === 'unavailable'
                ? 'Road route unavailable. Dashed lines show stop order; open Directions for driving routes.'
                : providerStatus === 'partial'
                  ? 'Solid lines show estimated driving routes where available; dashed lines show stop order.'
                  : providerStatus === 'ok' && showAttribution
                    ? 'Solid lines show estimated driving routes in itinerary order.'
                    : 'Dashed lines show the order of your stops. Open Directions for driving routes.'}
          </p>
          {showRetry && (
            <button type="button" className={textLink} onClick={() => void routeQuery.refetch()}>
              <RotateCw size={14} aria-hidden="true" /> Retry
            </button>
          )}
        </div>
      )}
      {hasLegs && routedTotals.okCount > 0 && showAttribution && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule bg-sand px-4 py-2 text-sm sm:px-5">
          <span className="font-semibold text-brand-900">
            Estimated driving total: {formatDistance(routedTotals.distance)} · {formatDuration(routedTotals.duration)}
          </span>
          <span className="text-xs text-muted">Static road speeds (excludes live traffic)</span>
        </div>
      )}
      {stops.length ? (
        <ol className="max-h-56 divide-y divide-rule overflow-y-auto px-4 sm:px-5" aria-label="Route stops in order">
          {stops.map((stop, index) => {
            const previous = stops[index - 1]
            const dayDate = formatDayDate(startDate, stop.day - 1)
            const leg = matchedLegs.get(index)
            const hasLegStats = leg?.status === 'ok' && leg.distance_meters !== null && leg.duration_seconds !== null
            return (
              <li className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2" key={`${stop.day}-${stop.slug}-${stop.number}`}>
                <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{stop.number}</span>
                <div className="min-w-0 flex-1">
                  <span className="text-sm font-semibold wrap-anywhere text-brand-900">
                    {stop.name_en} <span className="font-normal text-muted">· Day {stop.day}{dayDate ? ` (${dayDate})` : ''}{!stop.point && ' · No map pin'}</span>
                  </span>
                  {previous && hasLegStats && (
                    <span className="block text-xs text-muted">
                      From {previous.name_en}: Est. {formatDistance(leg.distance_meters!)} · {formatDuration(leg.duration_seconds!)}
                    </span>
                  )}
                  {previous && !hasLegStats && leg?.status === 'unavailable' && providerStatus !== 'disabled' && (
                    <span className="block text-xs text-muted">
                      Road route unavailable from {previous.name_en}
                    </span>
                  )}
                </div>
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
      {showAttribution && (
        <p className="border-t border-rule px-4 py-2 text-xs text-muted sm:px-5">
          Road routes © <a href="https://openrouteservice.org/" target="_blank" rel="noopener noreferrer" className="underline hover:text-brand-700">openrouteservice</a> by HeiGIT · Map data © OpenStreetMap contributors
        </p>
      )}
    </section>
  )
}
