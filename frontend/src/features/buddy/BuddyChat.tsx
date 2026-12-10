import { ArrowDown, ArrowLeft, ArrowUpRight, Compass, Expand, History, LoaderCircle, MapPin, MessageSquarePlus, RotateCcw, Send, Sparkles, Square, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'

import { signInFor, tripDraftPath } from '@/features/auth/signInNavigation'
import { useGetDestinationsQuery } from '@/features/destinations/destinationsApi'
import { defaultDestinationState } from '@/features/destinations/search'
import { btnForest, btnNav, textLink } from '@/utils/ui'

import { BuddyConversationList } from './BuddyConversationList'
import { BuddyReply } from './BuddyReply'
import { useBuddyConversation } from './conversation'

const messageLimit = 500
const samplePrompts = [
  'What should I do in Trichy?',
  'Where should I eat in Kovai?',
  'When should I visit Ooty?',
]
const headerAction = 'grid size-11 shrink-0 place-items-center rounded-xl text-paper transition-[background-color,transform] duration-200 hover:bg-white/12 motion-safe:active:scale-95 focus-visible:outline-saffron-100 disabled:opacity-45'

export function BuddyChat({ fullChatPath, onMinimize }: {
  fullChatPath?: string
  onMinimize?: () => void
}) {
  const {
    signedIn,
    sessionExpired,
    conversations,
    conversationsLoading,
    conversationsError,
    activeConversationId,
    activeConversationTitle,
    conversationLoading,
    conversationError,
    turns,
    message,
    setMessage,
    pending,
    followUp,
    state,
    regionName,
    destination,
    ask,
    retry,
    stop,
    reset,
    resumeConversation,
  } = useBuddyConversation()
  const { pathname, search } = useLocation()
  const compact = fullChatPath !== undefined
  const titleId = useId()
  const inputId = useId()
  const hintId = useId()
  const messageInput = useRef<HTMLTextAreaElement>(null)
  const scrollArea = useRef<HTMLDivElement>(null)
  const latestReply = useRef<HTMLDivElement>(null)
  const followScroll = useRef(true)
  const [awayState, setAwayState] = useState<{ key: string | null; away: boolean }>({
    key: activeConversationId,
    away: false,
  })
  const [showHistory, setShowHistory] = useState(false)
  const awayFromLatest = awayState.key === activeConversationId && awayState.away
  const { currentData: places } = useGetDestinationsQuery({ state }, {
    skip: Boolean(destination) || state === defaultDestinationState || turns.length > 0,
  })
  const prompts = state === defaultDestinationState
    ? samplePrompts
    : places?.slice(0, 3).map(({ name_en }) => `What should I do in ${name_en}?`) ?? []
  const starterPrompts = destination
    ? [`What should I do in ${destination.name_en}?`, ...prompts.filter((prompt) => !prompt.includes(destination.name_en)).slice(0, 2)]
    : prompts

  useEffect(() => {
    if (compact) messageInput.current?.focus({ preventScroll: true })
  }, [compact])

  useEffect(() => {
    followScroll.current = true
  }, [activeConversationId])

  useEffect(() => {
    const area = scrollArea.current
    if (!area || !followScroll.current || showHistory) return

    const reply = latestReply.current
    const bottom = area.scrollHeight - area.clientHeight
    if (!reply || !turns.at(-1)?.answer) {
      area.scrollTop = bottom
      return
    }

    // Keep the beginning of a long reply visible when it cannot fit above the composer.
    const replyStart = area.scrollTop + reply.getBoundingClientRect().top - area.getBoundingClientRect().top
    area.scrollTop = Math.min(bottom, replyStart - 12)
  }, [turns, showHistory, activeConversationId])

  function scrollToLatest() {
    followScroll.current = true
    const area = scrollArea.current
    if (area) area.scrollTop = area.scrollHeight
    setAwayState({ key: activeConversationId, away: false })
  }

  function submit(question: string) {
    setShowHistory(false)
    scrollToLatest()
    ask(question)
    messageInput.current?.focus({ preventScroll: true })
  }

  function startNewChat() {
    setShowHistory(false)
    reset()
    scrollToLatest()
    messageInput.current?.focus({ preventScroll: true })
  }

  const activePlaces = followUp?.guides.map(({ name }) => name).join(', ')
    ?? destination?.name_en
  const topics = !turns.at(-1)?.interrupted && followUp?.suggested_topics
  const empty = turns.length === 0
  const showSavedInline = signedIn && !showHistory && empty && (conversations.length > 0 || conversationsLoading || Boolean(conversationsError))
  const signInUrl = signInFor(`${pathname}${search}`)

  return (
    <section
      className="grid h-full min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)_auto] bg-paper"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && showHistory) {
          event.stopPropagation()
          setShowHistory(false)
        }
      }}
    >
      <header className={`flex items-center bg-[linear-gradient(125deg,var(--color-brand-900),var(--color-brand-700))] text-paper ${compact ? 'gap-1.5 px-3 py-2.5' : 'gap-2.5 px-4 py-3 sm:px-6 sm:py-4'}`}>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-saffron-100 text-brand-900" aria-hidden="true">
          <Sparkles size={21} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-sans text-base font-bold tracking-normal" id={titleId}>{compact ? 'AI Travel Buddy' : 'Travel conversation'}</h2>
          <p className="mt-0.5 truncate text-xs text-brand-100" title={activeConversationTitle ?? undefined}>
            {activeConversationTitle ?? (compact ? 'Destination guides' : 'TripPilot destination guides')}
          </p>
        </div>
        {signedIn && (
          <button
            className={`${headerAction} relative ${showHistory ? 'bg-white/18' : ''}`}
            type="button"
            aria-label="Saved conversations"
            aria-expanded={showHistory}
            title="Saved conversations"
            onClick={() => setShowHistory((open) => !open)}
          >
            <History size={19} aria-hidden="true" />
            {conversations.length > 0 && (
              <span className="sr-only">({conversations.length})</span>
            )}
          </button>
        )}
        <button
          className={headerAction}
          type="button"
          aria-label="New chat"
          title="New chat"
          disabled={!showHistory && empty && !message && !activeConversationId}
          onClick={startNewChat}
        >
          <MessageSquarePlus size={19} aria-hidden="true" />
        </button>
        {fullChatPath && (
          <Link className={headerAction} to={fullChatPath} aria-label="Open full chat" title="Open full chat">
            <Expand size={17} aria-hidden="true" />
          </Link>
        )}
        {onMinimize && (
          <button className={headerAction} type="button" aria-label="Minimize Travel Buddy" title="Minimize Travel Buddy" onClick={onMinimize}>
            <X size={20} aria-hidden="true" />
          </button>
        )}
      </header>

      <div className="relative min-h-0">
        <div
          className={`h-full overflow-y-auto overscroll-y-contain bg-[radial-gradient(ellipse_at_top_right,var(--color-saffron-100),transparent_52%)] bg-paper scrollbar-gutter-stable ${compact ? 'p-3.5' : 'px-4 py-5 sm:px-7'}`}
          ref={scrollArea}
          onScroll={(event) => {
            const { scrollHeight, scrollTop, clientHeight } = event.currentTarget
            followScroll.current = scrollHeight - scrollTop - clientHeight < 80
            setAwayState({ key: activeConversationId, away: !followScroll.current })
          }}
        >
          {sessionExpired && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-saffron-500/45 bg-saffron-100/70 px-3.5 py-2.5 text-sm text-brand-900" role="alert">
              <span>Your session expired. Sign in again to save and resume conversations.</span>
              <Link className={`${textLink} text-sm`} to={signInUrl} onClick={onMinimize}>
                Sign in <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          )}

          {signedIn && showHistory ? (
            <div className="mx-auto max-w-[44rem] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  className={`${btnNav} min-h-9 px-3 py-1 text-xs`}
                  onClick={() => setShowHistory(false)}
                >
                  <ArrowLeft size={14} aria-hidden="true" /> Back to chat
                </button>
              </div>
              <BuddyConversationList
                compact={compact}
                showNewChat
                onNewChat={startNewChat}
                onSelectConversation={() => {
                  setShowHistory(false)
                  scrollToLatest()
                  messageInput.current?.focus({ preventScroll: true })
                }}
              />
            </div>
          ) : (
            <>
              {conversationLoading && empty && (
                <p className="mx-auto flex max-w-[50rem] items-center gap-2 py-6 text-sm font-medium text-brand-700" role="status">
                  <LoaderCircle className="animate-spin motion-reduce:animate-none" size={17} aria-hidden="true" />
                  Loading conversation…
                </p>
              )}

              {conversationError && empty && !conversationLoading && (
                <div className="mx-auto my-4 max-w-[40rem] space-y-3 rounded-xl border border-rule bg-sand/70 p-4 text-sm text-ink" role="alert">
                  <p>{conversationError}</p>
                  <div className="flex flex-wrap gap-2">
                    {activeConversationId && (
                      <button
                        type="button"
                        className={`${btnNav} min-h-9 px-3 py-1 text-xs`}
                        onClick={() => void resumeConversation(activeConversationId)}
                      >
                        <RotateCcw size={14} aria-hidden="true" /> Retry
                      </button>
                    )}
                    <button type="button" className={`${btnForest} min-h-9 px-3 py-1 text-xs`} onClick={startNewChat}>
                      New chat
                    </button>
                  </div>
                </div>
              )}

              {empty && !conversationLoading && !conversationError && (
                <div className={`mx-auto max-w-[34rem] motion-safe:animate-fade-up ${compact ? 'py-3' : 'py-[clamp(1rem,4vh,2.75rem)]'}`}>
                  <span className="mb-3.5 grid size-12 place-items-center rounded-2xl border border-brand-100 bg-brand-50 text-brand-700 motion-safe:animate-float-soft" aria-hidden="true">
                    <Compass size={26} />
                  </span>
                  <h3 className="text-[clamp(1.65rem,4vw,2.45rem)] text-brand-900">Where are you headed?</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted sm:text-base">
                    {destination
                      ? `Ask about ${destination.name_en} or name another place in India.`
                      : regionName
                        ? `Start with a place in ${regionName} or ask about another destination in India.`
                        : 'Ask about places to visit, local food, or when to go.'}
                  </p>
                  <ul className="mt-4 grid gap-2" aria-label="Example questions">
                    {starterPrompts.map((prompt) => (
                      <li key={prompt}>
                        <button
                          className="group flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-rule bg-paper/85 px-3 py-2 text-start text-sm font-semibold text-brand-700 transition-[background-color,border-color,transform] duration-200 ease-out hover:border-brand-500 hover:bg-brand-50 motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-[0.99]"
                          type="button"
                          onClick={() => {
                            setMessage(prompt)
                            messageInput.current?.focus({ preventScroll: true })
                          }}
                        >
                          {prompt} <ArrowUpRight className="shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" size={15} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <Link className={`group ${textLink} mt-3 text-sm`} to={tripDraftPath} onClick={onMinimize}>
                    Draft an itinerary <ArrowUpRight className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" size={16} aria-hidden="true" />
                  </Link>

                  {showSavedInline && (
                    <div className="mt-6 border-t border-rule pt-4">
                      <BuddyConversationList
                        compact={compact}
                        onSelectConversation={() => {
                          scrollToLatest()
                          messageInput.current?.focus({ preventScroll: true })
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="mx-auto max-w-[50rem] space-y-5 wrap-anywhere" role="log" aria-label="Conversation">
                {turns.map((turn) => (
                  <div className="grid gap-3" key={turn.id}>
                    <p className="max-w-[92%] justify-self-end rounded-2xl rounded-tr-sm bg-brand-700 px-3.5 py-2.5 text-sm whitespace-pre-wrap text-paper motion-safe:animate-chat-enter sm:max-w-[83%] sm:text-base">
                      <span className="sr-only">You: </span>{turn.request.message}
                    </p>
                    <div ref={turn.id === turns.at(-1)?.id ? latestReply : undefined}>
                      <BuddyReply turn={turn} pending={pending} onNavigate={onMinimize} onRetry={() => {
                        retry(turn)
                        messageInput.current?.focus({ preventScroll: true })
                      }} />
                    </div>
                  </div>
                ))}
              </div>

              {conversationError && !empty && (
                <p className="mx-auto mt-3 max-w-[50rem] rounded-xl border border-saffron-500/45 bg-saffron-100/70 px-3.5 py-2.5 text-sm text-brand-900" role="alert">
                  {conversationError}
                </p>
              )}

              {topics && topics.length > 0 && (
                <ul className="mx-auto mt-3 flex max-w-[50rem] flex-wrap gap-1.5 ps-2 motion-safe:animate-fade-up sm:ps-10" aria-label="Suggested follow-up questions">
                  {topics.map((topic) => (
                    <li key={topic}>
                      <button
                        className="group flex min-h-10 items-center gap-1.5 rounded-full border border-brand-100 bg-paper px-3 py-1.5 text-sm font-semibold text-brand-700 transition-[background-color,border-color,transform] duration-200 hover:border-brand-500 hover:bg-brand-50 motion-safe:active:scale-[0.97] disabled:opacity-55"
                        type="button"
                        disabled={pending}
                        onClick={() => submit(`What about ${topic.toLowerCase()}?`)}
                      >
                        {topic} <ArrowUpRight className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" size={13} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
        {awayFromLatest && !showHistory && (
          <button
            className="absolute end-4 bottom-2.5 flex min-h-10 items-center gap-1.5 rounded-full border border-brand-100 bg-paper px-3 text-sm font-bold text-brand-700 shadow-sm transition-[background-color,transform,box-shadow] duration-200 hover:bg-brand-50 motion-safe:animate-scale-in motion-safe:hover:-translate-y-0.5"
            type="button"
            onClick={() => {
              scrollToLatest()
              messageInput.current?.focus({ preventScroll: true })
            }}
          >
            <ArrowDown size={15} aria-hidden="true" /> Jump to latest
          </button>
        )}
      </div>

      <form
        className={`border-t border-rule bg-paper ${compact ? 'px-3 pt-2.5 pb-3' : 'px-4 pt-3 pb-4 sm:px-6'}`}
        onSubmit={(event) => {
          event.preventDefault()
          submit(message)
        }}
      >
        {activePlaces && (
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-brand-700">
            <MapPin className="shrink-0" size={14} aria-hidden="true" />
            <span className="truncate" title={activePlaces}>Following up on {activePlaces}</span>
          </p>
        )}
        <div className="flex items-end gap-2 rounded-xl border border-rule bg-ivory/75 p-1.5 transition-[border-color,box-shadow] duration-200 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
          <label htmlFor={inputId} className="sr-only">Your question</label>
          <textarea
            className="field-sizing-content min-h-11 max-h-28 min-w-0 flex-1 resize-none rounded-lg bg-transparent px-2 py-2.5 text-base text-ink outline-none placeholder:text-muted/90"
            id={inputId}
            ref={messageInput}
            aria-describedby={hintId}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                if (!pending && message.trim()) event.currentTarget.form?.requestSubmit()
              }
            }}
            placeholder="Ask about your trip…"
            required
            rows={1}
            maxLength={messageLimit}
          />
          {pending ? (
            <button
              className={`${btnForest} w-11 justify-center p-0`}
              type="button"
              aria-label="Stop response"
              title="Stop response"
              onClick={() => {
                stop()
                messageInput.current?.focus({ preventScroll: true })
              }}
            >
              <Square size={15} aria-hidden="true" />
            </button>
          ) : (
            <button className={`${btnForest} w-11 justify-center p-0`} type="submit" aria-label="Send question" title="Send question" disabled={!message.trim()}>
              <Send size={17} aria-hidden="true" />
            </button>
          )}
        </div>
        <p className="mt-1.5 flex justify-between gap-2 px-1 text-xs text-muted" id={hintId}>
          <span>Enter to send · Shift + Enter for a new line</span>
          {message.length >= 450 && <span>{message.length}/{messageLimit}</span>}
        </p>
      </form>
    </section>
  )
}
