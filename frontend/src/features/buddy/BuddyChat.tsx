import { ArrowUpRight, Compass, Send, Sparkles } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import { Link } from 'react-router'

import { tripDraftPath } from '@/features/auth/signInNavigation'
import { askBuddy } from '@/services/buddyService'
import type { BuddyRequest, BuddyResponse } from '@/types/buddy'
import { btnForest, btnNav, textLink } from '@/utils/ui'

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
    <section
      className={compact
        ? 'grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto] rounded-b-[1.1rem] bg-paper'
        : 'card block min-w-0 rounded-panel border border-rule bg-paper p-[clamp(1rem,3vw,2rem)]'}
      aria-labelledby={titleId}
    >
      <div
        className={compact
          ? 'overflow-y-auto overscroll-y-contain bg-[radial-gradient(ellipse_at_88%_0%,rgb(245_229_189/55%),transparent_42%),radial-gradient(ellipse_at_0%_35%,var(--color-brand-50),transparent_45%)] bg-paper px-4 py-[0.8rem]'
          : undefined}
        ref={chatBody}
      >
        {(!compact || turns.length === 0) && (
          <div className={compact ? 'grid justify-items-start gap-[0.55rem] pt-[clamp(0.5rem,3vh,1.5rem)]' : undefined}>
            {compact && (
              <span
                className="mb-[0.15rem] grid size-[3.25rem] place-items-center rounded-[1.1rem] border border-saffron-100 bg-[linear-gradient(150deg,var(--color-saffron-100),var(--color-brand-100))] text-brand-700"
                aria-hidden="true"
              >
                <Compass size={28} />
              </span>
            )}
            <h2
              className={compact ? 'text-[clamp(1.65rem,5vw,2rem)]' : 'text-[clamp(1.65rem,3vw,2.35rem)]'}
              id={titleId}
            >
              {compact ? 'Where are you headed?' : 'Ask a travel question'}
            </h2>
            {compact && <p className="text-muted">Ask about places to visit, local food, or when to go in Tamil Nadu.</p>}
            <Link className={`${textLink} mt-[0.4rem]`} to={tripDraftPath} onClick={onGuideNavigate}>
              Draft an itinerary <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        )}
        {compact && turns.length > 0 && <h2 id={titleId} className="sr-only">Travel conversation</h2>}
        {turns.length === 0 && (
          <ul className={`my-4 ${compact ? 'grid' : 'flex flex-wrap'} gap-2`} aria-label="Example questions">
            {buddyPrompts.map((prompt) => (
              <li key={prompt}>
                <button
                  className={compact
                    ? 'flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-rule bg-paper px-3 py-[0.4rem] text-start text-brand-700 hover:bg-brand-50'
                    : 'min-h-11 rounded-[0.55rem] border border-rule px-3 py-[0.4rem] text-start text-brand-700 hover:bg-brand-50'}
                  type="button"
                  onClick={() => {
                    setMessage(prompt)
                    messageInput.current?.focus()
                  }}
                >
                  {prompt}
                  {compact && <ArrowUpRight className="shrink-0 text-brand-600" size={15} aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div
          className={compact
            ? 'overflow-visible wrap-anywhere'
            : 'max-h-[min(54vh,33rem)] overflow-y-auto wrap-anywhere not-empty:my-4'}
          ref={transcript}
          role="log"
          aria-label="Conversation"
        >
          {turns.map((turn) => (
            <div className="grid gap-[0.65rem] py-2" key={turn.id}>
              <div className="chat chat-end p-0">
                <p className="chat-bubble max-w-[92%] rounded-[0.9rem] rounded-br-[0.25rem] bg-[linear-gradient(135deg,var(--color-brand-700),var(--color-brand-900))] px-[0.8rem] py-[0.55rem] whitespace-pre-wrap text-paper before:hidden">
                  <span className="sr-only">You: </span>{turn.request.message}
                </p>
              </div>
              <div className="chat chat-start grid-cols-[auto_minmax(0,1fr)] items-start gap-2 p-0">
                <span
                  className="chat-image grid size-8 place-items-center self-start rounded-[0.65rem] bg-[linear-gradient(145deg,var(--color-saffron-100),var(--color-brand-100))] text-brand-900"
                  aria-hidden="true"
                >
                  <Sparkles size={16} />
                </span>
                <div className="chat-bubble w-full min-w-0 max-w-full justify-self-start rounded-[0.9rem] rounded-tl-[0.25rem] border border-brand-100 bg-[linear-gradient(150deg,var(--color-brand-50),var(--color-paper))] p-3 text-ink before:hidden">
                  {turn.answer ? (
                    <>
                      <p><span className="sr-only">Travel Buddy: </span>{turn.answer.message}</p>
                      {turn.answer.offer_trip_draft && (
                        <Link className={`${textLink} mt-[0.4rem]`} to={tripDraftPath}
                          state={{ prompt: turn.request.message }} onClick={onGuideNavigate}>
                          Review trip draft <ArrowUpRight size={16} aria-hidden="true" />
                        </Link>
                      )}
                      {turn.answer.guides.map((guide) => (
                        <div className="mt-[0.7rem] rounded-[0.65rem] border border-brand-100 bg-paper p-[0.65rem]" key={guide.slug}>
                          <h3 className={compact ? 'text-[1.3rem]' : 'text-[1.45rem]'}>{guide.name}</h3>
                          {guide.sections.map((section) => (
                            <div className="mt-[0.55rem]" key={section.title}>
                              <h4 className="font-bold">{section.title}</h4>
                              <ul className="list-disc ps-[1.2rem]">
                                {section.items.map((item) => <li key={item}>{item}</li>)}
                              </ul>
                            </div>
                          ))}
                          <Link className={`${textLink} mt-[0.35rem]`} to={`/destinations/${guide.slug}`} onClick={onGuideNavigate}>
                            {guide.name} guide <ArrowUpRight size={16} aria-hidden="true" />
                          </Link>
                        </div>
                      ))}
                    </>
                  ) : turn.failed ? (
                    <>
                      <p>Travel Buddy couldn’t load an answer. Try again.</p>
                      <button className={`${btnNav} mt-2`} type="button" disabled={pending} onClick={() => retry(turn)}>Retry</button>
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 text-[0.91rem] font-semibold text-brand-700" role="status">
                      <span>Travel Buddy is thinking</span>
                      <span className="buddy-thinking-dots inline-flex items-center gap-[0.23rem]" aria-hidden="true">
                        <i className="size-[0.33rem] rounded-full bg-current animate-buddy-dot motion-reduce:animate-none" />
                        <i className="size-[0.33rem] rounded-full bg-current animate-buddy-dot [animation-delay:0.15s] motion-reduce:animate-none" />
                        <i className="size-[0.33rem] rounded-full bg-current animate-buddy-dot [animation-delay:0.3s] motion-reduce:animate-none" />
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <form
        className={compact
          ? 'grid grid-cols-[minmax(0,1fr)_auto] items-end gap-[0.45rem] rounded-b-[1.1rem] border-t border-rule bg-ivory px-[0.8rem] py-[0.65rem]'
          : 'mt-4 grid gap-[0.6rem]'}
        onSubmit={submit}
      >
        <label htmlFor={inputId} className={compact ? 'sr-only' : 'font-bold'}>Your question</label>
        <textarea
          className={compact
            ? 'textarea textarea-bordered min-h-[2.8rem] max-h-24 w-full min-w-0 resize-none rounded-lg border-brand-500 bg-paper p-[0.65rem] text-base text-ink focus:border-brand-600 focus:outline-none'
            : 'textarea textarea-bordered min-h-12 w-full resize-y rounded-lg border-brand-500 bg-paper px-[0.7rem] py-[0.55rem] text-base text-ink focus:border-brand-600 focus:outline-none'}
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
        <button
          className={`${btnForest} disabled:cursor-default disabled:opacity-60 ${compact ? 'h-[2.8rem] min-h-0 w-[2.8rem] justify-center p-0' : 'justify-self-end'}`}
          type="submit"
          disabled={pending || !message.trim()}
        >
          <span className={compact ? 'sr-only' : undefined}>Send question</span>
          <Send size={17} aria-hidden="true" />
        </button>
      </form>
    </section>
  )
}
