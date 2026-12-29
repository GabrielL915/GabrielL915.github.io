import { expect, test } from './test'

test('the boxes and lines of every diagram are drawn on an iPhone', async ({ visitor, paths }) => {
  test.setTimeout(120_000)
  const page = await (await visitor()).newPage()
  let diagramCount = 0
  for (const path of paths) {
    await page.goto(path)
    await expect(page.locator('.prose pre[data-language=mermaid]')).toHaveCount(0)
    await page.evaluate(() => document.fonts.ready)
    await page.addStyleTag({ content: '.diagram text { visibility: hidden !important }' })
    const diagrams = page.locator('.diagram svg')
    diagramCount += await diagrams.count()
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
  }
  expect(diagramCount).toBeGreaterThan(0)
})
