import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'

import { expect, type Page } from '@playwright/test'

import { calendarEntries, serializeCalendar } from '../src/features/trips/calendarExport'
import { accountRequest } from './accountRequests'
import { test } from './destinationMapFixture'

const trip = {
  id: 'trip-id', title: 'Weekend', revision: 4, start_date: '2028-02-28',
  day_start_times: ['23:45', null, null],
  days: [
    [{ slug: 'ooty', name_en: 'Ooty', state: 'tamil-nadu', visit_duration_minutes: 0 },
      { slug: 'coimbatore', name_en: 'Coimbatore', state: 'tamil-nadu', visit_duration_minutes: 90 }],
    [{ slug: 'madurai', name_en: 'Madurai', state: 'tamil-nadu' }],
    [],
  ],
}

test('handles midnight, leap years, travel and untimed stops without inventing times', () => {
  const events = calendarEntries(trip, [{
    from_day: 1, to_day: 1, from_slug: 'ooty', to_slug: 'coimbatore',
    duration_seconds: 10800, duration_source: 'manual',
  }])
  expect(events.map(event => [event.kind, event.start, event.end])).toEqual([
    ['departure', 1425, 1425], ['travel', 1425, 1605], ['visit', 1605, 1695], ['visit', null, null],
  ])
  const calendar = serializeCalendar(trip, events, 30)
  expect(calendar).toContain('DTSTART:20280228T181500Z\r\nDTEND:20280228T211500Z')
  expect(calendar).toContain('DTSTART:20280228T211500Z\r\nDTEND:20280228T224500Z')
  expect(calendar).toContain('DTSTART;VALUE=DATE:20280229\r\nDTEND;VALUE=DATE:20280301')
  expect(calendar.match(/TRIGGER:-PT30M/g)).toHaveLength(3)
  expect(calendar.match(/DTEND:/g)).toHaveLength(2)
  expect(calendarEntries(trip, [])[1]?.start).toBeNull()
  expect(calendarEntries({ ...trip, start_date: null }, [])).toEqual([])
  expect(serializeCalendar(trip, [], 0)).toBe('')
})

test('preserves Unicode, escapes calendar text and keeps event identifiers stable', () => {
  const title = 'மதுரை'.repeat(12) + ', hills; lake\\road\r\nEND:VEVENT'
  const events = calendarEntries(trip, [])
  const generated = serializeCalendar({ ...trip, title }, events, 0)
  expect(generated.endsWith('END:VCALENDAR\r\n')).toBe(true)
  expect(generated.split('\r\n').every(line => Buffer.byteLength(line) <= 75)).toBe(true)
  expect(generated.replaceAll('\r\n ', '')).toContain('மதுரை'.repeat(12) + '\\, hills\\; lake\\\\road\\nEND:VEVENT')
  expect(generated.match(/^END:VEVENT/gm)).toHaveLength(3)
  expect(generated).not.toContain('VALARM')
  const ids = (value: string) => value.match(/^UID:.+/gm)
  expect(ids(generated)).toEqual(ids(serializeCalendar({ ...trip, revision: 7 }, events, 0)))
  expect(new Set(ids(generated)).size).toBe(3)
})

async function downloadCalendar(page: Page) {
  const next = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download .ics' }).click()
  const download = await next
  expect(download.suggestedFilename()).toBe('trippilot-2027-01-01.ics')
  return readFile(await download.path(), 'utf8')
}

test('previews and downloads a private calendar on mobile, online and offline', async ({ page, context }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  const credentials = { username: `cal_${randomUUID().slice(0, 8)}`, password: 'playwright test-only passphrase' }
  const headers = { 'X-TripPilot-Auth': '1' }
  for (const [endpoint, status] of [['register', 201], ['login', 200]] as const) {
    expect(await accountRequest(async () => (await page.request.post('/api/auth/' + endpoint, {
      data: credentials, headers,
    })).status())).toBe(status)
  }
  const created = await page.request.post('/api/trips', {
    data: { title: 'Early start', day_count: 1, days: [[{ slug: 'ooty', planned_time: '04:00',
      visit_duration_minutes: 30, note: 'Secret booking code' }, 'coimbatore']] }, headers,
  })
  expect(created.status()).toBe(201)
  const { id } = await created.json()
  const transport = await page.request.put(`/api/trips/${id}/transport`, {
    headers, data: { revision: 1, mode: 'motorcycle', overrides: [{
      from_day: 1, from_slug: 'ooty', to_day: 1, to_slug: 'coimbatore', mode: 'motorcycle', duration_minutes: 180,
    }] },
  })
  expect(transport.status()).toBe(204)
  await page.goto('/trips/' + id)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const open = button('Export calendar')
  await open.click()
  const dialog = page.getByRole('dialog', { name: 'Export calendar' })
  await expect(dialog).toContainText('Set a start date')
  await page.keyboard.press('Escape')
  await expect(open).toBeFocused()
  await button('Trip settings').click()
  await page.getByLabel('Start date (optional)').fill('2027-01-01')
  await button('Save date').click()
  await expect(button('Clear date')).toBeVisible()
  await open.click()
  await expect(dialog).toContainText('2 events')
  await dialog.getByLabel('Include travel between stops').check()
  await expect(dialog).toContainText('3 events')
  await dialog.getByLabel('Reminder for timed events').selectOption('15')
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  const content = await downloadCalendar(page)
  expect(content).toContain('DTSTART:20261231T223000Z')
  expect(content).toContain('Ooty → Coimbatore')
  expect(content.match(/BEGIN:VALARM/g)).toHaveLength(3)
  expect(content).not.toContain('Secret booking code')
  expect(content).not.toContain(credentials.username)
  await button('Save for offline').click()
  await expect(page.getByText('Saved on this device (read-only)')).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await open.click()
  const offline = await downloadCalendar(page)
  expect(offline).not.toContain('VALARM')
  expect(offline).not.toContain('→')
  expect(offline).toContain('DTSTART:20270101T020000Z')
})
