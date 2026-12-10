import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import App from '../App'
import { mockApi, renderWithProviders } from '../test/render'

const user = (over = {}) => ({
  id: 1, username: 'alice', nickname: '앨리스', is_admin: false,
  must_change_password: false, balance: 10000, refill_total: 0, ...over,
})

test('login stores token and leaves the login page', async () => {
  vi.stubGlobal('fetch', mockApi({
    'POST /api/auth/login': { token: 'tok1', user: user() },
    '/api/me': { user: user() },
    '/api/config': { min_stake: 100, max_stake: 5000 },
    '/api/matches': { matches: [] },
  }))
  renderWithProviders(<App />, { route: '/login' })
  await userEvent.type(screen.getByLabelText('아이디'), 'alice')
  await userEvent.type(screen.getByLabelText('비밀번호'), 'pw1234')
  await userEvent.click(screen.getByRole('button', { name: '로그인' }))
  expect(await screen.findByText('10,000')).toBeInTheDocument()
  expect(localStorage.getItem('bt_token')).toBe('tok1')
})

test('wrong password shows a Korean error', async () => {
  vi.stubGlobal('fetch', mockApi({
    'POST /api/auth/login': { status: 401, body: { error: 'invalid_credentials' } },
  }))
  renderWithProviders(<App />, { route: '/login' })
  await userEvent.type(screen.getByLabelText('아이디'), 'alice')
  await userEvent.type(screen.getByLabelText('비밀번호'), 'nope')
  await userEvent.click(screen.getByRole('button', { name: '로그인' }))
  expect(await screen.findByText('아이디 또는 비밀번호가 맞지 않아요')).toBeInTheDocument()
})

test('must_change_password user is redirected to /change-password', async () => {
  localStorage.setItem('bt_token', 'tok1')
  vi.stubGlobal('fetch', mockApi({ '/api/me': { user: user({ must_change_password: true }) } }))
  renderWithProviders(<App />, { route: '/' })
  expect(await screen.findByRole('heading', { name: '비밀번호 바꾸기' })).toBeInTheDocument()
})

test('change password stores the new token', async () => {
  localStorage.setItem('bt_token', 'tok1')
  vi.stubGlobal('fetch', mockApi({
    // the server answers per token: the new token belongs to a user who already changed it
    '/api/me': (_url, init) => ({
      body: { user: user({ must_change_password: !String((init?.headers as Record<string, string>)?.Authorization).includes('tok2') }) },
    }),
    'POST /api/auth/change-password': { token: 'tok2', user: user() },
    '/api/config': { min_stake: 100, max_stake: 5000 },
    '/api/matches': { matches: [] },
  }))
  renderWithProviders(<App />, { route: '/change-password' })
  await userEvent.type(await screen.findByLabelText('지금 비밀번호'), 'init1')
  await userEvent.type(screen.getByLabelText('새 비밀번호'), 'newpw')
  await userEvent.type(screen.getByLabelText('새 비밀번호 확인'), 'newpw')
  await userEvent.click(screen.getByRole('button', { name: '바꾸기' }))
  await screen.findByText('10,000')
  expect(localStorage.getItem('bt_token')).toBe('tok2')
})

test('mismatched confirmation is caught before sending', async () => {
  localStorage.setItem('bt_token', 'tok1')
  const fetchMock = vi.fn(mockApi({ '/api/me': { user: user({ must_change_password: true }) } }))
  vi.stubGlobal('fetch', fetchMock)
  renderWithProviders(<App />, { route: '/change-password' })
  await userEvent.type(await screen.findByLabelText('지금 비밀번호'), 'init1')
  await userEvent.type(screen.getByLabelText('새 비밀번호'), 'newpw')
  await userEvent.type(screen.getByLabelText('새 비밀번호 확인'), 'other')
  await userEvent.click(screen.getByRole('button', { name: '바꾸기' }))
  expect(await screen.findByText('새 비밀번호가 서로 달라요')).toBeInTheDocument()
  expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'POST')).toBe(false)
})
