import type { FuelType, JourneyLeg, JourneyTotals, TransportMode } from '@/types/transport'

import { formatDistance, formatDuration, fuelUnits, transportLabels } from './journeyPresentation'

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export function JourneySummary({ totals, fuel, byMode = {} }: {
  totals: JourneyTotals
  fuel: FuelType
  byMode?: Partial<Record<TransportMode, JourneyTotals>>
}) {
  if (!totals.segment_count && totals.total_cost === null) return null

  const metrics = [
    ['Total distance', totals.distance_meters === null ? 'Unavailable' : formatDistance(totals.distance_meters)],
    ['Travel time', totals.duration_seconds === null ? 'Unavailable' : formatDuration(totals.duration_seconds)],
    ['Estimated cost', totals.total_cost === null ? 'Unavailable' : currency.format(Number(totals.total_cost))],
  ]
  const breakdown = [
    ['Fuel or charging', totals.energy_cost],
    ['Tickets', totals.fare_cost],
    ['Tolls', Number(totals.tolls) ? totals.tolls : null],
    ['Parking', Number(totals.parking) ? totals.parking : null],
    ['Per traveler', totals.cost_per_person],
  ]
  return (
    <div className="grid gap-3 bg-sand/60 px-4 py-4 sm:px-5" aria-label="Journey summary">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {metrics.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs font-semibold text-muted">{label}</dt>
            <dd className="mt-1 text-lg font-bold text-brand-900">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted">
        {totals.segment_count} {totals.segment_count === 1 ? 'segment' : 'segments'}
        {totals.includes_straight_line && ' · Includes straight-line distances'}
        {totals.distance_partial || totals.duration_partial || totals.cost_partial ? ' · Some estimates are incomplete' : ''}
      </p>
      {totals.fuel_units !== null && (
        <p className="text-sm text-brand-900">Estimated fuel or energy · {totals.fuel_units} {fuelUnits[fuel]}</p>
      )}
      {totals.total_cost !== null && (
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {breakdown.map(([label, value]) => value !== null && (
            <div className="flex gap-1" key={label}>
              <dt>{label}</dt><dd className="font-semibold">{currency.format(Number(value))}</dd>
            </div>
          ))}
        </dl>
      )}
      {Object.keys(byMode).length > 1 && (
        <dl className="grid gap-1 border-t border-rule pt-2 text-xs text-muted">
          {Object.entries(byMode).map(([mode, total]) => (
            <div className="flex flex-wrap gap-x-2" key={mode}>
              <dt className="font-semibold">{transportLabels[mode as TransportMode]}</dt>
              <dd>{total.distance_meters === null ? 'Distance unavailable' : formatDistance(total.distance_meters)} · {total.duration_seconds === null ? 'Time unavailable' : formatDuration(total.duration_seconds)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

export function JourneyLegCost({ leg }: { leg: JourneyLeg }) {
  const amount = leg.energy_cost ?? leg.fare_cost
  return amount == null ? null : <> · {currency.format(Number(amount))}{leg.fare_cost != null ? ' entered fare total' : ''}</>
}
