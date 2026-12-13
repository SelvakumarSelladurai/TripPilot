import { ArrowLeft, CheckSquare, Clock, Printer, Square, WifiOff } from 'lucide-react'
import { Link } from 'react-router'

import { BrandLogo } from '@/components/BrandLogo'
import type { ScheduleLeg } from '@/types/transport'
import type { ItineraryBudget, OfflineTripSnapshot, TripDetail, TripItinerary } from '@/types/trips'
import {
  formatDateRange,
  formatDayDate,
  formatPlannedTime,
  formatRefreshTimestamp,
} from '@/utils/tripDates'
import { btnNav, cardHover, pageContainer, textLink, tripNotice } from '@/utils/ui'

import { DaySchedule } from './DaySchedule'
import { hasDaySchedule } from './calculateSchedule'
import { ItineraryExpenses } from './ItineraryExpenses'
import { JourneySummary } from './JourneySummary'

export function ItineraryView({
  trip,
  backTo,
  budget,
  offlineRefreshedAt,
  journey,
  scheduleLegs,
  loadingSchedule = false,
  printOptions,
  printDisabled,
}: {
  trip: TripItinerary & Pick<TripDetail, 'day_start_times'>
  backTo?: string
  budget?: ItineraryBudget
  offlineRefreshedAt?: string
  journey?: OfflineTripSnapshot['journey']
  scheduleLegs?: readonly ScheduleLeg[]
  loadingSchedule?: boolean
  printOptions?: React.ReactNode
  printDisabled?: boolean
}) {
  const dateRange = formatDateRange(trip.start_date, trip.day_count)

  return (
    <main className={`${pageContainer} max-w-[59rem] pt-[clamp(1.3rem,4vw,3.2rem)] pb-section print:w-full print:max-w-none print:bg-white print:p-0`}>
      <header className="flex flex-wrap items-center justify-between gap-x-[1.05rem] gap-y-[0.6rem] border-b border-rule pb-[1.05rem] print:pb-[0.45rem] [&_img]:print:hidden">
        <BrandLogo />
        <div className="flex flex-wrap items-center gap-x-[1.05rem] gap-y-[0.6rem] print:hidden">
          {backTo ? (
            <Link className={textLink} to={backTo}><ArrowLeft size={17} aria-hidden="true" /> Back to trip</Link>
          ) : (
            <Link className={textLink} to="/destinations">Browse destination guides</Link>
          )}
          {printOptions}
          <button className={btnNav} type="button" disabled={loadingSchedule || printDisabled} onClick={() => window.print()}>
            <Printer size={17} aria-hidden="true" /> Print itinerary
          </button>
        </div>
      </header>
      <div className="pt-[clamp(1.7rem,5vw,3rem)] pb-[1.55rem] motion-safe:animate-fade-up print:animate-none print:py-[0.9rem]">
        <h1 className="wrap-anywhere print:text-[2rem]">{trip.title}</h1>
        <p className="mt-2 text-muted print:text-[#202020]">
          {trip.day_count} {trip.day_count === 1 ? 'day' : 'days'}
          {dateRange ? ` (${dateRange})` : ''} · {trip.stop_count} {trip.stop_count === 1 ? 'stop' : 'stops'}
        </p>
        {loadingSchedule && <p className="mt-2 text-sm text-muted print:hidden" role="status">Loading travel times…</p>}
        {offlineRefreshedAt ? (
          <div className={`${tripNotice} mt-4 mb-0 print:hidden`} role="status">
            <WifiOff size={18} aria-hidden="true" />
            <p>
              Offline copy (read-only) · Last refreshed{' '}
              <time dateTime={offlineRefreshedAt}>{formatRefreshTimestamp(offlineRefreshedAt)}</time>
            </p>
          </div>
        ) : null}
      </div>
      {journey && <JourneySummary totals={journey.totals} fuel={journey.fuel} />}
      <div className="grid gap-3 print:block">
        {trip.days.map((stops, index) => {
          const dayDate = formatDayDate(trip.start_date, index)
          return (
            <section
              style={{ animationDelay: `${Math.min(index, 8) * 50}ms` }}
              className={`card block rounded-panel border border-rule bg-paper p-[clamp(0.9rem,3vw,1.35rem)] ${cardHover} motion-safe:animate-card-enter print:mb-[0.65rem] print:animate-none print:transform-none print:rounded-none print:border-0 print:border-b print:border-[#aaa] print:bg-transparent print:px-0 print:pt-[0.3rem] print:pb-2 print:shadow-none`}
              aria-labelledby={`itinerary-day-${index}`}
              key={index}
            >
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 print:break-after-avoid">
                <h2 className="text-[1.55rem] print:text-[1.2rem]" id={`itinerary-day-${index}`}>Day {index + 1}</h2>
                {dayDate && <span className="text-sm font-medium text-muted print:text-[#202020]">{dayDate}</span>}
              </div>
              {stops.length ? (
                <ol className="mt-[0.35rem] list-decimal space-y-1.5 ps-7">
                  {stops.map(({ slug, name_en, planned_time, note }) => {
                    const formattedTime = formatPlannedTime(planned_time)
                    return (
                      <li className="print:break-inside-avoid" key={slug}>
                        <div className="flex flex-wrap items-baseline gap-x-2.5">
                          {offlineRefreshedAt ? <span>{name_en}</span> : (
                            <Link className={`${textLink} wrap-anywhere print:text-[#202020]`} to={'/destinations/' + slug}>{name_en}</Link>
                          )}
                          {formattedTime && (
                            <span className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 print:text-[#202020]">
                              <Clock size={13} aria-hidden="true" /> {formattedTime}
                            </span>
                          )}
                        </div>
                        {note && (
                          <p className="mt-0.5 whitespace-pre-line text-sm wrap-anywhere text-muted print:text-[#202020]">
                            {note}
                          </p>
                        )}
                      </li>
                    )
                  })}
                </ol>
              ) : <p className="mt-2 text-muted print:text-[#202020]">No stops planned for this day.</p>}
              {scheduleLegs !== undefined && hasDaySchedule(trip, index) && (
                <div className="mt-3 border-t border-rule">
                  <DaySchedule trip={trip} day={index} legs={scheduleLegs} />
                </div>
              )}
            </section>
          )
        })}
        {budget && <ItineraryExpenses data={budget} />}
        {trip.checklist && trip.checklist.length > 0 && (
          <section
            className="card block rounded-panel border border-rule bg-paper p-[clamp(0.9rem,3vw,1.35rem)] print:mb-[0.65rem] print:break-inside-avoid print:rounded-none print:border-0 print:border-b print:border-[#aaa] print:bg-transparent print:px-0 print:pt-[0.3rem] print:pb-2 print:shadow-none"
            aria-labelledby="itinerary-checklist-title"
          >
            <h2 className="text-[1.55rem] print:break-after-avoid print:text-[1.2rem]" id="itinerary-checklist-title">Trip checklist</h2>
            <ul className="mt-2 space-y-1.5">
              {trip.checklist.map((item, index) => (
                <li className="flex items-start gap-2 text-sm print:text-[#202020]" key={`${index}-${item.label}`}>
                  {item.completed ? (
                    <CheckSquare className="mt-0.5 shrink-0 text-brand-700 print:text-[#202020]" size={16} aria-hidden="true" />
                  ) : (
                    <Square className="mt-0.5 shrink-0 text-muted print:text-[#202020]" size={16} aria-hidden="true" />
                  )}
                  <span className={item.completed ? 'wrap-anywhere text-muted line-through print:text-[#202020]' : 'wrap-anywhere text-brand-900 print:text-[#202020]'}>
                    {item.label}
                  </span>
                  <span className="sr-only">{item.completed ? ' (completed)' : ' (pending)'}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  )
}
