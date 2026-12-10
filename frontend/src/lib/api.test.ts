import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { api, ApiError, setOnUnauthorized, setToken } from './api'

function respond(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

beforeEach(() => setOnUnauthorized(() => {}))
afterEach(() => vi.unstubAllGlobals())

test('request attaches bearer token', async () => {
  const fetchMock = vi.fn(async () => respond(200, { user: { id: 1 } }))
  vi.stubGlobal('fetch', fetchMock)
  setToken('abc')
  await api.me()
  const init = fetchMock.mock.calls[0][1] as RequestInit
  expect((init.headers as Record<string, string>).Authorization).toBe('Bearer abc')
})

test('non-2xx throws ApiError with server code', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => respond(400, { error: 'betting_closed' })))
  const err = await api.placeBet({ match_id: 1, market: 'team', selection: 'a', stake: 100 }).catch((e) => e)
  expect(err).toBeInstanceOf(ApiError)
  expect(err.code).toBe('betting_closed')
  expect(err.status).toBe(400)
})

test('network failure becomes network_error', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
  const err = await api.me().catch((e) => e)
  expect(err.code).toBe('network_error')
})

test('401 clears token and calls onUnauthorized once', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => respond(401, { error: 'unauthorized' })))
  const onUnauth = vi.fn()
  setOnUnauthorized(onUnauth)
  setToken('stale')
  await Promise.allSettled([api.me(), api.myBets()])
  expect(onUnauth).toHaveBeenCalledTimes(1)
  expect(localStorage.getItem('bt_token')).toBeNull()
})
