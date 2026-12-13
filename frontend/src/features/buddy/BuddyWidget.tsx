import { Send, Sparkles, X } from 'lucide-react'
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { useLocation } from 'react-router'

import { withDestinationState } from '@/features/destinations/search'

import { BuddyChat } from './BuddyChat'
import { useBuddyConversation } from './conversation'

function BuddyInvitation({ prompt, onOpen, onDismiss, onTimeout }: {
  prompt: string
  onOpen: () => void
  onDismiss: () => void
  onTimeout: () => void
}) {
  const [visible, setVisible] = useState(false)
  const [paused, setPaused] = useState(false)
  const invitation = useRef<HTMLDivElement>(null)

  const expire = useEffectEvent(onTimeout)
  useEffect(() => {
    if (paused) return
    const timer = visible ? window.setTimeout(() => expire(), 6500) : window.setTimeout(() => setVisible(true), 900)
    return () => window.clearTimeout(timer)
  }, [visible, paused])

  if (!visible) return null

  return (
    <div ref={invitation}
      className="buddy-invite fixed end-(--buddy-inline-offset) bottom-[calc(var(--buddy-block-offset)+4rem)] z-10 flex max-w-[calc(100vw-2rem)] items-center rounded-2xl border border-rule bg-paper text-brand-900 shadow-[0_8px_28px_rgb(25_47_36/18%)]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(!!invitation.current?.matches(':focus-within'))}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(!!invitation.current?.matches(':hover'))}
      onKeyDown={event => { if (event.key === 'Escape') onDismiss() }}
    >
      <button type="button" onClick={onOpen}
        className="flex min-w-0 items-center gap-2 rounded-xl py-3 ps-3 text-start text-sm font-bold hover:text-brand-600">
        <span className="relative h-9 w-11 shrink-0" aria-hidden="true">
          <svg className="absolute inset-0" viewBox="0 0 44 36" fill="none">
            <path d="M2 29C22 36 26 14 14 18C4 21 16 37 31 14"
              stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="2 4" />
          </svg>
          <Send className="buddy-plane absolute right-0 top-0 fill-saffron-400" size={20} />
        </span>
        <span className="max-w-44 wrap-anywhere">{prompt}</span>
      </button>
      <button type="button" aria-label="Dismiss travel tip" onClick={onDismiss}
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-brand-900">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  )
}

export function BuddyWidget({ showHint, dismissHint }: { showHint: boolean; dismissHint: () => void }) {
  const { pathname } = useLocation()
  const { state, destination, turns } = useBuddyConversation()
  const [open, setOpen] = useState(false)
  const launcher = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  if (pathname.replace(/\/+$/, '') === '/buddy') return null

  function openBuddy() {
    dismissHint()
    setOpen(true)
  }

  function dismissInvitation() {
    launcher.current?.focus({ preventScroll: true })
    dismissHint()
  }

  function closeAndRestoreFocus() {
    setOpen(false)
    launcher.current?.focus()
  }

  return (
    <div className="buddy-widget [--buddy-block-offset:max(1rem,env(safe-area-inset-bottom))] [--buddy-inline-offset:max(0.65rem,env(safe-area-inset-right))] min-[481px]:[--buddy-inline-offset:max(1rem,env(safe-area-inset-right))]">
      {showHint && !turns.length && (
        <BuddyInvitation
          prompt={destination ? 'Planning a visit to ' + destination.name_en + '?' : 'Need help planning a trip?'}
          onOpen={openBuddy}
          onDismiss={dismissInvitation}
          onTimeout={dismissHint}
        />
      )}
      <button
        type="button"
        ref={launcher}
        className="buddy-launcher btn fixed end-(--buddy-inline-offset) bottom-(--buddy-block-offset) z-10 flex h-auto min-h-12 items-center gap-2 rounded-full border border-brand-500 bg-brand-900 px-4 py-2 font-bold text-paper shadow-[0_0.4rem_1.15rem_rgb(25_47_36/23%)] transition-[background-color,border-color,transform,box-shadow] duration-200 ease-out hover:border-brand-500 hover:bg-brand-700 motion-safe:hover:-translate-y-0.5 motion-safe:hover:shadow-[0_0.65rem_1.5rem_rgb(25_47_36/30%)] motion-safe:active:scale-95"
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        aria-label={open ? 'Close Travel Buddy' : 'Open Travel Buddy'}
        onClick={open ? closeAndRestoreFocus : openBuddy}
      >
        {showHint && <>
          <span aria-hidden="true" className="buddy-halo absolute" />
          <span aria-hidden="true" className="buddy-glint pointer-events-none absolute inset-0 overflow-hidden rounded-full" />
        </>}
        <span className="buddy-emblem -ms-1.5 grid size-8 place-items-center rounded-full bg-saffron-100 text-brand-900">
          {open ? <X size={18} aria-hidden="true" /> : <Sparkles className={showHint ? 'motion-safe:animate-sparkle-pulse' : ''} size={18} aria-hidden="true" />}
        </span>
        <span>Travel Buddy</span>
      </button>
      <section
        id={panelId}
        className={`buddy-widget-panel ${open ? 'block motion-safe:animate-auth-panel-enter' : 'hidden'} fixed end-(--buddy-inline-offset) bottom-[calc(var(--buddy-block-offset)+3.75rem)] z-20 h-[min(39rem,calc(100dvh-var(--buddy-block-offset)-4.5rem-env(safe-area-inset-top)))] w-[calc(100%-var(--buddy-inline-offset)-0.65rem)] overflow-hidden rounded-[1.25rem] border border-rule bg-paper shadow-[0_1rem_3rem_rgb(25_47_36/22%)] min-[481px]:w-[min(30rem,calc(100%-var(--buddy-inline-offset)-1rem))]`}
        role="dialog"
        aria-label="AI Travel Buddy"
        hidden={!open}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            closeAndRestoreFocus()
          }
        }}
      >
        {open && <BuddyChat fullChatPath={withDestinationState('/buddy', state)} onMinimize={closeAndRestoreFocus} />}
      </section>
    </div>
  )
}
