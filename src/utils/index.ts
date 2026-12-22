import { getCollection } from 'astro:content'

export async function getPosts() {
  const posts = await getCollection('posts')
  return posts.sort((a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime())
}

const dayFormat = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export function formatDay(date: Date) {
  const parts = dayFormat.formatToParts(date)
  const day = parts.find(part => part.type === 'day')?.value
  const month = parts.find(part => part.type === 'month')?.value.replace('.', '')
  return `${day} ${month}`
}

export function formatDate(date: Date) {
  return `${formatDay(date)} ${date.getUTCFullYear()}`
}
