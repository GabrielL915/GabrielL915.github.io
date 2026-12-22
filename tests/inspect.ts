import type { Page } from '@playwright/test'

export type Theme = 'dark' | 'light'

export const themeButton = (page: Page) => page.getByRole('button', { name: /tema claro e escuro/ })

/** The theme the reader sees, taken from the painted colours and not from class names. */
export function shownTheme(page: Page): Promise<Theme> {
  return page.evaluate(() => {
    const [r = 0, g = 0, b = 0] = getComputedStyle(document.documentElement).backgroundColor.match(/[\d.]+/g)!.map(Number)
    return r + g + b < 384
      ? 'dark'
      : 'light'
  })
}

/** Texts below the WCAG AA contrast against the colour painted behind them. */
export function unreadableTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const NORMAL_TEXT = 4.5
    const LARGE_TEXT = 3
    type Color = [number, number, number, number]

    const parse = (css: string): Color => {
      const [r = 0, g = 0, b = 0, a = 1] = css.match(/[\d.]+/g)!.map(Number)
      return [r, g, b, a]
    }
    const over = ([r, g, b, a]: Color, [br, bg, bb]: Color): Color =>
      [
        r * a + br * (1 - a),
        g * a + bg * (1 - a),
        b * a + bb * (1 - a),
        1,
      ]
    const luminance = ([r, g, b]: Color) => {
      const linear = (channel: number) => {
        const c = channel / 255
        return c <= 0.04045
          ? c / 12.92
          : ((c + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
    }
    const backdrop = (element: Element | null): Color =>
      element
        ? over(parse(getComputedStyle(element).backgroundColor), backdrop(element.parentElement))
        : [255, 255, 255, 1]

    const problems = new Set<string>()
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      const text = texts.currentNode.textContent!.trim()
      const element = texts.currentNode.parentElement!
      if (!text || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
        continue

      const style = getComputedStyle(element)
      const behind = backdrop(element)
      const [lighter = 0, darker = 0] = [
        luminance(over(parse(style.color), behind)),
        luminance(behind),
      ].sort((a, b) => b - a)
      const contrast = (lighter + 0.05) / (darker + 0.05)
      if (contrast < (Number.parseFloat(style.fontSize) >= 24
        ? LARGE_TEXT
        : NORMAL_TEXT)) {
        problems.add(`"${text.slice(0, 40)}" has contrast ${contrast.toFixed(2)}`)
      }
    }
    return [...problems]
  })
}

/** Texts and buttons that leave the page margins, cover each other, or break a short link in two lines. */
export function misplacedTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const TOLERANCE = 1
    const SHORT_LINK = 20
    const { paddingLeft, paddingRight } = getComputedStyle(document.body)
    const left = Number.parseFloat(paddingLeft) - TOLERANCE
    const right = document.documentElement.clientWidth - Number.parseFloat(paddingRight) + TOLERANCE

    const problems: string[] = []
    const checkMargins = (name: string, box: DOMRect) => {
      if (box.left < left || box.right > right)
        problems.push(`${name} goes from ${box.left.toFixed()} to ${box.right.toFixed()}, margins are ${left} and ${right}`)
    }
    const lines: { text: string, element: Element, box: DOMRect }[] = []
    for (const button of document.querySelectorAll('button')) {
      const text = `button "${button.title || button.textContent.trim()}"`
      const box = button.getBoundingClientRect()
      checkMargins(text, box)
      lines.push({ text, element: button, box })
    }

    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      const text = texts.currentNode.textContent!.trim()
      const element = texts.currentNode.parentElement!
      if (!text || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
        continue

      const range = document.createRange()
      range.selectNodeContents(texts.currentNode)
      const boxes = [
        ...range.getClientRects(),
      ].filter(box => box.width > 1)
      const name = `"${text.slice(0, 40)}"`

      const mayWrap = getComputedStyle(element).getPropertyValue('text-wrap-style') === 'balance'
      if (!mayWrap && element.closest('a, button') && text.length <= SHORT_LINK && new Set(boxes.map(box => Math.round(box.top))).size > 1)
        problems.push(`${name} breaks in two lines`)

      const scroller = element.closest('pre')
      const visibleBoxes = scroller
        ? [
            scroller.getBoundingClientRect(),
          ]
        : boxes
      visibleBoxes.forEach(box => checkMargins(name, box))
      const scrollerRight = scroller?.getBoundingClientRect().right ?? Infinity
      lines.push(...boxes.filter(box => box.right <= scrollerRight).map(box => ({ text: name, element, box })))
    }

    const overlap = (a: DOMRect, b: DOMRect) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2
      && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) / 2
    lines.forEach((a, i) => {
      const covered = lines.slice(i + 1).find(b => !a.element.contains(b.element) && !b.element.contains(a.element) && overlap(a.box, b.box))
      if (covered)
        problems.push(`${a.text} covers ${covered.text}`)
    })
    return problems
  })
}
