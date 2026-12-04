import { TI_API_URL } from '../config'
import { requestJson } from './request'

export type HealthResponse = {
  status: 'ok'
}

export const HEALTH_URL = `${TI_API_URL}/health`

export const HEALTH_TIMEOUT_MS = 5000

const isHealthResponse = (body: unknown): body is HealthResponse =>
  typeof body === 'object' && body !== null && (body as { status?: unknown }).status === 'ok'

export const fetchHealth = (signal?: AbortSignal): Promise<HealthResponse> =>
  requestJson(
    HEALTH_URL,
    {},
    {
      timeoutMs: HEALTH_TIMEOUT_MS,
      signal,
      isValid: isHealthResponse,
      invalidMessage: `${HEALTH_URL} did not return a TI health response. Check VITE_TI_API_URL.`,
    },
  )
