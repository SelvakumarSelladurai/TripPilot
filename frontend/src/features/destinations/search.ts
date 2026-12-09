export const defaultDestinationState = 'tamil-nadu'

export function normalizeSearch(value: string) {
  return value.trim().replace(/\s+/gu, ' ')
}

export function withDestinationState(path: string, state: string) {
  if (state === defaultDestinationState) return path
  const [page = path, anchor] = path.split('#')
  const separator = page.includes('?') ? '&' : '?'
  return page + separator + new URLSearchParams({ state }) + (anchor ? '#' + anchor : '')
}

export function destinationSearchUrl(query: string, collection?: string, state = defaultDestinationState) {
  const params = new URLSearchParams()
  if (query) params.set('q', query)
  if (collection) params.set('collection', collection)
  return withDestinationState('/destinations' + (params.size ? '?' + params : ''), state)
}
