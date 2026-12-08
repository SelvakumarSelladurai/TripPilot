export interface DestinationHighlights {
  top_attractions: string[]
  local_food: string[]
  temples_and_heritage: string[]
  shopping: string[]
  festivals: string[]
  local_experiences: string[]
  practical_travel_tips: string[]
}

export interface Destination {
  slug: string
  name_en: string
  name_ta: string
  district: string
  description: string
  best_time_to_visit: string
  aliases: string[]
  highlights: DestinationHighlights
}
