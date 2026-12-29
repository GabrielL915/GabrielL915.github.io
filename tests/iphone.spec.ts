import fs from 'node:fs'
import path from 'node:path'
import { expect, test } from './test'

const SITE_URL = 'http://localhost:4332'
const POSTS_DIR = 'src/content/posts'

/** Read at load time so each sitemap page becomes its own test, including a new post. */
async function sitemapPaths() {
  const sitemap = await (await fetch(`${SITE_URL}/sitemap-0.xml`)).text()
  const paths = [
    ...sitemap.matchAll(/<loc>(.*?)<\/loc>/g),
  ].map(([, url]) => new URL(url!).pathname)
  expect(paths).toContain('/')
  return paths
}

function diagramCount(file: string) {
  return [
    ...fs.readFileSync(file, 'utf8').matchAll(/^```mermaid$/gm),
  ].length
}

for (const pagePath of await sitemapPaths()) {
  test(`mermaid on ${pagePath} becomes a diagram on an iPhone`, async ({ visitor }) => {
    const page = await (await visitor()).newPage()
    await page.goto(pagePath)
    await expect(page.locator('.prose pre[data-language=mermaid]')).toHaveCount(0, { timeout: 30_000 })
  })
}

for (const file of fs.readdirSync(POSTS_DIR).filter(name => name.endsWith('.md'))) {
  const pagePath = `/posts/${file.replace(/\.md$/, '')}/`
  const count = diagramCount(path.join(POSTS_DIR, file))
  for (let index = 0; index < count; index++) {
    test(`the boxes and lines of diagram ${index + 1} on ${pagePath} are drawn on an iPhone`, async ({ visitor }) => {
      test.setTimeout(240_000)
      const page = await (await visitor()).newPage()
      await page.goto(pagePath)
      await expect(page.locator('.prose pre[data-language=mermaid]')).toHaveCount(0, { timeout: 30_000 })
      await page.evaluate(() => document.fonts.ready)
      await page.addStyleTag({ content: '.diagram text { visibility: hidden !important }' })
      const diagrams = page.locator('.diagram svg')
      await expect(diagrams).toHaveCount(count)
      const diagram = diagrams.nth(index)
      const parts = diagram.locator('.pele-edges, .pele-lifelines, .pele-node, .pele-note')
      expect(await parts.count()).toBeGreaterThan(0)
      const drawn = await diagram.screenshot()
      for (const part of await parts.all()) {
        const name = await part.evaluate(shape => `${shape.getAttribute('class')} ${shape.getAttribute('data-id') ?? ''}`)
        await part.evaluate(shape => shape.setAttribute('display', 'none'))
        const hidden = await diagram.screenshot()
        await part.evaluate(shape => shape.removeAttribute('display'))
        expect(drawn.equals(hidden), `${pagePath} diagram ${index + 1}: ${name} is not drawn`).toBe(false)
      }
    })
  }
}

test('the site draws at least one diagram on an iPhone', async ({ visitor, paths }) => {
  const page = await (await visitor()).newPage()
  let diagramCountOnSite = 0
  for (const pagePath of paths) {
    await page.goto(pagePath)
    await expect(page.locator('.prose pre[data-language=mermaid]')).toHaveCount(0, { timeout: 30_000 })
    diagramCountOnSite += await page.locator('.diagram svg').count()
  }
  expect(diagramCountOnSite).toBeGreaterThan(0)
})
