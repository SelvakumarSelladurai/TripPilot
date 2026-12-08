import { configureStore } from '@reduxjs/toolkit'

import { destinationsApi } from '@/features/destinations/destinationsApi'
import { healthReducer } from '@/features/health/healthSlice'

export const store = configureStore({
  reducer: {
    [destinationsApi.reducerPath]: destinationsApi.reducer,
    health: healthReducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(destinationsApi.middleware),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
