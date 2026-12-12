import { divIcon, latLng, latLngBounds, layerGroup, map, marker, polyline, tileLayer, type Map as LeafletMap, type Polyline } from 'leaflet'
import { ArrowUpRight, RotateCw, Route } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import 'leaflet/dist/leaflet.css'

import { destinationLocations } from '@/features/destinations/destinationLocations'
import type { JourneyLeg, TransportMode, TransportSettings } from '@/types/transport'
import type { TripStop } from '@/types/trips'
import { formatDayDate } from '@/utils/tripDates'
import { btnNav, textLink } from '@/utils/ui'

import { formatDistance, formatDuration, legEstimate, transportIcons, transportLabels } from './journeyPresentation'
import { JourneyLegCost, JourneySummary } from './JourneySummary'
import { LegTransportForm, TransportSettingsForm } from './TransportSettingsForm'
import { useGetTripRouteQuery, useUpdateTripTransportMutation } from './tripsApi'

function directions(from: TripStop, to: TripStop, mode: TransportMode) {
  const address = (stop: TripStop) => `${stop.name_en}, ${stop.state.replaceAll('-', ' ')}, India`
  const travelMode = { car: 'driving', motorcycle: 'two-wheeler', bus: 'transit', train: 'transit', bicycle: 'bicycling', walking: 'walking' }[mode]
  const params = new URLSearchParams({ api: '1', origin: address(from), destination: address(to), travelmode: travelMode })
  return 'https://www.google.com/maps/dir/?' + params
}

