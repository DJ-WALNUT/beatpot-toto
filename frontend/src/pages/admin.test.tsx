import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import App from '../App'
import { CONFIG, detail, ME } from '../test/fixtures'
import { mockApi, renderWithProviders } from '../test/render'

const ADMIN = { ...ME, id: 99, username: 'admin', nickname: 'admin', is_admin: true }
const SETTINGS = {
  starting_points: 10000, refill_threshold: 2000, refill_target: 2000, blend_k: 3000, blend_cap: 0.5,
  min_odds: 1.05, max_odds: 200, min_stake: 100, max_stake: 5000, close_offset_minutes: 0,
  rank_weight_points: 1, rank_weight_roi: 1, rank_weight_hits: 1, official_interval_minutes: 30,
  private_interval_minutes: 10, season_base_url: 'https://p.eagate.573.jp/game/bpl/season6/',
  season_start_year: 2026, private_base_url: 'https://bpl-predict.vercel.app/',
}

function routes(over: Record<string, unknown> = {}) {
  return {
    '/api/me': { user: ADMIN },
    '/api/config': CONFIG,
    '/api/admin/users': { users: [{ ...ADMIN, is_active: true, in_ranking: false }] },
    '/api/admin/settings': { settings: SETTINGS },
    '/api/admin/matches': { matches: [{ ...detail({ status: 'closed' }).match, ext_fetched_at: null, bet_count: 3 }] },
    '/api/admin/scrape-status': { statuses: [] },
    ...over,
  }
}

test('non-admin sees the admin-only notice', async () => {
  localStorage.setItem('bt_token', 'tok')
  vi.stubGlobal('fetch', mockApi(routes({ '/api/me': { user: ME } })))
  renderWithProviders(<App />, { route: '/admin' })
  expect(await screen.findByText('관리자만 볼 수 있어요')).toBeInTheDocument()
})

test('create user posts and lists new user', async () => {
  localStorage.setItem('bt_token', 'tok')
  const created: unknown[] = []
  let users = [{ ...ADMIN, is_active: true, in_ranking: false }]
  vi.stubGlobal('fetch', mockApi(routes({
    '/api/admin/users': () => ({ body: { users } }),
    'POST /api/admin/users': (_u: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body))
      created.push(body)
      const user = { ...ME, id: 2, username: body.username, nickname: body.nickname, must_change_password: true, is_active: true, in_ranking: true }
      users = [...users, user]
      return { status: 201, body: { user } }
    },
  })))
  renderWithProviders(<App />, { route: '/admin' })
  const form = await screen.findByRole('form', { name: '계정 만들기' })
  await userEvent.type(within(form).getByLabelText('아이디'), 'bob')
  await userEvent.type(within(form).getByLabelText('닉네임'), '밥')
  await userEvent.type(within(form).getByLabelText('초기 비밀번호'), 'init1')
  await userEvent.click(within(form).getByRole('button', { name: '만들기' }))
  await waitFor(() => expect(created).toEqual([{ username: 'bob', nickname: '밥', password: 'init1' }]))
  expect(await screen.findByText('밥')).toBeInTheDocument()
})

test('settings save sends only changed keys and shows invalid_value', async () => {
  localStorage.setItem('bt_token', 'tok')
  const puts: unknown[] = []
  vi.stubGlobal('fetch', mockApi(routes({
    'PUT /api/admin/settings': (_u: string, init?: RequestInit) => {
      puts.push(JSON.parse(String(init?.body)))
      return { status: 400, body: { error: 'invalid_value' } }
    },
  })))
  renderWithProviders(<App />, { route: '/admin' })
  await userEvent.click(await screen.findByRole('tab', { name: '설정' }))
  const field = await screen.findByLabelText('우리 비중 상한')
  await userEvent.clear(field)
  await userEvent.type(field, '0.3')
  await userEvent.click(screen.getByRole('button', { name: '설정 저장' }))
  await waitFor(() => expect(puts).toEqual([{ blend_cap: '0.3' }]))
  expect(await screen.findByText('값을 확인해 주세요')).toBeInTheDocument()
})

