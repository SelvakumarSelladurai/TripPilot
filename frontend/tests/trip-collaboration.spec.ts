import { randomUUID } from 'node:crypto'

import { expect, type Page } from '@playwright/test'

import { accountRequest } from './accountRequests'
import { test } from './destinationMapFixture'

async function signInNewAccount(page: Page, prefix: string) {
  const username = `${prefix}_${randomUUID().slice(0, 8)}`
  const password = 'playwright test-only passphrase'
  expect(await accountRequest(async () => (await page.request.post('/api/auth/register', {
    data: { username, password }, headers: { 'X-TripPilot-Auth': '1' },
  })).status())).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  expect(await accountRequest(async () => {
    const login = page.waitForResponse((response) => response.url().endsWith('/api/auth/login'))
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    return (await login).status()
  })).toBe(200)
  return username
}

test('collaborators edit shared trips, resolve stale conflicts, and lose access on revocation', async ({ browser }) => {
  test.slow() // Two registrations and two logins share the Nginx rate limit.
  const ownerContext = await browser.newContext()
  const partnerContext = await browser.newContext()
  const ownerPage = await ownerContext.newPage()
  const partnerPage = await partnerContext.newPage()

  try {
    for (const p of [ownerPage, partnerPage]) {
      await p.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({
        contentType: 'image/png',
        body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+lX2QAAAAASUVORK5CYII=', 'base64'),
      }))
    }

    const ownerName = await signInNewAccount(ownerPage, 'owner')
    const partnerName = await signInNewAccount(partnerPage, 'partner')

    const createRes = await ownerPage.request.post('/api/trips', {
      data: { title: 'Shared Temple Loop', day_count: 1, days: [['madurai', 'thanjavur']] },
      headers: { 'X-TripPilot-Auth': '1' },
    })
    expect(createRes.status()).toBe(201)
    const { id: tripId } = await createRes.json() as { id: string }

    // Unknown collaborator fails cleanly before valid viewer invitation
    await ownerPage.goto(`/trips/${tripId}`)
    await ownerPage.getByLabel('Collaborator username').fill('no_such_user_xyz')
    await ownerPage.getByRole('button', { name: 'Send invite' }).click()
    await expect(ownerPage.getByText('No TripPilot account found with that username.')).toBeVisible()

    await ownerPage.getByLabel('Collaborator username').fill(partnerName)
    await ownerPage.getByLabel('Access level').selectOption('viewer')
    await ownerPage.getByRole('button', { name: 'Send invite' }).click()
    await expect(ownerPage.getByText(`@${partnerName}`)).toBeVisible()
    await expect(ownerPage.getByText('Pending invite')).toBeVisible()

    // Partner sees invitation, cannot open trip yet, accepts, and sees view-only mode
    const premature = await partnerPage.request.get(`/api/trips/${tripId}`)
    expect(premature.status()).toBe(404)

    await partnerPage.goto('/trips')
    await expect(partnerPage.getByRole('heading', { name: 'Trip invitations' })).toBeVisible()
    await expect(partnerPage.getByText(`Invited by @${ownerName} · Viewer access`)).toBeVisible()
    await partnerPage.getByRole('button', { name: 'Accept invitation to Shared Temple Loop' }).click()
    await expect(partnerPage.getByText(`Shared by @${ownerName} (Viewer)`)).toBeVisible()

    await partnerPage.getByRole('link', { name: /Shared Temple Loop/ }).click()
    await expect(partnerPage.getByText(`View-only access — @${ownerName} granted you permission to view this itinerary.`)).toBeVisible()
    await expect(partnerPage.getByRole('button', { name: 'Move Thanjavur up' })).toHaveCount(0)
    await expect(partnerPage.getByRole('heading', { name: 'Share trip' })).toHaveCount(0)

    // Viewers can save a copy, but offline mode never grants editing rights.
    await partnerPage.getByRole('button', { name: 'Trip settings', exact: true }).click()
    await expect(partnerPage.getByRole('button', { name: 'Delete trip' })).toHaveCount(0)
    await expect(partnerPage.getByRole('button', { name: 'Rename trip' })).toHaveCount(0)
    await expect(partnerPage.getByRole('button', { name: 'Delete day' })).toHaveCount(0)
    await partnerPage.getByRole('button', { name: 'Save for offline' }).click()
    await expect(partnerPage.getByText('Saved on this device (read-only)')).toBeVisible()
    await partnerContext.setOffline(true)
    await partnerPage.reload()
    await expect(partnerPage.getByText(/Offline copy \(read-only\)/)).toBeVisible()
    await expect(partnerPage.getByRole('button', { name: 'Move Thanjavur up' })).toHaveCount(0)
    await partnerContext.setOffline(false)
    await expect(partnerPage.getByText(/View-only access/)).toBeVisible()

    // Owner promotes partner to editor
    await ownerPage.getByLabel(`Role for ${partnerName}`).selectOption('editor')
    await partnerPage.reload()
    await expect(partnerPage.getByText(`Shared by @${ownerName} · 1 day · 2 stops`).or(partnerPage.getByText(`Shared by @${ownerName} (Editor access)`))).toBeVisible()

    // Partner reorders stops -> advances revision cleanly while owner still holds stale revision
    const partnerItinerary = partnerPage.getByRole('region', { name: /^Day 1$/ })
    await partnerPage.getByRole('button', { name: 'Move Thanjavur up' }).click()
    await expect(partnerItinerary.getByRole('link')).toHaveText(['Thanjavur', 'Madurai'])

    // Owner submits stale rename -> gets 409 alert, auto-refreshes partner's order, then retries rename cleanly
    await ownerPage.getByRole('button', { name: 'Trip settings', exact: true }).click()
    await ownerPage.getByLabel('Trip name').fill('Stale Owner Title')
    await ownerPage.getByRole('button', { name: 'Rename trip' }).click()
    await expect(ownerPage.getByRole('alert')).toContainText('This trip changed')
    const ownerItinerary = ownerPage.getByRole('region', { name: /^Day 1$/ })
    await expect(ownerItinerary.getByRole('link')).toHaveText(['Thanjavur', 'Madurai'])

    await ownerPage.getByLabel('Trip name').fill('Updated Shared Temple Loop')
    await ownerPage.getByRole('button', { name: 'Rename trip' }).click()
    await expect(ownerPage.getByRole('heading', { name: 'Updated Shared Temple Loop', level: 1 })).toBeVisible()

    // Mobile check with collaborator roster
    await ownerPage.setViewportSize({ width: 390, height: 820 })
    expect(await ownerPage.evaluate(() => document.documentElement.scrollWidth)).toBe(390)

    // Refresh as editor, then revoke access while the partner is printing offline.
    await partnerPage.getByRole('button', { name: 'Trip settings', exact: true }).click()
    await partnerPage.getByRole('button', { name: 'Refresh offline copy' }).click()
    await expect(partnerPage.getByRole('button', { name: 'Refresh offline copy' })).toBeEnabled()
    await partnerContext.setOffline(true)
    await expect(partnerPage.getByRole('heading', { name: 'Updated Shared Temple Loop' })).toBeVisible()
    await expect(partnerPage.getByRole('button', { name: 'Rename trip' })).toHaveCount(0)
    await partnerPage.getByRole('link', { name: 'Print view' }).click()
    await expect(partnerPage).toHaveURL(`/trips/${tripId}/print`)
    await expect(partnerPage.getByText(/Offline copy \(read-only\)/)).toBeVisible()

    await ownerPage.getByRole('button', { name: `Revoke access for ${partnerName}` }).click()
    await expect(ownerPage.getByText('No collaborators invited yet.')).toBeVisible()

    await partnerContext.setOffline(false)
    await expect(partnerPage.getByRole('heading', { name: 'Trip not found' })).toBeVisible()
    await partnerContext.setOffline(true)
    for (const suffix of ['', '/print']) {
      await partnerPage.goto(`/trips/${tripId}${suffix}`)
      await expect(partnerPage.getByRole('heading', { name: 'This trip isn’t available offline' })).toBeVisible()
      await expect(partnerPage.getByText('Updated Shared Temple Loop')).toHaveCount(0)
    }
    await partnerContext.setOffline(false)
    await partnerPage.goto('/trips')
    await expect(partnerPage.getByText('No trips yet. Create one to start planning.')).toBeVisible()
  } finally {
    await ownerContext.close()
    await partnerContext.close()
  }
})
