export interface TripSummary {
  id: string
  title: string
  day_count: number
  stop_count: number
}

export interface TripStop {
  slug: string
  name_en: string
  state: string
}

export interface TripDetail extends TripSummary {
  revision: number
  days: TripStop[][]
}

export interface TripCreate {
  title: string
  day_count: number
}

export interface TripUpdate {
  title: string
  revision: number
  days: string[][]
}
