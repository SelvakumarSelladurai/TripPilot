import { randomUUID } from 'node:crypto'

import { expect, type Page } from '@playwright/test'

import { accountRequest } from './accountRequests'
import { test } from './destinationMapFixture'

async function readOfflineDbCounts(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('trippilot-offline', 1)
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('trips')) {
          req.result.createObjectStore('trips', { keyPath: 'id' })
        }
        if (!req.result.objectStoreNames.contains('meta')) {
          req.result.createObjectStore('meta', { keyPath: 'key' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    try {
      const tx = db.transaction(['trips', 'meta'], 'readonly')
      const trips = await new Promise<unknown[]>((resolve, reject) => {
        const req = tx.objectStore('trips').getAll()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      const meta = await new Promise<unknown[]>((resolve, reject) => {
        const req = tx.objectStore('meta').getAll()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      return { trips: trips.length, meta: meta.length }
    } finally {
      db.close()
    }
  })
}

test('saves a trip offline for read-only viewing in airplane mode and removes private snapshots on sign-out', async ({ page, context }) => {
  let tileRequests = 0
  await page.route('https://tile.openstreetmap.org/**', async (route) => {
    tileRequests += 1
    await route.fulfill({
      contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+lX2QAAAAASUVORK5CYII=', 'base64'),
    })
  })

  const username = `offline_${randomUUID().slice(0, 8)}`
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

  const offlineTripRes = await page.request.post('/api/trips', {
    data: { title: 'Nilgiri Rail & Plains', day_count: 2, days: [['coimbatore'], ['ooty']] },
    headers: { 'X-TripPilot-Auth': '1' },
  })
  expect(offlineTripRes.status()).toBe(201)
  const { id: offlineTripId } = await offlineTripRes.json() as { id: string }

  const onlineOnlyTripRes = await page.request.post('/api/trips', {
    data: { title: 'Online Only Plan', day_count: 1, days: [['chennai']] },
    headers: { 'X-TripPilot-Auth': '1' },
  })
  expect(onlineOnlyTripRes.status()).toBe(201)
  const { id: onlineOnlyTripId } = await onlineOnlyTripRes.json() as { id: string }

  await page.goto(`/trips/${offlineTripId}`)
  await expect(page.getByRole('heading', { name: 'Nilgiri Rail & Plains', level: 1 })).toBeVisible()
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) await navigator.serviceWorker.ready
  })

  const tilesBeforeSave = tileRequests
  await page.getByRole('button', { name: 'Save for offline' }).press('Enter')
  await expect(page.getByText('Saved on this device (read-only)')).toBeVisible()
  await expect(page.getByText(/Last refreshed/)).toBeVisible()
  expect(tileRequests - tilesBeforeSave).toBe(0)
  expect((await readOfflineDbCounts(page)).trips).toBe(1)

  // Verify Trips list shows an offline indicator while online.
  await page.goto('/trips')
  await expect(page.getByRole('link', { name: /Nilgiri Rail & Plains.*Saved offline/ })).toBeVisible()

  // Switch into airplane mode and reload directly on the downloaded trip route.
  await page.goto(`/trips/${offlineTripId}`)
  await expect(page.getByRole('heading', { name: 'Nilgiri Rail & Plains', level: 1 })).toBeVisible()
  const tilesBeforeOffline = tileRequests
  await context.setOffline(true)
  await page.reload()

  await expect(page.getByRole('heading', { name: 'Nilgiri Rail & Plains', level: 1 })).toBeVisible()
  await expect(page.getByText(/Offline copy \(read-only\) · Last refreshed/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Day 1', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Day 2', exact: true })).toBeVisible()
  await expect(page.getByText('Coimbatore', { exact: true })).toBeVisible()
  await expect(page.getByText('Ooty', { exact: true })).toBeVisible()

  // Strictly read-only: no editor inputs, mutation buttons, or Leaflet map tiles offline.
  await expect(page.getByRole('button', { name: 'Add day' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Rename trip' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Interactive trip route map' })).toHaveCount(0)
  expect(tileRequests - tilesBeforeOffline).toBe(0)

  // Check mobile viewport responsiveness offline.
  await page.setViewportSize({ width: 390, height: 820 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.setViewportSize({ width: 1280, height: 800 })

  // Offline print view also renders the downloaded itinerary without edits.
  await page.getByRole('link', { name: 'Print view' }).click()
  await expect(page).toHaveURL(`/trips/${offlineTripId}/print`)
  await expect(page.getByRole('heading', { name: 'Nilgiri Rail & Plains', level: 1 })).toBeVisible()
  await expect(page.getByText(/Offline copy \(read-only\) · Last refreshed/)).toBeVisible()
  await expect(page.getByText('Coimbatore', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Back to trip' }).click()

  // Trips overview in airplane mode shows downloaded trips and disables trip creation.
  await page.getByRole('link', { name: 'All trips' }).click()
  await expect(page.getByText('You’re offline. Showing itineraries saved on this device (read-only).')).toBeVisible()
  await expect(page.getByText('Offline viewing is read-only. Connect to the internet to create or edit trips.')).toBeVisible()
  await expect(page.getByRole('link', { name: /Nilgiri Rail & Plains/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Online Only Plan/ })).toHaveCount(0)

  // Un-downloaded trip clearly explains it is unavailable offline.
  await page.goto(`/trips/${onlineOnlyTripId}`)
  await expect(page.getByRole('heading', { name: 'This trip isn’t available offline' })).toBeVisible()

  // Reconnect and verify Refresh offline copy pulls external edits and Remove download cleans IndexedDB.
  await context.setOffline(false)
  await page.goto(`/trips/${offlineTripId}`)
  await expect(page.getByRole('button', { name: 'Rename trip' })).toBeVisible()

  const latestRes = await page.request.get(`/api/trips/${offlineTripId}`)
  const { revision } = await latestRes.json() as { revision: number }
  expect((await page.request.put(`/api/trips/${offlineTripId}`, {
    data: { title: 'Nilgiri Rail & Plains', revision, days: [['coimbatore'], ['ooty', 'chennai']] },
    headers: { 'X-TripPilot-Auth': '1' },
  })).status()).toBe(204)

  await page.getByRole('button', { name: 'Refresh offline copy' }).click()
  await expect(page.getByRole('button', { name: 'Refresh offline copy' })).toBeEnabled()
  await page.getByRole('button', { name: 'Day 2', exact: true }).click()
  await expect(page.getByText('Chennai', { exact: true })).toBeVisible()

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('Chennai', { exact: true })).toBeVisible()

  // Removing download offline deletes snapshot immediately.
  await page.getByRole('button', { name: 'Remove download' }).click()
  await expect(page.getByRole('heading', { name: 'This trip isn’t available offline' })).toBeVisible()
  expect((await readOfflineDbCounts(page)).trips).toBe(0)

  // Reconnect, re-download, verify CacheStorage excludes private/external URLs, then sign out cleanly.
  await context.setOffline(false)
  await page.goto(`/trips/${offlineTripId}`)
  await page.getByRole('button', { name: 'Save for offline' }).click()
  await expect(page.getByText('Saved on this device (read-only)')).toBeVisible()
  expect((await readOfflineDbCounts(page)).trips).toBe(1)

  const cachedUrls = await page.evaluate(async () => {
    const cache = await caches.open('trippilot-shell-v1')
    const keys = await cache.keys()
    return keys.map((req) => req.url)
  })
  expect(cachedUrls.some((url) => url.includes('/api/'))).toBe(false)
  expect(cachedUrls.some((url) => url.includes('tile.openstreetmap.org'))).toBe(false)

  await page.getByRole('link', { name: 'Sign out' }).click()
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'You’re signed out' })).toBeVisible()

  // Confirm all private offline data is wiped on sign-out, and offline reload cannot expose the trip.
  expect(await readOfflineDbCounts(page)).toEqual({ trips: 0, meta: 0 })
  await context.setOffline(true)
  await page.goto(`/trips/${offlineTripId}`)
  await expect(page).toHaveURL(new RegExp(`/login\\?next=%2Ftrips%2F${offlineTripId}`))
  await expect(page.getByText('Nilgiri Rail & Plains')).toHaveCount(0)
  await context.setOffline(false)
})

