import { useSearchParams } from 'react-router'

import { useGetDestinationRegionsQuery } from './destinationsApi'
import { defaultDestinationState } from './search'

export function useDestinationRegion(fallbackState = defaultDestinationState) {
  const [params] = useSearchParams()
  const { data: regions, isError, refetch } = useGetDestinationRegionsQuery()
  const requestedState = params.get('state') || fallbackState
  const region = regions?.find(({ slug }) => slug === requestedState)
  const state = region?.slug ?? (regions ? defaultDestinationState : requestedState)
  const isTamilNadu = state === defaultDestinationState
  const regionName = region?.name ?? (isTamilNadu ? 'Tamil Nadu' : undefined)
  const waitingForRegions = !isTamilNadu && !regions && !isError

  return { state, regionName, isTamilNadu, waitingForRegions, regions, isError, refetch }
}
