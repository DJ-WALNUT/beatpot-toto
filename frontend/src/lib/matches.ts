import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import type { Trend } from '../components/FlapNumber'
import { api } from './api'
import type { GameType, MatchStatus, MatchSummary, OddsTable } from './types'

/** The match a game's home should feature: open first, then the next scheduled, then the latest result. */
export function pickNextMatch(matches: MatchSummary[], now: Date = new Date()): MatchSummary | null {
  const open = matches
    .filter((m) => m.status === 'open')
    .sort((a, b) => Date.parse(a.closes_at) - Date.parse(b.closes_at))
  if (open.length) return open[0]
  const upcoming = matches
    .filter((m) => m.status === 'scheduled' && Date.parse(m.starts_at) >= now.getTime() - 6 * 3600_000)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
  if (upcoming.length) return upcoming[0]
  const past = [...matches].sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))
  return past[0] ?? null
}

/** Live odds: poll an open match every 15s; anything else is static. */
export function matchRefetchInterval(status: MatchStatus | undefined): number | false {
  return status === 'open' ? 15_000 : false
}

export function useMatches(game?: GameType) {
  return useQuery({ queryKey: ['matches', game ?? 'all'], queryFn: () => api.matches(game).then((r) => r.matches) })
}

export function useMatch(id: number | undefined) {
  return useQuery({
    queryKey: ['match', id],
    queryFn: () => api.match(id as number),
    enabled: typeof id === 'number',
    refetchInterval: (q) => matchRefetchInterval(q.state.data?.match.status),
    refetchIntervalInBackground: false,
  })
}

export function useConfig() {
  return useQuery({ queryKey: ['config'], queryFn: api.config, staleTime: 5 * 60_000 })
}

export function useStandings(game: GameType) {
  return useQuery({ queryKey: ['standings', game], queryFn: () => api.standings(game).then((r) => r.rows), staleTime: 5 * 60_000 })
}

export type TrendMap = Record<string, Record<string, Trend>>

/** Compare each refresh with the previous one: which odds went up or down. */
export function useOddsTrend(odds: OddsTable | undefined): TrendMap {
  const previous = useRef<OddsTable | undefined>(undefined)
  const [trends, setTrends] = useState<TrendMap>({})

  useEffect(() => {
    if (!odds) return
    const before = previous.current
    if (before) {
      const next: TrendMap = {}
      for (const [market, selections] of Object.entries(odds)) {
        next[market] = {}
        for (const [sel, value] of Object.entries(selections)) {
          const old = before[market]?.[sel]
          next[market][sel] = old === undefined || old === value ? null : value > old ? 'up' : 'down'
        }
      }
      setTrends(next)
    }
    previous.current = odds
  }, [odds])

  return trends
}

/** A clock that ticks every second, for countdowns. */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}
