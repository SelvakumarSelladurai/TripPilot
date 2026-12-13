import { expect, type Page } from '@playwright/test'

import type { Destination, DestinationRegion } from '../src/types/destinations'
import { test as base } from './destinationMapFixture'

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

async function mockTraveler(page: Page) {
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { username: 'traveler' } }))
  await page.route('**/api/saved-destinations', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/buddy/conversations', (route) => route.fulfill({ json: [] }))
}

async function openHomeWithSession(page: Page) {
  await mockTraveler(page)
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
    if (!destination.name_ta || !destination.best_time_to_visit) {
      throw new Error(`Incomplete Tamil Nadu guide for ${destination.slug}`)
    }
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

test('pins Tiruchirappalli in the desktop sidebar and keeps the map visible while scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 870 })
  await page.goto('/destinations/tiruchirappalli')
  const sidebar = page.getByRole('complementary', { name: 'Map and visit information' })
  const map = sidebar.getByRole('region', { name: 'Location map' })
  const frame = map.locator('iframe[title="OpenStreetMap of Tiruchirappalli"]')
  await expect(frame).toHaveAttribute('loading', 'lazy')
  const embed = new URL((await frame.getAttribute('src'))!)
  expect(embed.href).toMatch(/^https:\/\/www\.openstreetmap\.org\/export\/embed\.html\?/)
  expect(embed.searchParams.get('marker')).toBe('10.80644,78.68917')
  await expect(map.getByRole('link', { name: 'Open full map' })).toHaveAttribute('href', /mlat=10\.80644&mlon=78\.68917/)

  const shopping = page.getByRole('heading', { name: 'Shopping', exact: true })
  await shopping.scrollIntoViewIfNeeded()
  const [mapBox, shoppingBox] = await Promise.all([map.boundingBox(), shopping.boundingBox()])
  expect(mapBox!.x).toBeGreaterThan(shoppingBox!.x + shoppingBox!.width)
  expect(mapBox!.y).toBeLessThan(40)
  await expect(sidebar.getByRole('heading', { name: 'Best time to visit' })).toBeVisible()
})

test('offers the map jump link on mobile and an external search for guides without coordinates', async ({ page, request }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/destinations/new-delhi')
  await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Map', exact: true }).click()
  const map = page.getByRole('region', { name: 'Location map' })
  await expect(map).toBeFocused()
  await expect(map.locator('iframe[title="OpenStreetMap of New Delhi"]'))
    .toHaveAttribute('src', /marker=28\.6139%2C77\.2089/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)

  const destination = await (await request.get('/api/destinations/new-delhi')).json() as Destination
  await page.route('**/api/destinations/constructor', (route) => route.fulfill({
    json: { ...destination, slug: 'constructor', name_en: 'Example Place' },
  }))
  await page.goto('/destinations/constructor')
  await expect(map.locator('iframe')).toHaveCount(0)
  const search = map.getByRole('link', { name: 'Find on OpenStreetMap' })
  await expect(search).toBeVisible()
  const url = new URL((await search.getAttribute('href'))!)
  expect(url.origin).toBe('https://www.openstreetmap.org')
  expect(url.searchParams.get('query')).toBe('Example Place, delhi, India')
})

test('changes regions, scopes alias search, and restores the selection on reload', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/destinations')
  const openStates = async () => {
    await page.getByRole('button', { name: 'Open navigation' }).click()
    await page.getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'States & Territories' }).click()
  }
  const cards = page.locator('.card-grid')
  await expect(cards.getByRole('link', { name: 'Chennai', exact: true })).toBeVisible()

  await openStates()
  await expect(page).toHaveURL('/states')
  await expect(page.getByRole('heading', { level: 1, name: 'States & Territories' })).toBeVisible()
  await expect(page.getByRole('combobox')).toHaveCount(0)
  const states = page.getByRole('list', { name: 'States', exact: true })
  const territories = page.getByRole('list', { name: 'Union Territories', exact: true })
  await expect(states.getByRole('link')).toHaveCount(28)
  await expect(territories.getByRole('link')).toHaveCount(8)
  await expect(states.getByRole('link', { name: 'Tamil Nadu', exact: true })).toHaveAttribute('aria-current', 'true')
  await states.getByRole('link', { name: 'Kerala', exact: true }).click()
  await expect(page).toHaveURL(/state=kerala/)
  await expect(cards.getByRole('link', { name: 'Munnar', exact: true })).toBeVisible()
  await expect(cards.getByRole('link', { name: 'Chennai', exact: true })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)

  const search = page.getByRole('searchbox', { name: 'Search destinations' })
  await search.fill('Alleppey')
  await search.press('Enter')
  await expect(cards.getByRole('link')).toHaveCount(1)
  await expect(cards.getByRole('link', { name: 'Alappuzha', exact: true })).toBeVisible()
  await page.reload()
  await expect(search).toHaveValue('Alleppey')
  await expect(page).toHaveURL(/state=kerala/)
  await cards.getByRole('link', { name: 'Alappuzha', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Alappuzha', level: 1 })).toBeVisible()
  await page.getByRole('link', { name: 'All destinations', exact: true }).click()
  await expect(page).toHaveURL('/destinations?state=kerala')

  await openStates()
  await expect(page).toHaveURL('/states?state=kerala')
  await expect(states.getByRole('link', { name: 'Kerala', exact: true })).toHaveAttribute('aria-current', 'true')
  await territories.getByRole('link', { name: 'Delhi', exact: true }).click()
  await expect(cards.getByRole('link', { name: 'New Delhi', exact: true })).toBeVisible()
  await expect(cards.getByRole('link', { name: 'Alappuzha', exact: true })).toHaveCount(0)
})

