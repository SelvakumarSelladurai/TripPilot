interface TripOverview {
  title: string
  day_count: number
  stop_count: number
  start_date?: string | null
}

export interface TripSummary extends TripOverview {
  id: string
}

export interface TripStop {
  slug: string
  name_en: string
  state: string
  planned_time?: string | null
  note?: string | null
}

export interface TripStopInput {
  slug: string
  planned_time?: string | null
  note?: string | null
}

export interface TripChecklistItem {
  label: string
  completed: boolean
}

export interface TripItinerary extends TripOverview {
  days: TripStop[][]
  checklist?: TripChecklistItem[] | null
}

export interface TripDetail extends TripSummary, TripItinerary {
  checklist: TripChecklistItem[]
  revision: number
}

export interface TripShare {
  token: string | null
  share_notes: boolean
  share_checklist: boolean
}

export interface TripShareUpdate {
  share_notes?: boolean
  share_checklist?: boolean
}

export interface TripCreate {
  title: string
  day_count: number
  days?: (string | TripStopInput)[][]
  start_date?: string | null
  checklist?: TripChecklistItem[]
}

export interface TripUpdate {
  title: string
  revision: number
  days: (string | TripStopInput)[][]
  start_date?: string | null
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
