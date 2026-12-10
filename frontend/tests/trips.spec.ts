import { randomUUID } from 'node:crypto'

import { expect } from '@playwright/test'

import { accountRequest } from './accountRequests'
import { test } from './destinationMapFixture'

test('plans a trip from saved places and guides, reorders and moves stops, and persists edits', async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+lX2QAAAAASUVORK5CYII=', 'base64'),
  }))
  const username = `planner_${randomUUID().slice(0, 8)}`
  const credentials = { username, password: 'playwright test-only passphrase' }
  expect(await accountRequest(async () => (await page.request.post('/api/auth/register', {
    data: credentials, headers: { 'X-TripPilot-Auth': '1' },
  })).status())).toBe(201)

  await page.goto('/trips')
  await expect(page).toHaveURL('/login?next=%2Ftrips')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(credentials.password)
  expect(await accountRequest(async () => {
    const login = page.waitForResponse((response) => response.url().endsWith('/api/auth/login'))
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    return (await login).status()
  })).toBe(200)
  await expect(page).toHaveURL('/trips')
  await page.getByLabel('Trip name').fill('India weekend')
  await page.getByLabel('Days', { exact: true }).fill('2')
  await page.getByRole('button', { name: 'Create trip' }).click()
  await expect(page.getByRole('heading', { name: 'India weekend', level: 1 })).toBeVisible()
  const tripUrl = page.url()
  const tripApi = '/api' + new URL(tripUrl).pathname
  const routeMap = page.getByRole('region', { name: 'Interactive trip route map' })
  await expect(routeMap).toHaveCount(0)

  await page.goto('/destinations/ooty')
  await page.getByRole('button', { name: 'Save Ooty', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Save Ooty', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.goto(tripUrl)
  await page.getByLabel('Saved destinations').selectOption('ooty')
  await page.getByRole('button', { name: 'Add saved destination' }).click()
  const itinerary = page.getByRole('region', { name: /^Day \d+$/ })
  await expect(itinerary.getByRole('link', { name: 'Ooty', exact: true })).toBeVisible()

  await page.goto('/destinations/new-delhi')
  await page.getByRole('link', { name: 'Add New Delhi to a trip' }).click()
  await expect(page.getByText('Choose or create a trip for')).toContainText('New Delhi')
  await page.getByRole('link', { name: /India weekend/ }).click()
  await page.getByRole('button', { name: 'Add selected destination' }).click()
  await expect(itinerary.getByRole('link')).toHaveText(['Ooty', 'New Delhi'])
  await expect(routeMap.getByTitle('1. Ooty · Day 1', { exact: true })).toBeVisible()
  await expect(routeMap.locator('path.leaflet-interactive')).toHaveCount(1)
  const directions = page.getByRole('link', { name: 'Driving directions from Ooty to New Delhi (opens Google Maps)' })
  await expect(directions).toHaveAttribute('href', /origin=Ooty.*destination=New\+Delhi/)
  await page.getByRole('button', { name: 'Move New Delhi up' }).click()
  await expect(itinerary.getByRole('link')).toHaveText(['New Delhi', 'Ooty'])
  await expect(routeMap.getByTitle('1. New Delhi · Day 1', { exact: true })).toBeVisible()
  await page.getByLabel('Move New Delhi to another day').selectOption('1')
  await expect(page.getByRole('button', { name: 'Day 2', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(itinerary.getByRole('link')).toHaveText(['New Delhi'])
  await expect(routeMap.getByTitle('2. New Delhi · Day 2', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Day 2 only' }).click()
  await expect(routeMap.getByTitle('1. New Delhi · Day 2', { exact: true })).toBeVisible()
  await expect(routeMap.locator('path.leaflet-interactive')).toHaveCount(0)
  await page.getByRole('button', { name: 'Whole trip' }).click()

  await page.reload()
  await expect(itinerary.getByRole('link')).toHaveText(['Ooty'])
  await page.getByRole('button', { name: 'Day 2', exact: true }).click()
  await expect(itinerary.getByRole('link')).toHaveText(['New Delhi'])

  await page.goto('/saved')
  await page.getByRole('link', { name: 'Add Ooty to a trip' }).click()
  await page.getByRole('link', { name: /India weekend/ }).click()
  await expect(page.getByRole('button', { name: 'Already on this day' })).toBeDisabled()
  await page.getByRole('button', { name: 'Day 2', exact: true }).click()
  await page.getByRole('button', { name: 'Add selected destination' }).click()
  await expect(itinerary.getByRole('link')).toHaveText(['New Delhi', 'Ooty'])
  await page.getByRole('button', { name: 'Remove Ooty from Day 2' }).press('Enter')
  await expect(itinerary.getByRole('link')).toHaveText(['New Delhi'])

  const latest = await page.request.get(tripApi)
  const { revision } = await latest.json() as { revision: number }
  expect((await page.request.put(tripApi, {
    data: { title: 'Trip updated elsewhere', revision, days: [['ooty'], ['new-delhi']] },
    headers: { 'X-TripPilot-Auth': '1' },
  })).status()).toBe(204)
  await page.getByLabel('Trip name').fill('A stale edit')
  await page.getByRole('button', { name: 'Rename trip' }).click()
  await expect(page.getByRole('alert')).toContainText('This trip changed')
  await expect(page.getByRole('heading', { name: 'Trip updated elsewhere' })).toBeVisible()
  await page.getByLabel('Trip name').fill('India in two days')
  await page.getByRole('button', { name: 'Rename trip' }).click()
  await expect(page.getByRole('heading', { name: 'India in two days' })).toBeVisible()
  await page.getByRole('button', { name: 'Add day' }).click()
  await expect(page.getByRole('button', { name: 'Day 3', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Remove empty last day' }).click()
  await expect(page.getByRole('button', { name: 'Day 3', exact: true })).toHaveCount(0)

  await page.setViewportSize({ width: 390, height: 820 })
  const longTitle = 'Destination'.repeat(7)
  await page.getByLabel('Trip name').fill(longTitle)
  await page.getByRole('button', { name: 'Rename trip' }).click()
  await expect(page.getByRole('heading', { name: longTitle, exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.getByRole('button', { name: 'Delete trip', exact: true }).click()
  await page.getByRole('button', { name: 'Delete permanently' }).click()
  await expect(page.getByRole('heading', { name: 'Your trips' })).toBeVisible()
  await expect(page.getByText('No trips yet. Create one to start planning.')).toBeVisible()
})
