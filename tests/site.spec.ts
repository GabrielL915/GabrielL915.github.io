import { shownTheme, themeButton } from './inspect'
import { expect, test } from './test'

const POST = '/posts/leetcode-contains-duplicates/'

test('a reader goes from the home page to a post and back to the list', async ({ visitor }) => {
  const page = await (await visitor()).newPage()
  await page.goto('/')
  await page.getByRole('navigation').getByRole('link', { name: 'Posts' }).click()
  await expect(page).toHaveURL('/posts/')
  await page.getByRole('main').getByRole('link').first().click()
  await expect(page).toHaveURL(/\/posts\/.+/)
  await page.getByRole('link', { name: 'Todos os posts' }).click()
  await expect(page).toHaveURL('/posts/')
})

test('every internal link and image on every page works', async ({ visitor, paths, request }) => {
  const page = await (await visitor()).newPage()
  const targets = new Set<string>()
  for (const path of paths) {
    await page.goto(path)
    const found = await page.evaluate(() => [
      ...[
        ...document.querySelectorAll('a'),
      ].filter(link => link.origin === location.origin).map(link => link.pathname),
      ...[...document.images].map(image => new URL(image.src).pathname),
    ])
    found.forEach(target => targets.add(target))
    const missingAnchors = await page.evaluate(() => [
      ...document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'),
    ]
      .map(link => decodeURIComponent(link.hash.slice(1)))
      .filter(id => !document.getElementById(id)))
    expect(missingAnchors).toEqual([])
  }
  for (const target of targets)
    expect((await request.get(target)).status(), target).toBe(200)
})

test('the menu has the same links on every page and marks the current one', async ({ page, paths }) => {
  for (const path of paths) {
    await page.goto(path)
    const menu = page.getByRole('navigation').first()
    await expect(menu.getByRole('link')).toHaveText([
      'Início',
      'Posts',
      'Projetos',
      'GitHub',
    ])
    const current = await menu.locator('[aria-current=page]').getAttribute('href')
    expect(path.startsWith(current!) && (current !== '/' || path === '/'), path).toBe(true)
  }
})

test('every page is shared with its own address and an image that loads', async ({ page, paths, request }) => {
  for (const path of paths) {
    await page.goto(path)
    const shared = (property: string) => page.locator(`meta[property="og:${property}"]`).getAttribute('content')
    expect(new URL((await shared('url'))!).pathname).toBe(path)
    const image = new URL((await shared('image'))!).pathname
    expect((await request.get(image)).headers()['content-type'], image).toContain('image/')
  }
})

for (const path of ['/archive/', '/categories/', '/categories/leetcode/']) {
  test(`the old address ${path} leads to the posts`, async ({ page }) => {
    await page.goto(path)
    await expect(page).toHaveURL('/posts/')
  })
}

test('the theme button works with the keyboard, shows one icon and updates other open tabs', async ({ visitor }) => {
  const context = await visitor()
  const [page, otherTab] = [await context.newPage(), await context.newPage()]
  await otherTab.goto('/posts/')
  await page.goto('/')
  const icon = themeButton(page).locator('span:visible')

  await expect(icon).toHaveCount(1)
  await themeButton(page).press('Enter')
  await expect(icon).toHaveCount(1)
  expect(await shownTheme(page)).toBe('light')
  await expect.poll(() => shownTheme(otherTab)).toBe('light')
})

test('the copy button copies the whole code block', async ({ visitor }) => {
  const page = await (await visitor({
    permissions: ['clipboard-read', 'clipboard-write'],
  })).newPage()
  await page.goto(POST)
  const code = page.locator('pre').first()
  await code.hover()
  const button = page.getByRole('button', { name: 'Copiar' }).first()
  await button.click()
  await expect(page.getByRole('button', { name: 'Copiado' })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied.replaceAll('\r\n', '\n')).toBe(await code.textContent())
})

test('the table of contents follows the reading position', async ({ visitor }) => {
  const page = await (await visitor()).newPage()
  await page.goto(POST)
  const contents = page.getByRole('navigation', { name: 'Neste post' })
  const last = contents.getByRole('link').last()
  await last.click()
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  await expect(last).toHaveAttribute('aria-current', 'true')
  await expect(contents.locator('[aria-current=true]')).toHaveCount(1)
})

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 2560, height: 1440 },
]) {
  test(`the table of contents marks the chosen section at ${viewport.width}px`, async ({ visitor }) => {
    const page = await (await visitor({ viewport })).newPage()
    await page.goto(POST)
    for (const link of await page.getByRole('navigation', { name: 'Neste post' }).getByRole('link').all()) {
      await link.click()
      await expect(link).toHaveAttribute('aria-current', 'true')
    }
  })
}

test('copying again keeps the confirmation for its full time', async ({ visitor }) => {
  const page = await (await visitor({
    permissions: ['clipboard-read', 'clipboard-write'],
  })).newPage()
  await page.clock.install()
  await page.goto(POST)
  const button = page.locator('.copy-button').first()
  await button.click()
  await expect(button).toHaveText('Copiado')
  await page.clock.runFor(1000)
  await button.click()
  await page.clock.runFor(1000)
  await expect(button).toHaveText('Copiado')
  await page.clock.runFor(1000)
  await expect(button).toHaveText('Copiar')
})

test('the mountains stay clear of the introduction to the posts', async ({ visitor }) => {
  const page = await (await visitor()).newPage()
  await page.goto('/posts/')
  await page.evaluate(() => document.fonts.ready)
  await page.addStyleTag({ content: 'main h1 + p { color: transparent !important }' })
  const mountains = page.locator('.mountains')
  for (const width of [320, 720, 721, 735, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const clip = await page.locator('main h1 + p').evaluate((intro) => {
      const range = document.createRange()
      range.selectNodeContents(intro)
      const { x, y, width, height } = range.getBoundingClientRect()
      return { x, y, width, height }
    })
    await mountains.evaluate(image => image.style.visibility = 'visible')
    const withMountains = await page.screenshot({ clip })
    await mountains.evaluate(image => image.style.visibility = 'hidden')
    expect(withMountains.equals(await page.screenshot({ clip })), `at ${width}px`).toBe(true)
  }
})

test('every Mermaid block becomes a named diagram', async ({ visitor }) => {
  const page = await (await visitor()).newPage()
  await page.goto('/posts/como-eu-uso-ia-para-implementar/')
  await expect(page.locator('.prose pre[data-language=mermaid]')).toHaveCount(0)
  const diagrams = page.locator('.diagram svg')
  await expect(diagrams).toHaveCount(3)
  for (const diagram of await diagrams.all())
    await expect(diagram).toHaveAccessibleName(/.+/)
})
