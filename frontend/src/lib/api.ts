import type {
  AdminMatch,
  AdminUser,
  BattlePatch,
  Bet,
  BetWithMatch,
  MatchDetail,
  MatchDetailResponse,
  MatchSummary,
  Predictions,
  PublicConfig,
  RankingRow,
  ScheduleRow,
  ScrapeStatus,
  Settings,
  Snapshot,
  SnapshotMeta,
  StandingRow,
  User,
} from './types'

const TOKEN_KEY = 'bt_token'
const BASE = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5100').replace(/\/$/, '')

export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

let onUnauthorized: () => void = () => {}
let unauthorizedFired = false

/** Register the lost-session handler. Re-registering does not re-arm it. */
export function setOnUnauthorized(fn: () => void) {
  onUnauthorized = fn
}

/** Arm the handler for a new session: it fires once on that session's first 401. */
export function resetUnauthorized() {
  unauthorizedFired = false
}

async function request<T>(path: string, { method = 'GET', body }: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new ApiError(0, 'network_error')
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401 && token && getToken() === token) {
      setToken(null)
      if (!unauthorizedFired) {
        unauthorizedFired = true
        onUnauthorized()
      }
    }
    throw new ApiError(res.status, (data as { error?: string }).error ?? 'network_error')
  }
  return data as T
}

const enc = encodeURIComponent

export const api = {
  request,
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', { method: 'POST', body: { username, password } }),
  changePassword: (current_password: string, new_password: string) =>
    request<{ token: string; user: User }>('/api/auth/change-password', {
      method: 'POST',
      body: { current_password, new_password },
    }),
  me: () => request<{ user: User }>('/api/me'),
  config: () => request<PublicConfig>('/api/config'),
  matches: (game?: string) =>
    request<{ matches: MatchSummary[] }>(`/api/matches${game ? `?game=${enc(game)}` : ''}`),
  match: (id: number) => request<MatchDetailResponse>(`/api/matches/${id}`),
  placeBet: (bet: { match_id: number; market: string; selection: string; stake: number }) =>
    request<{ bet: Bet; balance: number }>('/api/bets', { method: 'POST', body: bet }),
  changeStake: (id: number, stake: number) =>
    request<{ bet: Bet; balance: number }>(`/api/bets/${id}`, { method: 'PATCH', body: { stake } }),
  cancelBet: (id: number) => request<{ bet: Bet; balance: number }>(`/api/bets/${id}`, { method: 'DELETE' }),
  myBets: () => request<{ bets: BetWithMatch[] }>('/api/bets/me'),
  schedule: () => request<{ rows: ScheduleRow[]; fetched_at: string | null }>('/api/schedule'),
  standings: (game: string) =>
    request<{ rows: StandingRow[]; fetched_at: string | null }>(`/api/standings?game=${enc(game)}`),
  ranking: () => request<{ rows: RankingRow[] }>('/api/ranking'),
  predictions: (game: string) => request<Predictions>(`/api/predictions?game=${enc(game)}`),
  snapshots: () => request<{ snapshots: SnapshotMeta[] }>('/api/ranking/snapshots'),
  snapshot: (id: number) => request<{ snapshot: Snapshot }>(`/api/ranking/snapshots/${id}`),

  adminUsers: () => request<{ users: AdminUser[] }>('/api/admin/users'),
  adminCreateUser: (u: { username: string; nickname: string; password: string }) =>
    request<{ user: AdminUser }>('/api/admin/users', { method: 'POST', body: u }),
  adminPatchUser: (
    id: number,
    patch: Partial<{ nickname: string; is_active: boolean; in_ranking: boolean; reset_password: string }>,
  ) => request<{ user: AdminUser }>(`/api/admin/users/${id}`, { method: 'PATCH', body: patch }),
  adminAdjustPoints: (id: number, amount: number, memo?: string) =>
    request<{ user: AdminUser }>(`/api/admin/users/${id}/points`, { method: 'POST', body: { amount, ...(memo ? { memo } : {}) } }),
  adminSettings: () => request<{ settings: Settings }>('/api/admin/settings'),
  adminPutSettings: (changes: Settings) =>
    request<{ settings: Settings }>('/api/admin/settings', { method: 'PUT', body: changes }),
  adminMatches: (game?: string) =>
    request<{ matches: AdminMatch[] }>(`/api/admin/matches${game ? `?game=${enc(game)}` : ''}`),
  adminPatchMatch: (
    id: number,
    patch: Partial<{
      status: 'open' | 'closed'
      team_points_a: number | null
      team_points_b: number | null
      result: 'a' | 'draw' | 'b'
      battles: BattlePatch[]
    }>,
  ) => request<{ match: MatchDetail }>(`/api/admin/matches/${id}`, { method: 'PATCH', body: patch }),
  adminSettle: (id: number) => request<{ settled: number }>(`/api/admin/matches/${id}/settle`, { method: 'POST' }),
  adminResettle: (id: number) => request<{ settled: number }>(`/api/admin/matches/${id}/resettle`, { method: 'POST' }),
  adminVoid: (id: number) => request<{ match: MatchDetail }>(`/api/admin/matches/${id}/void`, { method: 'POST' }),
  adminScrapeStatus: () => request<{ statuses: ScrapeStatus[] }>('/api/admin/scrape-status'),
  adminScrape: (source: 'official' | 'private') =>
    request<{ result: Record<string, unknown> }>(`/api/admin/scrape/${source}`, { method: 'POST' }),
  adminCreateSnapshot: (name: string) =>
    request<{ snapshot: SnapshotMeta }>('/api/admin/ranking/snapshots', { method: 'POST', body: { name } }),
}
