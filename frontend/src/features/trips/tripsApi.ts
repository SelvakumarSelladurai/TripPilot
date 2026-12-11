import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react'

import { ApiError } from '@/services/apiClient'
import {
  createTrip,
  deleteTrip,
  disableTripShare,
  enableTripShare,
  fetchTrip,
  fetchTripRoute,
  fetchTripShare,
  fetchTrips,
  updateTrip,
} from '@/services/tripService'
import type { TripCreate, TripDetail, TripRoadRoute, TripShare, TripSummary, TripUpdate } from '@/types/trips'

type TripRequestError = { status: number | 'network' }
type TripKey = { username: string; id: string }

async function request<T>(load: () => Promise<T>) {
  try {
    return { data: await load() }
  } catch (error) {
    return { error: { status: error instanceof ApiError ? error.status : 'network' } as TripRequestError }
  }
}

async function command(load: () => Promise<void>) {
  return request(async () => {
    await load()
    return null
  })
}

const listTag = (username: string) => ({ type: 'TripList' as const, id: username })
const tripTag = ({ username, id }: TripKey) => ({ type: 'Trip' as const, id: `${username}/${id}` })
const tripRouteTag = ({ username, id }: TripKey) => ({ type: 'TripRoute' as const, id: `${username}/${id}` })
const tripShareTag = ({ username, id }: TripKey) => ({ type: 'TripShare' as const, id: `${username}/${id}` })

export const tripsApi = createApi({
  reducerPath: 'tripsApi',
  baseQuery: fakeBaseQuery<TripRequestError>(),
  keepUnusedDataFor: 0,
  tagTypes: ['Trip', 'TripList', 'TripRoute', 'TripShare'],
  endpoints: (build) => ({
    getTrips: build.query<TripSummary[], string>({
      queryFn: (_, { signal }) => request(() => fetchTrips(signal)),
      providesTags: (_, __, username) => [listTag(username)],
    }),
    getTrip: build.query<TripDetail, TripKey>({
      queryFn: ({ id }, { signal }) => request(() => fetchTrip(id, signal)),
      providesTags: (_, __, key) => [tripTag(key)],
    }),
    getTripRoute: build.query<TripRoadRoute, TripKey & { revision: number; day?: number }>({
      queryFn: ({ id, day }, { signal }) => request(() => fetchTripRoute(id, signal, day)),
      providesTags: (_, __, key) => [tripRouteTag(key)],
    }),
    createTrip: build.mutation<TripSummary, { username: string; plan: TripCreate }>({
      queryFn: ({ plan }, { signal }) => request(() => createTrip(plan, signal)),
      invalidatesTags: (_, error, { username }) => error ? [] : [listTag(username)],
    }),
    updateTrip: build.mutation<null, TripKey & { plan: TripUpdate }>({
      queryFn: ({ id, plan }, { signal }) => command(() => updateTrip(id, plan, signal)),
      invalidatesTags: (_, error, key) => !error || error.status === 409
        ? [tripTag(key), tripRouteTag(key), listTag(key.username)] : [],
    }),
    deleteTrip: build.mutation<null, TripKey>({
      queryFn: ({ id }, { signal }) => command(() => deleteTrip(id, signal)),
      invalidatesTags: (_, error, { username }) => error ? [] : [listTag(username)],
    }),
    getTripShare: build.query<TripShare, TripKey>({
      queryFn: ({ id }, { signal }) => request(() => fetchTripShare(id, signal)),
      providesTags: (_, __, key) => [tripShareTag(key)],
    }),
    setTripSharing: build.mutation<TripShare, TripKey & { enabled: boolean; share_notes?: boolean; share_checklist?: boolean }>({
      queryFn: ({ id, enabled, share_notes, share_checklist }, { signal }) => request(async () => {
        if (enabled) {
          const options = share_notes !== undefined || share_checklist !== undefined
            ? { share_notes, share_checklist }
            : undefined
          return enableTripShare(id, signal, options)
        }
        await disableTripShare(id, signal)
        return { token: null, share_notes: false, share_checklist: false }
      }),
      invalidatesTags: (_, error, key) => error ? [] : [tripShareTag(key)],
    }),
  }),
})

export const {
  useGetTripsQuery, useGetTripQuery, useGetTripRouteQuery, useCreateTripMutation, useUpdateTripMutation,
  useDeleteTripMutation, useGetTripShareQuery, useSetTripSharingMutation,
} = tripsApi
