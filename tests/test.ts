import type { BrowserContext, BrowserContextOptions } from '@playwright/test'
import { test as base, expect } from '@playwright/test'

interface Fixtures {
  /** Opens a new visitor, with empty storage. Fails the test on any console error or broken request. */
  visitor: (options?: BrowserContextOptions) => Promise<BrowserContext>
  /** Every page in the sitemap, so that a new post is covered without touching the tests. */
  paths: string[]
}

export const test = base.extend<Fixtures>({
  visitor: async ({ browser, baseURL }, use) => {
    const errors: string[] = []
    await use(async (options) => {
      const context = await browser.newContext({ baseURL, reducedMotion: 'reduce', ...options })
      context.on('console', message => message.type() === 'error' && errors.push(message.text()))
      context.on('weberror', error => errors.push(error.error().message))
      context.on('response', response => response.status() >= 400 && errors.push(`${response.status()} ${response.url()}`))
      return context
    })
    expect(errors).toEqual([])
  },
  paths: async ({ request }, use) => {
    const sitemap = await (await request.get('/sitemap-0.xml')).text()
    const paths = [
      ...sitemap.matchAll(/<loc>(.*?)<\/loc>/g),
    ].map(([, url]) => new URL(url!).pathname)
    expect(paths).toContain('/')
    await use(paths)
  },
})

export { expect }
