export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

export async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  if (method !== 'GET') {
    const csrf = await request<{ token: string; header: string }>('/api/auth/csrf')
    headers.set(csrf.header, csrf.token)
  }
  let payload: BodyInit | undefined
  if (body instanceof URLSearchParams) payload = body
  else if (body !== undefined) {
    headers.set('Content-Type', 'application/json')
    payload = JSON.stringify(body)
  }
  const response = await fetch(path, { method, headers, body: payload, credentials: 'same-origin',
    cache: 'no-store', signal: AbortSignal.timeout(12000) })
  if (!response.ok) {
    const messages: Record<number,string> = {
      400: 'Check the values in the form.', 401: 'Sign in or check your credentials.',
      403: 'You do not have permission for this action.', 404: 'This resource is unavailable.',
      409: 'The requested change conflicts with the current state. Refresh and try again.',
    }
    throw new ApiError(response.status, messages[response.status] ?? `Request failed (HTTP ${response.status}).`)
  }
  const text = await response.text()
  return text ? JSON.parse(text) as T : undefined as T
}
