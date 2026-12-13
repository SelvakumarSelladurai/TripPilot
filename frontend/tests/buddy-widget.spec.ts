import { expect } from '@playwright/test'

import { test } from './destinationMapFixture'

test('opens over the catalog and keeps the conversation across closing and navigation', async ({ page }) => {
  await page.goto('/destinations')
  const launcher = page.getByRole('button', { name: 'Open Travel Buddy' })
  const panel = page.getByRole('dialog', { name: 'AI Travel Buddy' })
  await expect(panel).toBeHidden()
  await launcher.click()

  const input = panel.getByRole('textbox', { name: 'Your question' })
  await expect(input).toBeFocused()
  await input.fill('hi')
  await input.press('Enter')
  await expect(panel.getByRole('log')).toContainText('How’s your day going?')
  await expect(panel.getByRole('log').getByRole('link')).toHaveCount(0)
  await input.fill('What should I do in Trichy?')
  await input.press('Enter')
  const guide = panel.getByRole('link', { name: 'Tiruchirappalli guide' })
  await expect(guide).toHaveAttribute('href', '/destinations/tiruchirappalli')
  await expect(page).toHaveURL(/\/destinations$/)

  await panel.getByRole('button', { name: 'Minimize Travel Buddy' }).click()
  await expect(launcher).toBeFocused()
  await expect(panel).toBeHidden()
  await launcher.press('Enter')
  await expect(guide).toHaveCount(1)

  await input.fill('Thanks!')
  await input.press('Enter')
  await expect(panel.getByRole('log')).toContainText('You’re welcome!')
  await input.fill('What about food?')
  await input.press('Enter')
  await expect(panel.getByRole('heading', { name: 'Local food', exact: true })).toBeVisible()
  await expect(guide).toHaveCount(2)

  await guide.last().click()
  await expect(page).toHaveURL(/\/destinations\/tiruchirappalli$/)
  await expect(panel).toBeHidden()
  await launcher.click()
  await expect(guide).toHaveCount(2)
  await input.press('Escape')
  await expect(launcher).toBeFocused()
})

test('fits mobile, supports multiline input, and retries in the panel', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await page.route('**/api/buddy/chat', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.goto('/destinations')
  await page.getByRole('button', { name: 'Open Travel Buddy' }).click()
  const panel = page.getByRole('dialog', { name: 'AI Travel Buddy' })
  const input = panel.getByRole('textbox', { name: 'Your question' })
  const box = await panel.boundingBox()
  expect(box?.x).toBeGreaterThan(0)
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThan(375)
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThan(667)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)

  await input.fill('Food in Madras?')
  await input.press('End')
  await input.press('Shift+Enter')
  await expect(input).toHaveValue('Food in Madras?\n')
  await input.press('Enter')
  await expect(panel.getByRole('log')).toContainText('couldn’t load an answer')
  await panel.getByRole('button', { name: 'Retry' }).click()
  await expect(panel.getByRole('link', { name: 'Chennai guide' })).toBeVisible()

  await input.fill('What should I do in Trichy?')
  await input.press('Enter')
  await expect(panel.getByRole('link', { name: 'Tiruchirappalli guide' })).toBeAttached()
  await expect(panel.getByText('Here’s what I found in the TripPilot guides.').last()).toBeInViewport()

  await page.goto('/buddy')
  await expect(page.getByRole('button', { name: 'Open Travel Buddy' })).toBeHidden()
  await expect(page.getByRole('textbox', { name: 'Your question' })).toBeVisible()
})

test('shows thinking dots while waiting and respects reduced motion', async ({ page }) => {
  let releaseResponse!: () => void
  const response = new Promise<void>((resolve) => { releaseResponse = resolve })
  await page.route('**/api/buddy/chat', async (route) => {
    await response
    await route.fulfill({ json: { message: 'Try the temple prasadam.', guides: [] } })
  })

  await page.goto('/destinations')
  await page.getByRole('button', { name: 'Open Travel Buddy' }).click()
  const panel = page.getByRole('dialog', { name: 'AI Travel Buddy' })
  const input = panel.getByRole('textbox', { name: 'Your question' })
  const thinking = panel.getByRole('status').filter({ hasText: 'Travel Buddy is thinking' })
  const dot = thinking.locator('.buddy-thinking-dots i').first()

  try {
    await input.fill('Food in Trichy?')
    await input.press('Enter')
    await expect(thinking).toBeVisible()
    await expect(thinking.locator('.buddy-thinking-dots i')).toHaveCount(3)
    await expect(dot).toHaveCSS('animation-name', 'buddy-dot')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(dot).toHaveCSS('animation-name', 'none')
    await expect(thinking).toBeVisible()
  } finally {
    releaseResponse()
  }

  await expect(thinking).toHaveCount(0)
  await expect(panel.getByRole('log')).toContainText('Try the temple prasadam.')
})

