/** Mirrors backend/app/schemas/health.py. */
export interface DatabaseHealth {
  status: 'ok' | 'unavailable'
  latency_ms: number | null
}

export interface HealthResponse {
  status: 'ok' | 'degraded'
  service: string
  version: string
  environment: string
  database: DatabaseHealth
}
