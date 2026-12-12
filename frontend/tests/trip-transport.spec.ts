import { randomUUID } from 'node:crypto'

import { expect } from '@playwright/test'

import { accountRequest } from './accountRequests'
import { test } from './destinationMapFixture'

test('plans Ooty to Kanchipuram by vehicle, checks daily costs, and saves offline estimates', async ({ page, context }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+lX2QAAAAASUVORK5CYII=', 'base64'),
  }))
  const credentials = { username: `transport_${randomUUID().slice(0, 8)}`, password: 'playwright test-only passphrase' }
  const headers = { 'X-TripPilot-Auth': '1' }
  for (const [endpoint, status] of [['register', 201], ['login', 200]] as const) {
    expect(await accountRequest(async () => (await page.request.post(`/api/auth/${endpoint}`, {
      data: credentials, headers,
    })).status())).toBe(status)
  }
  const created = await page.request.post('/api/trips', {
    data: { title: 'Hill and temple journey', day_count: 2, days: [['ooty'], ['kanchipuram']] },
    headers,
  })
  expect(created.status()).toBe(201)
  const { id } = await created.json() as { id: string }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/trips/${id}`)
  await expect(page.getByText(/Ooty.*straight-line.*Time unavailable/)).toBeVisible()

  await page.getByRole('radio', { name: 'Motorcycle', exact: true }).press('Space')
  await page.getByText('Vehicle and costs', { exact: true }).click()
  await page.getByLabel('Travelers').fill('2')
  await page.getByLabel('Fuel type').selectOption('electric')
  await page.getByLabel('Efficiency (km/kWh)').fill('10')
  await page.getByLabel('Price (₹/kWh)').fill('8')
  await page.getByRole('button', { name: 'Save transport settings' }).click()
  await expect(page.getByRole('radio', { name: 'Motorcycle', exact: true })).toBeChecked()
  await expect(page.getByText(/Motorcycle from Ooty/)).toBeVisible()

  await page.getByRole('button', { name: 'Edit segment' }).click()
  await page.getByLabel('Manual distance (km)').fill('480')
  await page.getByLabel('Manual travel time (minutes)').fill('550')
  await page.getByRole('button', { name: 'Save segment' }).click()
  await expect(page.getByText(/480 km entered · 9h 10m entered · ₹384.00/)).toBeVisible()
  await expect(page.getByText(/Estimated fuel or energy · 48.00 kWh/)).toBeVisible()
  await expect(page.getByText('₹192.00')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  const routeMap = page.getByRole('region', { name: 'Interactive trip route map' })
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await expect.poll(async () => {
      const map = await routeMap.boundingBox()
      const marker = await routeMap.getByTitle('2. Kanchipuram · Day 2').boundingBox()
      return Boolean(map && marker && marker.x >= map.x && marker.x + marker.width <= map.x + map.width)
    }).toBe(true)
  }

  await page.reload()
  await expect(page.getByRole('radio', { name: 'Motorcycle', exact: true })).toBeChecked()
  await page.getByRole('button', { name: 'Day 1 only' }).click()
  await expect(page.getByText(/480 km entered/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Day 2', exact: true }).click()
  await expect(page.getByText('Includes the journey into Day 2.', { exact: false })).toBeVisible()
  await expect(page.getByText(/480 km entered/)).toBeVisible()

  await page.getByRole('button', { name: 'Trip settings', exact: true }).click()

  await page.getByRole('button', { name: 'Save for offline' }).click()
  await expect(page.getByText('Saved on this device (read-only)')).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('region', { name: 'Saved journey estimates' })).toContainText('480 km')
  await expect(page.getByRole('region', { name: 'Saved journey estimates' })).toContainText('₹384.00')
  await expect(page.getByRole('button', { name: 'Save transport settings' })).toHaveCount(0)
  expect(pageErrors).toEqual([])
})
