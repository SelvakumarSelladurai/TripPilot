import { test as base } from '@playwright/test'

export const test = base.extend<{ mockDestinationMaps: void }>({
  mockDestinationMaps: [async ({ context }, use) => {
    await context.route(
      (url) => url.origin === 'https://www.openstreetmap.org' && url.pathname === '/export/embed.html',
      (route) => route.fulfill({ contentType: 'text/html', body: '<title>Map preview</title>' }),
    )
    await use()
  }, { auto: true }],
})
