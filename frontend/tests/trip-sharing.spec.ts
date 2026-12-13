import { randomUUID } from 'node:crypto'

import { expect, test } from '@playwright/test'

import { accountRequest } from './accountRequests'

test('keeps trips private until shared and revokes guest access when turned off', async ({ page, context, browser }) => {
  const credentials = { username: `sharing_${randomUUID().slice(0, 8)}`, password: 'playwright test-only passphrase' }
  const headers = { 'X-TripPilot-Auth': '1' }
  expect(await accountRequest(async () => (await page.request.post('/api/auth/register', {
    data: credentials, headers,
  })).status())).toBe(201)
  expect(await accountRequest(async () => (await page.request.post('/api/auth/login', {
    data: credentials, headers,
  })).status())).toBe(200)

  const created = await page.request.post('/api/trips', {
    data: { title: 'A weekend away', day_count: 2, days: [['ooty'], ['kochi']] }, headers,
  })
  expect(created.status()).toBe(201)
  const tripId: string = (await created.json()).id
  await page.goto('/trips/' + tripId)
  await expect(page.getByRole('heading', { name: 'A weekend away' })).toBeVisible()
  await page.getByRole('link', { name: 'Print view' }).click()
  await expect(page.getByRole('link', { name: 'Kochi', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Back to trip' }).click()

  const sharing = page.getByRole('region', { name: 'Share trip' })
  await expect(sharing.getByText('This trip is private.')).toBeVisible()
  await expect(sharing.getByRole('textbox', { name: 'Share link' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Share trip', exact: true }).click()
  await sharing.getByRole('button', { name: 'Create share link' }).click()
  const field = sharing.getByRole('textbox', { name: 'Share link' })
  await expect(field).toHaveValue(/\/shared-trip#[A-Za-z0-9_-]{43}$/)
  const url = await field.inputValue()
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await sharing.getByRole('button', { name: 'Copy link' }).click()
  await expect(sharing.getByText('Link copied.')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url)

  const popupPromise = page.waitForEvent('popup')
  await sharing.getByRole('link', { name: 'Preview shared trip' }).click()
  const preview = await popupPromise
  await expect(preview.getByRole('heading', { name: 'A weekend away' })).toBeVisible()
  await preview.close()

  const guestContext = await browser.newContext({ viewport: { width: 390, height: 860 } })
  try {
    const guest = await guestContext.newPage()
    await guest.goto(new URL(`/trips/${tripId}/print`, url).href)
    await expect(guest.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible()
    const shell = await guest.goto(url)
    expect(shell?.headers()['x-robots-tag']).toContain('noindex')
    expect(shell?.headers()['referrer-policy']).toBe('no-referrer')
    await expect(guest.getByRole('heading', { name: 'A weekend away' })).toBeVisible()
    await expect(guest.getByRole('link', { name: 'Ooty', exact: true })).toHaveAttribute('href', '/destinations/ooty')
    await expect(guest.getByRole('link', { name: 'Kochi', exact: true })).toBeVisible()
    await expect(guest.getByRole('button', { name: 'Add day' })).toHaveCount(0)
    expect((await guest.request.get(new URL('/api/trips/' + tripId, url).href)).status()).toBe(401)
    expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBe(390)

    await guest.emulateMedia({ media: 'print' })
    await expect(guest.getByRole('heading', { name: 'Day 2' })).toBeVisible()
    await expect(guest.getByRole('button', { name: 'Print itinerary' })).toBeHidden()
    await guest.emulateMedia({ media: 'screen' })

    await sharing.getByRole('button', { name: 'Turn off sharing' }).click()
    await expect(sharing.getByText('This trip is private.')).toBeVisible()
    await guest.reload()
    await expect(guest.getByRole('heading', { name: 'Shared trip unavailable' })).toBeVisible()
    await expect(guest.getByRole('heading', { name: 'A weekend away' })).toHaveCount(0)
    await sharing.getByRole('button', { name: 'Create share link' }).click()
    await expect(field).toHaveValue(/\/shared-trip#[A-Za-z0-9_-]{43}$/)
    expect(await field.inputValue()).not.toBe(url)
  } finally {
    await guestContext.close()
  }
})

test('keeps personal stop notes and checklists private unless owner opts in to share them', async ({ page, browser }) => {
  const credentials = { username: `priv_${randomUUID().slice(0, 8)}`, password: 'playwright test-only passphrase' }
  const headers = { 'X-TripPilot-Auth': '1' }
  expect(await accountRequest(async () => (await page.request.post('/api/auth/register', {
    data: credentials, headers,
  })).status())).toBe(201)
  expect(await accountRequest(async () => (await page.request.post('/api/auth/login', {
    data: credentials, headers,
  })).status())).toBe(200)

  const created = await page.request.post('/api/trips', {
    data: {
      title: 'Private details trip',
      day_count: 1,
      start_date: '2026-12-25',
      days: [[{ slug: 'kochi', planned_time: '10:00', note: 'Secret locker code 4421' }]],
      checklist: [{ label: 'Carry ID proof', completed: true }],
    },
    headers,
  })
  expect(created.status()).toBe(201)
  const tripId: string = (await created.json()).id
  await page.goto('/trips/' + tripId)

  await page.getByRole('link', { name: 'Print view' }).click()
  await expect(page.getByText('25 Dec 2026')).toBeVisible()
  await expect(page.getByText('10:00 AM', { exact: true })).toBeVisible()
  await expect(page.getByText('Secret locker code 4421')).toBeVisible()
  await expect(page.getByText('Carry ID proof')).toBeVisible()
  await page.getByRole('link', { name: 'Back to trip' }).click()

  const sharing = page.getByRole('region', { name: 'Share trip' })
  await sharing.getByRole('button', { name: 'Create share link' }).click()
  const url = await sharing.getByRole('textbox', { name: 'Share link' }).inputValue()

  const guestContext = await browser.newContext()
  try {
    const guest = await guestContext.newPage()
    await guest.goto(url)
    await expect(guest.getByRole('heading', { name: 'Private details trip' })).toBeVisible()
    await expect(guest.getByText('25 Dec 2026')).toBeVisible()
    await expect(guest.getByText('10:00 AM', { exact: true })).toBeVisible()
    await expect(guest.getByText('Secret locker code 4421')).toHaveCount(0)
    await expect(guest.getByText('Carry ID proof')).toHaveCount(0)

    await sharing.getByRole('checkbox', { name: 'Include personal stop notes' }).check()
    await guest.reload()
    await expect(guest.getByText('Secret locker code 4421')).toBeVisible()
    await expect(guest.getByText('Carry ID proof')).toHaveCount(0)

    await sharing.getByRole('checkbox', { name: 'Include trip checklist' }).check()
    await guest.reload()
    await expect(guest.getByText('Carry ID proof')).toBeVisible()
  } finally {
    await guestContext.close()
  }
})


test('keeps the printable budget private until the owner shares a read-only summary', async ({ page, browser }) => {
  const credentials = { username: `print_${randomUUID().slice(0, 8)}`, password: 'playwright test-only passphrase' }
  const headers = { 'X-TripPilot-Auth': '1' }
  for (const [endpoint, status] of [['register', 201], ['login', 200]] as const) {
    expect(await accountRequest(async () => (await page.request.post('/api/auth/' + endpoint, {
      data: credentials, headers,
    })).status())).toBe(status)
  }
  const trip = await page.request.post('/api/trips', {
    data: { title: 'Weekend', day_count: 1, days: [['kanyakumari']] }, headers,
  })
  const { id } = await trip.json()
  const expense = { label: 'Private receipt', category: 'Food', payer: 'Mira', participants: ['Dev', 'Mira'], amount_paise: 20000 }
  const saved = await page.request.put(`/api/trips/${id}/expenses`, {
    data: { revision: 1, budget_paise: 30000, expenses: [expense] }, headers,
  })
  expect(saved.ok()).toBe(true)
  await page.goto(`/trips/${id}/print`)
  const title = 'Budget & balances'
  const option = 'Include budget and balances'
  await page.getByLabel(option).check()
  await expect(page.getByRole('region', { name: title })).toContainText('₹300.00')
  await page.getByLabel(option).uncheck()
  await expect(page.getByRole('region', { name: title })).toHaveCount(0)
  await page.getByText('Back to trip').click()
  await page.getByRole('button', { name: 'Create share link' }).click()
  const link = page.getByRole('textbox', { name: 'Share link' })
  await expect(link).toHaveValue(/shared-trip#/)
  const guest = await browser.newPage({ viewport: { width: 375, height: 812 } })
  try {
    await guest.goto(await link.inputValue())
    await expect(guest.getByText('Kanyakumari')).toBeVisible()
    const budget = guest.getByRole('region', { name: title })
    await expect(budget).toHaveCount(0)
    const toggle = page.getByLabel(option)
    await toggle.check()
    await expect(toggle).toBeEnabled()
    await guest.reload()
    await expect(budget).toContainText('Dev pays Mira ₹100.00')
    await expect(budget).toContainText('Food ₹200.00')
    await expect(guest.getByText('Private receipt')).toHaveCount(0)
    await expect(budget.getByRole('button')).toHaveCount(0)
    expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
    await guest.emulateMedia({ media: 'print' })
    await expect(budget).toBeVisible()
    await toggle.uncheck()
    await expect(toggle).toBeEnabled()
    await guest.reload()
    await expect(guest.getByText('Kanyakumari')).toBeVisible()
    await expect(budget).toHaveCount(0)
  } finally {
    await guest.close()
  }
})
