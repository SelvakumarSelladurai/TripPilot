export interface BuddyRequest {
  message: string
  previous_destination_slug?: string
}

export interface BuddyResponse {
  message: string
  preserve_destination_context?: boolean
  offer_trip_draft?: boolean
  guides: {
    slug: string
    name: string
    sections: { title: string; items: string[] }[]
  }[]
}
