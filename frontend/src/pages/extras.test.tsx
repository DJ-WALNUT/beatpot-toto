import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import App from '../App'
import { CONFIG, detail, ME, summary } from '../test/fixtures'
import { mockApi, renderWithProviders } from '../test/render'

const team = (name: string, color = '#952323') => ({ id: name, name, color })

const PREDICTIONS = {
  fetched_at: '2026-12-10T12:00:00Z',
  first: {
    stages: [
      { stage: 1, weight: 1.5, match_number: 1, state: 'past', closes_at: '2026-11-25T11:00:00+00:00' },
      { stage: 2, weight: 1.3, match_number: 5, state: 'open', closes_at: '2026-12-23T11:00:00+00:00' },
    ],
    current: {
      stage: 2, weight: 1.3, closes_at: '2026-12-23T11:00:00+00:00', max_choices: 1, max_stake: 300,
      options: [
        { key: 't', teams: [team('TAITO STATION Tradz')], odds: 2.85, pool: 1200, share: 0.35 },
        { key: 'r', teams: [team('ROUND1', '#db242a')], odds: 4.06, pool: 840, share: 0.25 },
      ],
    },
  },
  top4: {
    stages: [],
    current: {
      stage: 2, weight: 1.6, closes_at: '2026-12-23T11:00:00+00:00', max_choices: 3, max_stake: 300,
      options: [
        { key: 'g/s/t/r', teams: [team('GiGO'), team('SILK HAT'), team('TAITO STATION Tradz'), team('ROUND1')], odds: 4.76, pool: 50, share: 0.4 },
      ],
    },
  },
}

const STATS = {
  team: { odds: 1.72, result: 'a', total_votes: 38, correct: 25 },
  battles: [
    { order: 1, result: 'b', odds: 3.6, total_votes: 22, correct: 4 },
    { order: 2, result: 'a', odds: 1.52, total_votes: 26, correct: 13 },
  ],
  exacta: {
    winning_odds: 13.43, total_votes: 46, correct: 2,
    combos: [
      { picks: ['draw', 'a', 'b'], odds: 4.9, votes: 7, is_winner: false },
      { picks: ['b', 'a', 'a'], odds: 13.43, votes: 2, is_winner: true },
    ],
  },
}

function routes(over: Record<string, unknown> = {}) {
  return {
    '/api/me': { user: ME },
    '/api/config': CONFIG,
    '/api/matches': { matches: [
      summary(),
      summary({ id: 3, number: 3, status: 'settled', starts_at: '2026-12-09T11:00:00Z', team_points: { a: 12, b: 9 }, result: 'a' }),
      summary({ id: 2, number: 2, status: 'settled', starts_at: '2026-12-02T11:00:00Z', team_points: { a: 8, b: 7 }, result: 'a' }),
      summary({ id: 1, number: 1, status: 'settled', starts_at: '2026-11-25T11:00:00Z', team_points: { a: 2, b: 12 }, result: 'b' }),
    ] },
    '/api/matches/4': { ...detail(), external: { exacta_ranking: [{ picks: ['b', 'draw', 'a'], odds: 5.4 }, { picks: ['b', 'b', 'a'], odds: 7.36 }], stats: null } },
    '/api/standings': { rows: [], fetched_at: null },
    '/api/predictions': PREDICTIONS,
    ...over,
  }
}

test('exacta popularity panel lists the ranking with its source', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes()))
  renderWithProviders(<App />, { route: '/' })
  const panel = await screen.findByRole('region', { name: '연승식 인기' })
  expect(within(panel).getByText('BPL Predict 기준')).toBeInTheDocument()
  expect(within(panel).getAllByRole('listitem')).toHaveLength(2)
  expect(within(panel).getByText('×5.40')).toBeInTheDocument()
})

