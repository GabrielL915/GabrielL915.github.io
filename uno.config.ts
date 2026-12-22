import type { Theme } from 'unocss/preset-wind3'
import presetAttributify from '@unocss/preset-attributify'
import transformerDirectives from '@unocss/transformer-directives'
import {
  defineConfig,
  presetIcons,
  presetTypography,
  presetWind3,
  transformerVariantGroup,
} from 'unocss'
import presetTheme from 'unocss-preset-theme'
import { themeConfig } from './src/.config'

const { colorsDark, colorsLight, fonts } = themeConfig.appearance

const cssExtend = {
  ':root': {
    '--prose-borders': '#eee',
  },

  // one selector per key: the preset only rewrites the first pseudo-element of a list
  'code::before': { content: 'none' },
  'code::after': { content: 'none' },
  'blockquote p:first-of-type::before': { content: 'none' },
  'blockquote p:last-of-type::after': { content: 'none' },

  // spacing and sizes the site was designed with (UnoCSS 66.1+ changed the preset defaults)
  'p,ul,ol,pre': { 'margin': '1em 0', 'line-height': '1.75' },
  'ul,ol': { 'padding-inline-start': '1.25em' },
  // :is() adds a later rule that wins; a plain tag would merge into the preset's own, earlier rule
  ':is(li)': { margin: '0', padding: '0' },
  ':is(strong)': { 'font-weight': 'bolder' },
  ':is(h2)': { 'margin': '1.75em 0 .5em', 'line-height': '1.25' },
  ':is(h3)': { 'margin': '1.5em 0 .5em', 'font-size': '1.375em', 'line-height': '1.25' },
  ':is(h4)': { 'margin': '1em 0', 'font-size': '1.125em', 'line-height': '1.25' },
  'hr': { margin: '2em 0', border: '0' },
  'img': { margin: '0' },
  'pre code': { 'font-size': '.875em', 'white-space': 'pre' },

  ':where(:not(pre):not(a) > code)': {
    'white-space': 'normal',
    'padding': '2px 4px',
    'color': '#c7254e',
    'font-size': '90%',
    'background-color': '#f9f2f4',
    'border-radius': '4px',
  },
}

export default defineConfig({
  rules: [
    [
      /^row-(\d+)-(\d)$/,
      ([, start, end]) => ({ 'grid-row': `${start}/${end}` }),
    ],
    [
      /^col-(\d+)-(\d)$/,
      ([, start, end]) => ({ 'grid-column': `${start}/${end}` }),
    ],
    [
      /^scrollbar-hide$/,
      ([_]) => `.scrollbar-hide { scrollbar-width:none;-ms-overflow-style: none; }
      .scrollbar-hide::-webkit-scrollbar {display:none;}`,
    ],
  ],
  presets: [
    presetWind3(),
    presetTypography({ cssExtend }),
    presetAttributify(),
    presetIcons({ scale: 1.2, warn: true }),
    presetTheme<Theme>({
      theme: {
        dark: {
          colors: { ...colorsDark, shadow: '#FFFFFF0A' },
        // TODO 需要配置代码块颜色
        },
      },
    }),
  ],
  theme: {
    colors: { ...colorsLight, shadow: '#0000000A' },
    fontFamily: fonts,
  },
  shortcuts: [
    ['post-title', 'text-5 font-400 font-header lh-7.5 m-0'],
  ],
  transformers: [
    transformerDirectives(),
    transformerVariantGroup(),
  ],
  safelist: [
    ...themeConfig.site.socialLinks.map(social => `i-mdi-${social.name}`),
    'i-mdi-content-copy',
    'i-mdi-check',
  ],
})
