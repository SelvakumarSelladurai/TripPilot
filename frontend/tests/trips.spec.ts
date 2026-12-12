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
  const topbar = page.getByRole('navigation', { name: 'Main navigation' })
  await expect(topbar.getByRole('link', { name: /^(Home|Destinations|Trips|States & Territories)$/ }))
    .toHaveText(['Home', 'Destinations', 'Trips', 'States & Territories'])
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
  await expect(page.getByRole('tab', { name: 'Search destinations' })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('tab', { name: 'Saved destinations' }).click()
  await page.getByLabel('Choose a saved destination').selectOption('ooty')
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
  await expect(routeMap.getByTitle('2. New Delhi · Day 2', { exact: true })).toBeVisible()
  await expect(routeMap.locator('path.leaflet-interactive')).toHaveCount(1)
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

  const settings = page.getByRole('button', { name: 'Trip settings', exact: true })
  await expect(settings).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('button', { name: 'Save for offline' })).toBeHidden()
  await settings.press('Enter')
  await expect(settings).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('button', { name: 'Save for offline' })).toBeVisible()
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
  const deleteDay = page.getByRole('button', { name: 'Delete day', exact: true })
  await deleteDay.click()
  await page.getByRole('button', { name: 'Confirm day deletion' }).click()
  await expect(page.getByRole('button', { name: 'Day 3', exact: true })).toHaveCount(0)

  await page.getByRole('button', { name: 'Day 1', exact: true }).click()
  await deleteDay.click()
  await expect(page.getByText('Delete Day 1 and its 1 stop?', { exact: false })).toBeVisible()
  const keepDay = page.getByRole('button', { name: 'Keep day' })
  await expect(keepDay).toBeFocused()
  await keepDay.click()
  await expect(itinerary.getByRole('link')).toHaveText(['Ooty'])
  await deleteDay.click()
  await page.getByRole('button', { name: 'Confirm day deletion' }).click()
  await expect(itinerary.getByRole('link')).toHaveText(['New Delhi'])
  await expect(deleteDay).toHaveCount(0)
  await page.reload()
  await expect(itinerary.getByRole('link')).toHaveText(['New Delhi'])
  await settings.click()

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

test('sets trip dates, preserves stop time and note across day moves and reload, and persists checklists', async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+lX2QAAAAASUVORK5CYII=', 'base64'),
  }))
  const username = `details_${randomUUID().slice(0, 8)}`
  const credentials = { username, password: 'playwright test-only passphrase' }
  const headers = { 'X-TripPilot-Auth': '1' }
  expect(await accountRequest(async () => (await page.request.post('/api/auth/register', {
    data: credentials, headers,
  })).status())).toBe(201)
  expect(await accountRequest(async () => (await page.request.post('/api/auth/login', {
    data: credentials, headers,
  })).status())).toBe(200)

  await page.goto('/trips')
  await page.getByLabel('Trip name').fill('Dated Nilgiris')
  await page.getByLabel('Days', { exact: true }).fill('2')
  await page.getByLabel('Start date (optional)').fill('2026-12-20')
  await page.getByRole('button', { name: 'Create trip' }).click()
  await expect(page.getByRole('heading', { name: 'Dated Nilgiris', level: 1 })).toBeVisible()
  await expect(page.getByText('20–21 Dec 2026').or(page.getByText('20 Dec – 21 Dec 2026'))).toBeVisible()

  const itinerary = page.getByRole('region', { name: /^Day \d+$/ })
  await expect(itinerary.getByRole('button', { name: 'Day 1 Sun, 20 Dec' })).toBeVisible()
  await expect(itinerary.getByText('Sun, 20 Dec').nth(1)).toBeVisible()

  const tripId = new URL(page.url()).pathname.split('/').pop() ?? ''
  const latest = await page.request.get('/api/trips/' + tripId)
  const { revision } = await latest.json() as { revision: number }
  expect((await page.request.put('/api/trips/' + tripId, {
    data: { title: 'Dated Nilgiris', revision, days: [['ooty', 'coimbatore'], []] },
    headers,
  })).status()).toBe(204)
  await page.reload()

  await page.getByRole('button', { name: 'Schedule and note for Ooty' }).click()
  await page.getByLabel('Planned time').fill('09:30')
  await page.getByLabel('Personal note (private unless shared)').fill('Botanical garden opening hour')
  await page.getByRole('button', { name: 'Save details' }).click()
  await expect(itinerary.getByText('9:30 AM')).toBeVisible()
  await expect(itinerary.getByText('Botanical garden opening hour')).toBeVisible()

  // Move Ooty to Day 2 and confirm details + calendar date persist across reload
  await page.getByLabel('Move Ooty to another day').selectOption('1')
  await expect(itinerary.getByRole('heading', { name: 'Day 2' })).toBeVisible()
  await expect(itinerary.getByText('Mon, 21 Dec').nth(1)).toBeVisible()
  await expect(itinerary.getByText('9:30 AM')).toBeVisible()
  await expect(itinerary.getByText('Botanical garden opening hour')).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Day 2 Mon, 21 Dec' }).click()
  await expect(itinerary.getByRole('link', { name: 'Ooty', exact: true })).toBeVisible()
  await expect(itinerary.getByText('9:30 AM')).toBeVisible()
  await expect(itinerary.getByText('Botanical garden opening hour')).toBeVisible()

  // Checklist add, toggle via keyboard/click, and reload
  const checklist = page.getByRole('region', { name: 'Trip checklist' })
  await checklist.getByLabel('New checklist item').fill('Book toy train tickets')
  await checklist.getByRole('button', { name: 'Add item' }).click()
  await checklist.getByLabel('New checklist item').fill('Pack woolens')
  await checklist.getByRole('button', { name: 'Add item' }).click()
  await checklist.getByRole('checkbox', { name: 'Book toy train tickets' }).check()
  await expect(checklist.getByText(/1 of 2 done/)).toBeVisible()

  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await expect(checklist.getByRole('checkbox', { name: 'Book toy train tickets' })).toBeChecked()
  await expect(checklist.getByRole('checkbox', { name: 'Pack woolens' })).not.toBeChecked()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)

  await page.getByRole('link', { name: 'All trips' }).click()
  await expect(page.getByText(/20 Dec – 21 Dec 2026/)).toBeVisible()
})

