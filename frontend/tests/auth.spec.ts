import { randomUUID } from 'node:crypto'

import { expect, test } from '@playwright/test'

test('registers, preserves the session across reload, signs out, and signs back in', async ({ page }) => {
  const username = `traveler_${randomUUID().slice(0, 8)}`
  const password = 'playwright test-only passphrase'

  await page.goto('/account')
  await expect(page).toHaveURL(/\/login$/)
  expect((await page.request.get('/api/auth/me')).status()).toBe(401)

  await page.getByRole('link', { name: 'Create an account' }).click()
  await page.getByLabel('Username').pressSequentially(username)
  await page.getByLabel('Password', { exact: true }).pressSequentially(password)
  await page.getByRole('button', { name: 'Create an account' }).click()
  await expect(page).toHaveURL(/\/account$/)
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible()
  await expect(page.getByText(username, { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText(username, { exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/sign-out$/)
  await expect(page.getByRole('heading', { name: 'Sign out' })).toBeVisible()
  await page.getByRole('link', { name: 'Cancel' }).click()
  await expect(page).toHaveURL(/\/account$/)
  expect((await page.request.get('/api/auth/me')).status()).toBe(200)
  await page.getByRole('link', { name: 'Sign out' }).click()
  await page.route('**/api/auth/logout', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('alert')).toContainText('Couldn’t sign out')
  expect((await page.request.get('/api/auth/me')).status()).toBe(200)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'You’re signed out' })).toBeVisible()
  expect((await page.request.get('/api/auth/me')).status()).toBe(401)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'You’re signed out' })).toBeVisible()
  await page.getByRole('link', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/login$/)

  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill('incorrect')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Check your username and password')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Show password' }).click()
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Hide password' }).click()
  await page.getByLabel('Password', { exact: true }).press('Enter')
  await expect(page).toHaveURL(/\/account$/)
  await expect(page.getByText(username, { exact: true })).toBeVisible()

  await page.goto('/sign-in')
  await expect(page).toHaveURL(/\/account$/)
})

test('offers guest navigation on the mobile sign-in and sign-out pages', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/sign-in')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await page.goto('/sign-out')
  await expect(page.getByRole('heading', { name: 'You’re signed out' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)

  await page.getByRole('link', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await page.getByRole('link', { name: 'Continue as a guest' }).click()
  await expect(page).toHaveURL(/\/destinations$/)
})