test('shares a pending turn and draft with the full chat and clears both for a new chat', async ({ page }) => {
  let releaseResponse!: () => void
  const response = new Promise<void>((resolve) => { releaseResponse = resolve })
  await page.route('**/api/buddy/chat', async (route) => {
    await response
    await route.continue()
  }, { times: 1 })

  await page.goto('/destinations')
  await page.getByRole('button', { name: 'Open Travel Buddy' }).click()
  const panel = page.getByRole('dialog', { name: 'AI Travel Buddy' })
  const input = panel.getByRole('textbox', { name: 'Your question' })
  const thinking = page.getByRole('status').filter({ hasText: 'Travel Buddy is thinking' })

  try {
    await input.fill('What should I do in Trichy?')
    await input.press('Enter')
    await expect(thinking).toBeVisible()
    await input.fill('What about food?')
    await panel.getByRole('link', { name: 'Open full chat' }).click()
    await expect(page).toHaveURL(/\/buddy$/)
    await expect(page.getByRole('textbox', { name: 'Your question' })).toHaveValue('What about food?')
    await expect(thinking).toBeVisible()
  } finally {
    releaseResponse()
  }

  const guide = page.getByRole('link', { name: 'Tiruchirappalli guide' })
  await expect(guide).toBeVisible()
  await guide.click()
  await page.getByRole('button', { name: 'Open Travel Buddy' }).click()
  await expect(input).toHaveValue('What about food?')
  await expect(guide).toBeVisible()
  await panel.getByRole('button', { name: 'New chat' }).click()
  await expect(panel.getByRole('log')).toBeEmpty()
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()

  await input.fill('What about food?')
  await input.press('Enter')
  await expect(panel.getByRole('heading', { name: 'Local food', exact: true })).toBeVisible()
  await expect(guide).toBeVisible()
})

test('can stop a request and retry without duplicating the question', async ({ page }) => {
  let releaseResponse!: () => void
  const response = new Promise<void>((resolve) => { releaseResponse = resolve })
  await page.route('**/api/buddy/chat', async (route) => {
    await response
    await route.fulfill({ json: { message: 'Late reply', guides: [] } })
  }, { times: 1 })

  await page.goto('/buddy')
  const input = page.getByRole('textbox', { name: 'Your question' })
  const log = page.getByRole('log', { name: 'Conversation' })
  try {
    await input.fill('Food in Trichy?')
    const request = page.waitForRequest('**/api/buddy/chat')
    await input.press('Enter')
    await request
    await page.getByRole('button', { name: 'Stop response' }).click()
    await expect(log).toContainText('Response stopped.')
    await log.getByRole('button', { name: 'Retry' }).click()
    await expect(log.getByRole('link', { name: 'Tiruchirappalli guide' })).toBeVisible()
  } finally {
    releaseResponse()
  }
  await expect(log.getByText('Food in Trichy?', { exact: false })).toHaveCount(1)
  await expect(log).not.toContainText('Late reply')
})

test('draws attention twice, stays quiet after opening and respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/destinations')
  const launcher = page.getByRole('button', { name: 'Open Travel Buddy' })
  const halo = launcher.locator('.buddy-halo')
  await expect(halo).toHaveCSS('animation-name', 'buddy-halo')
  await expect(halo).toHaveCSS('animation-iteration-count', '2')
  await launcher.click()
  await page.keyboard.press('Escape')
  await expect(launcher).toBeFocused()
  await expect(halo).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(halo).toHaveCSS('animation-name', 'none')
  await expect(launcher.locator('svg')).toHaveCSS('animation-name', 'none')
})

test('offers a contextual travel prompt without stealing focus and opens chat on demand', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await page.goto('/destinations/ooty')
  const prompt = page.getByRole('button', { name: 'Planning a visit to Ooty?' })
  await expect(prompt).toBeVisible()
  await expect(prompt).not.toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await prompt.click()
  await expect(page.getByRole('textbox', { name: 'Your question' })).toBeFocused()
  await expect(prompt).toBeHidden()
  await page.keyboard.press('Escape')
  await page.reload()
  await page.getByRole('button', { name: 'Dismiss travel tip' }).click()
  await expect(page.getByRole('button', { name: 'Open Travel Buddy' })).toBeFocused()
  await expect(prompt).toBeHidden()
})
