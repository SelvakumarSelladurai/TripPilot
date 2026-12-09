const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/$/, '')

export class ApiError extends Error {
  readonly status: number
  readonly body: unknown

  constructor(status: number, message: string, body: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  /** Treat these non-2xx statuses as successful responses (e.g. 503 from a health check). */
  acceptStatuses?: number[]
}

/** Minimal JSON fetch wrapper shared by every service module. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, acceptStatuses = [], headers, ...init } = options
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  const isJson = response.headers.get('content-type')?.includes('application/json') ?? false
  const payload: unknown = response.status === 204
    ? undefined
    : isJson ? await response.json() : await response.text()

  if (!response.ok && !acceptStatuses.includes(response.status)) {
    throw new ApiError(response.status, `Request to ${path} failed with ${response.status}`, payload)
  }
  return payload as T
}
