export const savedDestinationsSignIn = '/login?next=%2Fsaved'
export const tripDraftPath = '/trips/draft'

export function draftPromptFrom(state: unknown) {
  return state && typeof state === 'object' && 'prompt' in state && typeof state.prompt === 'string'
    ? state.prompt.slice(0, 500) : ''
}

export function signInFor(path: string) {
  return '/login?next=' + encodeURIComponent(path)
}

export function afterSignIn(search: string) {
  const next = new URLSearchParams(search).get('next')
  if (next === '/saved' || next === '/trips' || next === tripDraftPath || (next && /^\/trips\/[a-f\d-]{36}(?:\/print)?$/i.test(next))) return next
  return '/account'
}
