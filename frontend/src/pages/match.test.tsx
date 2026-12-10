import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import App from '../App'
import type { Bet } from '../lib/types'
import { CONFIG, detail, ME } from '../test/fixtures'
import { mockApi, renderWithProviders } from '../test/render'

const bet = (over: Partial<Bet> = {}): Bet => ({
  id: 7, match_id: 4, market: 'team', selection: 'a', stake: 1000, status: 'pending',
  odds: null, payout: 0, created_at: '2026-12-10T12:00:00Z', ...over,
})

function routes(over: Record<string, unknown> = {}) {
  return {
    '/api/me': { user: ME },
    '/api/config': CONFIG,
    '/api/standings': { rows: [], fetched_at: null },
    ...over,
  }
}

test('cancel pending bet calls DELETE and refreshes', async () => {
  localStorage.setItem('bt_token', 'tok')
  const deleted: string[] = []
  let cancelled = false
  vi.stubGlobal('fetch', mockApi(routes({
    '/api/matches/4': () => ({ body: { ...detail(), my_bets: cancelled ? [bet({ status: 'cancelled' })] : [bet()] } }),
    'DELETE /api/bets/7': (url: string) => {
      deleted.push(url)
      cancelled = true
      return { body: { bet: bet({ status: 'cancelled' }), balance: 10000 } }
    },
  })))
  renderWithProviders(<App />, { route: '/matches/4' })
  const mine = await screen.findByRole('region', { name: '이 경기에 건 티켓' })
  await userEvent.click(within(mine).getByRole('button', { name: '취소' }))
  await waitFor(() => expect(deleted).toHaveLength(1))
  expect(await within(mine).findByText('취소됨')).toBeInTheDocument()
})

test('settled match shows battle results and team points', async () => {
  localStorage.setItem('bt_token', 'tok')
  const d = detail({ status: 'settled', team_points: { a: 12, b: 9 }, result: 'a' })
  d.match.battles = d.match.battles.map((b, i) => ({ ...b, played: true, points_a: [0, 4, 8][i], points_b: [4, 0, 5][i], result: (['b', 'a', 'a'] as const)[i] }))
  vi.stubGlobal('fetch', mockApi(routes({ '/api/matches/4': { ...d, odds_final: true, my_bets: [bet({ status: 'won', odds: 1.78, payout: 1780 })] } })))
  renderWithProviders(<App />, { route: '/matches/4' })
  expect(await screen.findByLabelText('최종 점수 12 대 9')).toBeInTheDocument()
  expect(screen.getByText('0 − 4')).toBeInTheDocument()
  const mine = screen.getByRole('region', { name: '이 경기에 건 티켓' })
  expect(within(mine).getByText('적중')).toBeInTheDocument()
  expect(within(mine).getByText('+1,780pt')).toBeInTheDocument()
})

test('void match shows 무효 tag', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({ '/api/matches/4': detail({ status: 'void' }) })))
  renderWithProviders(<App />, { route: '/matches/4' })
  expect(await screen.findByText('무효')).toBeInTheDocument()
})

test('unknown match shows a not-found state', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({ '/api/matches/99': { status: 404, body: { error: 'not_found' } } })))
  renderWithProviders(<App />, { route: '/matches/99' })
  expect(await screen.findByText('경기를 찾을 수 없어요')).toBeInTheDocument()
})

test('a match that is not open for betting shows no ticket stubs', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({ '/api/matches/4': detail({ status: 'scheduled', result: 'b', team_points: { a: 2, b: 12 } }) })))
  renderWithProviders(<App />, { route: '/matches/4' })
  expect(await screen.findByText('이 경기는 베팅이 열리지 않았어요')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /GAME PANIC 승리/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('group', { name: '연승식' })).not.toBeInTheDocument()
})
