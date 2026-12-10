export interface BuddyRequest {
  message: string
  previous_destination_slug?: string
  previous_destination_slugs?: string[]
}

export interface BuddyGuide {
  slug: string
  name: string
  sections: { title: string; items: string[] }[]
}

export interface BuddyResponse {
  message: string
  preserve_destination_context?: boolean
  offer_trip_draft?: boolean
  suggested_topics?: string[]
  guides: BuddyGuide[]
}

export interface BuddyConversationSummary {
  id: string
  title: string
  turn_count: number
  updated_at: string
}

export interface BuddySavedTurn {
  id: string
  position: number
  request: BuddyRequest
  answer: BuddyResponse
  created_at: string
}

export interface BuddyConversationDetail extends BuddyConversationSummary {
  created_at: string
  turns: BuddySavedTurn[]
}

export interface BuddyTurnResult {
  conversation: BuddyConversationSummary
  turn: BuddySavedTurn
}
