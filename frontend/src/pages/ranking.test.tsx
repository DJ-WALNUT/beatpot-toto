import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import App from '../App'
import type { RankingRow } from '../lib/types'
import { CONFIG, ME } from '../test/fixtures'
import { mockApi, renderWithProviders } from '../test/render'

const row = (over: Partial<RankingRow>): RankingRow => ({
  rank: 1, user_id: 9, nickname: '민트', adjusted: 14820, roi: 1.42, hits: 6, score: 4,
  rank_points: 1, rank_roi: 2, rank_hits: 1, ...over,
})

const ROWS = [row({}), row({ rank: 2, user_id: 1, nickname: '앨리스', adjusted: 10000, roi: 0.9, hits: 2, score: 7 })]

function routes(over: Record<string, unknown> = {}) {
  return {
    '/api/me': { user: ME },
    '/api/config': CONFIG,
    '/api/ranking': { rows: ROWS },
    '/api/ranking/snapshots': { snapshots: [{ id: 3, name: '정규 시즌 중간 순위', created_at: '2027-02-01T12:00:00Z' }] },
    '/api/ranking/snapshots/3': { snapshot: { id: 3, name: '정규 시즌 중간 순위', created_at: '2027-02-01T12:00:00Z',
      data: { weights: { points: 1, roi: 1, hits: 1 }, rows: [row({ nickname: '사과', user_id: 5 })] } } },
    ...over,
  }
}

test('highlights my row', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes()))
  renderWithProviders(<App />, { route: '/ranking' })
  const mine = (await screen.findByText('앨리스')).closest('tr')!
  expect(mine).toHaveAttribute('aria-current', 'true')
  expect(within(mine).getByText('90%')).toBeInTheDocument()
})

test('switching to a snapshot shows its rows and created date', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes()))
  renderWithProviders(<App />, { route: '/ranking' })
  await screen.findByText('민트')
  await userEvent.selectOptions(screen.getByLabelText('보기'), '3')
  expect(await screen.findByText('사과')).toBeInTheDocument()
  expect(screen.getByText(/2\.01\(월\)/)).toBeInTheDocument()
})
