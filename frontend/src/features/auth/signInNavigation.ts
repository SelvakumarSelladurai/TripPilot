export const savedDestinationsSignIn = '/login?next=%2Fsaved'

export function afterSignIn(search: string) {
  return new URLSearchParams(search).get('next') === '/saved' ? '/saved' : '/account'
}
