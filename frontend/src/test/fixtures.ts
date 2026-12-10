import type { MatchDetailResponse, MatchSummary, User } from '../lib/types'

export const ME: User = {
  id: 1, username: 'alice', nickname: '앨리스', is_admin: false,
  must_change_password: false, balance: 10000, refill_total: 0,
}

const FUTURE = new Date(Date.now() + 5 * 86400_000).toISOString()

export function summary(over: Partial<MatchSummary> = {}): MatchSummary {
  return {
    id: 4, game_type: 'sdvx', phase: 'regular', number: 4,
    starts_at: FUTURE, closes_at: FUTURE, status: 'open',
    team_a: { slug: 'game_panic', name: 'GAME PANIC' }, team_b: { slug: 'round1', name: 'ROUND1' },
    team_points: { a: null, b: null }, result: null, official_url: null, ...over,
  }
}

const exacta: Record<string, number> = {}
for (const a of ['a', 'draw', 'b']) for (const b of ['a', 'draw', 'b']) for (const c of ['a', 'draw', 'b']) exacta[`${a}/${b}/${c}`] = 27
exacta['b/draw/a'] = 5.4

export function detail(over: Partial<MatchSummary> = {}, oddsOver: Partial<MatchDetailResponse['odds']> = {}): MatchDetailResponse {
  return {
    match: {
      ...summary(over),
      n_battles: 3,
      battles: [
        { order: 1, label: '1st', kind: 'megamix', genre: '7', level: '', players_a: ['RAY'], players_b: ['XD*POTE.'], points_a: null, points_b: null, result: null, played: false },
        { order: 2, label: '2nd', kind: 'tag', genre: 'TREND', level: '', players_a: ['#. ZEBI', 'INF.'], players_b: ['BOLL', 'REIK'], points_a: null, points_b: null, result: null, played: false },
        { order: 3, label: '3rd', kind: 'single', genre: 'PEAK', level: '', players_a: ['F. MERU'], players_b: ['DPE'], points_a: null, points_b: null, result: null, played: false },
      ],
    },
    odds: {
      team: { a: 1.78, draw: 5.33, b: 4.0 },
      'battle:1': { a: 4.0, draw: 4.0, b: 2.0 },
      'battle:2': { a: 6.0, draw: 3.0, b: 2.0 },
      'battle:3': { a: 2.0, draw: 4.0, b: 4.0 },
      exacta,
      ...oddsOver,
    } as MatchDetailResponse['odds'],
    odds_final: false,
    ext_fetched_at: null,
    my_bets: [],
  }
}

export const CONFIG = { min_stake: 100, max_stake: 5000, stake_step: 100, close_offset_minutes: 0 }
