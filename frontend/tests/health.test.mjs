import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readHealth } from '../src/api.ts'

for (const [http, status] of [[200, 'UP'], [503, 'DOWN'], [503, 'OUT_OF_SERVICE'], [503, 'UNKNOWN']]) {
  test(`accepts HTTP ${http} with status ${status}`, async t => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ status }, { status: http }))
    assert.deepEqual(await readHealth(new AbortController().signal), { status })
    assert.equal(fetch.mock.calls[0].arguments[0], '/api/health')
    assert.equal(fetch.mock.calls[0].arguments[1].cache, 'no-store')
  })
}

for (const [http, body] of [[200, '{}'], [200, 'not json'], [200, 'null'],
    [200, '{"status":"DOWN"}'], [503, '{"status":"UP"}'], [200, '{"status":"surprise"}']]) {
  test(`rejects invalid response ${http} ${body}`, async t => {
    t.mock.method(globalThis, 'fetch', async () => new Response(body, { status: http }))
    await assert.rejects(readHealth(new AbortController().signal), /unexpected health response/)
  })
}

test('reports an HTTP failure', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 502 }))
  await assert.rejects(readHealth(new AbortController().signal), /HTTP 502/)
})

test('reports an unreachable service', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('network') })
  await assert.rejects(readHealth(new AbortController().signal), /Unable to reach/)
})

test('preserves cancellation', async t => {
  const controller = new AbortController()
  controller.abort()
  t.mock.method(globalThis, 'fetch', async (_url, init) => { init.signal.throwIfAborted() })
  await assert.rejects(readHealth(controller.signal), { name: 'AbortError' })
})
