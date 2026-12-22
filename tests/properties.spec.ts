import type { Page } from '@playwright/test'
import type { Theme } from './inspect'
import * as fc from 'fast-check'
import { misplacedTexts, shownTheme, themeButton, unreadableTexts } from './inspect'
import { expect, test } from './test'

const PROJECT_COUNT = 10
const PICKED_COUNT = 3

type Action = { type: 'toggle' | 'reload' | 'back' } | { type: 'visit', path: string }

/** What the reader should see: the pages behind them, the current one last, and the theme they chose. */
interface Reader {
  trail: string[]
  theme: Theme
}

async function perform(page: Page, reader: Reader, action: Action) {
  switch (action.type) {
    case 'toggle':
      await themeButton(page).click()
      reader.theme = reader.theme === 'dark'
        ? 'light'
        : 'dark'
      break
    case 'reload':
      await page.reload()
      break
    case 'back':
      if (reader.trail.length === 1)
        return
      reader.trail.pop()
      await page.evaluate(() => history.back())
      await expect(page).toHaveURL(reader.trail.at(-1)!)
      break
    case 'visit':
      await page.goto(action.path)
      if (action.path !== reader.trail.at(-1))
        reader.trail.push(action.path)
  }
}

test('any walk through the site keeps the chosen theme and readable text', async ({ visitor, paths }) => {
  const action = fc.oneof(
    {
      weight: 3,
      arbitrary: fc.constant<Action>({ type: 'toggle' }),
    },
    {
      weight: 1,
      arbitrary: fc.constant<Action>({ type: 'reload' }),
    },
    {
      weight: 2,
      arbitrary: fc.constant<Action>({ type: 'back' }),
    },
    {
      weight: 3,
      arbitrary: fc.constantFrom(...paths).map((path): Action => ({ type: 'visit', path })),
    },
  )

  await fc.assert(fc.property(fc.array(action, { minLength: 1, maxLength: 10 }), async (actions) => {
    const context = await visitor()
    const page = await context.newPage()
    const reader: Reader = {
      trail: ['/'],
      theme: 'dark',
    }
    await page.goto('/')

    for (const next of actions) {
      await perform(page, reader, next)
      await expect.poll(() => shownTheme(page)).toBe(reader.theme)
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe(reader.theme)
      expect(await unreadableTexts(page)).toEqual([])
    }
    await context.close()
  }), { numRuns: 15 })
})

const SCREENS_THAT_BROKE = [
  {
    path: '/',
    width: 320,
    height: 640,
    hasTouch: true,
  },
  {
    path: '/posts/',
    width: 320,
    height: 640,
    hasTouch: true,
  },
  {
    path: '/',
    width: 1440,
    height: 535,
    hasTouch: false,
  },
  {
    path: '/',
    width: 1280,
    height: 480,
    hasTouch: false,
  },
  {
    path: '/posts/leetcode-contains-duplicates/',
    width: 768,
    height: 800,
    hasTouch: false,
  },
]

test('text stays inside the margins and never overlaps, at any screen size', async ({ visitor, paths }) => {
  const screen = fc.record({
    path: fc.constantFrom(...paths),
    width: fc.integer({ min: 320, max: 1920 }),
    height: fc.integer({ min: 480, max: 1200 }),
    hasTouch: fc.boolean(),
  })

  await fc.assert(fc.property(screen, async ({ path, width, height, hasTouch }) => {
    const context = await visitor({
      viewport: { width, height },
      hasTouch,
      isMobile: hasTouch,
    })
    const page = await context.newPage()
    await page.goto(path)
    await page.evaluate(() => document.fonts.ready)
    expect(await misplacedTexts(page)).toEqual([])
    await context.close()
  }), {
    numRuns: 40,
    examples: SCREENS_THAT_BROKE.map((screen): [typeof screen] => [screen]),
  })
})

test('any draw shows three different projects and never loses or repeats one', async ({ visitor }) => {
  const draws = fc.array(fc.double({
    min: 0,
    max: 1,
    maxExcluded: true,
    noNaN: true,
  }), { minLength: 1, maxLength: PROJECT_COUNT })

  await fc.assert(fc.property(draws, async (values) => {
    const context = await visitor()
    await context.addInitScript((values) => {
      let i = 0
      Math.random = () => values[i++ % values.length]!
    }, values)
    const page = await context.newPage()
    const shownProjects = () => page.getByRole('main').locator('a[href^="https://github.com/"]:visible').evaluateAll(links => links.map(link => link.getAttribute('href')))

    await page.goto('/')
    const picked = await shownProjects()
    expect(picked).toHaveLength(PICKED_COUNT)
    expect(new Set(picked).size).toBe(PICKED_COUNT)

    await page.goto('/projects/')
    const all = await shownProjects()
    expect(all).toHaveLength(PROJECT_COUNT)
    expect(new Set(all).size).toBe(PROJECT_COUNT)
    await context.close()
  }), { numRuns: 15 })
})
