import { configureStore } from '@reduxjs/toolkit'

import { destinationsApi } from '@/features/destinations/destinationsApi'
import { healthReducer } from '@/features/health/healthSlice'
import { savedDestinationsApi } from '@/features/savedDestinations/savedDestinationsApi'

export const store = configureStore({
  reducer: {
    [destinationsApi.reducerPath]: destinationsApi.reducer,
    [savedDestinationsApi.reducerPath]: savedDestinationsApi.reducer,
    health: healthReducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(
    destinationsApi.middleware, savedDestinationsApi.middleware,
  ),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
