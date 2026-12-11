const DAY_FORMAT = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

const FULL_DATE_FORMAT = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

const SHORT_DATE_FORMAT = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

const REFRESH_FORMAT = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

function parseIsoDate(isoDate: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null
  }
  return date
}

export function formatDayDate(startDate: string | null | undefined, dayIndex: number): string | null {
  if (!startDate) return null
  const base = parseIsoDate(startDate)
  if (!base) return null
  const shifted = new Date(base.getTime() + dayIndex * 86_400_000)
  return DAY_FORMAT.format(shifted)
}

export function formatDateRange(startDate: string | null | undefined, dayCount: number): string | null {
  if (!startDate) return null
  const start = parseIsoDate(startDate)
  if (!start) return null
  if (dayCount <= 1) return FULL_DATE_FORMAT.format(start)
  const end = new Date(start.getTime() + (dayCount - 1) * 86_400_000)
  if (start.getUTCFullYear() === end.getUTCFullYear()) {
    return `${SHORT_DATE_FORMAT.format(start)} – ${FULL_DATE_FORMAT.format(end)}`
  }
  return `${FULL_DATE_FORMAT.format(start)} – ${FULL_DATE_FORMAT.format(end)}`
}

export function formatPlannedTime(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  const match = /^(\d{2}):(\d{2})$/.exec(trimmed)
  if (!match) return trimmed
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return trimmed
  const period = hours >= 12 ? 'PM' : 'AM'
  const hour12 = hours % 12 || 12
  return `${hour12}:${String(minutes).padStart(2, '0')} ${period}`
}

export function formatRefreshTimestamp(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp)
  if (Number.isNaN(parsed.getTime())) return isoTimestamp
  return REFRESH_FORMAT.format(parsed)
}
