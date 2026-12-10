import { expect } from '@playwright/test'

import { test } from './destinationMapFixture'

test('answers an alias question and follow-up with a link to the canonical guide', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/buddy')
  const question = page.getByRole('textbox', { name: 'Your question' })
  const send = page.getByRole('button', { name: 'Send question' })
  const conversation = page.getByRole('log', { name: 'Conversation' })

  await page.getByRole('button', { name: 'What should I do in Trichy?' }).click()
  await expect(question).toBeFocused()
  await expect(question).toHaveValue('What should I do in Trichy?')
  await send.click()
  const guide = conversation.getByRole('link', { name: 'Tiruchirappalli guide' })
  await expect(guide).toHaveAttribute('href', '/destinations/tiruchirappalli')

  await page.getByRole('button', { name: 'Local food', exact: true }).click()
  await expect(conversation.getByRole('heading', { name: 'Local food', exact: true })).toBeVisible()
  await expect(guide).toHaveCount(2)
  await guide.last().click()
  await expect(page.getByRole('heading', { name: 'Tiruchirappalli', level: 1 })).toBeVisible()
  expect(errors).toEqual([])
})

test('keeps the question and supports retry after an API failure', async ({ page }) => {
  await page.route('**/api/buddy/chat', (route) => route.fulfill({
    status: 503,
    json: { detail: 'Catalog unavailable' },
  }), { times: 1 })
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/buddy')
  const question = page.getByRole('textbox', { name: 'Your question' })
  const send = page.getByRole('button', { name: 'Send question' })
  const conversation = page.getByRole('log', { name: 'Conversation' })
  await expect(send).toBeDisabled()

  await question.fill('Food in Madras?')
  await send.click()
  await expect(conversation).toContainText('couldn’t load an answer')
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(conversation.getByRole('link', { name: 'Chennai guide' })).toBeVisible()
  await expect(conversation.getByText('Food in Madras?', { exact: false })).toHaveCount(1)

  await question.fill('Food in Imaginaryville?')
  await send.click()
  await expect(conversation).toContainText('Which destination are you planning to visit?')
  await expect(conversation.getByRole('link', { name: 'Chennai guide' })).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
})

test('suggests places for the selected region and follows up across a comparison', async ({ page }) => {
  await page.goto('/buddy?state=kerala')
  await expect(page.getByRole('button', { name: 'What should I do in Kochi?' })).toBeVisible()
  const input = page.getByRole('textbox', { name: 'Your question' })
  const conversation = page.getByRole('log', { name: 'Conversation' })
  await input.fill('Where should I go in Kerala?')
  await input.press('Enter')
  await expect(conversation.getByRole('link', { name: 'Munnar guide' })).toHaveAttribute('href', '/destinations/munnar')

  await input.fill('Compare Trichy and Kovai')
  await input.press('Enter')
  await expect(page.getByText('Following up on Tiruchirappalli, Coimbatore')).toBeVisible()
  await page.getByRole('button', { name: 'Local food', exact: true }).click()
  await expect(conversation.getByRole('heading', { name: 'Local food', exact: true })).toHaveCount(2)
  await expect(conversation.getByRole('link', { name: 'Coimbatore guide' })).toHaveCount(2)
})

test('shows a synthesized answer with its catalog evidence after keyboard submission', async ({ page }) => {
  await page.route('**/api/buddy/chat', (route) => route.fulfill({
    json: {
      message: 'Start at Rockfort Temple for a view across Tiruchirappalli.',
      guides: [{
        slug: 'tiruchirappalli',
        name: 'Tiruchirappalli',
        sections: [{ title: 'Local experiences', items: ['Climb Rockfort for a city view'] }],
      }],
    },
  }))
  await page.goto('/buddy')
  const question = page.getByRole('textbox', { name: 'Your question' })
  const send = page.getByRole('button', { name: 'Send question' })
  await question.fill('What experiences should I try in Trichy?')
  await question.press('Tab')
  await expect(send).toBeFocused()
  await send.press('Enter')

  const conversation = page.getByRole('log', { name: 'Conversation' })
  await expect(conversation).toContainText('Start at Rockfort Temple for a view across Tiruchirappalli.')
  await expect(conversation.getByRole('heading', { name: 'Local experiences' })).toBeVisible()
  await expect(conversation.getByRole('link', { name: 'Tiruchirappalli guide' }))
    .toHaveAttribute('href', '/destinations/tiruchirappalli')
})
