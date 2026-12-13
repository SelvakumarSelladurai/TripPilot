import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react'

import { ApiError } from '@/services/apiClient'
import {
  acceptTripInvitation,
  createTrip,
  deleteTrip,
  disableTripShare,
  enableTripShare,
  fetchExpenses,
  saveExpenses,
  fetchTrip,
  fetchTripCollaborators,
  fetchTripInvitations,
  fetchTripRoute,
  fetchTripShare,
  fetchTrips,
  inviteTripCollaborator,
  leaveOrDeclineTrip,
  revokeTripCollaborator,
  updateTrip,
  updateTripCollaboratorRole,
  updateTripTransport,
} from '@/services/tripService'
import type { ExpenseUpdate, ExpenseSummary } from '@/types/expenses'
import type { JourneyRoute, TransportSettings } from '@/types/transport'
import type {
  CollaboratorRole,
  TripCollaborator,
  TripCreate,
  TripDetail,
  TripInvitation,
  TripShare,
  TripShareUpdate,
  TripSummary,
  TripUpdate,
} from '@/types/trips'

import { clearAllOfflineTrips, reconcileOfflineTrips, removeOfflineTrip } from './offlineTripsStorage'

type TripRequestError = { status: number | 'network' }
type TripKey = { username: string; id: string }

async function request<T>(load: () => Promise<T>) {
  try {
    return { data: await load() }
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) await clearAllOfflineTrips()
    const status: TripRequestError['status'] = error instanceof ApiError
      ? error.status
      : error instanceof TypeError ? 'network' : 500
    return { error: { status } }
  }
}

async function command(load: () => Promise<void>) {
  return request(async () => {
    await load()
    return null
  })
}

const listTag = (username: string) => ({ type: 'TripList' as const, id: username })
const invitationsTag = (username: string) => ({ type: 'TripInvitations' as const, id: username })
const tripTag = ({ username, id }: TripKey) => ({ type: 'Trip' as const, id: `${username}/${id}` })
const tripRouteTag = ({ username, id }: TripKey) => ({ type: 'TripRoute' as const, id: `${username}/${id}` })
const tripShareTag = ({ username, id }: TripKey) => ({ type: 'TripShare' as const, id: `${username}/${id}` })
const collaboratorsTag = ({ username, id }: TripKey) => ({ type: 'TripCollaborators' as const, id: `${username}/${id}` })

