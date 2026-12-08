export function normalizeSearch(value: string) {
  return value.trim().replace(/\s+/gu, ' ')
}

export function destinationSearchUrl(query: string, collection?: string) {
  const params = new URLSearchParams()
  if (query) params.set('q', query)
  if (collection) params.set('collection', collection)
  return '/destinations' + (params.size ? '?' + params : '')
}
