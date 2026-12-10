import { Sparkles, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useLocation } from 'react-router'

import { withDestinationState } from '@/features/destinations/search'

import { BuddyChat } from './BuddyChat'
import { useBuddyConversation } from './conversation'

export function BuddyWidget() {
  const { pathname } = useLocation()
  const { state } = useBuddyConversation()
  const [open, setOpen] = useState(false)
  const launcher = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  if (pathname.replace(/\/+$/, '') === '/buddy') return null

  function closeAndRestoreFocus() {
    setOpen(false)
    launcher.current?.focus()
  }

  return (
    <div className="buddy-widget [--buddy-block-offset:max(1rem,env(safe-area-inset-bottom))] [--buddy-inline-offset:max(0.65rem,env(safe-area-inset-right))] min-[481px]:[--buddy-inline-offset:max(1rem,env(safe-area-inset-right))]">
      <button
        type="button"
        ref={launcher}
        className="btn fixed end-(--buddy-inline-offset) bottom-(--buddy-block-offset) z-10 flex h-auto min-h-12 items-center gap-2 rounded-full border border-brand-500 bg-brand-900 px-4 py-2 font-bold text-paper shadow-[0_0.4rem_1.15rem_rgb(25_47_36/23%)] transition-[background-color,border-color,transform,box-shadow] duration-200 ease-out hover:border-brand-500 hover:bg-brand-700 motion-safe:hover:-translate-y-0.5 motion-safe:hover:shadow-[0_0.65rem_1.5rem_rgb(25_47_36/30%)] motion-safe:active:scale-95"
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        aria-label={open ? 'Close Travel Buddy' : 'Open Travel Buddy'}
        onClick={() => setOpen(!open)}
      >
        {open ? <X className="transition-transform duration-200" size={20} aria-hidden="true" /> : <Sparkles className="text-saffron-100 motion-safe:animate-sparkle-pulse" size={20} aria-hidden="true" />}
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
