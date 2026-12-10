/** Regressions for the final whole-branch review findings. */
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import App from '../App'
import { api, setOnUnauthorized, setToken } from '../lib/api'
import { CONFIG, detail, ME, summary } from '../test/fixtures'
import { mockApi, renderWithProviders } from '../test/render'

function routes(over: Record<string, unknown> = {}) {
  return {
    '/api/me': { user: ME },
    '/api/config': CONFIG,
    '/api/matches': { matches: [summary()] },
    '/api/matches/4': detail(),
    '/api/standings': { rows: [], fetched_at: null },
    ...over,
  }
}

test('a second tap while the ticket tears away does not place a second bet', async () => {
  localStorage.setItem('bt_token', 'tok')
  let posts = 0
  vi.stubGlobal('fetch', mockApi(routes({
    'POST /api/bets': () => { posts += 1; return { status: 201, body: { bet: { id: posts }, balance: 9000 } } },
  })))
  renderWithProviders(<App />, { route: '/' })
  await userEvent.click(await screen.findByRole('button', { name: /GAME PANIC 승리/ }))
  const slip = screen.getByRole('region', { name: '베팅 슬립' })
  const place = within(slip).getByRole('button', { name: '티켓 뽑기' })
  await userEvent.click(place)
  await waitFor(() => expect(posts).toBe(1), { timeout: 4000 })
  await userEvent.click(place)
  await new Promise((r) => setTimeout(r, 500))
  expect(posts).toBe(1)
})

test('betting_closed stays visible even when the refetch says the match closed', async () => {
  localStorage.setItem('bt_token', 'tok')
  let closed = false
  vi.stubGlobal('fetch', mockApi(routes({
    '/api/matches/4': () => ({ body: closed ? { ...detail({ status: 'closed' }), odds_final: true } : detail() }),
    'POST /api/bets': () => { closed = true; return { status: 400, body: { error: 'betting_closed' } } },
  })))
  renderWithProviders(<App />, { route: '/' })
  await userEvent.click(await screen.findByRole('button', { name: /GAME PANIC 승리/ }))
  await userEvent.click(within(screen.getByRole('region', { name: '베팅 슬립' })).getByRole('button', { name: '티켓 뽑기' }))
  await waitFor(() => expect(screen.getByRole('button', { name: /GAME PANIC 승리/ })).toBeDisabled(), { timeout: 4000 })
  expect(screen.getByText('베팅이 마감된 경기예요')).toBeInTheDocument()
})

test('odds read 예상 until the server freezes them, even past the client deadline', async () => {
  localStorage.setItem('bt_token', 'tok')
  const past = new Date(Date.now() - 60_000).toISOString()
  vi.stubGlobal('fetch', mockApi(routes({
    '/api/matches': { matches: [summary({ closes_at: past })] },
    '/api/matches/4': detail({ closes_at: past }),
  })))
  renderWithProviders(<App />, { route: '/' })
  await screen.findByRole('button', { name: /GAME PANIC 승리/ })
  expect(screen.queryByText('확정 배당')).not.toBeInTheDocument()
  expect(screen.getAllByText('예상 배당').length).toBeGreaterThan(0)
})

test('an unreachable API shows a message and a retry, not a blank screen', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi({ '/api/me': { status: 503, body: { error: 'unavailable' } } }))
  renderWithProviders(<App />, { route: '/' })
  expect(await screen.findByText('서버에 연결할 수 없어요')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
})

test('a failed match list shows a message on home', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({ '/api/matches': { status: 500, body: { error: 'boom' } } })))
  renderWithProviders(<App />, { route: '/' })
  expect(await screen.findByText('경기 정보를 불러오지 못했어요')).toBeInTheDocument()
})

test('a stale 401 does not wipe a newer token', async () => {
  const onUnauth = vi.fn()
  setOnUnauthorized(onUnauth)
  setToken('old')
  vi.stubGlobal('fetch', vi.fn(async () => {
    setToken('new') // a password change landed while this request was in flight
    return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 })
  }))
  await api.me().catch(() => {})
  expect(localStorage.getItem('bt_token')).toBe('new')
  expect(onUnauth).not.toHaveBeenCalled()
})

test('returning to a visited game does not show trend arrows from another match', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi({
    '/api/matches?game=sdvx': { matches: [summary()] },
    '/api/matches?game=ddr': { matches: [summary({ id: 5, game_type: 'ddr' })] },
    '/api/matches/5': detail({ id: 5, game_type: 'ddr' }, { team: { a: 9.99, draw: 9.99, b: 1.2 } }),
    ...routes(),
  }))
  renderWithProviders(<App />, { route: '/' })
  await screen.findByRole('button', { name: /GAME PANIC 승리 ×1\.78/ })
  await userEvent.click(screen.getByRole('tab', { name: 'DDR' }))
  await screen.findByRole('button', { name: /GAME PANIC 승리 ×9\.99/ })
  await userEvent.click(screen.getByRole('tab', { name: 'SDVX' }))
  await screen.findByRole('button', { name: /GAME PANIC 승리 ×1\.78/ })
  await act(async () => {})
  expect(screen.queryByLabelText('배당 오름')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('배당 내림')).not.toBeInTheDocument()
})

test('a rejected bet puts the torn ticket back together so it can be pulled again', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({
    'POST /api/bets': { status: 400, body: { error: 'insufficient_funds' } },
  })))
  renderWithProviders(<App />, { route: '/' })
  await userEvent.click(await screen.findByRole('button', { name: /GAME PANIC 승리/ }))
  const slip = screen.getByRole('region', { name: '베팅 슬립' })
  await userEvent.click(within(slip).getByRole('button', { name: '티켓 뽑기' }))
  expect(await within(slip).findByRole('alert', {}, { timeout: 4000 })).toBeInTheDocument()
  const stub = await within(slip).findByRole('button', { name: '끝을 당겨 티켓 뽑기' })
  expect(stub).not.toHaveAttribute('aria-hidden')
  expect(within(slip).getByRole('button', { name: '티켓 뽑기' })).toBeEnabled()
})
