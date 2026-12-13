import type { ScheduleLeg } from '../../types/transport'
import type { TripDetail } from '../../types/trips'

import { buildDaySchedule } from './calculateSchedule'

type CalendarTrip = Pick<TripDetail, 'id' | 'title' | 'revision' | 'days' | 'start_date' | 'day_start_times'>

export interface CalendarEntry {
  day: number
  key: string
  kind: 'travel' | 'visit' | 'departure'
  name: string
  start: number | null
  end: number | null
}

export function calendarEntries(trip: CalendarTrip, legs: readonly ScheduleLeg[]): CalendarEntry[] {
  const events: CalendarEntry[] = []
  if (!trip.start_date) return events
  trip.days.forEach((_, day) => {
    for (const row of buildDaySchedule(trip, day, legs)) {
      const { stop, from, departure, arrival, visitStart, ready } = row
      if (from && departure !== null && arrival !== null && arrival > departure) {
        events.push({
          day, key: `travel-${from.slug}-to-${stop.slug}`, kind: 'travel',
          name: `${from.name_en} → ${stop.name_en}`, start: departure, end: arrival,
        })
      }
      const departing = stop.visit_duration_minutes === 0
      events.push({
        day, key: 'stop-' + stop.slug, kind: departing ? 'departure' : 'visit',
        name: departing ? 'Depart ' + stop.name_en : stop.name_en,
        start: visitStart, end: ready,
      })
    }
  })
  return events
}

// iCalendar TEXT values and UTF-8 line folding (RFC 5545 sections 3.3.11 and 3.1).
function escapeText(value: string) {
  return value.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n')
}

function foldLine(line: string) {
  const encoder = new TextEncoder()
  let output = ''
  let bytes = 0
  for (const character of line) {
    const size = encoder.encode(character).length
    if (bytes + size > 75) {
      output += '\r\n '
      bytes = 1
    }
    output += character
    bytes += size
  }
  return output
}

function timestamp(date: Date) {
  return date.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z'
}

export function serializeCalendar(
  trip: CalendarTrip,
  events: readonly CalendarEntry[],
  reminderMinutes: number,
  now = new Date(),
) {
  if (!trip.start_date || !events.length) return ''
  // TripPilot schedules are local to India, independent of the device's time zone.
  const midnight = Date.parse(trip.start_date + 'T00:00:00+05:30')
  const dateOnly = Date.parse(trip.start_date + 'T00:00:00Z')
  const dayDate = (day: number) => timestamp(new Date(dateOnly + day * 86400000)).slice(0, 8)
  const instant = (day: number, minutes: number) =>
    timestamp(new Date(midnight + (day * 1440 + minutes) * 60000))
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TripPilot//Trip calendar//EN', 'CALSCALE:GREGORIAN']
  for (const event of events) {
    const { day, start, end } = event
    const title = escapeText(event.name + ' · ' + trip.title)
    lines.push('BEGIN:VEVENT', 'UID:' + trip.id + '-' + day + '-' + event.key + '@trippilot',
      'SEQUENCE:' + trip.revision, 'DTSTAMP:' + timestamp(now), 'CLASS:PRIVATE', 'SUMMARY:' + title)
    if (start === null) {
      lines.push('DTSTART;VALUE=DATE:' + dayDate(day), 'DTEND;VALUE=DATE:' + dayDate(day + 1), 'TRANSP:TRANSPARENT')
    } else {
      lines.push('DTSTART:' + instant(day, start))
      if (end !== null && end > start) lines.push('DTEND:' + instant(day, end))
      if (reminderMinutes > 0) {
        lines.push('BEGIN:VALARM', 'TRIGGER:-PT' + reminderMinutes + 'M', 'ACTION:DISPLAY',
          'DESCRIPTION:' + title, 'END:VALARM')
      }
    }
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}
