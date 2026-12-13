import { CalendarPlus, Download, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import type { ScheduleLeg } from '@/types/transport'
import type { TripDetail } from '@/types/trips'
import { formatDayDate } from '@/utils/tripDates'
import { btnForest, textLink, tripSelect } from '@/utils/ui'

import { scheduleTime } from './calculateSchedule'
import { calendarEntries, serializeCalendar, type CalendarEntry } from './calendarExport'

function eventTime({ start, end }: CalendarEntry) {
  if (start === null) return 'All day'
  return end !== null && end > start
    ? scheduleTime(start) + ' – ' + scheduleTime(end) : scheduleTime(start)
}

export function TripCalendar({ trip, legs, pending = false, offline = false }: {
  trip: TripDetail
  legs?: readonly ScheduleLeg[]
  pending?: boolean
  offline?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const [open, setOpen] = useState(false)
  const [includeTravel, setIncludeTravel] = useState(false)
  const [reminder, setReminder] = useState(0)
  const entries = open ? calendarEntries(trip, legs ?? []) : []
  const travelCount = entries.filter(event => event.kind === 'travel').length
  const selected = entries.filter(event => includeTravel || event.kind !== 'travel')
  const allDay = selected.filter(event => event.start === null).length

  function download() {
    if (pending || !selected.length) return
    const content = serializeCalendar(trip, selected, reminder)
    const url = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `trippilot-${trip.start_date}.ics`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 30000)
    dialog.current?.close()
  }

  return (
    <>
      <button className={textLink} type="button" aria-haspopup="dialog" onClick={() => {
        setOpen(true)
        dialog.current?.showModal()
      }}>
        <CalendarPlus size={17} aria-hidden /> Export calendar
      </button>
      <dialog ref={dialog} aria-labelledby={heading} onClose={() => setOpen(false)}
        className="fixed m-auto max-h-[90dvh] w-[min(32rem,92vw)] overflow-y-auto rounded-panel border border-rule bg-paper p-5 text-ink shadow-xl backdrop:bg-brand-900/50 sm:p-7">
        <div className="flex items-center justify-between gap-2">
          <h2 id={heading} className="text-2xl">Export calendar</h2>
          <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-sand"
            aria-label="Close calendar export" onClick={() => dialog.current?.close()}><X size={19} aria-hidden /></button>
        </div>
        {!open ? null : !trip.start_date || !selected.length ? (
          <p className="mt-3">{offline ? 'Reconnect and update the trip before exporting.' :
            trip.access_role === 'viewer' ? 'Ask a trip editor to set a start date and add at least one stop.' :
              !trip.start_date ? 'Set a start date in Trip settings before exporting.' : 'Add at least one stop before exporting.'}</p>
        ) : pending ? <p role="status">Updating your schedule…</p> : (
          <div className="grid min-w-0 gap-4 text-sm">
            <p className="wrap-anywhere text-muted">{trip.title} · {offline ? 'Offline copy · ' : ''}India Standard Time</p>
            {travelCount > 0 && (
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" className="checkbox checkbox-sm checkbox-primary" checked={includeTravel}
                  onChange={event => setIncludeTravel(event.target.checked)} />
                Include travel between stops ({travelCount})
              </label>
            )}
            {trip.stop_count > 1 && travelCount < trip.stop_count - 1 &&
              <p className="text-muted">Only journeys with known departure and arrival times can be included.</p>}
            {allDay < selected.length && (
              <label className="grid gap-1 font-semibold">Reminder for timed events
                <select className={tripSelect} value={reminder} onChange={event => setReminder(Number(event.target.value))}>
                  <option value={0}>No reminder</option>
                  <option value={15}>15 minutes before</option>
                  <option value={30}>30 minutes before</option>
                  <option value={60}>1 hour before</option>
                </select>
              </label>
            )}
            <div>
              <p className="mb-2 font-bold" aria-live="polite">{selected.length} {selected.length === 1 ? 'event' : 'events'} · {allDay} all-day</p>
              <ol className="max-h-[30dvh] divide-y divide-rule overflow-y-auto rounded-xl bg-sand/60 px-3" aria-label="Calendar preview" tabIndex={0}>
                {selected.map(event => (
                  <li className="py-2" key={event.day + '-' + event.key}>
                    <strong className="wrap-anywhere">{event.name}</strong>
                    <p className="text-muted">{formatDayDate(trip.start_date, event.day)} · {eventTime(event)}</p>
                  </li>
                ))}
              </ol>
            </div>
            {allDay > 0 && <p>Stops without a start time appear as all-day events.</p>}
            <p className="leading-relaxed text-muted">Import this file into your calendar. It includes your trip title and stops. Notes and expenses stay private. Later changes won’t sync.</p>
            <button type="button" className={btnForest} onClick={download}><Download size={17} aria-hidden /> Download .ics</button>
          </div>
        )}
      </dialog>
    </>
  )
}
