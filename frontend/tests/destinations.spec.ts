import { expect, test as base, type Page } from '@playwright/test'

import type { Destination } from '../src/types/destinations'

type Fixtures = { browserErrors: string[] }

const test = base.extend<Fixtures>({
  browserErrors: [async ({ page }, use) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      const isDestinationHttpResponse = message.location().url.includes('/api/destinations')
        && message.text().startsWith('Failed to load resource:')
      const isGuestSessionResponse = message.location().url.endsWith('/api/auth/me')
        && message.text().startsWith('Failed to load resource:') && message.text().includes('401')
      if (message.type() === 'error' && !isDestinationHttpResponse && !isGuestSessionResponse) {
        errors.push(message.text())
      }
    })
    await use(errors)
    expect(errors, 'unexpected browser console errors').toEqual([])
  }, { auto: true }],
})

async function openHomeWithSession(page: Page) {
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { username: 'traveler' } }))
  await page.goto('/')
  await expect(page.getByRole('searchbox', { name: 'Search destinations' })).toBeVisible()
}

test('lists the live catalog and renders all 15 guide pages after direct navigation', async ({ page, request }) => {
  const response = await request.get('/api/destinations')
  expect(response.ok()).toBeTruthy()
  const destinations: Destination[] = await response.json()
  expect(destinations).toHaveLength(15)

  await page.goto('/destinations')
  await expect(page.getByRole('heading', { name: 'Explore destinations' })).toBeVisible()
  await expect(page.locator('.card-grid').getByRole('link')).toHaveCount(15)

  for (const destination of destinations) {
    await page.goto('/destinations/' + destination.slug)
    await expect(page.getByRole('heading', { level: 1, name: destination.name_en, exact: true })).toBeVisible()
    await expect(page.locator('main p[lang="ta"]').first()).toHaveText(destination.name_ta)
    await expect(page.getByText(destination.description, { exact: true })).toBeVisible()
    await expect(page.getByText(destination.best_time_to_visit, { exact: true })).toBeVisible()
    for (const [category, items] of Object.entries(destination.highlights)) {
      await expect(page.locator(`[id="${category}"] li`)).toHaveText(items)
    }
    const image = page.locator('figure img')
    await expect(image).toHaveAttribute('alt', /.+/)
    await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  }

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: destinations.at(-1)?.name_en })).toBeVisible()
})

test('submits alias searches from home and catalog, then restores the URL on reload', async ({ page }) => {
  await openHomeWithSession(page)
  const search = page.getByRole('searchbox', { name: 'Search destinations' })
  for (const [query, name] of [[' KoVaI  ', 'Coimbatore'], ['Madras', 'Chennai'], ['Trichy', 'Tiruchirappalli']]) {
    await search.fill(query)
    await search.press('Enter')
    await expect(page.getByRole('link', { name, exact: true })).toBeVisible()
    await expect(page.locator('.card-grid').getByRole('link')).toHaveCount(1)
  }
  await page.reload()
  await expect(search).toHaveValue('Trichy')
  await expect(page.getByRole('link', { name: 'Tiruchirappalli', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Tiruchirappalli', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Tiruchirappalli', level: 1 })).toBeVisible()
})

test('navigates through collections, prompts, About, Buddy and custom 404 pages', async ({ page }) => {
  await openHomeWithSession(page)
  await page.getByRole('link', { name: 'Hill stations' }).click()
  await expect(page.getByRole('link', { name: 'Hill stations' })).toHaveAttribute('aria-current', 'true')
  await expect(page.locator('.card-grid').getByRole('link')).toHaveCount(3)

  const nav = page.getByRole('navigation', { name: 'Main navigation' })
  await nav.getByRole('link', { name: 'Home' }).click()
  await page.getByRole('link', { name: 'What should I try on a food trail?' }).click()
  await expect(page).toHaveURL(/\/destinations\/madurai#local_food$/)
  await expect(page.locator('#local_food')).toBeFocused()
  await page.getByRole('link', { name: 'Photo credit', exact: true }).click()
  await expect(page).toHaveURL(/\/about#photo-madurai$/)
  await expect(page.getByRole('heading', { name: 'Photography credits' })).toBeVisible()
  await expect(page.locator('.credits li')).toHaveCount(16)

  await nav.getByRole('link', { name: 'AI Travel Buddy' }).click()
  await expect(page.getByRole('heading', { name: 'AI Travel Buddy', level: 1 })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Your question' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'AI Travel Buddy', level: 1 })).toBeVisible()

  await page.goto('/destinations/no-such-destination')
  await expect(page.getByRole('heading', { name: 'Destination not found' })).toBeVisible()
  await page.goto('/another-road')
  await expect(page.getByRole('heading', { name: 'You’ve taken a wrong turn' })).toBeVisible()
})

test('shows loading skeletons and an empty search state', async ({ page }) => {
  const queryUrl = '**/api/destinations?q=unmatched+place'
  let releaseResponse: () => void = () => {}
  const responseGate = new Promise<void>((resolve) => { releaseResponse = resolve })
  await page.route(queryUrl, async (route) => {
    await responseGate
    await route.continue()
  })

  try {
    await page.goto('/destinations?q=unmatched+place')
    await expect(page.getByRole('status')).toHaveText('Loading destinations…')
    await expect(page.locator('.skeleton-card')).toHaveCount(6)
  } finally {
    releaseResponse()
  }

  await expect(page.getByRole('heading', { name: 'No destinations found' })).toBeVisible()
  await page.getByRole('link', { name: 'View all destinations' }).click()
  await expect(page.locator('.card-grid').getByRole('link')).toHaveCount(15)
})

test('recovers from catalog and guide API failures with retry', async ({ page }) => {
  await page.route('**/api/destinations', (route) => route.fulfill({ status: 503, json: { detail: 'Unavailable' } }), { times: 1 })
  await page.goto('/destinations')
  await expect(page.getByRole('alert')).toContainText('Couldn’t load destinations')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.card-grid').getByRole('link')).toHaveCount(15)

  await page.route('**/api/destinations/ooty', (route) => route.abort('failed'), { times: 1 })
  await page.getByRole('link', { name: 'Ooty', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Couldn’t load this destination')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Ooty', level: 1 })).toBeVisible()
})

for (const [viewport, columns] of [
  [{ width: 375, height: 812 }, 1],
  [{ width: 820, height: 1040 }, 2],
  [{ width: 1440, height: 960 }, 3],
] as const) {
  test(`fits the ${viewport.width}px layout and supports keyboard navigation`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await openHomeWithSession(page)
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Skip to main content' })
    await expect(skip).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('main')).toBeFocused()
    await expect(page.locator('.home-hero img')).toBeVisible()

    if (columns === 1) {
      const toggle = page.getByRole('button', { name: 'Open navigation' })
      await toggle.focus()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(toggle).toBeFocused()
      await toggle.click()
    }

    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Destinations' }).click()
    await expect(page.locator('.card-grid').getByRole('link')).toHaveCount(15)
    expect(await page.locator('.card-grid').evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length)).toBe(columns)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)

    await page.getByRole('link', { name: 'Kanchipuram', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Kanchipuram', level: 1 })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
  })
}