test('uses the region chosen in the directory for the homepage hero and search', async ({ page }) => {
  await openHomeWithSession(page)
  const hero = page.locator('.home-hero')
  const nav = page.getByRole('navigation', { name: 'Main navigation' })
  const directory = nav.getByRole('link', { name: 'States & Territories' })
  const featured = page.locator('.card-grid')
  await expect(hero.getByRole('heading', { level: 1 })).toContainText('Tamil Nadu')

  await directory.click()
  await page.getByRole('list', { name: 'States', exact: true }).getByRole('link', { name: 'Kerala', exact: true }).click()
  await expect(page).toHaveURL('/destinations?state=kerala')
  await nav.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(page).toHaveURL('/?state=kerala')
  await expect(hero.getByRole('heading', { level: 1 })).toContainText('Kerala')
  await expect(hero.getByRole('img', { name: 'Tea plantations on the slopes around Munnar, Kerala' }))
    .toBeVisible()
  await expect(featured.getByRole('link', { name: 'Munnar', exact: true })).toBeVisible()
  await expect(featured.getByRole('link', { name: 'Ooty', exact: true })).toHaveCount(0)

  await nav.getByRole('link', { name: 'Destinations', exact: true }).click()
  await expect(page).toHaveURL('/destinations?state=kerala')
  await nav.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(hero.getByRole('heading', { level: 1 })).toContainText('Kerala')
  await page.reload()
  await expect(hero.getByRole('heading', { level: 1 })).toContainText('Kerala')
  const search = hero.getByRole('searchbox', { name: 'Search destinations' })
  await search.fill('Alleppey')
  await search.press('Enter')
  await expect(page).toHaveURL(/q=Alleppey&state=kerala$/)
  await expect(page.locator('.card-grid').getByRole('link', { name: 'Alappuzha', exact: true })).toBeVisible()

  await directory.click()
  await page.getByRole('list', { name: 'Union Territories', exact: true }).getByRole('link', { name: 'Delhi', exact: true }).click()
  await nav.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(hero.getByRole('heading', { level: 1 })).toContainText('Delhi')
  await expect(hero.getByRole('img', { name: /India Gate/i })).toBeVisible()
  await expect(hero.getByRole('link', { name: 'Original image by Benison' }))
    .toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:India_Gate_from_Rajpath.jpg')
  await expect(featured.getByRole('link', { name: 'New Delhi', exact: true })).toBeVisible()
})

for (const [layout, width] of [['mobile', 390], ['desktop', 1440]] as const) {
  test(`loads a unique Home hero for every region on ${layout}`, async ({ page, request }) => {
    const response = await request.get('/api/destinations/states')
    expect(response.ok()).toBeTruthy()
    const regions: DestinationRegion[] = await response.json()
    expect(regions).toHaveLength(36)

    await page.setViewportSize({ width, height: 875 })
    await mockTraveler(page)
    const hero = page.locator('.home-hero')
    const sources = new Set<string>()
    for (const { slug, name } of regions) {
      await test.step(name, async () => {
        await page.goto('/?state=' + slug)
        await expect(hero.getByRole('heading', { level: 1 })).toContainText(name)
        const photo = hero.getByRole('img')
        await expect(photo).toHaveAttribute('alt', /\S/)
        await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(500)
        const src = await photo.evaluate((image: HTMLImageElement) => image.currentSrc)
        expect(src.includes('-small-')).toBe(layout === 'mobile')
        sources.add(src)
        await expect(hero.getByRole('link', { name: /^Original image by / })).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      })
    }
    expect(sources.size).toBe(regions.length)
  })
}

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
  await expect(page.getByRole('link', { name: 'Original image by KennyOMG' })).toHaveAttribute('href', /commons.wikimedia.org/)
  await nav.getByRole('link', { name: 'About' }).click()
  await expect(page.getByRole('heading', { name: 'About TripPilot' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'A weekend from Madurai to the hills' })).toBeVisible()
  await expect(page.getByText('Photography credits')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Photo credits' })).toHaveCount(0)
  await page.getByText('Who can see my plans and expenses?').press('Enter')
  await expect(page.getByText(/Trips start private/)).toBeVisible()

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

test('About keeps the selected region and supports keyboard reading at multiple widths', async ({ page }) => {
  await page.goto('/about?state=kerala')
  const main = page.getByRole('main')
  await expect(main.getByRole('link', { name: 'Explore destinations' })).toHaveAttribute('href', '/destinations?state=kerala')
  await expect(main.getByRole('link', { name: 'Ask Travel Buddy' })).toHaveAttribute('href', '/buddy?state=kerala')
  await expect(main.locator('summary')).toHaveCount(6)
  for (const summary of await main.locator('summary').all()) {
    await summary.press('Enter')
    await expect(summary.locator('..')).toHaveAttribute('open', '')
  }
  for (const width of [375, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
})
