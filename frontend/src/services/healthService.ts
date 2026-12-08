import { apiRequest } from '@/services/apiClient'
import type { HealthResponse } from '@/types/api'

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  // The API answers 503 with a full report when the database is down; that is still a report.
  return apiRequest<HealthResponse>('/health', { signal, acceptStatuses: [503] })
}
