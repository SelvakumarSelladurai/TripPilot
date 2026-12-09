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
  await expect(panel.getByRole('link')).toHaveCount(0)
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
  await page.setViewportSize({ width: 375, height: 812 })
  await page.route('**/api/buddy/chat', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.goto('/destinations')
  await page.getByRole('button', { name: 'Open Travel Buddy' }).click()
  const panel = page.getByRole('dialog', { name: 'AI Travel Buddy' })
  const input = panel.getByRole('textbox', { name: 'Your question' })
  const box = await panel.boundingBox()
  expect(box?.x).toBeGreaterThan(0)
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThan(375)
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThan(812)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)

  await input.fill('Food in Madras?')
  await input.press('End')
  await input.press('Shift+Enter')
  await expect(input).toHaveValue('Food in Madras?\n')
  await input.press('Enter')
  await expect(panel.getByRole('log')).toContainText('couldn’t load an answer')
  await panel.getByRole('button', { name: 'Retry' }).click()
  await expect(panel.getByRole('link', { name: 'Chennai guide' })).toBeVisible()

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
