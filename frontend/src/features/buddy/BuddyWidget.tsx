import { Sparkles, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useLocation } from 'react-router'

import { BuddyChat } from './BuddyChat'
import './buddy.css'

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
    <div className="buddy-widget" hidden={onBuddyPage}>
      <button
        type="button"
        ref={launcher}
        className="buddy-widget-launcher"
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
        className="buddy-widget-panel"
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
        <header className="buddy-widget-header">
          <span className="buddy-emblem" aria-hidden="true"><Sparkles size={18} /></span>
          <span id={titleId}>AI Travel Buddy</span>
          <button type="button" aria-label="Minimize Travel Buddy" onClick={closeAndRestoreFocus}>
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        <BuddyChat panelOpen={open && !onBuddyPage} onGuideNavigate={() => setOpen(false)} />
      </section>
    </div>
  )
}
