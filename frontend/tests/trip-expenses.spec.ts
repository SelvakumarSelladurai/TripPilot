import { randomUUID } from 'node:crypto'

import { expect } from '@playwright/test'

import { accountRequest } from './accountRequests'
import { test } from './destinationMapFixture'

test('tracks a shared budget, handles stale saves and edits expenses on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const headers = { 'X-TripPilot-Auth': '1' }
  const credentials = { username: `cash_${randomUUID().slice(0, 8)}`, password: 'playwright test-only passphrase' }
  for (const [endpoint, status] of [['register', 201], ['login', 200]] as const) {
    expect(await accountRequest(async () => (await page.request.post(`/api/auth/${endpoint}`, {
      data: credentials, headers,
    })).status())).toBe(status)
  }
  const trip = await page.request.post('/api/trips', { headers, data: { title: 'Shared costs', day_count: 1 } })
  const { id } = await trip.json()
  await page.goto(`/trips/${id}`)
  const panel = page.getByText('Budget & expenses', { exact: true })
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await panel.click()
  await click('Set budget')
  await page.getByLabel('Trip budget').fill('100')
  await click('Save budget')
  await expect(page.getByText('₹100.00 left')).toBeVisible()
  await click('Add expense')
  await page.getByLabel('Expense name').fill('Lunch')
  await page.getByLabel('Amount (₹)').fill('111.11')
  await page.getByLabel('Paid by').fill('Mira')
  await page.getByLabel('Split equally among').fill('Mira, Dev')
  await click('Save expense')
  await expect(page.getByText('₹11.11 over budget')).toBeVisible()
  await expect(page.getByText('Owes ₹55.55')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page.reload()
  await panel.click()
  await click('Edit Lunch')
  await page.getByLabel('Amount (₹)').fill('50')
  await click('Save expense')
  await expect(page.getByText('₹50.00 left')).toBeVisible()
  const path = `/api/trips/${id}/expenses`
  const { revision, expenses } = await (await page.request.get(path)).json()
  expect((await page.request.put(path, { headers, data: { revision, expenses, budget_paise: 12000 } })).ok()).toBe(true)
  await click('Remove Lunch')
  await click('Confirm removal')
  await click('Reload expenses')
  await expect(page.getByText('₹70.00 left')).toBeVisible()
  await click('Remove Lunch')
  await click('Confirm removal')
  await expect(page.getByText('No expenses recorded yet.')).toBeVisible()
})

test('splits by amount and percentage and records partial repayments on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const headers = { 'X-TripPilot-Auth': '1' }
  const credentials = { username: `split_${randomUUID().slice(0, 8)}`, password: 'playwright test-only passphrase' }
  for (const [endpoint, status] of [['register', 201], ['login', 200]] as const) {
    expect(await accountRequest(async () => (await page.request.post(`/api/auth/${endpoint}`, {
      data: credentials, headers,
    })).status())).toBe(status)
  }
  const trip = await page.request.post('/api/trips', { headers, data: { title: 'Weekend', day_count: 1 } })
  const { id } = await trip.json()
  await page.goto(`/trips/${id}`)
  const panel = page.getByText('Budget & expenses', { exact: true })
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await panel.click()
  await click('Add expense')
  await page.getByLabel('Expense name').fill('Cab')
  await page.getByLabel('Amount (₹)').fill('200')
  await page.getByLabel('Paid by').fill('Mira')
  await page.getByLabel('Split equally among').fill('Mira, Dev')
  await page.getByLabel('Split method').selectOption('exact')
  await page.getByLabel('Mira share').fill('70')
  await page.getByLabel('Dev share').fill('100')
  await click('Save expense')
  await expect(page.getByText('Shares must add up to ₹200.00.')).toBeVisible()
  await page.getByLabel('Dev share').fill('130')
  await click('Save expense')
  await expect(page.getByText('Owes ₹130.00')).toBeVisible()
  await click('Edit Cab')
  await expect(page.getByLabel('Dev share')).toHaveValue('130.00')
  await page.getByLabel('Split method').selectOption('percentage')
  await page.getByLabel('Mira share').fill('37.5')
  await page.getByLabel('Dev share').fill('62.5')
  await click('Save expense')
  await expect(page.getByText('Owes ₹125.00')).toBeVisible()
  await click('Record repayment')
  await page.getByLabel('Amount repaid').fill('126')
  await click('Confirm repayment')
  await expect(page.getByText('Enter an amount between ₹0.01 and ₹125.00.')).toBeVisible()
  await page.getByLabel('Amount repaid').fill('25.50')
  await click('Confirm repayment')
  await expect(page.getByText('Owes ₹99.50')).toBeVisible()
  await page.reload()
  await panel.click()
  await expect(page.getByText('Owes ₹99.50')).toBeVisible()
  await click('Record repayment')
  await click('Confirm repayment')
  await expect(page.getByText('All settled')).toBeVisible()
  await page.getByText('Repayment history (2)').click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page.getByRole('listitem').filter({ hasText: 'Dev paid Mira ₹99.50' }).getByText('Undo').click()
  await click('Confirm undo')
  await expect(page.getByText('Owes ₹99.50')).toBeVisible()
  await expect(page.getByText('₹200.00 spent')).toBeVisible()
})
