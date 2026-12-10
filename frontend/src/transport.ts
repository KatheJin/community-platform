export class ApiError extends Error {
  readonly status: number
  readonly retryAfter: number
  constructor(status: number, message: string, retryAfter = 0) { super(message); this.status = status; this.retryAfter = retryAfter }
}

type Token = { token: string; header: string }
let pendingToken: Promise<Token> | undefined

function sessionToken() {
  // Simultaneous first requests must acquire the same anonymous session cookie.
  pendingToken ??= request<Token>('/api/auth/csrf').finally(() => { pendingToken = undefined })
  return pendingToken
}

export async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  if (method !== 'GET') {
    const csrf = await sessionToken()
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
    const fallback: Record<number,string> = {400:'INVALID_REQUEST',401:'UNAUTHENTICATED',
      403:'FORBIDDEN',404:'NOT_FOUND',409:'CONFLICT',429:'AUTH_THROTTLED'}
    const problem = await response.json().catch(() => null)
    throw new ApiError(response.status, typeof problem?.code === 'string' ? problem.code : fallback[response.status] ?? 'REQUEST_FAILED', Number(response.headers.get('Retry-After')) || 0)
  }
  const text = await response.text()
  return text ? JSON.parse(text) as T : undefined as T
}
