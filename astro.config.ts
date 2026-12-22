import mdx from '@astrojs/mdx'
import sitemap from '@astrojs/sitemap'
import robotsTxt from 'astro-robots-txt'
import { defineConfig, fontProviders } from 'astro/config'
import UnoCSS from 'unocss/astro'
import { themeConfig } from './src/.config'

// https://astro.build/config
export default defineConfig({
  compressHTML: true,
  site: themeConfig.site.website,
  prefetch: true,
  redirects: {
    '/archive': '/posts/',
    '/categories': '/posts/',
    '/categories/leetcode': '/posts/',
  },
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: 'Yuji Syuku',
      cssVariable: '--font-display',
      subsets: ['latin'],
      fallbacks: ['serif'],
    },
    {
      provider: fontProviders.fontsource(),
      name: 'Shippori Mincho',
      cssVariable: '--font-text',
      weights: [400, 500, 600],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['serif'],
    },
    {
      provider: fontProviders.fontsource(),
      name: 'IBM Plex Mono',
      cssVariable: '--font-mono',
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['monospace'],
    },
  ],
  markdown: {
    shikiConfig: { theme: 'css-variables' },
  },
  integrations: [
    UnoCSS({ injectReset: true }),
    mdx(),
    robotsTxt(),
    sitemap(),
  ],
})