test('predictions panel shows regular 1st odds and switches to top-4', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes()))
  renderWithProviders(<App />, { route: '/' })
  const panel = await screen.findByRole('region', { name: '순위 예상' })
  expect(await within(panel).findByText('TAITO STATION Tradz')).toBeInTheDocument()
  expect(within(panel).getByText('×2.85')).toBeInTheDocument()
  expect(within(panel).getByText(/Phase 2 · 배율 ×1\.3/)).toBeInTheDocument()
  await userEvent.click(within(panel).getByRole('tab', { name: '통과 4팀' }))
  expect(within(panel).getByText('×4.76')).toBeInTheDocument()
  expect(within(panel).getByText('GiGO')).toBeInTheDocument()
})

test('predictions panel hides when bpl-predict has nothing', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({ '/api/predictions': { first: null, top4: null, fetched_at: null } })))
  renderWithProviders(<App />, { route: '/' })
  await screen.findByRole('region', { name: '연승식 인기' })
  expect(screen.queryByRole('region', { name: '순위 예상' })).not.toBeInTheDocument()
})

test('recent results show the last two finished matches, newest first', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes()))
  renderWithProviders(<App />, { route: '/' })
  const panel = await screen.findByRole('region', { name: '최근 경기 결과' })
  const links = within(panel).getAllByRole('link', { name: /제\d경기/ })
  expect(links.map((l) => l.textContent)).toEqual([expect.stringContaining('제3경기'), expect.stringContaining('제2경기')])
})

test('finished match shows bpl-predict crowd stats', async () => {
  localStorage.setItem('bt_token', 'tok')
  const d = detail({ id: 3, number: 3, status: 'settled', team_points: { a: 12, b: 9 }, result: 'a' })
  vi.stubGlobal('fetch', mockApi(routes({ '/api/matches/3': { ...d, odds_final: true, external: { exacta_ranking: null, stats: STATS } } })))
  renderWithProviders(<App />, { route: '/matches/3' })
  const panel = await screen.findByRole('region', { name: 'BPL Predict 결과' })
  expect(within(panel).getByText('22명 중 4명 적중')).toBeInTheDocument()
  expect(within(panel).getByText('38명 중 25명 적중')).toBeInTheDocument()
  expect(within(panel).getByText(/적중 배당 ×13\.43/)).toBeInTheDocument()
})

test('no crowd stats, no panel', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({ '/api/matches/4': { ...detail(), external: { exacta_ranking: null, stats: null } } })))
  renderWithProviders(<App />, { route: '/matches/4' })
  await screen.findByRole('region', { name: '이 경기에 건 티켓' })
  expect(screen.queryByRole('region', { name: 'BPL Predict 결과' })).not.toBeInTheDocument()
})

test('guide page explains the rules with live stake limits', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({ '/api/config': { min_stake: 200, max_stake: 3000, stake_step: 100 } })))
  renderWithProviders(<App />, { route: '/guide' })
  for (const h of ['베팅 종류', '승패 판정', '배당', '지급', '베팅 금액', '포인트 보충', '랭킹', '순위 예상']) {
    expect(await screen.findByRole('heading', { name: h })).toBeInTheDocument()
  }
  expect(await screen.findByText(/200pt부터 3,000pt까지, 100pt 단위/)).toBeInTheDocument()
})

test('guide states the real refund and close rules', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({ '/api/config': { min_stake: 100, max_stake: 5000, stake_step: 100, close_offset_minutes: 10 } })))
  renderWithProviders(<App />, { route: '/guide' })
  expect(await screen.findByText(/경기 시작 10분 전에 닫혀요/)).toBeInTheDocument()
  expect(screen.getByText(/매치가 늘어나면 처음 정해진 매치까지만으로 판정해요/)).toBeInTheDocument()
  expect(screen.getByText(/동점이면 조정 포인트가 많은 쪽이 위예요/)).toBeInTheDocument()
})

test('predictions tabs control a labelled tabpanel', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes()))
  renderWithProviders(<App />, { route: '/' })
  const panel = await screen.findByRole('region', { name: '순위 예상' })
  const tab = await within(panel).findByRole('tab', { name: '정규 1위' })
  const tabpanel = within(panel).getByRole('tabpanel')
  expect(tab).toHaveAttribute('aria-controls', tabpanel.id)
})