export const tripsApi = createApi({
  reducerPath: 'tripsApi',
  baseQuery: fakeBaseQuery<TripRequestError>(),
  keepUnusedDataFor: 0,
  tagTypes: ['Trip', 'TripList', 'TripRoute', 'TripInvitations', 'TripShare', 'TripCollaborators'],
  endpoints: (build) => ({
    getExpenses: build.query<ExpenseSummary, TripKey>({
      queryFn: ({ id }, { signal }) => request(() => fetchExpenses(id, signal)),
    }),
    saveExpenses: build.mutation<ExpenseSummary, TripKey & { plan: ExpenseUpdate }>({
      queryFn: ({ id, plan }, { signal }) => request(() => saveExpenses(id, plan, signal)),
    }),
    getTrips: build.query<TripSummary[], string>({
      queryFn: (username, { signal }) => request(async () => {
        const trips = await fetchTrips(signal)
        await reconcileOfflineTrips(username, trips)
        return trips
      }),
      providesTags: (_, __, username) => [listTag(username)],
    }),
    getTripInvitations: build.query<TripInvitation[], string>({
      queryFn: (_, { signal }) => request(() => fetchTripInvitations(signal)),
      providesTags: (_, __, username) => [invitationsTag(username)],
    }),
    acceptTripInvitation: build.mutation<null, TripKey>({
      queryFn: ({ id }, { signal }) => command(() => acceptTripInvitation(id, signal)),
      invalidatesTags: (_, error, { username }) => error ? [] : [invitationsTag(username), listTag(username)],
    }),
    leaveOrDeclineTrip: build.mutation<null, TripKey>({
      queryFn: ({ id, username }, { signal }) => command(async () => {
        await leaveOrDeclineTrip(id, signal)
        await removeOfflineTrip(id, username)
      }),
      invalidatesTags: (_, error, key) => error
        ? []
        : [invitationsTag(key.username), listTag(key.username), tripTag(key)],
    }),
    getTrip: build.query<TripDetail, TripKey>({
      queryFn: async ({ id, username }, { signal }) => {
        const result = await request(() => fetchTrip(id, signal))
        if (result.error?.status === 403 || result.error?.status === 404) {
          await removeOfflineTrip(id, username)
        }
        return result
      },
      providesTags: (_, __, key) => [tripTag(key)],
    }),
    getTripRoute: build.query<JourneyRoute, TripKey & { revision: number; day?: number }>({
      queryFn: async ({ id, username, day }, { signal }) => {
        const result = await request(() => fetchTripRoute(id, signal, day))
        if (result.error?.status === 403 || result.error?.status === 404) await removeOfflineTrip(id, username)
        return result
      },
      providesTags: (_, __, key) => [tripRouteTag(key)],
    }),
    updateTripTransport: build.mutation<null, TripKey & { plan: TransportSettings & { revision: number } }>({
      queryFn: ({ id, plan }, { signal }) => command(() => updateTripTransport(id, plan, signal)),
      invalidatesTags: (_, error, key) => !error || error.status === 409 || error.status === 403 || error.status === 404
        ? [tripTag(key), tripRouteTag(key), listTag(key.username)] : [],
    }),
    createTrip: build.mutation<TripSummary, { username: string; plan: TripCreate }>({
      queryFn: ({ plan }, { signal }) => request(() => createTrip(plan, signal)),
      invalidatesTags: (_, error, { username }) => error ? [] : [listTag(username)],
    }),
    updateTrip: build.mutation<null, TripKey & { plan: TripUpdate }>({
      queryFn: ({ id, plan }, { signal }) => command(() => updateTrip(id, plan, signal)),
      invalidatesTags: (_, error, key) => !error || error.status === 409 || error.status === 403 || error.status === 404
        ? [tripTag(key), tripRouteTag(key), listTag(key.username)]
        : [],
    }),
    deleteTrip: build.mutation<null, TripKey>({
      queryFn: ({ id, username }, { signal }) => command(async () => {
        await deleteTrip(id, signal)
        await removeOfflineTrip(id, username)
      }),
      invalidatesTags: (_, error, { username }) => error ? [] : [listTag(username)],
    }),
    getTripShare: build.query<TripShare, TripKey>({
      queryFn: ({ id }, { signal }) => request(() => fetchTripShare(id, signal)),
      providesTags: (_, __, key) => [tripShareTag(key)],
    }),
    setTripSharing: build.mutation<TripShare, TripKey & TripShareUpdate & { enabled: boolean }>({
      queryFn: ({ id, enabled, share_notes, share_checklist, share_budget }, { signal }) => request(async () => {
        if (enabled) {
          const options = share_notes !== undefined || share_checklist !== undefined || share_budget !== undefined
            ? { share_notes, share_checklist, share_budget }
            : undefined
          return enableTripShare(id, signal, options)
        }
        await disableTripShare(id, signal)
        return { token: null, share_notes: false, share_checklist: false, share_budget: false }
      }),
      invalidatesTags: (_, error, key) => error ? [] : [tripShareTag(key)],
    }),
    getTripCollaborators: build.query<TripCollaborator[], TripKey>({
      queryFn: ({ id }, { signal }) => request(() => fetchTripCollaborators(id, signal)),
      providesTags: (_, __, key) => [collaboratorsTag(key)],
    }),
    inviteTripCollaborator: build.mutation<TripCollaborator, TripKey & { collaborator: { username: string; role: CollaboratorRole } }>({
      queryFn: ({ id, collaborator }, { signal }) => request(() => inviteTripCollaborator(id, collaborator, signal)),
      invalidatesTags: (_, error, key) => error ? [] : [collaboratorsTag(key)],
    }),
    updateTripCollaboratorRole: build.mutation<TripCollaborator, TripKey & { collaboratorUsername: string; role: CollaboratorRole }>({
      queryFn: ({ id, collaboratorUsername, role }, { signal }) => request(
        () => updateTripCollaboratorRole(id, collaboratorUsername, { role }, signal),
      ),
      invalidatesTags: (_, error, key) => error ? [] : [collaboratorsTag(key)],
    }),
    revokeTripCollaborator: build.mutation<null, TripKey & { collaboratorUsername: string }>({
      queryFn: ({ id, collaboratorUsername }, { signal }) => command(
        () => revokeTripCollaborator(id, collaboratorUsername, signal),
      ),
      invalidatesTags: (_, error, key) => error ? [] : [collaboratorsTag(key)],
    }),
  }),
})

export const {
  useGetTripsQuery,
  useGetTripInvitationsQuery,
  useAcceptTripInvitationMutation,
  useLeaveOrDeclineTripMutation,
  useGetTripQuery,
  useLazyGetTripQuery,
  useGetTripRouteQuery,
  useLazyGetTripRouteQuery,
  useUpdateTripTransportMutation,
  useCreateTripMutation,
  useUpdateTripMutation,
  useDeleteTripMutation,
  useGetTripShareQuery,
  useSetTripSharingMutation,
  useGetTripCollaboratorsQuery,
  useInviteTripCollaboratorMutation,
  useUpdateTripCollaboratorRoleMutation,
  useRevokeTripCollaboratorMutation,
} = tripsApi