test('replaces previous account offline data when signing in with a different account', async ({ page, context }) => {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+lX2QAAAAASUVORK5CYII=', 'base64'),
  }))

  const userA = `offa_${randomUUID().slice(0, 8)}`
  const userB = `offb_${randomUUID().slice(0, 8)}`
  const password = 'playwright test-only passphrase'
  for (const username of [userA, userB]) {
    expect(await accountRequest(async () => (await page.request.post('/api/auth/register', {
      data: { username, password }, headers: { 'X-TripPilot-Auth': '1' },
    })).status())).toBe(201)
  }

  await page.goto('/login')
  await page.getByLabel('Username').fill(userA)
  await page.getByLabel('Password', { exact: true }).fill(password)
  expect(await accountRequest(async () => {
    const login = page.waitForResponse((response) => response.url().endsWith('/api/auth/login'))
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    return (await login).status()
  })).toBe(200)

  const created = await page.request.post('/api/trips', {
    data: { title: 'Account A Secret Plan', day_count: 1, days: [['madurai']] },
    headers: { 'X-TripPilot-Auth': '1' },
  })
  expect(created.status()).toBe(201)
  const { id: tripAId } = await created.json() as { id: string }

  await page.goto(`/trips/${tripAId}`)
  await page.getByRole('button', { name: 'Save for offline' }).click()
  await expect(page.getByText('Saved on this device (read-only)')).toBeVisible()
  expect((await readOfflineDbCounts(page)).trips).toBe(1)

  // Sign in directly as user B without first opening /sign-out.
  await context.clearCookies()
  await page.goto('/login')
  await page.getByLabel('Username').fill(userB)
  await page.getByLabel('Password', { exact: true }).fill(password)
  expect(await accountRequest(async () => {
    const login = page.waitForResponse((response) => response.url().endsWith('/api/auth/login'))
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    return (await login).status()
  })).toBe(200)

  await expect(page).toHaveURL('/account')
  expect((await readOfflineDbCounts(page)).trips).toBe(0)
})
