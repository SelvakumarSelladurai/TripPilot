import { createContext, useContext } from 'react'

import type { BuddyConversationSummary, BuddyRequest, BuddyResponse } from '@/types/buddy'
import type { Destination } from '@/types/destinations'

export interface BuddyTurn {
  id: string
  request: BuddyRequest
  answer?: BuddyResponse
  interrupted?: 'failed' | 'stopped'
}

interface BuddyConversation {
  signedIn: boolean
  username: string | null
  sessionExpired: boolean
  conversations: BuddyConversationSummary[]
  conversationsLoading: boolean
  conversationsError: string | null
  activeConversationId: string | null
  activeConversationTitle: string | null
  conversationLoading: boolean
  conversationError: string | null
  pendingConversationIds: string[]
  turns: BuddyTurn[]
  message: string
  setMessage: (message: string) => void
  pending: boolean
  followUp: BuddyResponse | undefined
  state: string
  regionName?: string
  destination?: Destination
  ask: (question: string) => void
  retry: (turn: BuddyTurn) => void
  stop: () => void
  reset: () => void
  refreshConversations: () => Promise<void>
  resumeConversation: (conversationId: string) => Promise<void>
  renameConversation: (conversationId: string, title: string) => Promise<string | null>
  deleteConversation: (conversationId: string) => Promise<string | null>
}

export const BuddyConversationContext = createContext<BuddyConversation | null>(null)

export function useBuddyConversation() {
  const conversation = useContext(BuddyConversationContext)
  if (!conversation) throw new Error('Buddy conversation requires its provider')
  return conversation
}
