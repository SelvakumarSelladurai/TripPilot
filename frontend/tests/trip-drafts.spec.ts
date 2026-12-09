import { randomUUID } from 'node:crypto'

import { expect, test } from '@playwright/test'

import { accountRequest } from './accountRequests'

test('hands a Buddy request to the planner, keeps the draft editable, and saves the reviewed stops', async ({ page }) => {
  const credentials = { username: `draft_${randomUUID().slice(0, 8)}`, password: 'playwright test-only passphrase' }
  const headers = { 'X-TripPilot-Auth': '1' }
  expect(await accountRequest(async () => (await page.request.post('/api/auth/register', {
    data: credentials, headers,
  })).status())).toBe(201)

  const prompt = 'Plan a 3-day Kerala trip using my saved places'
  await page.goto('/buddy')
  await page.getByRole('textbox', { name: 'Your question' }).fill(prompt)
  await page.getByRole('button', { name: 'Send question' }).click()
  await page.getByRole('link', { name: 'Review trip draft' }).click()
  await expect(page).toHaveURL('/trips/draft')
  await expect(page.getByLabel('What would you like to plan?')).toHaveValue(prompt)
  await expect(page.getByRole('checkbox', { name: 'Use only my saved places' })).toBeChecked()
  await page.getByRole('link', { name: 'Sign in to generate a draft' }).click()
  await expect(page).toHaveURL('/login?next=%2Ftrips%2Fdraft')
  await page.getByLabel('Username').fill(credentials.username)
  await page.getByLabel('Password', { exact: true }).fill(credentials.password)
  expect(await accountRequest(async () => {
    const login = page.waitForResponse((response) => response.url().endsWith('/api/auth/login'))
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    return (await login).status()
  })).toBe(200)
  await expect(page.getByLabel('What would you like to plan?')).toHaveValue(prompt)

  const kochi = { slug: 'kochi', name_en: 'Kochi', state: 'kerala' }
  const munnar = { slug: 'munnar', name_en: 'Munnar', state: 'kerala' }
  await page.route('**/api/trips/draft', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ prompt })
    await route.fulfill({ json: {
      status: 'draft', source: 'catalog', title: 'Kerala itinerary', state: 'kerala',
      saved_only: true, days: [[kochi], [munnar], []], options: [kochi, munnar],
    } })
  })
  await page.route('**/api/trips/draft', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.getByRole('button', { name: 'Generate draft' }).click()
  await expect(page.getByRole('alert')).toContainText('Couldn’t generate the draft')
  await page.getByRole('button', { name: 'Generate draft' }).click()
  await expect(page.getByRole('heading', { name: 'Review your draft' })).toBeFocused()
  await expect(page.getByText('Catalog draft from TripPilot guides.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Kochi', exact: true })).toHaveAttribute('href', '/destinations/kochi')
  expect(await (await page.request.get('/api/trips')).json()).toEqual([])

  await page.getByRole('button', { name: 'Remove Kochi from Day 1' }).press('Enter')
  await page.getByLabel('Add stop to Day 3').selectOption('kochi')
  await page.getByLabel('Trip name').fill('Kerala long weekend')
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.getByRole('button', { name: 'Save as new trip' }).click()
  await expect(page.getByRole('heading', { name: 'Kerala long weekend', level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Day 3', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Kochi', exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Day 2', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Munnar', exact: true })).toBeVisible()
})
