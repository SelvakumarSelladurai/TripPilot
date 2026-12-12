import { randomUUID } from 'node:crypto'

import { expect, type Page } from '@playwright/test'

import { accountRequest } from './accountRequests'
import { test as base } from './destinationMapFixture'

type Fixtures = { browserErrors: string[] }

const test = base.extend<Fixtures>({
  browserErrors: [async ({ page }, use) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      const isExpectedDestinationFailure = message.location().url.includes('/api/destinations')
        && message.text().startsWith('Failed to load resource:')
      const isGuestSessionResponse = message.location().url.endsWith('/api/auth/me')
        && message.text().startsWith('Failed to load resource:') && message.text().includes('401')
      const isAuthRateLimitRetry = message.location().url.includes('/api/auth/')
        && message.text().startsWith('Failed to load resource:') && message.text().includes('429')
      if (
        message.type() === 'error'
        && !isExpectedDestinationFailure
        && !isGuestSessionResponse
        && !isAuthRateLimitRetry
      ) {
        errors.push(message.text())
      }
    })
    await use(errors)
    expect(errors, 'unexpected browser console errors').toEqual([])
  }, { auto: true }],
})

async function signInNewAccount(page: Page, prefix: string) {
  const username = `${prefix}_${randomUUID().slice(0, 8)}`
  const password = 'playwright test-only passphrase'
  expect(await accountRequest(async () => (await page.request.post('/api/auth/register', {
    data: { username, password },
    headers: { 'X-TripPilot-Auth': '1' },
  })).status())).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  expect(await accountRequest(async () => {
    const login = page.waitForResponse((response) => response.url().endsWith('/api/auth/login'))
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    return (await login).status()
  })).toBe(200)
  return username
}

async function stubMapTiles(page: Page) {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+lX2QAAAAASUVORK5CYII=', 'base64'),
  }))
}

