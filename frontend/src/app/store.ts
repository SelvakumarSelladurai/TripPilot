import { configureStore } from '@reduxjs/toolkit'

import { destinationsApi } from '@/features/destinations/destinationsApi'
import { healthReducer } from '@/features/health/healthSlice'
import { savedDestinationsApi } from '@/features/savedDestinations/savedDestinationsApi'
import { tripsApi } from '@/features/trips/tripsApi'

export const store = configureStore({
  reducer: {
    [destinationsApi.reducerPath]: destinationsApi.reducer,
    [savedDestinationsApi.reducerPath]: savedDestinationsApi.reducer,
    [tripsApi.reducerPath]: tripsApi.reducer,
    health: healthReducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(
    destinationsApi.middleware, savedDestinationsApi.middleware, tripsApi.middleware,
  ),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