test('displays Coimbatore to Chennai road route estimates and remains editable when route provider fails', async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+lX2QAAAAASUVORK5CYII=', 'base64'),
  }))
  const username = `router_${randomUUID().slice(0, 8)}`
  const credentials = { username, password: 'playwright test-only passphrase' }
  expect(await accountRequest(async () => (await page.request.post('/api/auth/register', {
    data: credentials, headers: { 'X-TripPilot-Auth': '1' },
  })).status())).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(credentials.password)
  expect(await accountRequest(async () => {
    const login = page.waitForResponse((response) => response.url().endsWith('/api/auth/login'))
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    return (await login).status()
  })).toBe(200)

  const created = await page.request.post('/api/trips', {
    data: { title: 'Coimbatore to Chennai Drive', day_count: 1, days: [['coimbatore', 'chennai']] },
    headers: { 'X-TripPilot-Auth': '1' },
  })
  expect(created.status()).toBe(201)
  const { id } = await created.json() as { id: string }

  let failRoute = false
  await page.route(`**/api/trips/${id}/route*`, async (route) => {
    if (failRoute) {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ detail: 'Route service unavailable' }) })
      return
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        provider: 'openrouteservice',
        provider_status: 'ok',
        legs: [{
          from_slug: 'coimbatore',
          to_slug: 'chennai',
          from_day: 1,
          to_day: 1,
          status: 'ok',
          distance_meters: 497400,
          duration_seconds: 29700,
          geometry: [[11.00083, 76.96333], [11.66, 78.15], [13.0825, 80.275]],
        }],
      }),
    })
  })

  await page.goto(`/trips/${id}`)
  const routeMap = page.getByRole('region', { name: 'Interactive trip route map' })
  await expect(routeMap.getByTitle('1. Coimbatore · Day 1', { exact: true })).toBeVisible()
  await expect(routeMap.getByTitle('2. Chennai · Day 1', { exact: true })).toBeVisible()
  await expect(routeMap.locator('path.leaflet-interactive')).toHaveCount(1)
  await expect(page.getByText('Estimated driving total: 497 km · 8h 15m')).toBeVisible()
  await expect(page.getByText('From Coimbatore: Est. 497 km · 8h 15m')).toBeVisible()
  await expect(page.getByText(/Road routes ©/)).toBeVisible()
  const directions = page.getByRole('link', { name: 'Driving directions from Coimbatore to Chennai (opens Google Maps)' })
  await expect(directions).toHaveAttribute('href', /origin=Coimbatore.*destination=Chennai/)

  // Provider failure falls back to dashed order lines without blocking edits.
  failRoute = true
  await page.getByRole('button', { name: 'Move Chennai up' }).click()
  await expect(routeMap.getByTitle('1. Chennai · Day 1', { exact: true })).toBeVisible()
  await expect(routeMap.locator('path.leaflet-interactive')).toHaveCount(1)
  await expect(page.getByText('Road route unavailable. Dashed lines show stop order; open Directions for driving routes.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Driving directions from Chennai to Coimbatore (opens Google Maps)' })).toBeVisible()

  // Retrying succeeds cleanly once the provider recovers.
  failRoute = false
  await page.route(`**/api/trips/${id}/route*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        provider: 'openrouteservice',
        provider_status: 'ok',
        legs: [{
          from_slug: 'chennai',
          to_slug: 'coimbatore',
          from_day: 1,
          to_day: 1,
          status: 'ok',
          distance_meters: 498100,
          duration_seconds: 29820,
          geometry: [[13.0825, 80.275], [11.66, 78.15], [11.00083, 76.96333]],
        }],
      }),
    })
  })
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByText('From Chennai: Est. 498 km · 8h 17m')).toBeVisible()
})
