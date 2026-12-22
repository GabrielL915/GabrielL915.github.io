import { glob } from 'astro/loaders'
import { z } from 'astro/zod'
import { defineCollection } from 'astro:content'

const posts = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/posts' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string().optional(),
      pubDate: z.coerce.date(),
      customData: z.string().optional(),
      banner: image().optional(),
      category: z.string(),
      author: z.string().optional(),
      commentsUrl: z.string().optional(),
      source: z.optional(z.object({
        url: z.string(),
        title: z.string(),
      })),
      enclosure: z.optional(
        z.object({
          url: z.string(),
          length: z.number(),
          type: z.string(),
        }),
      ),
    }),
})

export const collections = {
  posts,
}
