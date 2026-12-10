import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { askBuddy } from '@/services/buddyService'
import type { Destination } from '@/types/destinations'

import { BuddyConversationContext } from './conversation'
import type { BuddyTurn } from './conversation'

const contextLimit = 5

export function BuddyConversationProvider({ children, state, regionName, destination }: {
  children: ReactNode
  state: string
  regionName?: string
  destination?: Destination
}) {
  const [message, setMessage] = useState('')
  const [turns, setTurns] = useState<BuddyTurn[]>([])
  const [pending, setPending] = useState(false)
  const current = useRef<{ controller: AbortController; turn: BuddyTurn } | null>(null)
  const nextTurn = useRef(0)
  const followUp = turns.filter((turn) => turn.answer && !turn.answer.preserve_destination_context).at(-1)?.answer

  useEffect(() => () => current.current?.controller.abort(), [])

  function replaceTurn(turn: BuddyTurn) {
    setTurns((previous) => previous.map((entry) => entry.id === turn.id ? turn : entry))
  }

  async function send(turn: BuddyTurn) {
    const controller = new AbortController()
    current.current = { controller, turn }
    setPending(true)

    try {
      const answer = await askBuddy(turn.request, controller.signal)
      if (!controller.signal.aborted) replaceTurn({ ...turn, answer })
    } catch {
      if (!controller.signal.aborted) replaceTurn({ ...turn, interrupted: 'failed' })
    } finally {
      if (current.current?.controller === controller) {
        current.current = null
        setPending(false)
      }
    }
  }

  function ask(question: string) {
    const cleaned = question.trim()
    if (!cleaned || current.current) return

    const slugs = followUp ? followUp.guides.map(({ slug }) => slug) : destination ? [destination.slug] : []
    const turn = {
      id: nextTurn.current++,
      request: {
        message: cleaned,
        previous_destination_slug: slugs.length === 1 ? slugs[0] : undefined,
        previous_destination_slugs: slugs.length > 1 && slugs.length <= contextLimit ? slugs : undefined,
      },
    }
    setTurns((previous) => [...previous, turn])
    // A suggestion can be sent while the traveler is still composing another question.
    if (cleaned === message.trim()) setMessage('')
    void send(turn)
  }

  function retry(turn: BuddyTurn) {
    if (current.current) return
    const retried = { ...turn, interrupted: undefined }
    replaceTurn(retried)
    void send(retried)
  }

  function stop() {
    const active = current.current
    if (!active) return
    active.controller.abort()
    current.current = null
    setPending(false)
    replaceTurn({ ...active.turn, interrupted: 'stopped' })
  }

  function reset() {
    stop()
    setTurns([])
    setMessage('')
  }

  return (
    <BuddyConversationContext.Provider value={{
      turns, message, setMessage, pending, followUp, state, regionName,
      destination, ask, retry, stop, reset,
    }}>
      {children}
    </BuddyConversationContext.Provider>
  )
}
