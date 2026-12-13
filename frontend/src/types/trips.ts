import type { ExpenseSummary } from './expenses'
import type { FuelType, JourneyTotals, ScheduleLeg } from './transport'

interface TripOverview {
  title: string
  day_count: number
  stop_count: number
  start_date?: string | null
}

export type TripAccessRole = 'owner' | 'editor' | 'viewer'
export type CollaboratorRole = 'viewer' | 'editor'
export type CollaboratorStatus = 'pending' | 'accepted'

export interface TripSummary extends TripOverview {
  id: string
  access_role: TripAccessRole
  owner_username: string
}

export interface TripStop {
  slug: string
  name_en: string
  state: string
  planned_time?: string | null
  note?: string | null
  visit_duration_minutes?: number | null
}

export interface TripStopInput {
  slug: string
  planned_time?: string | null
  note?: string | null
  visit_duration_minutes?: number | null
}

export interface TripChecklistItem {
  label: string
  completed: boolean
}

export type ItineraryBudget = Pick<ExpenseSummary, 'spent_paise' | 'category_paise' | 'balances_paise' | 'suggestions'> & {
  budget_paise?: number | null
}

export interface SharedItinerary extends TripItinerary {
  budget?: ItineraryBudget
}

export interface TripItinerary extends TripOverview {
  days: TripStop[][]
  checklist?: TripChecklistItem[] | null
}

export interface TripDetail extends TripSummary, TripItinerary {
  checklist: TripChecklistItem[]
  revision: number
  day_start_times?: (string | null)[]
}

export interface OfflineTripSnapshot {
  id: string
  username: string
  refreshedAt: string
  trip: TripDetail
  journey?: { totals: JourneyTotals; fuel: FuelType; scheduleLegs?: ScheduleLeg[] }
}

export interface TripShare {
  token: string | null
  share_notes: boolean
  share_checklist: boolean
  share_budget: boolean
}

export interface TripShareUpdate {
  share_notes?: boolean
  share_checklist?: boolean
  share_budget?: boolean
}

export interface TripCreate {
  title: string
  day_count: number
  days?: (string | TripStopInput)[][]
  start_date?: string | null
  day_start_times?: (string | null)[]
  checklist?: TripChecklistItem[]
}

export interface TripUpdate {
  title: string
  revision: number
  days: (string | TripStopInput)[][]
  start_date?: string | null
  day_start_times?: (string | null)[]
  checklist?: TripChecklistItem[]
}


export interface TripDraftRequest {
  prompt: string
  state?: string
  day_count?: number
  saved_only?: boolean
}

export interface TripDraft {
  status: 'draft'
  source: 'gemini' | 'catalog'
  title: string
  state: string
  saved_only: boolean
  days: TripStop[][]
  options: TripStop[]
}

export type TripDraftResponse = TripDraft | { status: 'needs_input'; message: string }

export interface TripCollaborator {
  username: string
  role: CollaboratorRole
  status: CollaboratorStatus
  created_at: string
}

export interface TripInvitation extends TripOverview {
  trip_id: string
  owner_username: string
  role: CollaboratorRole
  created_at: string
}

export type RouteLegStatus = 'ok' | 'unavailable'
export type RouteProviderStatus = 'ok' | 'partial' | 'unavailable' | 'disabled'

export interface TripRouteLeg {
  from_slug: string
  to_slug: string
  from_day: number
  to_day: number
  status: RouteLegStatus
  distance_meters: number | null
  duration_seconds: number | null
  geometry: [number, number][] | null
}

export interface TripRoadRoute {
  provider: 'openrouteservice' | null
  provider_status: RouteProviderStatus
  legs: TripRouteLeg[]
}
