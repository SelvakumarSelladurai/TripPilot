import type { TripRoadRoute, TripRouteLeg } from './trips'

export type TransportMode = 'car' | 'motorcycle' | 'bus' | 'train' | 'bicycle' | 'walking'
export type FuelType = 'petrol' | 'diesel' | 'cng' | 'electric'
export type EstimateSource = 'provider' | 'straight_line' | 'manual' | 'unavailable'

export type LegIdentity = Pick<TripRouteLeg, 'from_day' | 'to_day' | 'from_slug' | 'to_slug'>

export interface LegOverride extends LegIdentity {
  mode: TransportMode
  distance_km: string | null
  duration_minutes: number | null
  fare_per_person: string | null
}

export interface TransportSettings {
  mode: TransportMode
  vehicle_name: string | null
  fuel_type: FuelType
  efficiency: string | null
  energy_price: string | null
  travelers: number
  tolls: string
  parking: string
  overrides: LegOverride[]
}

export interface JourneyLeg extends TripRouteLeg {
  mode?: TransportMode
  distance_source?: EstimateSource
  duration_source?: EstimateSource
  fuel_units?: string | null
  energy_cost?: string | null
  fare_cost?: string | null
}

export type ScheduleLeg = LegIdentity & Pick<JourneyLeg, 'duration_seconds' | 'duration_source'>

export interface JourneyTotals {
  segment_count: number
  distance_meters: number | null
  duration_seconds: number | null
  distance_partial: boolean
  duration_partial: boolean
  includes_straight_line: boolean
  fuel_units: string | null
  energy_cost: string | null
  fare_cost: string | null
  tolls: string
  parking: string
  total_cost: string | null
  cost_per_person: string | null
  cost_partial: boolean
}

export interface JourneyRoute extends TripRoadRoute {
  revision?: number
  legs: JourneyLeg[]
  transport?: TransportSettings
  summary?: JourneyTotals
  by_mode?: Partial<Record<TransportMode, JourneyTotals>>
}
