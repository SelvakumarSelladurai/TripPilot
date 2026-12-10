export interface BuddyRequest {
  message: string
  previous_destination_slug?: string
  previous_destination_slugs?: string[]
}

export interface BuddyResponse {
  message: string
  preserve_destination_context?: boolean
  offer_trip_draft?: boolean
  suggested_topics?: string[]
  guides: {
    slug: string
    name: string
    sections: { title: string; items: string[] }[]
  }[]
}
