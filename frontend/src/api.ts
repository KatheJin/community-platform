type HealthStatus = 'UP' | 'DOWN' | 'OUT_OF_SERVICE' | 'UNKNOWN'
const validStatuses: ReadonlySet<string> = new Set(['UP', 'DOWN', 'OUT_OF_SERVICE', 'UNKNOWN'])

export async function readHealth(signal: AbortSignal): Promise<{ status: HealthStatus }> {
  const timeout = AbortSignal.timeout(8000)
  try {
    const response = await fetch('/api/health', {
      signal: AbortSignal.any([signal, timeout]),
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    if (response.status !== 200 && response.status !== 503) {
      throw new Error(`Health check failed (HTTP ${response.status}).`)
    }
    const data: unknown = await response.json().catch(() => null)
    if (typeof data !== 'object' || data === null || !('status' in data)
        || typeof data.status !== 'string' || !validStatuses.has(data.status)
        || (data.status === 'UP') !== (response.status === 200)) {
      throw new Error('The service returned an unexpected health response.')
    }
    return { status: data.status as HealthStatus }
  } catch (error) {
    if (signal.aborted) throw error
    if (timeout.aborted) throw new Error('The service did not respond in time.')
    if (error instanceof TypeError) throw new Error('Unable to reach the service.')
    throw error
  }
}
