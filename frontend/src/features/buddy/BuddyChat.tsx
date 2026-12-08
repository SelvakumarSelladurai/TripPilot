import { ArrowUpRight, Send } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import { Link } from 'react-router'

import { askBuddy } from '@/services/buddyService'
import type { BuddyRequest, BuddyResponse } from '@/types/buddy'

const messageLimit = 500

interface Turn {
  id: number
  request: BuddyRequest
  answer?: BuddyResponse
  failed?: boolean
}

export function BuddyChat({ prompts }: { prompts: string[] }) {
  const [message, setMessage] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [pending, setPending] = useState(false)
  const currentRequest = useRef<AbortController | null>(null)
  const messageInput = useRef<HTMLTextAreaElement>(null)
  const transcript = useRef<HTMLDivElement>(null)
  const nextTurn = useRef(0)

  useEffect(() => () => currentRequest.current?.abort(), [])

  useEffect(() => {
    const log = transcript.current
    if (log) log.scrollTop = log.scrollHeight
  }, [turns])

  async function send(turn: Turn) {
    if (currentRequest.current) return
    const controller = new AbortController()
    currentRequest.current = controller
    setPending(true)
    const updateTurn = (updated: Turn) => {
      setTurns((previous) => previous.map((entry) => entry.id === turn.id ? updated : entry))
    }

    try {
      const answer = await askBuddy(turn.request, controller.signal)
      updateTurn({ ...turn, answer, failed: false })
    } catch {
      if (!controller.signal.aborted) updateTurn({ ...turn, failed: true })
    } finally {
      currentRequest.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const question = message.trim()
    if (!question || currentRequest.current) return

    const lastGuides = turns.filter((turn) => turn.answer).at(-1)?.answer?.guides
    const request = {
      message: question,
      previous_destination_slug: lastGuides?.length === 1 ? lastGuides[0]?.slug : undefined,
    }
    const turn = { id: nextTurn.current++, request }
    setTurns((previous) => [...previous, turn])
    setMessage('')
    void send(turn)
  }

  function retry(turn: Turn) {
    if (currentRequest.current) return
    setTurns((previous) => previous.map((entry) => entry.id === turn.id ? { ...entry, failed: false } : entry))
    messageInput.current?.focus()
    void send(turn)
  }

  return (
    <section className="buddy-chat" aria-labelledby="buddy-chat-title">
      <h2 id="buddy-chat-title">Ask a travel question</h2>
      {turns.length === 0 && (
        <ul className="buddy-prompts" aria-label="Example questions">
          {prompts.map((prompt) => (
            <li key={prompt}>
              <button type="button" onClick={() => {
                setMessage(prompt)
                messageInput.current?.focus()
              }}>{prompt}</button>
            </li>
          ))}
        </ul>
      )}
      <div className="buddy-transcript" ref={transcript} role="log" aria-label="Conversation">
        {turns.map((turn) => (
          <div className="buddy-turn" key={turn.id}>
            <p className="buddy-question"><span className="sr-only">You: </span>{turn.request.message}</p>
            <div className="buddy-answer">
              {turn.answer ? (
                <>
                  <p><span className="sr-only">Travel Buddy: </span>{turn.answer.message}</p>
                  {turn.answer.guides.map((guide) => (
                    <div className="buddy-guide" key={guide.slug}>
                      <h3>{guide.name}</h3>
                      {guide.sections.map((section) => (
                        <div className="buddy-answer-section" key={section.title}>
                          <h4>{section.title}</h4>
                          <ul>{section.items.map((item) => <li key={item}>{item}</li>)}</ul>
                        </div>
                      ))}
                      <Link className="text-link" to={`/destinations/${guide.slug}`}>
                        {guide.name} guide <ArrowUpRight size={16} aria-hidden="true" />
                      </Link>
                    </div>
                  ))}
                </>
              ) : turn.failed ? (
                <>
                  <p>Travel Buddy couldn’t load an answer. Try again.</p>
                  <button className="button button--nav" type="button" disabled={pending} onClick={() => retry(turn)}>Retry</button>
                </>
              ) : <p>Checking the TripPilot guides…</p>}
            </div>
          </div>
        ))}
      </div>
      <form className="buddy-form" onSubmit={submit}>
        <label htmlFor="buddy-message">Your question</label>
        <textarea
          id="buddy-message"
          ref={messageInput}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          required
          rows={2}
          maxLength={messageLimit}
        />
        <button className="button button--forest" type="submit" disabled={pending || !message.trim()}>
          Send question <Send size={17} aria-hidden="true" />
        </button>
      </form>
    </section>
  )
}
