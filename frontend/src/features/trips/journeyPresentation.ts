import { Bike, Bus, CarFront, Footprints, TrainFront } from 'lucide-react'

import type { FuelType, JourneyLeg, TransportMode } from '@/types/transport'

export const transportLabels: Record<TransportMode, string> = {
  car: 'Car', motorcycle: 'Motorcycle', bus: 'Bus', train: 'Train', bicycle: 'Bicycle', walking: 'Walking',
}

export const transportIcons = {
  car: CarFront, motorcycle: Bike, bus: Bus, train: TrainFront, bicycle: Bike, walking: Footprints,
}

export const fuelUnits: Record<FuelType, string> = {
  petrol: 'L', diesel: 'L', cng: 'kg', electric: 'kWh',
}

export function formatDistance(meters: number) {
  if (meters < 1000) return `${Math.round(meters)} m`
  const km = meters / 1000
  return km >= 100 ? `${Math.round(km)} km` : `${Number(km.toFixed(1))} km`
}

export function formatDuration(seconds: number) {
  if (seconds === 0) return '0 min'
  if (seconds < 60) return '< 1 min'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  return remainder ? `${hours}h ${remainder}m` : `${hours}h`
}

export function legEstimate(leg: JourneyLeg) {
  const distance = leg.distance_meters === null ? 'Distance unavailable' : formatDistance(leg.distance_meters)
  const duration = leg.duration_seconds === null ? 'Time unavailable' : formatDuration(leg.duration_seconds)
  const distanceLabel = leg.distance_source === 'straight_line' ? ' straight-line'
    : leg.distance_source === 'manual' ? ' entered' : ''
  const timeLabel = leg.duration_source === 'manual' ? ' entered' : ''
  return `${distance}${distanceLabel} · ${duration}${timeLabel}`
}

