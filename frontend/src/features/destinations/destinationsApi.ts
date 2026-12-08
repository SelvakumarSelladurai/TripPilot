import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react'

import { ApiError } from '@/services/apiClient'
import { fetchDestination, fetchDestinations } from '@/services/destinationService'
import type { Destination } from '@/types/destinations'

interface DestinationRequestError {
  status: number | 'network'
}

async function request<T>(load: () => Promise<T>) {
  try {
    return { data: await load() }
  } catch (error) {
    return { error: { status: error instanceof ApiError ? error.status : 'network' } as const }
  }
}

export const destinationsApi = createApi({
  reducerPath: 'destinationsApi',
  baseQuery: fakeBaseQuery<DestinationRequestError>(),
  refetchOnMountOrArgChange: 60,
  endpoints: (build) => ({
    getDestinations: build.query<Destination[], string>({
      queryFn: (query, { signal }) => request(() => fetchDestinations(query, signal)),
    }),
    getDestination: build.query<Destination, string>({
      queryFn: (slug, { signal }) => request(() => fetchDestination(slug, signal)),
    }),
  }),
})

export const { useGetDestinationsQuery, useGetDestinationQuery } = destinationsApi
