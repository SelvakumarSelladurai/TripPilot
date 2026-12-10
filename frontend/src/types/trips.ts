interface TripOverview {
  title: string
  day_count: number
  stop_count: number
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
}

export interface TripItinerary extends TripOverview {
  days: TripStop[][]
}

export interface TripDetail extends TripSummary, TripItinerary {
  revision: number
}

export interface TripShare {
  token: string | null
}

export interface TripCreate {
  title: string
  day_count: number
  days?: string[][]
}

export interface TripUpdate {
  title: string
  revision: number
  days: string[][]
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
