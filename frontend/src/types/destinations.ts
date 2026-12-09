export interface DestinationHighlights {
  top_attractions: string[]
  local_food: string[]
  temples_and_heritage: string[]
  shopping: string[]
  festivals: string[]
  local_experiences: string[]
  practical_travel_tips: string[]
}

export interface DestinationSummary {
  slug: string
  name_en: string
  name_ta: string | null
  state: string
  district: string
  description: string
}

export interface Destination extends DestinationSummary {
  best_time_to_visit: string | null
  aliases: string[]
  highlights: DestinationHighlights
}

export interface DestinationRegion {
  slug: string
  name: string
  kind: 'state' | 'union-territory'
}
