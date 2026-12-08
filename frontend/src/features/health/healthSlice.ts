import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'

import { fetchHealth } from '@/services/healthService'
import type { HealthResponse } from '@/types/api'

type RequestStatus = 'idle' | 'loading' | 'succeeded' | 'failed'

interface HealthState {
  requestStatus: RequestStatus
  report: HealthResponse | null
  error: string | null
}

const initialState: HealthState = {
  requestStatus: 'idle',
  report: null,
  error: null,
}

export const loadHealth = createAsyncThunk('health/load', (_: void, { signal }) =>
  fetchHealth(signal),
)

const healthSlice = createSlice({
  name: 'health',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadHealth.pending, (state) => {
        state.requestStatus = 'loading'
        state.error = null
      })
      .addCase(loadHealth.fulfilled, (state, action) => {
        state.requestStatus = 'succeeded'
        state.report = action.payload
      })
      .addCase(loadHealth.rejected, (state, action) => {
        if (action.meta.aborted) return
        state.requestStatus = 'failed'
        state.report = null
        state.error = action.error.message ?? 'Unable to reach the API'
      })
  },
})

export const healthReducer = healthSlice.reducer