test('searches destinations by alias and state, quick-adds across days, updates map, and handles errors', async ({ page }) => {
  await stubMapTiles(page)
  await signInNewAccount(page, 'searcher')

  const created = await page.request.post('/api/trips', {
    data: { title: 'Pan-India Explorer', day_count: 2 },
    headers: { 'X-TripPilot-Auth': '1' },
  })
  expect(created.status()).toBe(201)
  const { id: tripId } = await created.json() as { id: string }

  await page.route(`**/api/trips/${tripId}/route*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        provider: 'openrouteservice',
        provider_status: 'ok',
        legs: [{
          from_slug: 'coimbatore',
          to_slug: 'alappuzha',
          from_day: 1,
          to_day: 1,
          status: 'ok',
          distance_meters: 234500,
          duration_seconds: 18900,
          geometry: [[11.00083, 76.96333], [9.49806, 76.33884]],
        }],
      }),
    })
  })

  await page.goto(`/trips/${tripId}`)
  const addPanel = page.getByRole('region', { name: 'Add to Day 1' })
  const searchTab = addPanel.getByRole('tab', { name: 'Search destinations' })
  const savedTab = addPanel.getByRole('tab', { name: 'Saved destinations' })
  await expect(searchTab).toHaveAttribute('aria-selected', 'true')
  await expect(savedTab).toHaveAttribute('aria-selected', 'false')

  // Keyboard tab switching via ArrowRight / ArrowLeft, and empty-day button focuses search
  await searchTab.focus()
  await searchTab.press('ArrowRight')
  await expect(savedTab).toHaveAttribute('aria-selected', 'true')
  await expect(savedTab).toBeFocused()
  await expect(addPanel.getByText('Save a place to add it here.')).toBeVisible()

  await page.getByRole('button', { name: 'Add your first destination' }).click()
  await expect(searchTab).toHaveAttribute('aria-selected', 'true')
  const searchInput = addPanel.getByRole('searchbox', { name: 'Destination name or alias' })
  await expect(searchInput).toBeFocused()
  await expect(addPanel.getByText('Discover places across India')).toBeVisible()

  // Alias search with mixed case & extra whitespace -> Kovai -> Coimbatore
  await searchInput.fill('   kOvAi  ')
  const resultsList = addPanel.getByRole('list', { name: 'Destination search results' })
  await expect(resultsList.getByText('Coimbatore, Tamil Nadu')).toBeVisible()
  await expect(resultsList.getByRole('link', { name: 'View Coimbatore details' })).toHaveAttribute('href', '/destinations/coimbatore')
  const thumb = resultsList.locator('img').first()
  await expect(thumb).toHaveAttribute('alt', /.+/)

  // Quick Add Coimbatore to Day 1 via keyboard Enter
  await addPanel.getByRole('button', { name: 'Quick add Coimbatore to Day 1' }).press('Enter')
  const itinerary = page.getByRole('region', { name: /^Day \d+$/ })
  await expect(itinerary.getByRole('link', { name: 'Coimbatore', exact: true })).toBeVisible()
  await expect(addPanel.getByText('Added Coimbatore to Day 1.')).toBeVisible()
  await expect(page.getByText('2 days · 1 stop')).toBeVisible()
  await expect(addPanel.getByRole('button', { name: 'Coimbatore already on Day 1' })).toBeDisabled()

  // Other aliases: Trichy and Madras
  await searchInput.fill('Trichy')
  await expect(resultsList.getByText('Tiruchirappalli, Tamil Nadu')).toBeVisible()
  await searchInput.fill('MADRAS')
  await expect(resultsList.getByText('Chennai, Tamil Nadu')).toBeVisible()

  // Cross-state search + state filtering + no-results -> search all states
  await searchInput.fill('Alleppey')
  await expect(resultsList.getByText('Alappuzha, Kerala')).toBeVisible()
  await addPanel.getByLabel('State or union territory').selectOption('karnataka')
  await expect(addPanel.getByText('No destinations found')).toBeVisible()
  await addPanel.getByRole('button', { name: 'Search all states' }).click()
  await expect(resultsList.getByText('Alappuzha, Kerala')).toBeVisible()

  // Quick add Alappuzha to Day 1 -> route map and travel estimates update
  await addPanel.getByRole('button', { name: 'Quick add Alappuzha to Day 1' }).click()
  await expect(itinerary.getByRole('link')).toHaveText(['Coimbatore', 'Alappuzha'])
  await expect(page.getByText('2 days · 2 stops')).toBeVisible()
  const routeMap = page.getByRole('region', { name: 'Interactive trip route map' })
  await expect(routeMap.getByTitle('1. Coimbatore · Day 1', { exact: true })).toBeVisible()
  await expect(routeMap.getByTitle('2. Alappuzha · Day 1', { exact: true })).toBeVisible()
  await expect(routeMap.locator('path.leaflet-interactive')).toHaveCount(1)
  await expect(page.getByText('Estimated driving total: 235 km · 5h 15m')).toBeVisible()

  // Switch to Day 2: same destination (Coimbatore) can be added on a different day
  await page.getByRole('button', { name: 'Day 2', exact: true }).click()
  const day2Panel = page.getByRole('region', { name: 'Add to Day 2' })
  await day2Panel.getByRole('searchbox', { name: 'Destination name or alias' }).fill('Kovai')
  await expect(day2Panel.getByRole('button', { name: 'Quick add Coimbatore to Day 2' })).toBeEnabled()
  await day2Panel.getByRole('button', { name: 'Quick add Coimbatore to Day 2' }).click()
  await expect(itinerary.getByRole('link')).toHaveText(['Coimbatore'])
  await expect(page.getByText('2 days · 3 stops')).toBeVisible()

  // Error + Retry state on destination search
  let failSearch = true
  await page.route('**/api/destinations?*', async (route) => {
    if (failSearch) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Destination catalog unavailable' }),
      })
      return
    }
    await route.continue()
  })
  await day2Panel.getByRole('searchbox', { name: 'Destination name or alias' }).fill('Jaipur')
  await expect(day2Panel.getByText('Couldn’t search destinations right now.')).toBeVisible()
  failSearch = false
  await day2Panel.getByRole('button', { name: 'Retry' }).click()
  await expect(day2Panel.getByText('Jaipur, Rajasthan')).toBeVisible()

  // Persistence after reload
  await page.reload()
  await expect(itinerary.getByRole('link')).toHaveText(['Coimbatore', 'Alappuzha'])
  await page.getByRole('button', { name: 'Day 2', exact: true }).click()
  await expect(itinerary.getByRole('link')).toHaveText(['Coimbatore'])

  // Tablet & mobile responsiveness
  for (const viewport of [
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
  }
})

test('respects editor, viewer, and offline permissions for in-trip destination search', async ({ browser }) => {
  test.slow()
  const ownerContext = await browser.newContext()
  const collaboratorContext = await browser.newContext()
  const ownerPage = await ownerContext.newPage()
  const collaboratorPage = await collaboratorContext.newPage()

  try {
    await stubMapTiles(ownerPage)
    await stubMapTiles(collaboratorPage)

    await signInNewAccount(ownerPage, 'owner18')
    const collaboratorName = await signInNewAccount(collaboratorPage, 'collab18')

    const created = await ownerPage.request.post('/api/trips', {
      data: { title: 'Permission Check Trip', day_count: 2 },
      headers: { 'X-TripPilot-Auth': '1' },
    })
    expect(created.status()).toBe(201)
    const { id: tripId } = await created.json() as { id: string }

    // Invite collaborator as Viewer first
    await ownerPage.goto(`/trips/${tripId}`)
    await ownerPage.getByLabel('Collaborator username').fill(collaboratorName)
    await ownerPage.getByLabel('Access level').selectOption('viewer')
    await ownerPage.getByRole('button', { name: 'Send invite' }).click()
    await expect(ownerPage.getByText(`@${collaboratorName}`)).toBeVisible()

    // Collaborator accepts and opens trip as Viewer
    await collaboratorPage.goto('/trips')
    await collaboratorPage.getByRole('button', { name: 'Accept invitation to Permission Check Trip' }).click()
    await collaboratorPage.getByRole('link', { name: /Permission Check Trip/ }).click()
    await expect(collaboratorPage.getByText(/View-only access/)).toBeVisible()
    await expect(collaboratorPage.getByRole('button', { name: 'Delete day', exact: true })).toHaveCount(0)
    await expect(collaboratorPage.getByRole('region', { name: /Add to Day/ })).toHaveCount(0)
    await expect(collaboratorPage.getByRole('button', { name: 'Add your first destination' })).toHaveCount(0)

    // Promote collaborator to Editor -> search and quick add appear
    await ownerPage.getByLabel(`Role for ${collaboratorName}`).selectOption('editor')
    await collaboratorPage.reload()
    const editorAddPanel = collaboratorPage.getByRole('region', { name: 'Add to Day 1' })
    await expect(editorAddPanel).toBeVisible()
    await expect(collaboratorPage.getByRole('button', { name: 'Delete day', exact: true })).toBeEnabled()
    await editorAddPanel.getByRole('searchbox', { name: 'Destination name or alias' }).fill('Vizag')
    await expect(editorAddPanel.getByText('Visakhapatnam, Andhra Pradesh')).toBeVisible()
    await editorAddPanel.getByRole('button', { name: 'Quick add Visakhapatnam to Day 1' }).click()
    const itinerary = collaboratorPage.getByRole('region', { name: /^Day \d+$/ })
    await expect(itinerary.getByRole('link', { name: 'Visakhapatnam', exact: true })).toBeVisible()

    // Save for offline and go offline -> remains strictly read-only
    await collaboratorPage.getByRole('button', { name: 'Trip settings', exact: true }).click()
    await collaboratorPage.getByRole('button', { name: 'Save for offline' }).click()
    await expect(collaboratorPage.getByText('Saved on this device (read-only)')).toBeVisible()
    await collaboratorContext.setOffline(true)
    await collaboratorPage.reload()
    await expect(collaboratorPage.getByText(/Offline copy \(read-only\)/)).toBeVisible()
    await expect(collaboratorPage.getByRole('region', { name: /Add to Day/ })).toHaveCount(0)
    await expect(collaboratorPage.getByRole('button', { name: 'Add your first destination' })).toHaveCount(0)
    await collaboratorContext.setOffline(false)
  } finally {
    await ownerContext.close()
    await collaboratorContext.close()
  }
})
