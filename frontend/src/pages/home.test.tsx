import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import App from '../App'
import { pickNextMatch } from '../lib/matches'
import { CONFIG, detail, ME, summary } from '../test/fixtures'
import { mockApi, renderWithProviders } from '../test/render'

function signIn() {
  localStorage.setItem('bt_token', 'tok')
}

function baseRoutes(over: Record<string, unknown> = {}) {
  return {
    '/api/me': { user: ME },
    '/api/config': CONFIG,
    '/api/matches': { matches: [summary()] },
    '/api/matches/4': detail(),
    '/api/standings': { rows: [], fetched_at: null },
    ...over,
  }
}

test('pickNextMatch prefers open, then scheduled, then latest settled, else null', () => {
  const now = new Date('2026-12-10T00:00:00Z')
  const open = summary({ id: 1, status: 'open', closes_at: '2026-12-16T11:00:00Z' })
  const sched = summary({ id: 2, status: 'scheduled', starts_at: '2026-12-23T11:00:00Z' })
  const settledOld = summary({ id: 3, status: 'settled', starts_at: '2026-11-25T11:00:00Z' })
  const settledNew = summary({ id: 5, status: 'settled', starts_at: '2026-12-09T11:00:00Z' })
  expect(pickNextMatch([settledOld, sched, open], now)?.id).toBe(1)
  expect(pickNextMatch([settledOld, sched], now)?.id).toBe(2)
  expect(pickNextMatch([settledOld, settledNew], now)?.id).toBe(5)
  expect(pickNextMatch([], now)).toBeNull()
})

test('home shows empty state when game has no matches', async () => {
  signIn()
  vi.stubGlobal('fetch', mockApi(baseRoutes({ '/api/matches': { matches: [] } })))
  renderWithProviders(<App />, { route: '/?game=ddr' })
  expect(await screen.findByText('아직 열린 경기가 없어요')).toBeInTheDocument()
})

test('selecting a stub opens slip with expected payout', async () => {
  signIn()
  vi.stubGlobal('fetch', mockApi(baseRoutes()))
  renderWithProviders(<App />, { route: '/' })
  await userEvent.click(await screen.findByRole('button', { name: /1st RAY 승리 ×4\.00/ }))
  const slip = screen.getByRole('region', { name: '베팅 슬립' })
  await userEvent.clear(within(slip).getByLabelText('베팅 금액'))
  await userEvent.type(within(slip).getByLabelText('베팅 금액'), '1000')
  expect(within(slip).getByText('예상 지급 4,000pt')).toBeInTheDocument()
  expect(within(slip).getByText(/예상 배당/)).toBeInTheDocument()
})

test('slip blocks stake above balance and outside limits', async () => {
  signIn()
  vi.stubGlobal('fetch', mockApi(baseRoutes({ '/api/me': { user: { ...ME, balance: 800 } } })))
  renderWithProviders(<App />, { route: '/' })
  await userEvent.click(await screen.findByRole('button', { name: /GAME PANIC 승리 ×1\.78/ }))
  const slip = screen.getByRole('region', { name: '베팅 슬립' })
  const input = within(slip).getByLabelText('베팅 금액')
  await userEvent.clear(input)
  await userEvent.type(input, '1000')
  expect(within(slip).getByRole('button', { name: '티켓 뽑기' })).toBeDisabled()
  expect(within(slip).getByText('포인트가 부족해요')).toBeInTheDocument()
  await userEvent.clear(input)
  await userEvent.type(input, '50')
  expect(within(slip).getByText('베팅은 100~5,000pt 사이로 걸 수 있어요')).toBeInTheDocument()
})

test('placing bet posts payload and shows success', async () => {
  signIn()
  const posted: unknown[] = []
  vi.stubGlobal('fetch', mockApi(baseRoutes({
    'POST /api/bets': (_u: string, init?: RequestInit) => {
      posted.push(JSON.parse(String(init?.body)))
      return { status: 201, body: { bet: { id: 9 }, balance: 9000 } }
    },
  })))
  renderWithProviders(<App />, { route: '/' })
  await userEvent.click(await screen.findByRole('button', { name: /1st RAY 승리/ }))
  const slip = screen.getByRole('region', { name: '베팅 슬립' })
  await userEvent.clear(within(slip).getByLabelText('베팅 금액'))
  await userEvent.type(within(slip).getByLabelText('베팅 금액'), '1000')
  await userEvent.click(within(slip).getByRole('button', { name: '티켓 뽑기' }))
  await waitFor(() => expect(posted).toEqual([{ match_id: 4, market: 'battle:1', selection: 'a', stake: 1000 }]), { timeout: 4000 })
  expect(await screen.findByText('티켓을 뽑았어요', {}, { timeout: 4000 })).toBeInTheDocument()
})

