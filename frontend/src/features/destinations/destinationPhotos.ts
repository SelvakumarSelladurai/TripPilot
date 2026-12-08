import photoCredits from '@/assets/photos/credits.json'

interface PhotoCredit {
  alt: string
  author: string
  source: string
  license: string
  licenseUrl: string
}

const credits: Record<string, PhotoCredit> = photoCredits
const assets = import.meta.glob<string>('/src/assets/photos/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
})

export function getPhoto(slug: string) {
  const credit = credits[slug]
  const src = assets['/src/assets/photos/' + slug + '.webp']
  const small = assets['/src/assets/photos/' + slug + '-small.webp']
  return credit && src && small ? { ...credit, src, small } : undefined
}

export const photographyCredits = Object.entries(credits)
