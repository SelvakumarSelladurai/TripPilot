import { ArrowLeft, CalendarDays, CheckSquare, Clock, MapPin, Printer, RefreshCw, Square, Trash2, WifiOff } from 'lucide-react'
import { Link } from 'react-router'

import { withDestinationState } from '@/features/destinations/search'
import type { OfflineTripSnapshot } from '@/types/trips'
import {
  formatDateRange,
  formatDayDate,
  formatPlannedTime,
  formatRefreshTimestamp,
} from '@/utils/tripDates'
import { btnNav, catalogHeader, catalogResults, pageContainer, textLink, tripNotice, tripPanel } from '@/utils/ui'

import { TripCalendar } from './TripCalendar'
import { DaySchedule } from './DaySchedule'
import { hasDaySchedule } from './calculateSchedule'
import { JourneySummary } from './JourneySummary'

function formatRegionSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function OfflineTripView({
  snapshot,
  state,
  onRetry,
  onRemove,
  removing = false,
}: {
  snapshot: OfflineTripSnapshot
  state: string
  onRetry: () => void
  onRemove: () => void
  removing?: boolean
}) {
  const { trip, refreshedAt } = snapshot
  const tripsUrl = withDestinationState('/trips', state)
  const dateRange = formatDateRange(trip.start_date, trip.day_count)
  const checklist = trip.checklist ?? []

  return (
    <>
      <header className={catalogHeader}>
        <div className={`${pageContainer} motion-safe:animate-fade-up`}>
          <Link to={tripsUrl} className={`group ${textLink}`}>
            <ArrowLeft className="transition-transform duration-200 group-hover:-translate-x-0.5" size={17} aria-hidden="true" /> All trips
          </Link>
          <h1 className="wrap-anywhere">{trip.title}</h1>
          <p className="mt-2 text-muted">
            {trip.day_count} {trip.day_count === 1 ? 'day' : 'days'} · {trip.stop_count} {trip.stop_count === 1 ? 'stop' : 'stops'}
            {trip.access_role !== 'owner' && ` · Shared by @${trip.owner_username}`}
            {dateRange ? ` · ${dateRange}` : ''}
          </p>
          <div className="mt-[0.85rem] flex flex-wrap items-center gap-2">
            <Link className={btnNav} to={withDestinationState(`/trips/${trip.id}/print`, state)}>
              <Printer size={16} aria-hidden="true" /> Print view
            </Link>
            <TripCalendar trip={trip} legs={snapshot.journey?.scheduleLegs} offline />
            <button className={btnNav} type="button" onClick={onRetry}>
              <RefreshCw size={16} aria-hidden="true" /> Try reconnecting
            </button>
            <button
              className={`${btnNav} text-[#922e24]`}
              type="button"
              disabled={removing}
              onClick={onRemove}
            >
              <Trash2 size={16} aria-hidden="true" /> {removing ? 'Removing…' : 'Remove download'}
            </button>
          </div>
        </div>
      </header>
      <div className={`${pageContainer} ${catalogResults}`}>
        <div className={tripNotice} role="status">
          <WifiOff size={18} aria-hidden="true" />
          <p>
            Offline copy (read-only) · Last refreshed{' '}
            <time dateTime={refreshedAt}>{formatRefreshTimestamp(refreshedAt)}</time>. Reconnect to check access and see the latest itinerary.
          </p>
        </div>

        {snapshot.journey && (
          <section className="mb-4 overflow-hidden rounded-panel border border-rule" aria-label="Saved journey estimates">
            <JourneySummary totals={snapshot.journey.totals} fuel={snapshot.journey.fuel} />
          </section>
        )}
        <div className="grid gap-4">
          {trip.days.map((stops, dayIndex) => {
            const dayDate = formatDayDate(trip.start_date, dayIndex)
            return (
              <section
                key={dayIndex}
                className={`${tripPanel} block`}
                aria-labelledby={`offline-day-${dayIndex}`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-2.5">
                  <h2 id={`offline-day-${dayIndex}`} className="text-[1.45rem]">
                    Day {dayIndex + 1}
                    {dayDate ? <span className="ms-2 text-base font-medium text-muted">· {dayDate}</span> : null}
                  </h2>
                  <span className="text-sm text-muted">
                    {stops.length} {stops.length === 1 ? 'stop' : 'stops'}
                  </span>
                </div>
                {stops.length ? (
                  <ol className="mt-3 grid gap-2.5">
                    {stops.map((stop, stopIndex) => {
                      const plannedTime = formatPlannedTime(stop.planned_time)
                      return (
                        <li
                          key={`${stop.slug}-${stopIndex}`}
                          className="flex items-start gap-3 rounded-lg border border-rule bg-sand/60 p-3"
                        >
                          <span
                            className="grid size-[2rem] shrink-0 place-items-center rounded-full bg-brand-700 text-[0.85rem] font-bold text-paper"
                            aria-hidden="true"
                          >
                            {stopIndex + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-brand-900 wrap-anywhere">{stop.name_en}</p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                              <span>{formatRegionSlug(stop.state)}</span>
                              {plannedTime ? (
                                <span className="inline-flex items-center gap-1 font-medium text-brand-900">
                                  <Clock size={14} aria-hidden="true" /> {plannedTime}
                                </span>
                              ) : null}
                            </p>
                            {stop.note ? (
                              <p className="mt-1.5 text-sm text-ink wrap-anywhere">{stop.note}</p>
                            ) : null}
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                ) : (
                  <p className="mt-3 flex items-center gap-2 text-sm text-muted">
                    <MapPin size={18} aria-hidden="true" /> No stops planned for this day.
                  </p>
                )}
                {hasDaySchedule(trip, dayIndex) && (
                  <div className="mt-4 border-t border-rule">
                    <DaySchedule trip={trip} day={dayIndex} legs={snapshot.journey?.scheduleLegs} />
                  </div>
                )}
              </section>
            )
          })}

          {checklist.length > 0 && (
            <section className={`${tripPanel} block`} aria-labelledby="offline-checklist-title">
              <h2 id="offline-checklist-title" className="flex items-center gap-2 text-[1.45rem]">
                <CalendarDays size={20} className="text-brand-700" aria-hidden="true" /> Trip checklist
              </h2>
              <ul className="mt-3 grid gap-2">
                {checklist.map((item, idx) => (
                  <li key={`${item.label}-${idx}`} className="flex items-center gap-2.5 text-base">
                    {item.completed ? (
                      <CheckSquare size={18} className="shrink-0 text-brand-700" aria-hidden="true" />
                    ) : (
                      <Square size={18} className="shrink-0 text-muted" aria-hidden="true" />
                    )}
                    <span className={item.completed ? 'line-through text-muted wrap-anywhere' : 'text-ink wrap-anywhere'}>
                      {item.label}
                      <span className="sr-only">{item.completed ? ' (completed)' : ' (pending)'}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  )
}
