import { createContext, useContext } from 'react'

import type { BuddyRequest, BuddyResponse } from '@/types/buddy'
import type { Destination } from '@/types/destinations'

export interface BuddyTurn {
  id: number
  request: BuddyRequest
  answer?: BuddyResponse
  interrupted?: 'failed' | 'stopped'
}

interface BuddyConversation {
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
}

export const BuddyConversationContext = createContext<BuddyConversation | null>(null)

export function useBuddyConversation() {
  const conversation = useContext(BuddyConversationContext)
  if (!conversation) throw new Error('Buddy conversation requires its provider')
  return conversation
}
