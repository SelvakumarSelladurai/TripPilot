import { randomUUID } from 'node:crypto'

import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'

import { accountRequest } from './accountRequests'
import { test } from './destinationMapFixture'

const HEADERS = { 'X-TripPilot-Auth': '1' }

async function registerAndSignIn(page: Page, prefix: string) {
  const username = `${prefix}_${randomUUID().slice(0, 8)}`
  const credentials = { username, password: 'playwright test-only passphrase' }
  expect(await accountRequest(async () => (await page.request.post('/api/auth/register', {
    data: credentials, headers: HEADERS,
  })).status())).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(credentials.password)
  expect(await accountRequest(async () => {
    const login = page.waitForResponse((response) => response.url().endsWith('/api/auth/login'))
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    return (await login).status()
  })).toBe(200)
  await expect(page).toHaveURL('/account')
  return credentials
}

test('resumes Trichy context across reload, keeps panel and page synced, and fits mobile', async ({ page }) => {
  await registerAndSignIn(page, 'buddysave')

  await page.goto('/buddy')
  const question = page.getByRole('textbox', { name: 'Your question' })
  await question.fill('What should I do in Trichy?')
  await question.press('Enter')

  const log = page.getByRole('log', { name: 'Conversation' })
  await expect(log.getByRole('link', { name: 'Tiruchirappalli guide' })).toBeVisible()
  await expect(page.getByText('Following up on Tiruchirappalli')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', { name: 'Resume What should I do in Trichy?' })).toBeVisible()
  await page.getByRole('button', { name: 'Resume What should I do in Trichy?' }).click()

  await expect(log.getByRole('link', { name: 'Tiruchirappalli guide' })).toHaveAttribute('href', '/destinations/tiruchirappalli')
  await expect(page.getByText('Following up on Tiruchirappalli')).toBeVisible()

  await question.fill('What about food?')
  await question.press('Enter')
  await expect(log.getByRole('heading', { name: 'Local food', exact: true })).toBeVisible()
  await expect(log.getByRole('link', { name: 'Tiruchirappalli guide' })).toHaveCount(2)

  // Floating widget stays synchronized across SPA navigation to the catalog.
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Destinations' }).click()
  await expect(page).toHaveURL('/destinations')
  await page.getByRole('button', { name: 'Open Travel Buddy' }).click()
  const panel = page.getByRole('dialog', { name: 'AI Travel Buddy' })
  await expect(panel.getByRole('log')).toContainText('What should I do in Trichy?')
  await expect(panel.getByRole('log')).toContainText('What about food?')
  await expect(panel.getByRole('link', { name: 'Tiruchirappalli guide' })).toHaveCount(2)

  // Full page reload + reopening widget restores the conversation via Resume and keeps mobile clean.
  await page.reload()
  await page.getByRole('button', { name: 'Open Travel Buddy' }).click()
  await panel.getByRole('button', { name: 'Resume What should I do in Trichy?' }).click()
  await expect(panel.getByRole('log')).toContainText('What about food?')

  // Mobile layout check for conversation drawer.
  await page.setViewportSize({ width: 375, height: 812 })
  await panel.getByRole('button', { name: 'Saved conversations' }).click()
  await expect(panel.getByRole('button', { name: 'Rename What should I do in Trichy?' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
})

test('supports rename, delete, late reply isolation, and retry without duplicate messages', async ({ page }) => {
  await registerAndSignIn(page, 'buddymgmt')
  await page.goto('/buddy')
  const input = page.getByRole('textbox', { name: 'Your question' })
  const log = page.getByRole('log', { name: 'Conversation' })

  await input.fill('What should I do in Trichy?')
  await input.press('Enter')
  await expect(log.getByRole('link', { name: 'Tiruchirappalli guide' })).toBeVisible()

  // Rename via keyboard and confirm persistence across reload.
  await page.getByRole('button', { name: 'Saved conversations' }).click()
  await page.getByRole('button', { name: 'Rename What should I do in Trichy?' }).click()
  const titleInput = page.getByLabel('Conversation title')
  await titleInput.fill('Trichy notes')
  await titleInput.press('Enter')
  await expect(page.getByText('Trichy notes').first()).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Resume Trichy notes' }).click()
  await expect(log.getByRole('link', { name: 'Tiruchirappalli guide' })).toBeVisible()

  // Retry after transient 503 failure never duplicates the turn.
  await page.route('**/api/buddy/conversations/*/turns', (route) => route.fulfill({
    status: 503,
    json: { detail: 'Account service unavailable' },
  }), { times: 1 })
  await input.fill('What about food?')
  await input.press('Enter')
  await expect(log).toContainText('couldn’t load an answer')
  await log.getByRole('button', { name: 'Retry' }).click()
  await expect(log.getByRole('heading', { name: 'Local food', exact: true })).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Resume Trichy notes' }).click()
  await expect(log.getByText('What about food?', { exact: false })).toHaveCount(1)

  // Start a new chat with a slow reply, switch back to Trichy notes before it finishes,
  // and verify the late reply lands on the Ooty conversation rather than Trichy notes.
  let releaseOoty!: () => void
  const ootyGate = new Promise<void>((resolve) => { releaseOoty = resolve })
  await page.route('**/api/buddy/conversations', async (route) => {
    if (route.request().method() === 'POST') {
      await ootyGate
      await route.continue()
      return
    }
    await route.continue()
  }, { times: 1 })

  try {
    await page.getByRole('button', { name: 'New chat' }).click()
    await input.fill('What should I do in Ooty?')
    await input.press('Enter')
    await expect(log).toContainText('Travel Buddy is thinking')

    await page.getByRole('button', { name: 'Saved conversations' }).click()
    await page.getByRole('button', { name: 'Resume Trichy notes' }).click()
    await expect(log).toContainText('Tiruchirappalli')
    await expect(log).not.toContainText('Ooty')
  } finally {
    releaseOoty()
  }

  await page.getByRole('button', { name: 'Saved conversations' }).click()
  const resumeOoty = page.getByRole('button', { name: 'Resume What should I do in Ooty?' })
  await expect(resumeOoty).toBeVisible()
  await resumeOoty.click()
  await expect(log.getByRole('link', { name: 'Ooty guide' })).toBeVisible()

  // Delete Ooty conversation permanently and confirm Trichy notes remains.
  await page.getByRole('button', { name: 'Saved conversations' }).click()
  await page.getByRole('button', { name: 'Delete What should I do in Ooty?' }).click()
  await page.getByRole('button', { name: 'Delete permanently What should I do in Ooty?' }).click()
  await expect(page.getByRole('button', { name: 'Resume What should I do in Ooty?' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Resume Trichy notes' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Resume What should I do in Ooty?' })).toHaveCount(0)
})

test('isolates conversations between accounts, clears guest chats on reload, and handles session expiry', async ({ page, context }) => {
  await registerAndSignIn(page, 'buddyiso1')
  await page.goto('/buddy')
  const input = page.getByRole('textbox', { name: 'Your question' })
  await input.fill('What should I do in Trichy?')
  await input.press('Enter')
  await expect(page.getByRole('log').getByRole('link', { name: 'Tiruchirappalli guide' })).toBeVisible()

  // Session expiry on live page surfaces sign-in prompt and hides conversations after reload.
  await context.clearCookies()
  await input.fill('What about food?')
  await input.press('Enter')
  await expect(page.getByRole('alert')).toContainText('Your session expired')
  await expect(page.getByRole('alert').getByRole('link', { name: 'Sign in' })).toBeVisible()

  // Guest mode keeps working, shows no saved conversations, and clears on reload.
  await page.reload()
  await expect(page.getByRole('button', { name: 'Saved conversations' })).toHaveCount(0)
  await input.fill('Where should I eat in Kovai?')
  await input.press('Enter')
  await expect(page.getByRole('log').getByRole('link', { name: 'Coimbatore guide' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('log')).toBeEmpty()

  // Second account cannot see the first account's saved chats.
  await registerAndSignIn(page, 'buddyiso2')
  await page.goto('/buddy')
  await expect(page.getByRole('button', { name: 'Saved conversations' })).toBeVisible()
  await page.getByRole('button', { name: 'Saved conversations' }).click()
  await expect(page.getByText('No saved conversations yet.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Resume What should I do in Trichy?' })).toHaveCount(0)
})
