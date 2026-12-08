export interface BuddyRequest {
  message: string
  previous_destination_slug?: string
}

export interface BuddyResponse {
  message: string
  guides: {
    slug: string
    name: string
    sections: { title: string; items: string[] }[]
  }[]
}
