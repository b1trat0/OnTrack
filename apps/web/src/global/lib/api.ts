import {
  clearSession,
  getAccessToken,
  getRefreshToken,
  setAccessToken,
  setRefreshToken,
} from './session'

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

type RefreshResult = 'ok' | 'rejected' | 'unavailable'

let refreshPromise: Promise<RefreshResult> | null = null

/**
 * Packaged Electron builds load from `file://`, where the Vite dev proxy does
 * not exist. `VITE_API_BASE` supplies the absolute backend origin; browser
 * builds keep using the relative `/api` path behind the proxy or reverse proxy.
 */
const API_BASE = (import.meta.env.VITE_API_BASE ?? '').replace(/\/+$/, '')

function resolveApiPath(path: string): string {
  if (API_BASE) return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    throw new Error(
      'VITE_API_BASE is required for packaged desktop builds. Set it to the deployed backend origin.'
    )
  }
  return path
}

async function exchangeRefreshToken(): Promise<RefreshResult> {
  // Read inside the lock: another window may have rotated the token already.
  const refreshToken = getRefreshToken()
  if (!refreshToken) return 'rejected'
  try {
    const response = await fetch(resolveApiPath('/api/auth/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })
    const body = await response.json().catch(() => null)
    if (response.status === 401) return 'rejected'
    if (!response.ok || !body?.data?.accessToken) return 'unavailable'
    setAccessToken(body.data.accessToken)
    if (body.data.refreshToken) setRefreshToken(body.data.refreshToken)
    return 'ok'
  } catch {
    return 'unavailable'
  }
}

/** The refresh token rotates on use, so only one window may spend it at a time. */
function refreshAcrossWindows(): Promise<RefreshResult> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  return locks ? locks.request('ontrack-refresh', exchangeRefreshToken) : exchangeRefreshToken()
}

/** Returns true when a usable access token is available, refreshing if needed. */
export async function ensureFreshSession(force = false): Promise<boolean> {
  if (!force && getAccessToken()) return true
  if (!getRefreshToken()) return false
  refreshPromise ??= refreshAcrossWindows().finally(() => {
    refreshPromise = null
  })
  const result = await refreshPromise
  // Only the server saying no ends the session. Offline or a 500 keeps it.
  if (result === 'unavailable') {
    throw new ApiError('OFFLINE', 'Cannot reach the server. Check your connection.', 0)
  }
  if (result === 'rejected') clearSession()
  return result === 'ok'
}

export async function api<T>(
  path: string,
  init: RequestInit = {},
  retryOnUnauthorized = true
): Promise<T> {
  const token = getAccessToken()
  const response = await fetch(resolveApiPath(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })

  if (response.status === 401 && retryOnUnauthorized) {
    const refreshed = await ensureFreshSession(true)
    if (refreshed) return api<T>(path, init, false)
    clearSession()
    throw new ApiError('AUTH_REQUIRED', 'Your session has expired. Please sign in again.', 401)
  }

  if (response.status === 204) return undefined as T

  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const code = body?.error?.code ?? 'UNKNOWN'
    const message = body?.error?.message ?? `Request failed (${response.status})`
    throw new ApiError(code, message, response.status)
  }
  return body?.data as T
}

/** Returns true when the error means the session is gone (user must re-authenticate). */
export function isAuthError(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'AUTH_REQUIRED'
}

export function toErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Something went wrong.'
}