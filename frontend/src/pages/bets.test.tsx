import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import App from '../App'
import type { BetWithMatch } from '../lib/types'
import { CONFIG, ME, summary } from '../test/fixtures'
import { mockApi, renderWithProviders } from '../test/render'

const bw = (over: Partial<BetWithMatch>): BetWithMatch => ({
  id: 1, match_id: 4, market: 'team', selection: 'a', stake: 1000, status: 'pending', odds: null,
  payout: 0, created_at: '2026-12-10T12:00:00Z', match: summary(), ...over,
})

const BETS = [
  bw({ id: 1, status: 'pending' }),
  bw({ id: 2, status: 'won', stake: 1000, odds: 3.0, payout: 3000, match: summary({ id: 3, number: 3, status: 'settled' }) }),
  bw({ id: 3, status: 'lost', stake: 1000, odds: 2.0, match: summary({ id: 3, number: 3, status: 'settled' }) }),
]

function routes(over: Record<string, unknown> = {}) {
  return { '/api/me': { user: ME }, '/api/config': CONFIG, '/api/bets/me': { bets: BETS }, ...over }
}

test('my bets splits pending and settled', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes()))
  renderWithProviders(<App />, { route: '/bets' })
  const list = await screen.findByRole('tabpanel')
  expect(await within(list).findAllByRole('article')).toHaveLength(1)
  await userEvent.click(screen.getByRole('tab', { name: /정산 완료/ }))
  expect(within(screen.getByRole('tabpanel')).getAllByRole('article')).toHaveLength(2)
})

test('summary computes return rate and hits', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes()))
  renderWithProviders(<App />, { route: '/bets' })
  const summaryBox = await screen.findByRole('region', { name: '내 성적' })
  expect(await within(summaryBox).findByText('150%')).toBeInTheDocument()
  expect(within(summaryBox).getByText('1')).toBeInTheDocument()
})

test('my bets empty state', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({ '/api/bets/me': { bets: [] } })))
  renderWithProviders(<App />, { route: '/bets' })
  expect(await screen.findByText('아직 뽑은 티켓이 없어요')).toBeInTheDocument()
})

test('results lists settled matches newest first', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({
    '/api/matches': { matches: [
      summary({ id: 1, number: 1, status: 'settled', starts_at: '2026-11-25T11:00:00Z', team_points: { a: 11, b: 12 }, result: 'b' }),
      summary({ id: 3, number: 3, status: 'settled', starts_at: '2026-12-09T11:00:00Z', team_points: { a: 12, b: 9 }, result: 'a' }),
      summary({ id: 4, number: 4, status: 'open' }),
    ] },
    '/api/schedule': { rows: [], fetched_at: null },
  })))
  renderWithProviders(<App />, { route: '/results' })
  const links = await screen.findAllByRole('link', { name: /제\d경기/ })
  expect(links.map((l) => l.textContent)).toEqual([expect.stringContaining('제3경기'), expect.stringContaining('제1경기')])
})

test('a finished match that never opened reads 종료, not 예정', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({
    '/api/matches': { matches: [summary({ id: 1, number: 1, status: 'scheduled', starts_at: '2026-11-25T11:00:00Z', team_points: { a: 2, b: 12 }, result: 'b' })] },
    '/api/schedule': { rows: [], fetched_at: null },
  })))
  renderWithProviders(<App />, { route: '/results' })
  const link = await screen.findByRole('link', { name: /제1경기/ })
  expect(within(link).getByText('종료')).toBeInTheDocument()
  expect(within(link).queryByText('예정')).not.toBeInTheDocument()
})

test('a pending ticket stake can be changed from my bets', async () => {
  localStorage.setItem('bt_token', 'tok')
  const patches: unknown[] = []
  let stake = 1000
  vi.stubGlobal('fetch', mockApi(routes({
    '/api/bets/me': () => ({ body: { bets: [bw({ id: 1, status: 'pending', stake })] } }),
    'PATCH /api/bets/1': (_u: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body))
      patches.push(body)
      if (body.stake > 5000) return { status: 400, body: { error: 'insufficient_funds' } }
      stake = body.stake
      return { body: { bet: bw({ id: 1, stake }), balance: 10000 - stake } }
    },
  })))
  renderWithProviders(<App />, { route: '/bets' })
  const ticket = await screen.findByRole('article')
  await userEvent.click(within(ticket).getByRole('button', { name: '금액 수정' }))
  const input = within(ticket).getByLabelText('새 베팅 금액')
  await userEvent.clear(input)
  await userEvent.type(input, '1500')
  await userEvent.click(within(ticket).getByRole('button', { name: '저장' }))
  await waitFor(() => expect(patches).toEqual([{ stake: 1500 }]))
  expect(await within(await screen.findByRole('article')).findByText('1,500pt')).toBeInTheDocument()

  await userEvent.click(within(screen.getByRole('article')).getByRole('button', { name: '금액 수정' }))
  const again = within(screen.getByRole('article')).getByLabelText('새 베팅 금액')
  await userEvent.clear(again)
  await userEvent.type(again, '6000')
  await userEvent.click(within(screen.getByRole('article')).getByRole('button', { name: '저장' }))
  expect(await screen.findByText('포인트가 부족해요')).toBeInTheDocument()
})

test('closed or settled tickets offer no stake change', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({
    '/api/bets/me': { bets: [bw({ id: 1, status: 'pending', match: summary({ status: 'closed' }) })] },
  })))
  renderWithProviders(<App />, { route: '/bets' })
  const ticket = await screen.findByRole('article')
  expect(within(ticket).queryByRole('button', { name: '금액 수정' })).not.toBeInTheDocument()
})
