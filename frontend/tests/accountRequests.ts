import { expect } from '@playwright/test'

export async function accountRequest(request: () => Promise<number>) {
  let status = 429
  // The shared Compose stack permits five login or registration requests per minute after its burst.
  await expect.poll(async () => {
    status = await request()
    return status
  }, { intervals: [12_500], timeout: 27_000 }).not.toBe(429)
  return status
}