test('void requires confirmation', async () => {
  localStorage.setItem('bt_token', 'tok')
  const voided: string[] = []
  vi.stubGlobal('fetch', mockApi(routes({
    'POST /api/admin/matches/4/void': (url: string) => { voided.push(url); return { body: { match: detail({ status: 'void' }).match } } },
  })))
  renderWithProviders(<App />, { route: '/admin' })
  await userEvent.click(await screen.findByRole('tab', { name: '경기' }))
  await userEvent.click(await screen.findByRole('button', { name: '무효 처리' }))
  expect(voided).toHaveLength(0)
  await userEvent.click(screen.getByRole('button', { name: '정말 무효 처리' }))
  await waitFor(() => expect(voided).toHaveLength(1))
})

test('result editor sends integer points', async () => {
  localStorage.setItem('bt_token', 'tok')
  const patches: unknown[] = []
  vi.stubGlobal('fetch', mockApi(routes({
    'PATCH /api/admin/matches/4': (_u: string, init?: RequestInit) => {
      patches.push(JSON.parse(String(init?.body)))
      return { body: { match: detail({ status: 'closed' }).match } }
    },
  })))
  renderWithProviders(<App />, { route: '/admin' })
  await userEvent.click(await screen.findByRole('tab', { name: '경기' }))
  await userEvent.click(await screen.findByRole('button', { name: '결과 입력' }))
  const editor = screen.getByRole('form', { name: '결과 입력' })
  await userEvent.type(within(editor).getByLabelText('GAME PANIC 팀 포인트'), '12')
  await userEvent.type(within(editor).getByLabelText('ROUND1 팀 포인트'), '9')
  await userEvent.type(within(editor).getByLabelText('1st GAME PANIC 포인트'), '0')
  await userEvent.type(within(editor).getByLabelText('1st ROUND1 포인트'), '4')
  await userEvent.click(within(editor).getByRole('button', { name: '결과 저장' }))
  await waitFor(() => expect(patches).toHaveLength(1))
  expect(patches[0]).toEqual({
    team_points_a: 12, team_points_b: 9,
    battles: [{ order: 1, points_a: 0, points_b: 4, played: true }],
  })
})

test('admin grants and revokes points for a user', async () => {
  localStorage.setItem('bt_token', 'tok')
  const bob = { ...ME, id: 2, username: 'bob', nickname: '밥', balance: 1000, is_active: true, in_ranking: true }
  const posts: unknown[] = []
  vi.stubGlobal('fetch', mockApi(routes({
    '/api/admin/users': { users: [{ ...ADMIN, is_active: true, in_ranking: false }, bob] },
    'POST /api/admin/users/2/points': (_u: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body))
      posts.push(body)
      if (body.amount < -1000) return { status: 400, body: { error: 'would_go_negative' } }
      return { body: { user: { ...bob, balance: 1000 + body.amount } } }
    },
  })))
  renderWithProviders(<App />, { route: '/admin' })
  const rows = await screen.findAllByRole('listitem')
  const bobRow = rows.find((r) => within(r).queryByText('밥'))!
  await userEvent.type(within(bobRow).getByLabelText('밥 포인트'), '500')
  await userEvent.type(within(bobRow).getByLabelText('밥 메모'), '이벤트 우승')
  await userEvent.click(within(bobRow).getByRole('button', { name: '지급' }))
  await waitFor(() => expect(posts).toEqual([{ amount: 500, memo: '이벤트 우승' }]))
  expect(await within(bobRow).findByText('500pt 지급했어요 · 잔고 1,500pt')).toBeInTheDocument()

  await userEvent.clear(within(bobRow).getByLabelText('밥 포인트'))
  await userEvent.type(within(bobRow).getByLabelText('밥 포인트'), '-2000')
  await userEvent.click(within(bobRow).getByRole('button', { name: '회수' }))
  expect(await within(bobRow).findByText('잔고보다 많이 회수할 수 없어요')).toBeInTheDocument()
})