export function TripRouteMap({
  days,
  activeDay,
  startDate,
  tripId,
  username,
  revision = 0,
  canEdit = false,
  pending = false,
}: {
  days: TripStop[][]
  activeDay: number
  startDate?: string | null
  tripId?: string
  username?: string
  revision?: number
  canEdit?: boolean
  pending?: boolean
}) {
  const [dayOnly, setDayOnly] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const instance = useRef<LeafletMap | null>(null)
  const lines = useRef(new Map<number, Polyline>())
  const [highlight, setHighlight] = useState<number | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [updateTransport, updateState] = useUpdateTripTransportMutation()
  const scopedDay = dayOnly ? activeDay : null
  const stops = useMemo(() => {
    const ordered = days.flatMap((day, index) => day.map((stop) => ({ ...stop, day: index + 1 })))
    const scoped = scopedDay === null ? ordered : ordered.filter((stop) => stop.day === scopedDay + 1)
    if (scopedDay !== null && scoped[0]) {
      const inbound = ordered[ordered.indexOf(scoped[0]) - 1]
      if (inbound) scoped.unshift(inbound)
    }
    return scoped.map((stop, index) => {
      const location = Object.hasOwn(destinationLocations, stop.slug) ? destinationLocations[stop.slug] : undefined
      return { ...stop, number: index + 1, point: location ? latLng(location.latitude, location.longitude) : undefined }
    })
  }, [days, scopedDay])
  const hasPoints = stops.some(({ point }) => point)
  const hasLegs = stops.length > 1

  const routeQuery = useGetTripRouteQuery(
    {
      username: username ?? '',
      id: tripId ?? '',
      revision,
      day: scopedDay !== null ? scopedDay + 1 : undefined,
    },
    { skip: !tripId || !username },
  )

  const response = routeQuery.currentData
  const routeData = routeQuery.isError || (response?.revision !== undefined && response.revision !== revision)
    ? undefined : response

  async function saveTransport(plan: TransportSettings) {
    if (!tripId || !username || pending || updateState.isLoading) return false
    setNotice('')
    const result = await updateTransport({ id: tripId, username, plan: { ...plan, revision } })
    if (result.error) {
      const status = 'status' in result.error ? result.error.status : undefined
      setNotice(status === 409 ? 'The trip changed. Review the latest itinerary and save again.'
        : 'Couldn’t save transport settings. Review the values and try again.')
      return false
    }
    setNotice('Transport settings saved.')
    setEditing(null)
    return true
  }

  const matchedLegs = useMemo(() => {
    const entries = new Map<number, JourneyLeg>()
    const byKey = new Map(routeData?.legs.map((leg) => [
      JSON.stringify([leg.from_day, leg.from_slug, leg.to_day, leg.to_slug]), leg,
    ]))
    for (let index = 1; index < stops.length; index++) {
      const previous = stops[index - 1]
      const current = stops[index]
      if (!previous || !current) continue
      const leg = byKey.get(JSON.stringify([previous.day, previous.slug, current.day, current.slug]))
      if (leg) entries.set(index, leg)
    }
    return entries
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

    instance.current = routeMap
    return () => {
      instance.current = null
      routeMap.remove()
    }
  }, [hasPoints])

  useEffect(() => {
    const routeMap = instance.current
    if (!routeMap) return
    const layer = layerGroup().addTo(routeMap)
    const paths = new Map<number, Polyline>()
    lines.current = paths
    const bounds = latLngBounds([])
    stops.forEach(({ point, number, name_en, day }, index) => {
      if (!point) return
      bounds.extend(point)
      const previous = stops[index - 1]?.point
      if (previous) {
        const leg = matchedLegs.get(index)
        const geometry = leg?.geometry && leg.geometry.length >= 2 ? leg.geometry : null
        const coordinates = geometry ? geometry.map(([lat, lng]) => latLng(lat, lng)) : [previous, point]
        const path = polyline(coordinates, {
          color: '#294735', weight: 4, opacity: 0.85, dashArray: geometry ? undefined : '8 7',
        }).addTo(layer)
        if (leg) {
          const popup = document.createElement('span')
          popup.textContent = `${transportLabels[leg.mode ?? 'car']} · ${legEstimate(leg)}`
          path.bindPopup(popup)
          path.on('click', () => setHighlight(index))
        }
        paths.set(index, path)
        bounds.extend(path.getBounds())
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
      }).bindPopup(popup).addTo(layer)
    })

    function fitRoute() {
      routeMap?.invalidateSize({ pan: false })
      routeMap?.fitBounds(bounds, { padding: [36, 36], maxZoom: 12, animate: false })
    }
    fitRoute()
    const resize = new ResizeObserver(fitRoute)
    resize.observe(routeMap.getContainer())
    return () => {
      resize.disconnect()
      layer.remove()
    }
  }, [matchedLegs, stops])

  useEffect(() => {
    for (const [index, path] of lines.current) {
      path.setStyle({ weight: index === highlight ? 7 : 4, color: index === highlight ? '#865b21' : '#294735' })
      if (index === highlight) path.bringToFront()
    }
  }, [highlight, matchedLegs, stops])

  const providerStatus = routeData?.provider_status
  const showAttribution = routeData?.provider === 'openrouteservice' && routedTotals.okCount > 0
  const showRetry = !routeQuery.isFetching && (routeQuery.isError || (hasLegs && providerStatus === 'unavailable'))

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
                onClick={() => { setDayOnly(Boolean(index)); setHighlight(null); setEditing(null) }}>{label}</button>
            ))}
          </div>
        )}
      </header>
      {routeData?.transport && (
        canEdit ? <TransportSettingsForm key={revision} settings={routeData.transport} pending={pending || updateState.isLoading} save={saveTransport} />
          : <p className="px-4 pb-3 text-sm text-muted sm:px-5">Default transport · {transportLabels[routeData.transport.mode]}</p>
      )}
      {notice && <p className="px-4 pb-3 text-sm sm:px-5" role="status">{notice}</p>}
      {routeData?.summary && routeData.transport && (
        <JourneySummary totals={routeData.summary} fuel={routeData.transport.fuel_type} byMode={routeData.by_mode} />
      )}
      {dayOnly && stops[0] && stops[0].day !== activeDay + 1 && (
        <p className="px-4 py-2 text-xs text-muted sm:px-5">Includes the journey into Day {activeDay + 1}. Trip tolls and parking appear in Whole trip.</p>
      )}
      {hasPoints && (
        <div ref={container} className="isolate h-[clamp(17rem,42vw,26rem)] bg-brand-50"
          role="region" aria-label="Interactive trip route map" />
      )}
      {(hasLegs || routeQuery.isError) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-2 text-sm text-muted sm:px-5">
          <p>
            {routeData?.summary
              ? showAttribution
                ? 'Solid lines follow routed paths. Dashed lines connect stops without route geometry.'
                : 'Dashed lines connect your stops. Open Directions for navigation.'
              : routeQuery.isFetching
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
      {!routeData?.summary && hasLegs && routedTotals.okCount > 0 && showAttribution && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule bg-sand px-4 py-2 text-sm sm:px-5">
          <span className="font-semibold text-brand-900">
            Estimated driving total: {formatDistance(routedTotals.distance)} · {formatDuration(routedTotals.duration)}
          </span>
          <span className="text-xs text-muted">Static road speeds (excludes live traffic)</span>
        </div>
      )}
      {stops.length ? (
        <ol className={`${editing === null ? 'max-h-72 overflow-y-auto' : ''} divide-y divide-rule px-4 sm:px-5`} aria-label="Route stops in order">
          {stops.map((stop, index) => {
            const previous = stops[index - 1]
            const dayDate = formatDayDate(startDate, stop.day - 1)
            const leg = matchedLegs.get(index)
            const mode = leg?.mode ?? 'car'
            const ModeIcon = transportIcons[mode]
            const identity = previous ? JSON.stringify([previous.day, previous.slug, stop.day, stop.slug]) : null
            const settings = routeData?.transport
            const hasLegStats = leg?.status === 'ok' && leg.distance_meters !== null && leg.duration_seconds !== null
            return (
              <li className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2" key={`${stop.day}-${stop.slug}-${stop.number}`}>
                <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{stop.number}</span>
                <div className="min-w-0 flex-1">
                  <span className="text-sm font-semibold wrap-anywhere text-brand-900">
                    {stop.name_en} <span className="font-normal text-muted">· Day {stop.day}{dayDate ? ` (${dayDate})` : ''}{!stop.point && ' · No map pin'}</span>
                  </span>
                  {previous && leg?.mode && (
                    <p className="text-xs text-muted">
                      <ModeIcon size={14} className="me-1 inline-block align-text-bottom" aria-hidden="true" />
                      {transportLabels[mode]} from {previous.name_en} · {legEstimate(leg)}<JourneyLegCost leg={leg} />
                    </p>
                  )}
                  {previous && !leg?.mode && hasLegStats && (
                    <span className="block text-xs text-muted">
                      From {previous.name_en}: Est. {formatDistance(leg.distance_meters!)} · {formatDuration(leg.duration_seconds!)}
                    </span>
                  )}
                  {previous && !leg?.mode && !hasLegStats && leg?.status === 'unavailable' && providerStatus !== 'disabled' && (
                    <span className="block text-xs text-muted">
                      Road route unavailable from {previous.name_en}
                    </span>
                  )}
                </div>
                {previous && (
                  <a className={`${textLink} text-sm`} href={directions(previous, stop, mode)} target="_blank" rel="noopener noreferrer"
                    aria-label={`${mode === 'car' ? 'Driving' : transportLabels[mode]} directions from ${previous.name_en} to ${stop.name_en} (opens Google Maps)`}>
                    Directions <ArrowUpRight size={15} aria-hidden="true" />
                  </a>
                )}
                {previous && leg?.mode && (
                  <div className="flex w-full flex-wrap gap-2 ps-8">
                    {previous.point && stop.point && (
                      <button className={textLink} type="button" aria-pressed={highlight === index}
                        onClick={() => setHighlight(highlight === index ? null : index)}>Highlight segment</button>
                    )}
                    {canEdit && settings && (
                      <button className={textLink} type="button" aria-expanded={editing === identity}
                        onClick={() => {
                          setEditing(editing === identity ? null : identity)
                          setHighlight(index)
                        }}>Edit segment</button>
                    )}
                    {canEdit && settings && editing === identity && (
                      <LegTransportForm key={revision} leg={leg} settings={settings} pending={pending || updateState.isLoading} save={saveTransport} />
                    )}
                  </div>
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
