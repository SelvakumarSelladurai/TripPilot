import { useState, type SubmitEvent } from 'react'

import type { FuelType, LegIdentity, TransportMode, TransportSettings } from '@/types/transport'
import { btnForest, btnNav, tripInput, tripSelect } from '@/utils/ui'

import { fuelUnits, transportIcons, transportLabels } from './journeyPresentation'

const fuelLabels = { petrol: 'Petrol', diesel: 'Diesel', cng: 'CNG', electric: 'Electric' }
const modes = Object.keys(transportLabels) as TransportMode[]
const ownVehicle = (mode: TransportMode) => mode === 'car' || mode === 'motorcycle'
const textValue = (form: FormData, name: string) => String(form.get(name) ?? '').trim() || null

type SaveSettings = (settings: TransportSettings) => Promise<boolean>

function AmountField({ label, name, value, min = 0, max = 99999999.99, step = 0.01 }: {
  label: string
  name: string
  value: string | number | null
  min?: number
  max?: number
  step?: number
}) {
  return (
    <label className="grid gap-1 text-sm font-semibold">
      {label}
      <input className={tripInput} name={name} type="number" inputMode="decimal" min={min} max={max} step={step} defaultValue={value ?? ''} />
    </label>
  )
}

export function TransportSettingsForm({ settings, pending, save }: {
  settings: TransportSettings
  pending: boolean
  save: SaveSettings
}) {
  const [mode, setMode] = useState(settings.mode)
  const [fuel, setFuel] = useState(settings.fuel_type)
  const showVehicle = ownVehicle(mode) || settings.overrides.some((leg) => ownVehicle(leg.mode))

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void save({
      ...settings,
      mode,
      travelers: Number(form.get('travelers')),
      ...(showVehicle && {
        vehicle_name: textValue(form, 'vehicle'),
        fuel_type: fuel,
        efficiency: textValue(form, 'efficiency'),
        energy_price: textValue(form, 'price'),
        tolls: textValue(form, 'tolls') ?? '0',
        parking: textValue(form, 'parking') ?? '0',
      }),
    })
  }

  return (
    <form onSubmit={submit} className="px-4 py-3 sm:px-5" aria-label="Transport settings">
      <fieldset disabled={pending} className="grid gap-3">
        <legend className="mb-2 text-sm font-semibold">Default transport</legend>
        <div className="flex flex-wrap gap-2">
          {modes.map((item) => {
            const Icon = transportIcons[item]
            return (
              <label key={item} className={`${btnNav} cursor-pointer has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:focus-visible]:outline-2`}>
                <input className="sr-only" name="default-mode" type="radio" checked={mode === item} onChange={() => setMode(item)} />
                <Icon size={16} aria-hidden="true" /> {transportLabels[item]}
              </label>
            )
          })}
        </div>
        <details className="border-t border-rule pt-2">
          <summary className="cursor-pointer py-1 text-sm font-semibold text-brand-900">Vehicle and costs</summary>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-semibold">
              Travelers
              <input className={tripInput} type="number" name="travelers" min={1} max={100} required defaultValue={settings.travelers} />
            </label>
            {showVehicle && <>
              <label className="grid gap-1 text-sm font-semibold">
                Vehicle name (optional)
                <input className={tripInput} name="vehicle" maxLength={80} defaultValue={settings.vehicle_name ?? ''} />
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                Fuel type
                <select className={tripSelect} value={fuel} onChange={(event) => setFuel(event.target.value as FuelType)}>
                  {Object.entries(fuelLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <AmountField label={`Efficiency (km/${fuelUnits[fuel]})`} name="efficiency" value={settings.efficiency} min={0.01} max={1000} />
              <AmountField label={`Price (₹/${fuelUnits[fuel]})`} name="price" value={settings.energy_price} />
              <AmountField label="Trip tolls (₹)" name="tolls" value={settings.tolls} />
              <AmountField label="Trip parking (₹)" name="parking" value={settings.parking} />
            </>}
          </div>
        </details>
        <button className={`${btnForest} justify-self-start`} type="submit">Save transport settings</button>
      </fieldset>
    </form>
  )
}

function sameLeg(left: LegIdentity, right: LegIdentity) {
  return left.from_day === right.from_day && left.from_slug === right.from_slug
    && left.to_day === right.to_day && left.to_slug === right.to_slug
}

export function LegTransportForm({ leg, settings, pending, save }: {
  leg: LegIdentity
  settings: TransportSettings
  pending: boolean
  save: SaveSettings
}) {
  const existing = settings.overrides.find((item) => sameLeg(item, leg))
  const [mode, setMode] = useState(existing?.mode ?? settings.mode)
  const hasFare = mode === 'bus' || mode === 'train'

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const minutes = textValue(form, 'minutes')
    void save({
      ...settings,
      overrides: [...settings.overrides.filter((item) => !sameLeg(item, leg)), {
        from_day: leg.from_day, from_slug: leg.from_slug,
        to_day: leg.to_day, to_slug: leg.to_slug, mode,
        distance_km: textValue(form, 'distance'),
        duration_minutes: minutes ? Number(minutes) : null,
        fare_per_person: hasFare ? textValue(form, 'fare') : null,
      }],
    })
  }

  return (
    <form onSubmit={submit} className="w-full rounded-xl border border-rule bg-sand/40 p-3">
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">
          Segment transport
          <select className={tripSelect} value={mode} onChange={(event) => setMode(event.target.value as TransportMode)}>
            {modes.map((item) => <option key={item} value={item}>{transportLabels[item]}</option>)}
          </select>
        </label>
        <AmountField label="Manual distance (km)" name="distance" value={existing?.distance_km ?? null} min={0.01} max={50000} />
        <AmountField label="Manual travel time (minutes)" name="minutes" value={existing?.duration_minutes ?? null} min={1} max={100000} step={1} />
        {hasFare && <AmountField label="Fare per traveler (₹)" name="fare" value={existing?.fare_per_person ?? null} />}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button type="submit" className={btnForest}>Save segment</button>
          {existing && <button type="button" className={btnNav} onClick={() => void save({
            ...settings, overrides: settings.overrides.filter((item) => !sameLeg(item, leg)),
          })}>Use trip default</button>}
        </div>
      </fieldset>
    </form>
  )
}
