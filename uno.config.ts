import type { Theme } from 'unocss/preset-wind3'
import transformerDirectives from '@unocss/transformer-directives'
import {
  defineConfig,
  presetIcons,
  presetTypography,
  presetWind3,
  transformerVariantGroup,
} from 'unocss'
import presetTheme from 'unocss-preset-theme'

const light = {
  ink: '#1c1b18',
  body: '#3a362f',
  quiet: '#6b6659',
  paper: '#f4f0e6',
  line: 'rgba(28, 27, 24, .2)',
  accent: '#24498c',
  wash: '#eae4d5',
}

const dark = {
  ink: '#f1ede1',
  body: '#cfcaba',
  quiet: '#96917f',
  paper: '#121212',
  line: 'rgba(233, 229, 216, .18)',
  accent: '#7ba6e8',
  wash: '#1d1c1a',
} satisfies typeof light

const blockSpacing = { margin: '1.15em 0 0' }

function prose(theme: Theme) {
  const color = (name: keyof typeof light) => String(theme.colors?.[name])
  const heading = {
    'color': color('ink'),
    'margin': '2em 0 0',
    'scroll-margin-top': '32px',
  }

  return {
    'color': color('body'),
    'max-width': 'none',
    'line-height': '1.75',
    'p': blockSpacing,
    'ol': { ...blockSpacing, 'padding-inline-start': '1.2em' },
    'ul': { ...blockSpacing, 'padding-inline-start': '1.2em' },
    'li': { margin: '.4em 0 0', padding: '0' },
    'ol > li': { 'padding-inline-start': '0' },
    'ul > li': { 'padding-inline-start': '0' },
    'ol > li::marker': {
      color: color('accent'),
    },
    'ul > li::marker': {
      color: color('accent'),
    },
    'li:first-child': { margin: '0' },
    'table': blockSpacing,
    'thead': {
      'border-bottom-color': color('line'),
    },
    'thead th': {
      color: color('ink'),
    },
    'tbody tr': {
      'border-bottom-color': color('line'),
    },
    'hr': {
      'border-color': color('line'),
    },
    'blockquote': {
      ...blockSpacing,
      'color': color('body'),
      'border-inline-start-color': color('line'),
    },
    'blockquote p:first-of-type::before': { content: 'none' },
    'blockquote p:last-of-type::after': { content: 'none' },
    'figcaption': {
      color: color('quiet'),
    },
    'h2': { ...heading, 'font': '400 34px/1.25 var(--font-display)', 'letter-spacing': '-.05em' },
    'h3': { ...heading, 'font-size': '22px', 'line-height': '1.35' },
    'h4': { ...heading, 'font-size': '1em' },
    'strong': {
      color: color('ink'),
    },
    'a': {
      'color': color('accent'),
      'font-weight': 'inherit',
      'text-underline-offset': '4px',
      'text-decoration-thickness': '1px',
      'overflow-wrap': 'anywhere',
    },
    'img': {
      ...blockSpacing,
      'display': 'block',
      'width': '100%',
      'height': 'auto',
      'background': '#fff',
      'border-radius': '4px',
    },
    'code': {
      'color': color('ink'),
      'font': '400 .84em/1 var(--font-mono)',
      'padding': '.16em .36em',
      'background': color('wash'),
      'border-radius': '3px',
      'overflow-wrap': 'anywhere',
    },
    'code::before': { content: 'none' },
    'code::after': { content: 'none' },
    'pre': {
      ...blockSpacing,
      'font': '400 15px/1.7 var(--font-mono)',
      'padding': '46px 22px 20px',
      'border-radius': '4px',
    },
    'pre code': { background: 'none', font: 'inherit' },
    '.code-block': { position: 'relative' },
    ':not(h2):not(h3) + .code-block': blockSpacing,
    '.code-block + .code-block': { 'margin-top': '12px' },
    '.code-block pre': { margin: '0' },
    'h2 + *': { 'margin-top': '.7em' },
    'h3 + *': { 'margin-top': '.7em' },
    '.prose > :first-child': { 'margin-top': '0' },
  }
}

const brushStroke = '/ 2600px 6px no-repeat border-box'

export default defineConfig<Theme>({
  rules: [
    [
      'brush',
      {
        background: [
          `var(--brush-top, none) var(--brush-top-x, 0) -2px ${brushStroke}`,
          `var(--brush-bottom, none) var(--brush-bottom-x, 0) calc(100% + 2px) ${brushStroke}`,
        ].join(', '),
      },
    ],
    [
      /^brush-(top|bottom)-(bold|thin)-(\d+)$/,
      ([, side, weight, offset]) => ({
        [`--brush-${side}`]: `var(--line-${weight})`,
        [`--brush-${side}-x`]: `-${offset}px`,
      }),
    ],
  ],
  presets: [
    presetWind3(),
    presetIcons(),
    presetTypography({ cssExtend: prose }),
    presetTheme<Theme>({
      theme: {
        dark: { colors: dark },
      },
    }),
  ],
  theme: {
    colors: light,
    breakpoints: { md: '721px', lg: '1191px', xl: '1440px' },
    fontFamily: {
      display: 'var(--font-display)',
      text: 'var(--font-text)',
      mono: 'var(--font-mono)',
    },
  },
  safelist: Object.keys(light).map(name => `c-${name}`),
  shortcuts: {
    'display': 'font-display font-400 c-ink',
    'meta': 'font-mono font-400 text-13.5px lh-[1.6] c-quiet',
    'quiet-link': 'c-quiet transition-colors hover:c-accent',
    'nav-link': 'py-2 transition-colors hover:c-accent aria-[current=page]:c-accent',
    'copy-button': 'absolute right-2 top-2 rounded-3px bg-paper px-2.5 py-1.25 font-mono text-13px lh-[1.4] c-quiet op-0 transition hover:c-accent focus-visible:op-100 group-hover:op-100 [@media(hover:none)]:op-100',
  },
  transformers: [
    transformerDirectives(),
    transformerVariantGroup(),
  ],
})
