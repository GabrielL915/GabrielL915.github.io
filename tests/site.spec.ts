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
