type RequestJsonOptions<T> = {
  timeoutMs: number
  signal?: AbortSignal
  isValid: (body: unknown) => body is T
  // Wording for specific failure statuses, instead of the generic "HTTP 404".
  statusMessages?: Record<number, string>
  // Said when the API answers 200 with something that is not what was asked for.
  invalidMessage: string
}

// The API answered, but not with a success status. Carries the status so a caller can treat some as expected.
export class ApiStatusError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

type RequestOptions = Pick<RequestJsonOptions<unknown>, 'timeoutMs' | 'signal' | 'statusMessages'>

// Calls the TI API and returns the response, or throws an Error whose message is fit to show the user.
const send = async (
  url: string,
  init: RequestInit,
  { timeoutMs, signal, statusMessages }: RequestOptions,
): Promise<Response> => {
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
    throw new ApiStatusError(
      statusMessages?.[response.status] ?? `TI API responded with HTTP ${response.status}.`,
      response.status,
    )
  }

  return response
}

// Calls the TI API and returns its JSON body, or throws an Error whose message is fit to show the user.
export const requestJson = async <T>(
  url: string,
  init: RequestInit,
  { isValid, invalidMessage, ...options }: RequestJsonOptions<T>,
): Promise<T> => {
  const response = await send(url, init, options)

  // Check the body as well as the status: a wrong URL can still answer 200.
  const body: unknown = await response.json().catch(() => undefined)

  if (!isValid(body)) {
    throw new Error(invalidMessage)
  }

  return body
}

// For calls that answer success with no body, such as a delete. Throws like requestJson when the API says no.
// Only a 204 counts as success: a wrong URL can still answer 200 with something else, and a delete
// must not be reported as done when the API did not do it.
export const requestNoContent = async (
  url: string,
  init: RequestInit,
  { invalidMessage, ...options }: RequestOptions & { invalidMessage: string },
): Promise<void> => {
  const response = await send(url, init, options)

  if (response.status !== 204) {
    throw new Error(invalidMessage)
  }
}
