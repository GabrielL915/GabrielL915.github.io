import { expect, test } from './test'

const SITE_URL = 'http://localhost:4332'

/** Read at load time so each sitemap page becomes its own test, including a new post. */
async function sitemapPaths() {
  const sitemap = await (await fetch(`${SITE_URL}/sitemap-0.xml`)).text()
  const paths = [
    ...sitemap.matchAll(/<loc>(.*?)<\/loc>/g),
  ].map(([, url]) => new URL(url!).pathname)
  expect(paths).toContain('/')
  return paths
}

for (const path of await sitemapPaths()) {
  test(`the boxes and lines of diagrams on ${path} are drawn on an iPhone`, async ({ visitor }) => {
    const page = await (await visitor()).newPage()
    await page.goto(path)
    await expect(page.locator('.prose pre[data-language=mermaid]')).toHaveCount(0)
    await page.evaluate(() => document.fonts.ready)
    await page.addStyleTag({ content: '.diagram text { visibility: hidden !important }' })
    const diagrams = page.locator('.diagram svg')
    for (const [index, diagram] of (await diagrams.all()).entries()) {
      const parts = diagram.locator('.pele-edges, .pele-lifelines, .pele-node, .pele-note')
      expect(await parts.count()).toBeGreaterThan(0)
      for (const part of await parts.all()) {
        const name = await part.evaluate(shape => `${shape.getAttribute('class')} ${shape.getAttribute('data-id') ?? ''}`)
        const drawn = await diagram.screenshot()
        await part.evaluate(shape => shape.setAttribute('display', 'none'))
        const hidden = await diagram.screenshot()
        await part.evaluate(shape => shape.removeAttribute('display'))
        expect(drawn.equals(hidden), `${path} diagram ${index + 1}: ${name} is not drawn`).toBe(false)
      }
    }
  })
}

test('the site draws at least one diagram on an iPhone', async ({ visitor, paths }) => {
  const page = await (await visitor()).newPage()
  let diagramCount = 0
  for (const path of paths) {
    await page.goto(path)
    await expect(page.locator('.prose pre[data-language=mermaid]')).toHaveCount(0)
    diagramCount += await page.locator('.diagram svg').count()
  }
  expect(diagramCount).toBeGreaterThan(0)
})
