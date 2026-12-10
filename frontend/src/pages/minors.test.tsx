/** Deferred minors from the final review, plus the 500pt default / 100pt step rule. */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import App from '../App'
import { api, resetUnauthorized, setOnUnauthorized, setToken } from '../lib/api'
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

async function openSlip() {
  await userEvent.click(await screen.findByRole('button', { name: /GAME PANIC 승리/ }))
  return screen.getByRole('region', { name: '베팅 슬립' })
}

test('the slip opens on a 500pt stake', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes()))
  renderWithProviders(<App />, { route: '/' })
  const slip = await openSlip()
  await waitFor(() => expect(within(slip).getByLabelText('베팅 금액')).toHaveValue('500'))
})

test('a low balance opens on what you can afford, on the step', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({ '/api/me': { user: { ...ME, balance: 370 } } })))
  renderWithProviders(<App />, { route: '/' })
  const slip = await openSlip()
  await waitFor(() => expect(within(slip).getByLabelText('베팅 금액')).toHaveValue('300'))
  expect(within(slip).getByRole('button', { name: '티켓 뽑기' })).toBeEnabled()
})

test('stakes off the 100pt step are blocked with a message', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes()))
  renderWithProviders(<App />, { route: '/' })
  const slip = await openSlip()
  const input = within(slip).getByLabelText('베팅 금액')
  await userEvent.clear(input)
  await userEvent.type(input, '250')
  expect(within(slip).getByText('베팅은 100pt 단위로 걸 수 있어요')).toBeInTheDocument()
  expect(within(slip).getByRole('button', { name: '티켓 뽑기' })).toBeDisabled()
})

test('the lost-session handler stays fired until a new session is armed', async () => {
  const first = vi.fn()
  setOnUnauthorized(first)
  resetUnauthorized()
  setToken('a')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"unauthorized"}', { status: 401 })))
  await api.me().catch(() => {})
  expect(first).toHaveBeenCalledTimes(1)
  // re-registering (e.g. after a navigation) must not re-arm it
  const second = vi.fn()
  setOnUnauthorized(second)
  setToken('a')
  await api.me().catch(() => {})
  expect(second).not.toHaveBeenCalled()
  resetUnauthorized() // a fresh login arms it again
  setToken('b')
  await api.me().catch(() => {})
  expect(second).toHaveBeenCalledTimes(1)
})

const ADMIN = { ...ME, id: 99, username: 'admin', nickname: 'admin', is_admin: true }

test('admin can clear a mistyped score and un-play a battle', async () => {
  localStorage.setItem('bt_token', 'tok')
  const d = detail({ status: 'closed', team_points: { a: 12, b: 9 }, result: 'a' })
  d.match.battles[0] = { ...d.match.battles[0], points_a: 0, points_b: 4, played: true, result: 'b' }
  const patches: unknown[] = []
  vi.stubGlobal('fetch', mockApi({
    '/api/me': { user: ADMIN },
    '/api/config': CONFIG,
    '/api/admin/users': { users: [] },
    '/api/admin/matches': { matches: [{ ...d.match, ext_fetched_at: null, bet_count: 0 }] },
    'PATCH /api/admin/matches/4': (_u: string, init?: RequestInit) => {
      patches.push(JSON.parse(String(init?.body)))
      return { body: { match: d.match } }
    },
  }))
  renderWithProviders(<App />, { route: '/admin' })
  await userEvent.click(await screen.findByRole('tab', { name: '경기' }))
  await userEvent.click(await screen.findByRole('button', { name: '결과 입력' }))
  const editor = screen.getByRole('form', { name: '결과 입력' })
  await userEvent.clear(within(editor).getByLabelText('GAME PANIC 팀 포인트'))
  await userEvent.clear(within(editor).getByLabelText('1st GAME PANIC 포인트'))
  await userEvent.clear(within(editor).getByLabelText('1st ROUND1 포인트'))
  await userEvent.click(within(editor).getByRole('button', { name: '결과 저장' }))
  await waitFor(() => expect(patches).toHaveLength(1))
  expect(patches[0]).toEqual({
    team_points_a: null,
    team_points_b: 9,
    battles: [{ order: 1, points_a: null, points_b: null, played: false }],
  })
})

test('admin user actions report failures, and you cannot deactivate yourself', async () => {
  localStorage.setItem('bt_token', 'tok')
  const bob = { ...ME, id: 2, username: 'bob', nickname: '밥', is_active: true, in_ranking: true }
  vi.stubGlobal('fetch', mockApi({
    '/api/me': { user: ADMIN },
    '/api/config': CONFIG,
    '/api/admin/users': { users: [{ ...ADMIN, is_active: true, in_ranking: false }, bob] },
    'PATCH /api/admin/users/2': { status: 500, body: { error: 'boom' } },
  }))
  renderWithProviders(<App />, { route: '/admin' })
  const rows = await screen.findAllByRole('listitem')
  const mine = rows.find((r) => within(r).queryByText('@admin', { exact: false }))!
  expect(within(mine).getByRole('button', { name: '비활성화' })).toBeDisabled()
  const bobRow = rows.find((r) => within(r).queryByText('밥'))!
  await userEvent.click(within(bobRow).getByRole('button', { name: '비활성화' }))
  expect(await within(bobRow).findByText('바꾸지 못했어요 (boom)')).toBeInTheDocument()
})

test('minus buttons step down but never below the minimum stake', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes()))
  renderWithProviders(<App />, { route: '/' })
  const slip = await openSlip()
  const input = within(slip).getByLabelText('베팅 금액')
  await waitFor(() => expect(input).toHaveValue('500'))
  await userEvent.click(within(slip).getByRole('button', { name: '-100' }))
  expect(input).toHaveValue('400')
  await userEvent.click(within(slip).getByRole('button', { name: '-1,000' }))
  expect(input).toHaveValue('100')
})

test('1/2 halves the current stake on the step, never below the minimum', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes()))
  renderWithProviders(<App />, { route: '/' })
  const slip = await openSlip()
  const input = within(slip).getByLabelText('베팅 금액')
  const half = within(slip).getByRole('button', { name: '1/2' })
  await userEvent.clear(input)
  await userEvent.type(input, '3000')
  await userEvent.click(half)
  expect(input).toHaveValue('1500')
  await userEvent.clear(input)
  await userEvent.type(input, '500')
  await userEvent.click(half)
  expect(input).toHaveValue('200')
  await userEvent.click(half)
  expect(input).toHaveValue('100')
  await userEvent.click(half)
  expect(input).toHaveValue('100')
})
