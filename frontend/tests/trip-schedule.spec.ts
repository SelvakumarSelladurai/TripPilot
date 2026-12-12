import { randomUUID } from 'node:crypto'

import { expect } from '@playwright/test'

import { buildDaySchedule, scheduleTime } from '../src/features/trips/calculateSchedule'
import type { ScheduleLeg } from '../src/types/transport'
import { accountRequest } from './accountRequests'
import { test } from './destinationMapFixture'

test('calculates gaps, late arrivals, reordering, and overnight legs', () => {
  const ooty = { slug: 'ooty', name_en: 'Ooty', state: 'tamil-nadu', visit_duration_minutes: 0 }
  const coimbatore = {
    slug: 'coimbatore', name_en: 'Coimbatore', state: 'tamil-nadu',
    planned_time: '10:00', visit_duration_minutes: 90,
  }
  const chennai = { slug: 'chennai', name_en: 'Chennai', state: 'tamil-nadu' }
  const legs: ScheduleLeg[] = [{
    from_day: 1, from_slug: 'ooty', to_day: 1, to_slug: 'coimbatore',
    duration_seconds: 10800, duration_source: 'manual',
  }, {
    from_day: 1, from_slug: 'coimbatore', to_day: 3, to_slug: 'chennai',
    duration_seconds: 7200, duration_source: 'provider',
  }]
  const trip = { day_start_times: ['08:00', null, '23:00'], days: [[ooty, coimbatore], [], [chennai]] }

  expect(buildDaySchedule(trip, 0, legs)[1]).toMatchObject({
    arrival: 660, ready: 750, minutesLate: 60, manualTravel: true,
  })
  expect(buildDaySchedule(trip, 0, [])[1]).toMatchObject({
    arrival: null, planned: 600, ready: 690, gap: true,
  })
  const overnight = buildDaySchedule(trip, 2, legs)[0]
  expect(overnight).toMatchObject({ from: coimbatore, departure: 1380, arrival: 1500 })
  expect(scheduleTime(overnight!.arrival!)).toBe('1:00 AM (+1 day)')
  expect(buildDaySchedule({ ...trip, days: [[coimbatore, ooty]] }, 0, legs)[1]).toMatchObject({
    arrival: null, gap: true,
  })
})

test('edits a private schedule, recalculates it, and prints it online and offline', async ({ page, context }) => {
  const credentials = { username: `sched_${randomUUID().slice(0, 8)}`, password: 'playwright test-only passphrase' }
  const headers = { 'X-TripPilot-Auth': '1' }
  for (const [endpoint, status] of [['register', 201], ['login', 200]] as const) {
    expect(await accountRequest(async () => (await page.request.post(`/api/auth/${endpoint}`, {
      data: credentials, headers,
    })).status())).toBe(status)
  }
  await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+lX2QAAAAASUVORK5CYII=', 'base64'),
  }))
  const created = await page.request.post('/api/trips', {
    data: { title: 'Nilgiri day schedule', day_count: 2, days: [['ooty', 'coimbatore'], ['kanchipuram']] },
    headers,
  })
  expect(created.status()).toBe(201)
  const { id } = await created.json() as { id: string }
  const plan = await page.request.put(`/api/trips/${id}/transport`, {
    headers,
    data: { revision: 1, mode: 'motorcycle', overrides: [{
      from_day: 1, from_slug: 'ooty', to_day: 1, to_slug: 'coimbatore',
      mode: 'motorcycle', duration_minutes: 180,
    }] },
  })
  expect(plan.status()).toBe(204)

  await page.goto(`/trips/${id}`)
  const schedule = page.getByRole('list', { name: 'Day 1 schedule', exact: true })
  await page.getByLabel('Day start time').fill('08:00')
  await page.getByRole('button', { name: 'Save start time' }).click()
  await expect(schedule.getByText('Ooty · Arrive 8:00 AM')).toBeVisible()

  await page.getByRole('button', { name: 'Schedule and note for Ooty' }).click()
  await page.getByLabel('Visit duration (minutes)').fill('0')
  await page.getByRole('button', { name: 'Save details' }).click()
  await expect(schedule.getByText('Coimbatore · Arrive 11:00 AM')).toBeVisible()

  await page.getByRole('button', { name: 'Schedule and note for Coimbatore' }).click()
  await page.getByLabel('Planned time').fill('10:00')
  await page.getByLabel('Visit duration (minutes)').fill('90')
  await page.getByRole('button', { name: 'Save details' }).click()
  await expect(schedule.getByText('Arrival is 1h after the planned 10:00 AM time.')).toBeVisible()
  await expect(schedule.getByText('Visit ends 12:30 PM')).toBeVisible()

  await page.getByRole('link', { name: 'Print view' }).click()
  await expect(schedule.getByText('Coimbatore · Arrive 11:00 AM')).toBeVisible()
  await page.getByRole('link', { name: 'Back to trip' }).click()
  await expect(page.getByLabel('Day start time')).toHaveValue('08:00')
  await page.getByRole('button', { name: 'Trip settings', exact: true }).click()
  await page.getByRole('button', { name: 'Save for offline' }).click()
  await expect(page.getByText('Saved on this device (read-only)')).toBeVisible()

  await context.setOffline(true)
  await page.reload()
  await expect(schedule.getByText('Visit ends 12:30 PM')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save start time' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Print view' }).click()
  await expect(schedule.getByText('Coimbatore · Arrive 11:00 AM')).toBeVisible()

  await context.setOffline(false)
  await page.goto(`/trips/${id}`)
  await page.getByRole('button', { name: 'Move Coimbatore up' }).click()
  await expect(schedule.getByText('Travel time unavailable')).toBeVisible()
  await expect(schedule.getByText('Coimbatore · Arrive 11:00 AM')).toHaveCount(0)
  await page.getByRole('button', { name: 'Day 2', exact: true }).click()
  await page.getByLabel('Day start time').fill('06:30')
  await page.getByRole('button', { name: 'Save start time' }).click()
  await expect(page.getByRole('list', { name: 'Day 2 schedule' })).toBeVisible()
  await page.getByRole('button', { name: 'Day 1', exact: true }).click()
  await page.getByRole('button', { name: 'Delete day', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm day deletion' }).click()
  await expect(schedule.getByText('Kanchipuram · Arrive 6:30 AM')).toBeVisible()
})
