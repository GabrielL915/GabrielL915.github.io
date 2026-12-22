import { expect, test } from '@playwright/test'
import { createGenerator } from 'unocss'
import config from '../uno.config'

test('both themes declare every colour, even before a page asks for it', async () => {
  const generator = await createGenerator(config)
  const { css } = await generator.generate('')

  for (const selector of [':root', '.dark']) {
    const declarations = css.split('\n').filter(line => line.startsWith(`${selector}{`)).join()
    const missing = Object.keys(config.theme!.colors!).filter(name => !declarations.includes(`-colors-${name}:`))
    expect(missing, `colours missing in ${selector}`).toEqual([])
  }
})
