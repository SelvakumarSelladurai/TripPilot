export const savedDestinationsSignIn = '/login?next=%2Fsaved'

export function signInFor(path: string) {
  return '/login?next=' + encodeURIComponent(path)
}

export function afterSignIn(search: string) {
  const next = new URLSearchParams(search).get('next')
  if (next === '/saved' || next === '/trips' || (next && /^\/trips\/[a-f\d-]{36}$/i.test(next))) return next
  return '/account'
}
