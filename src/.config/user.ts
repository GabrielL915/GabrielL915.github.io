import type { UserConfig } from '~/types'

export const userConfig: Partial<UserConfig> = {
  // Override the default config here
  // site: { title: "講評世界" },
  site: {
    title: 'Gabriel Luiz',
    subtitle: 'Portfólio',
    author: 'GabrielL915',
    description: 'Meus projetos e, às vezes, um pouco sobre eles.',
    website: 'https://gabriell915.github.io',
    socialLinks: [
      {
        name: 'github',
        href: 'https://github.com/GabrielL915',
      },
    ],
    navLinks: [
      {
        name: 'Posts',
        href: '/',
      },
      {
        name: 'Archive',
        href: '/archive',
      },
      {
        name: 'Categories',
        href: '/categories',
      },
      {
        name: 'Projects',
        href: '/projects',
      },
    ],
    footer: [
      '© %year <a target="_blank" href="%website">%author</a>',
      '<a target="_blank" href="https://github.com/GabrielL915/GabrielL915.github.io">GitHub Repository</a>',
    ],
  },
  appearance: {
    theme: 'dark',
    locale: 'en-us',
    colorsLight: {
      primary: '#1c1b18',
      background: '#f4f0e6',
    },
    colorsDark: {
      primary: '#e9e5d8',
      background: '#121212',
    },
    fonts: {
      header: '"Yuji Syuku", serif',
      ui: '"Zen Kurenaido", sans-serif',
    },
  },
  seo: { twitter: '' },
}
