import { ArrowUpRight, Compass, Send, Sparkles } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import { Link } from 'react-router'

import { tripDraftPath } from '@/features/auth/signInNavigation'
import { askBuddy } from '@/services/buddyService'
import type { BuddyRequest, BuddyResponse } from '@/types/buddy'

const messageLimit = 500

const buddyPrompts = [
  'What should I do in Trichy?',
  'Where should I eat in Kovai?',
  'When should I visit Ooty?',
]

interface Turn {
  id: number
  request: BuddyRequest
  answer?: BuddyResponse
  failed?: boolean
}

export function BuddyChat({ panelOpen, onGuideNavigate }: {
  panelOpen?: boolean
  onGuideNavigate?: () => void
}) {
  const compact = panelOpen !== undefined
  const titleId = useId()
  const inputId = useId()
  const [message, setMessage] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [pending, setPending] = useState(false)
  const currentRequest = useRef<AbortController | null>(null)
  const messageInput = useRef<HTMLTextAreaElement>(null)
  const transcript = useRef<HTMLDivElement>(null)
  const chatBody = useRef<HTMLDivElement>(null)
  const nextTurn = useRef(0)

  useEffect(() => () => currentRequest.current?.abort(), [])

  useEffect(() => {
    if (panelOpen) messageInput.current?.focus({ preventScroll: true })
  }, [panelOpen])

  useEffect(() => {
    const log = compact ? chatBody.current : transcript.current
    if (log && turns.length) log.scrollTop = log.scrollHeight
  }, [turns, compact, panelOpen])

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

    const lastGuides = turns
      .filter((turn) => turn.answer && !turn.answer.preserve_destination_context)
      .at(-1)?.answer?.guides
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
    <section className="buddy-chat" aria-labelledby={titleId}>
      <div className="buddy-chat-body" ref={chatBody}>
        {(!compact || turns.length === 0) && (
          <div className="buddy-chat-welcome">
            {compact && (
              <span className="buddy-welcome-emblem" aria-hidden="true"><Compass size={28} /></span>
            )}
            <h2 id={titleId}>{compact ? 'Where are you headed?' : 'Ask a travel question'}</h2>
            {compact && <p>Ask about places to visit, local food, or when to go in Tamil Nadu.</p>}
            <Link className="text-link buddy-draft-link" to={tripDraftPath} onClick={onGuideNavigate}>
              Draft an itinerary <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        )}
        {compact && turns.length > 0 && <h2 id={titleId} className="sr-only">Travel conversation</h2>}
        {turns.length === 0 && (
          <ul className="buddy-prompts" aria-label="Example questions">
            {buddyPrompts.map((prompt) => (
              <li key={prompt}>
                <button type="button" onClick={() => {
                  setMessage(prompt)
                  messageInput.current?.focus()
                }}>
                  {prompt}
                  {compact && <ArrowUpRight size={15} aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="buddy-transcript" ref={transcript} role="log" aria-label="Conversation">
          {turns.map((turn) => (
            <div className="buddy-turn" key={turn.id}>
              <p className="buddy-question"><span className="sr-only">You: </span>{turn.request.message}</p>
              <div className="buddy-reply">
                <span className="buddy-emblem" aria-hidden="true"><Sparkles size={16} /></span>
                <div className="buddy-answer">
                  {turn.answer ? (
                    <>
                      <p><span className="sr-only">Travel Buddy: </span>{turn.answer.message}</p>
                      {turn.answer.offer_trip_draft && (
                        <Link className="text-link buddy-draft-link" to={tripDraftPath}
                          state={{ prompt: turn.request.message }} onClick={onGuideNavigate}>
                          Review trip draft <ArrowUpRight size={16} aria-hidden="true" />
                        </Link>
                      )}
                      {turn.answer.guides.map((guide) => (
                        <div className="buddy-guide" key={guide.slug}>
                          <h3>{guide.name}</h3>
                          {guide.sections.map((section) => (
                            <div className="buddy-answer-section" key={section.title}>
                              <h4>{section.title}</h4>
                              <ul>{section.items.map((item) => <li key={item}>{item}</li>)}</ul>
                            </div>
                          ))}
                          <Link className="text-link" to={`/destinations/${guide.slug}`} onClick={onGuideNavigate}>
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
                  ) : (
                    <div className="buddy-thinking" role="status">
                      <span>Travel Buddy is thinking</span>
                      <span className="buddy-thinking-dots" aria-hidden="true"><i /><i /><i /></span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <form className="buddy-form" onSubmit={submit}>
        <label htmlFor={inputId} className={compact ? 'sr-only' : undefined}>Your question</label>
        <textarea
          id={inputId}
          ref={messageInput}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }
          }}
          placeholder={compact ? 'Ask about your trip…' : undefined}
          required
          rows={compact ? 1 : 2}
          maxLength={messageLimit}
        />
        <button className="button button--forest" type="submit" disabled={pending || !message.trim()}>
          <span className={compact ? 'sr-only' : undefined}>Send question</span>
          <Send size={17} aria-hidden="true" />
        </button>
      </form>
    </section>
  )
}