test('betting_closed error keeps selection and shows message', async () => {
  signIn()
  vi.stubGlobal('fetch', mockApi(baseRoutes({
    'POST /api/bets': { status: 400, body: { error: 'betting_closed' } },
  })))
  renderWithProviders(<App />, { route: '/' })
  await userEvent.click(await screen.findByRole('button', { name: /ROUND1 승리/ }))
  const slip = screen.getByRole('region', { name: '베팅 슬립' })
  await userEvent.click(within(slip).getByRole('button', { name: '티켓 뽑기' }))
  expect(await within(slip).findByText('베팅이 마감된 경기예요', {}, { timeout: 4000 })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /ROUND1 승리/ })).toHaveAttribute('aria-pressed', 'true')
})

test('closed match renders stubs disabled with 확정 배당 label', async () => {
  signIn()
  vi.stubGlobal('fetch', mockApi(baseRoutes({
    '/api/matches': { matches: [summary({ status: 'closed' })] },
    '/api/matches/4': { ...detail({ status: 'closed' }), odds_final: true },
  })))
  renderWithProviders(<App />, { route: '/' })
  expect(await screen.findByRole('button', { name: /GAME PANIC 승리/ })).toBeDisabled()
  expect(screen.getAllByText('확정 배당').length).toBeGreaterThan(0)
})

test('exacta picker requires every battle before enabling slip', async () => {
  signIn()
  vi.stubGlobal('fetch', mockApi(baseRoutes()))
  renderWithProviders(<App />, { route: '/' })
  const picker = await screen.findByRole('group', { name: '연승식' })
  await userEvent.click(within(picker).getByRole('radio', { name: '1st ROUND1 쪽' }))
  await userEvent.click(within(picker).getByRole('radio', { name: '2nd 무승부' }))
  expect(screen.queryByRole('region', { name: '베팅 슬립' })).not.toBeInTheDocument()
  await userEvent.click(within(picker).getByRole('radio', { name: '3rd GAME PANIC 쪽' }))
  const slip = screen.getByRole('region', { name: '베팅 슬립' })
  expect(within(slip).getByText('R1 · 무 · GP')).toBeInTheDocument()
})

test('refetched odds flap and show trend', async () => {
  signIn()
  let calls = 0
  vi.stubGlobal('fetch', mockApi(baseRoutes({
    '/api/matches/4': () => {
      calls += 1
      return { body: calls === 1 ? detail() : detail({}, { team: { a: 1.92, draw: 5.33, b: 4.0 } }) }
    },
  })))
  const { container, client } = renderWithProviders(<App />, { route: '/' })
  const stub = await screen.findByRole('button', { name: /GAME PANIC 승리 ×1\.78/ })
  await act(async () => {
    await client.refetchQueries({ queryKey: ['match', 4] })
  })
  await screen.findByRole('button', { name: /GAME PANIC 승리 ×1\.92/ })
  expect(within(stub).getByLabelText('배당 오름')).toBeInTheDocument()
  expect(container.querySelectorAll('[data-flipping="true"]').length).toBeGreaterThan(0)
})

test('open match polls every 15s; closed match does not', async () => {
  const { matchRefetchInterval } = await import('../lib/matches')
  expect(matchRefetchInterval('open')).toBe(15000)
  expect(matchRefetchInterval('closed')).toBe(false)
  expect(matchRefetchInterval('settled')).toBe(false)
})

test('single-match stubs show the popularity dot', async () => {
  signIn()
  vi.stubGlobal('fetch', mockApi(baseRoutes()))
  renderWithProviders(<App />, { route: '/' })
  const stub = await screen.findByRole('button', { name: /1st RAY 승리/ })
  expect(stub.querySelector('[data-dot]')).toBeVisible()
})
