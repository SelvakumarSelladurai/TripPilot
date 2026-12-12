import type { LegIdentity, ScheduleLeg } from '../../types/transport'
import type { TripDetail } from '../../types/trips'

type ScheduleTrip = Pick<TripDetail, 'days' | 'day_start_times'>

const DAY_MINUTES = 24 * 60

function minutesOfDay(time: string | null | undefined): number | null {
  if (!time || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
}

export function scheduleTime(minutes: number): string {
  const day = Math.floor(minutes / DAY_MINUTES)
  const time = minutes % DAY_MINUTES
  const hours = Math.floor(time / 60)
  const clock = `${hours % 12 || 12}:${String(time % 60).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`
  return day > 0 ? `${clock} (+${day} ${day === 1 ? 'day' : 'days'})` : clock
}

function legIdentity({ from_day, from_slug, to_day, to_slug }: LegIdentity) {
  return JSON.stringify([from_day, from_slug, to_day, to_slug])
}

export function hasDaySchedule(trip: ScheduleTrip, index: number) {
  return minutesOfDay(trip.day_start_times?.[index]) !== null
    || trip.days[index]?.some((stop) => minutesOfDay(stop.planned_time) !== null || stop.visit_duration_minutes != null)
}

export function buildDaySchedule(trip: ScheduleTrip, dayIndex: number, legs: readonly ScheduleLeg[]) {
  const byIdentity = new Map(legs.map((leg) => [legIdentity(leg), leg]))
  let previousDay = dayIndex
  while (previousDay > 0 && !trip.days[previousDay - 1]?.length) previousDay--
  let previous = trip.days[previousDay - 1]?.at(-1)
  let departure = minutesOfDay(trip.day_start_times?.[dayIndex])

  return (trip.days[dayIndex] ?? []).map((stop) => {
    const from = previous
    const leg = from && byIdentity.get(legIdentity({
      from_day: previousDay, from_slug: from.slug, to_day: dayIndex + 1, to_slug: stop.slug,
    }))
    const seconds = leg?.duration_seconds
    const travel = seconds != null && Number.isFinite(seconds) && seconds >= 0
      && leg?.duration_source !== 'unavailable' ? Math.ceil(seconds / 60) : null
    const arrival = from ? departure != null && travel != null ? departure + travel : null : departure
    const planned = minutesOfDay(stop.planned_time)
    const visitStart = arrival !== null && planned !== null ? Math.max(arrival, planned) : arrival ?? planned
    const visit = stop.visit_duration_minutes ?? null
    const ready = visitStart !== null && visit !== null ? visitStart + visit : null
    const minutesLate = arrival !== null && planned !== null ? Math.max(0, arrival - planned) : 0
    const gap = Boolean(from && (departure === null || travel === null))

    const row = {
      stop, from, departure, travel, arrival, planned, visitStart, ready, minutesLate, gap,
      manualTravel: leg?.duration_source === 'manual',
    }
    previous = stop
    previousDay = dayIndex + 1
    departure = ready
    return row
  })
}
