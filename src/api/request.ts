type RequestJsonOptions<T> = {
  timeoutMs: number
  signal?: AbortSignal
  isValid: (body: unknown) => body is T
  // Wording for specific failure statuses, instead of the generic "HTTP 404".
  statusMessages?: Record<number, string>
  // Said when the API answers 200 with something that is not what was asked for.
  invalidMessage: string
}

// Calls the TI API and returns its JSON body, or throws an Error whose message is fit to show the user.
export const requestJson = async <T>(
  url: string,
  init: RequestInit,
  { timeoutMs, signal, isValid, invalidMessage, statusMessages }: RequestJsonOptions<T>,
): Promise<T> => {
  const timeout = AbortSignal.timeout(timeoutMs)
  let response: Response

  try {
    response = await fetch(url, {
      ...init,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch (error) {
    if (timeout.aborted) {
      throw new Error(`TI API did not respond within ${timeoutMs / 1000} seconds.`, {
        cause: error,
      })
    }
    throw new Error(`Could not reach the TI API (${error instanceof Error ? error.message : error}).`, {
      cause: error,
    })
  }

  if (!response.ok) {
    throw new Error(statusMessages?.[response.status] ?? `TI API responded with HTTP ${response.status}.`)
  }

  // Check the body as well as the status: a wrong URL can still answer 200.
  const body: unknown = await response.json().catch(() => undefined)

  if (!isValid(body)) {
    throw new Error(invalidMessage)
  }

  return body
}
