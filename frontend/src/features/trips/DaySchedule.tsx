import { Clock } from 'lucide-react'

import type { ScheduleLeg } from '@/types/transport'
import type { TripDetail } from '@/types/trips'

import { buildDaySchedule, scheduleTime } from './calculateSchedule'
import { formatDuration } from './journeyPresentation'

export function DaySchedule({ trip, day, legs = [] }: {
  trip: Pick<TripDetail, 'days' | 'day_start_times'>
  day: number
  legs?: readonly ScheduleLeg[]
}) {
  const rows = buildDaySchedule(trip, day, legs)
  if (!rows.length) return <p className="text-sm text-muted">Add stops to see a schedule.</p>

  return (
    <ol className="divide-y divide-rule" aria-label={`Day ${day + 1} schedule`}>
      {rows.map(({ stop, from, departure, travel, arrival, planned, visitStart, ready, minutesLate, gap, manualTravel }) => (
        <li key={stop.slug} className="grid gap-1 py-3 print:break-inside-avoid">
          {from && (
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
              <Clock size={15} aria-hidden="true" />
              {departure !== null ? `Depart ${from.name_en} at ${scheduleTime(departure)}` : `From ${from.name_en}`}
              <span>{travel === null ? 'Travel time unavailable' : `· ${formatDuration(travel * 60)} ${manualTravel ? 'entered travel time' : 'estimated travel'}`}</span>
            </p>
          )}
          <p className="font-semibold wrap-anywhere text-brand-900">
            {stop.name_en} · {arrival !== null ? `Arrive ${scheduleTime(arrival)}` : planned !== null
              ? `Planned ${scheduleTime(planned)}` : 'Arrival time unknown'}
          </p>
          {visitStart !== null && arrival !== null && visitStart > arrival && (
            <p className="text-sm text-muted">Visit starts {scheduleTime(visitStart)}</p>
          )}
          {ready !== null && <p className="text-sm text-muted">Visit ends {scheduleTime(ready)}</p>}
          {visitStart !== null && ready === null && (
            <p className="text-sm text-muted">Departure time needs a visit duration.</p>
          )}
          {minutesLate > 0 && planned !== null && (
            <p className="text-sm font-semibold text-[#922e24]">
              Arrival is {formatDuration(minutesLate * 60)} after the planned {scheduleTime(planned)} time.
            </p>
          )}
          {gap && travel !== null && <p className="text-sm text-muted">Arrival needs a day start time or the previous stop’s visit duration.</p>}
          {(arrival ?? 0) >= 1440 || (ready ?? 0) >= 1440
            ? <p className="text-sm font-semibold text-[#922e24]">This stop runs past midnight.</p> : null}
        </li>
      ))}
    </ol>
  )
}
