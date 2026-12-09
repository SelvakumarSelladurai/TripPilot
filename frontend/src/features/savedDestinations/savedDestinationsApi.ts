import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react'

import { ApiError } from '@/services/apiClient'
import { fetchSavedDestinations, setSavedDestination } from '@/services/savedDestinationService'
import type { DestinationSummary } from '@/types/destinations'

async function request<T>(load: () => Promise<T>) {
  try {
    return { data: await load() }
  } catch (error) {
    return { error: { status: error instanceof ApiError ? error.status : 'network' } as const }
  }
}

export const savedDestinationsApi = createApi({
  reducerPath: 'savedDestinationsApi',
  baseQuery: fakeBaseQuery<{ status: number | 'network' }>(),
  keepUnusedDataFor: 0,
  tagTypes: ['SavedDestinations'],
  endpoints: (build) => ({
    // The username scopes cached data. The server identifies the account from its cookie.
    getSavedDestinations: build.query<DestinationSummary[], string>({
      queryFn: (_, { signal }) => request(() => fetchSavedDestinations(signal)),
      providesTags: (_, __, username) => [{ type: 'SavedDestinations', id: username }],
    }),
    setSavedDestination: build.mutation<null, { username: string; slug: string; saved: boolean }>({
      queryFn: ({ slug, saved }, { signal }) => request(async () => {
        await setSavedDestination(slug, saved, signal)
        return null
      }),
      invalidatesTags: (_, error, { username }) => error ? [] : [{ type: 'SavedDestinations', id: username }],
    }),
  }),
})

export const { useGetSavedDestinationsQuery, useSetSavedDestinationMutation } = savedDestinationsApi
