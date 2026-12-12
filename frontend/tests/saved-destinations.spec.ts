import { randomUUID } from 'node:crypto'

import { expect, type Page } from '@playwright/test'

import { accountRequest } from './accountRequests'
import { test } from './destinationMapFixture'

const password = 'playwright test-only passphrase'

async function registerTraveler(page: Page) {
  const username = `saved_${randomUUID().slice(0, 8)}`
  expect(await accountRequest(async () => (await page.request.post('/api/auth/register', {
    data: { username, password }, headers: { 'X-TripPilot-Auth': '1' },
  })).status())).toBe(201)
  return username
}

async function signInFromSavedPage(page: Page, username: string) {
  await page.goto('/saved')
  await expect(page).toHaveURL('/login?next=%2Fsaved')
  await submitSignIn(page, username)
  await expect(page).toHaveURL('/saved')
}

async function submitSignIn(page: Page, username: string) {
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  expect(await accountRequest(async () => {
    const login = page.waitForResponse((response) => response.url().endsWith('/api/auth/login'))
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    return (await login).status()
  })).toBe(200)
}

async function signOut(page: Page) {
  await openMobileNavigation(page)
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Sign out' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'You’re signed out' })).toBeVisible()
}

async function openMobileNavigation(page: Page) {
  const toggle = page.getByRole('button', { name: 'Open navigation' })
  if (await toggle.isVisible()) await toggle.click()
}

async function openSaved(page: Page) {
  await openMobileNavigation(page)
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Saved', exact: true }).click()
}

async function signBackIn(page: Page, username: string) {
  await page.getByRole('link', { name: 'Sign in', exact: true }).click()
  await submitSignIn(page, username)
  await expect(page).toHaveURL('/account')
  await openSaved(page)
}

test('saves from cards and guides, displays regions together, and removes by keyboard', async ({ page }) => {
  const username = await registerTraveler(page)
  await signInFromSavedPage(page, username)
  await expect(page.getByRole('heading', { name: 'No saved destinations yet' })).toBeVisible()

  await page.goto('/destinations?state=delhi')
  const saveDelhi = page.getByRole('button', { name: 'Save New Delhi', exact: true })
  await saveDelhi.click()
  await expect(saveDelhi).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL('/destinations?state=delhi')

  await page.goto('/destinations/tiruchirappalli')
  const saveTrichy = page.getByRole('button', { name: 'Save Tiruchirappalli', exact: true })
  await page.route('**/api/saved-destinations/tiruchirappalli', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await saveTrichy.click()
  await expect(page.getByRole('alert')).toHaveText('Couldn’t save this destination. Try again.')
  await expect(saveTrichy).toHaveAttribute('aria-pressed', 'false')
  await saveTrichy.click()
  await expect(saveTrichy).toHaveAttribute('aria-pressed', 'true')

  await page.goto('/?state=delhi')
  await openSaved(page)
  await expect(page).toHaveURL('/saved?state=delhi')
  await expect(page.getByText('2 saved places', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'New Delhi', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tiruchirappalli', exact: true })).toHaveAttribute('href', '/destinations/tiruchirappalli')
  await page.reload()
  await expect(page.getByText('2 saved places', { exact: true })).toBeVisible()

  const removeDelhi = page.getByRole('button', { name: 'Remove New Delhi from saved destinations' })
  await removeDelhi.focus()
  await removeDelhi.press('Enter')
  await expect(page.getByText('1 saved place', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Saved destinations', level: 1 })).toBeFocused()
  await expect(page.getByRole('link', { name: 'New Delhi', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Tiruchirappalli', exact: true }).click()
  await expect(saveTrichy).toHaveAttribute('aria-pressed', 'true')
})

test('recovers from a list failure and keeps saved places private across account changes', async ({ page }) => {
  test.slow() // Five account requests may need to wait for the shared Nginx rate limit.
  await page.setViewportSize({ width: 390, height: 844 })
  const first = await registerTraveler(page)
  const second = await registerTraveler(page)
  await page.route('**/api/saved-destinations', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await signInFromSavedPage(page, first)
  await expect(page.getByRole('alert')).toContainText('Couldn’t load saved destinations')
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByRole('link', { name: 'Browse destinations' }).click()
  const saveOoty = page.getByRole('button', { name: 'Save Ooty', exact: true })
  await saveOoty.click()
  await expect(saveOoty).toHaveAttribute('aria-pressed', 'true')
  await openSaved(page)
  await expect(page.getByRole('link', { name: 'Ooty', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)

  await signOut(page)
  await signBackIn(page, second)
  await expect(page.getByRole('heading', { name: 'No saved destinations yet' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ooty', exact: true })).toHaveCount(0)
  await signOut(page)
  await signBackIn(page, first)
  await expect(page.getByRole('link', { name: 'Ooty', exact: true })).toBeVisible()
})
