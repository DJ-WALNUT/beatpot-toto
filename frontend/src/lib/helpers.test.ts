import { expect, test } from 'vitest'

import {
  errorMessage,
  impliedShares,
  marketLabel,
  outcomeLabel,
  payout,
  selectionLabel,
  teamColor,
} from './domain'
import { countdown, formatKst, formatOdds, formatPoints } from './format'
import type { MatchDetail } from './types'

const match = {
  id: 1, game_type: 'sdvx', phase: 'regular', number: 4,
  starts_at: '2026-12-16T11:00:00Z', closes_at: '2026-12-16T11:00:00Z', status: 'open',
  team_a: { slug: 'game_panic', name: 'GAME PANIC' }, team_b: { slug: 'round1', name: 'ROUND1' },
  team_points: { a: null, b: null }, result: null, official_url: null, n_battles: 3, battles: [],
} as MatchDetail

test('payout mirrors backend floor-after-round', () => {
  expect(payout(100, 1.15)).toBe(115)
  expect(payout(1000, 13.43)).toBe(13430)
  expect(payout(1000, 1.785)).toBe(1785)
})

test('implied shares sum to one and favour the shortest odds', () => {
  const shares = impliedShares({ a: 1.78, draw: 5.33, b: 4 }, ['a', 'draw', 'b'])
  expect(shares.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 10)
  expect(shares[0]).toBeGreaterThan(shares[2])
  expect(shares[2]).toBeGreaterThan(shares[1])
  expect(impliedShares({}, ['a', 'draw', 'b'])).toEqual([1 / 3, 1 / 3, 1 / 3])
})

test('formatting', () => {
  expect(formatPoints(10000)).toBe('10,000pt')
  expect(formatOdds(1.7)).toBe('×1.70')
  expect(formatKst('2026-12-16T11:00:00Z')).toBe('12.16(수) 20:00')
})

test('countdown', () => {
  const close = '2026-12-16T11:00:00Z'
  const now = new Date(Date.parse(close) - ((5 * 24 + 20) * 3600 + 14 * 60 + 9) * 1000)
  expect(countdown(close, now)).toBe('5일 20:14:09')
  expect(countdown(close, new Date(Date.parse(close) - 3723_000))).toBe('01:02:03')
  expect(countdown(close, new Date(Date.parse(close) + 1000))).toBe('마감')
})

test('team colours with fallback', () => {
  expect(teamColor('round1')).toBe('#db242a')
  expect(teamColor('nope')).toBe('#8a8f98')
})

test('labels', () => {
  expect(outcomeLabel('draw', match)).toBe('무승부')
  expect(outcomeLabel('a', match)).toBe('GAME PANIC')
  expect(marketLabel('team', match)).toBe('팀 승리')
  expect(marketLabel('battle:2', match)).toBe('2nd 단승')
  expect(marketLabel('exacta', match)).toBe('연승식')
  expect(selectionLabel('exacta', 'b/draw/a', match)).toBe('R1 · 무 · GP')
  expect(selectionLabel('battle:1', 'b', match)).toBe('ROUND1')
})

test('error messages', () => {
  expect(errorMessage('stake_out_of_range', { min_stake: 100, max_stake: 5000 })).toBe(
    '베팅은 100~5,000pt 사이로 걸 수 있어요',
  )
  expect(errorMessage('betting_closed')).toBe('베팅이 마감된 경기예요')
  expect(errorMessage('weird')).toBe('문제가 생겼어요 (weird)')
})

test('battle selections name the players, not the team', () => {
  const withBattles = {
    ...match,
    battles: [{ order: 1, label: '1st', kind: 'megamix', genre: '7', level: '', players_a: ['RAY'], players_b: ['XD*POTE.'],
      points_a: null, points_b: null, result: null, played: false }],
  } as MatchDetail
  expect(selectionLabel('battle:1', 'a', withBattles)).toBe('RAY')
  expect(selectionLabel('battle:1', 'draw', withBattles)).toBe('무승부')
})

test('japanese schedule dates read in korean', async () => {
  const { koreanDate } = await import('./format')
  expect(koreanDate('12月23日(水)')).toBe('12월 23일(수)')
  expect(koreanDate('1月11日(月)')).toBe('1월 11일(월)')
})

test('team text colours stay readable on the panel', async () => {
  const { teamTextColor, contrastRatio } = await import('./domain')
  for (const slug of ['silkhat', 'apina_vrames', 'gigo', 'game_panic', 'taitostation_tradz', 'round1', 'leisure_land', 'nope']) {
    expect(contrastRatio(teamTextColor(slug), '#15181d')).toBeGreaterThanOrEqual(4.5)
  }
  expect(teamTextColor('game_panic')).toBe('#f4ae34')
})

test('team short codes', async () => {
  const { teamShort } = await import('./domain')
  expect(teamShort({ slug: 'game_panic', name: 'GAME PANIC' })).toBe('GP')
  expect(teamShort({ slug: 'taitostation_tradz', name: 'TAITO STATION Tradz' })).toBe('Tradz')
  expect(teamShort({ slug: 'unknown', name: 'NEW TEAM' })).toBe('NEW TEAM')
})
