import { Sparkles, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useLocation } from 'react-router'

import { BuddyChat } from './BuddyChat'

export function BuddyWidget() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const launcher = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const titleId = useId()
  const onBuddyPage = pathname.replace(/\/+$/, '') === '/buddy'

  function closeAndRestoreFocus() {
    setOpen(false)
    launcher.current?.focus()
  }

  return (
    <div
      className="buddy-widget [--buddy-block-offset:max(1rem,env(safe-area-inset-bottom))] [--buddy-inline-offset:max(0.65rem,env(safe-area-inset-right))] min-[481px]:[--buddy-inline-offset:max(1rem,env(safe-area-inset-right))] [[hidden]]:hidden"
      hidden={onBuddyPage}
    >
      <button
        type="button"
        ref={launcher}
        className="btn fixed end-(--buddy-inline-offset) bottom-(--buddy-block-offset) z-10 flex h-auto min-h-[3.1rem] items-center gap-[0.55rem] rounded-[0.85rem] border border-brand-500 bg-[linear-gradient(125deg,var(--color-brand-900),var(--color-brand-700))] px-4 py-2 font-bold text-paper shadow-[0_0.4rem_1.15rem_rgb(25_47_36/23%)] hover:border-brand-500 hover:bg-brand-700 hover:bg-none"
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        aria-label={open ? 'Close Travel Buddy' : 'Open Travel Buddy'}
        onClick={() => setOpen(!open)}
      >
        {open ? <X size={21} aria-hidden="true" /> : <Sparkles size={21} aria-hidden="true" />}
        <span>Travel Buddy</span>
      </button>
      <section
        id={panelId}
        className={`${open ? 'grid' : 'hidden'} fixed end-(--buddy-inline-offset) bottom-[calc(var(--buddy-block-offset)+3.75rem)] z-10 h-[min(35rem,calc(100dvh-var(--buddy-block-offset)-4.5rem-env(safe-area-inset-top)))] w-[calc(100%-var(--buddy-inline-offset)-0.65rem)] grid-rows-[auto_minmax(0,1fr)] rounded-[1.15rem] border border-rule bg-paper shadow-[0_1rem_3rem_rgb(25_47_36/22%)] min-[481px]:w-[min(26rem,calc(100%-var(--buddy-inline-offset)-1rem))]`}
        role="dialog"
        aria-labelledby={titleId}
        hidden={!open}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            closeAndRestoreFocus()
          }
        }}
      >
        <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-[0.65rem] rounded-t-[1.1rem] bg-[linear-gradient(125deg,var(--color-brand-900),var(--color-brand-700))] py-[0.4rem] pr-[0.55rem] pl-4 font-bold text-paper">
          <span
            className="grid size-8 place-items-center rounded-[0.65rem] bg-[linear-gradient(145deg,var(--color-saffron-100),var(--color-brand-100))] text-brand-900"
            aria-hidden="true"
          >
            <Sparkles size={18} />
          </span>
          <span id={titleId}>AI Travel Buddy</span>
          <button
            className="grid size-11 place-items-center rounded-[0.55rem] hover:bg-brand-700"
            type="button"
            aria-label="Minimize Travel Buddy"
            onClick={closeAndRestoreFocus}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        <BuddyChat panelOpen={open && !onBuddyPage} onGuideNavigate={() => setOpen(false)} />
      </section>
    </div>
  )
}
