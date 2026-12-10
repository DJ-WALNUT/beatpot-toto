import { useEffect, useState } from 'react'

import { useAuth } from '../auth/AuthContext'
import { impliedShares, marketLabel, OUTCOMES, selectionLabel, teamColor, teamTextColor } from '../lib/domain'
import { countdown, formatKst } from '../lib/format'
import { useConfig, useNow, useOddsTrend, useStandings } from '../lib/matches'
import type { MatchDetailResponse, Outcome, StandingRow } from '../lib/types'
import BattleRow from './BattleRow'
import BetSlip, { type SlipSelection } from './BetSlip'
import ExactaPicker from './ExactaPicker'
import styles from './MatchPanel.module.css'
import Panel from './Panel'
import PoolBar from './PoolBar'
import StatusTag from './StatusTag'
import TicketStub from './TicketStub'

const PHASES: Record<string, string> = { regular: '레귤러 스테이지', semifinal: '세미파이널', final: '파이널' }

function record(rows: StandingRow[] | undefined, slug: string): string | null {
  const r = rows?.find((x) => x.team_slug === slug)
  return r ? `${r.wins}승 ${r.losses}패${r.draws ? ` ${r.draws}무` : ''}` : null
}

export default function MatchPanel({ data }: { data: MatchDetailResponse }) {
  const { match, odds, odds_final: oddsFinal } = data
  const { user } = useAuth()
  const config = useConfig()
  const standings = useStandings(match.game_type)
  const trends = useOddsTrend(odds)
  const now = useNow()
  const [pick, setPick] = useState<{ market: string; selection: string } | null>(null)
  const [punchedFrom, setPunchedFrom] = useState<HTMLElement | null>(null)
  const [exacta, setExacta] = useState<(Outcome | null)[]>([])
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null)

  const open = match.status === 'open' && Date.parse(match.closes_at) > now.getTime()
  const closed = !open
  /** a match that never opened (lineup pending, or finished before this group tracked it) has no market */
  const bettable = match.status !== 'scheduled'

  useEffect(() => {
    setPick(null)
    setExacta([])
  }, [match.id])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2600)
    return () => clearTimeout(t)
  }, [toast])

  const choose = (market: string, selection: string, from?: HTMLElement) => {
    setToast(null)
    setPunchedFrom(from ?? null)
    if (market !== 'exacta') setExacta([])
    setPick((p) => (p && p.market === market && p.selection === selection ? null : { market, selection }))
  }

  const onExacta = (picks: (Outcome | null)[]) => {
    setExacta(picks)
    const complete = picks.length === match.battles.length && picks.every(Boolean)
    setPick(complete ? { market: 'exacta', selection: picks.join('/') } : (p) => (p?.market === 'exacta' ? null : p))
  }

  const teamOdds = odds.team ?? {}
  const teamShares = impliedShares(teamOdds, OUTCOMES)
  const colorA = teamColor(match.team_a.slug)
  const colorB = teamColor(match.team_b.slug)
  const recA = record(standings.data, match.team_a.slug)
  const recB = record(standings.data, match.team_b.slug)

  const slip: SlipSelection | null = pick && {
    ...pick,
    marketLabel: marketLabel(pick.market),
    selectionLabel: selectionLabel(pick.market, pick.selection, match),
  }

  const timeline = open
    ? `마감까지 ${countdown(match.closes_at, now)}`
    : match.status === 'scheduled'
      ? `${formatKst(match.starts_at)} 시작`
      : formatKst(match.starts_at)

  return (
    <div className={`${styles.wrap} ${slip ? styles.withSlip : ''}`}>
      <Panel
        className={styles.panel}
        title={
          <span className={styles.title}>
            제{match.number}경기 <small>{PHASES[match.phase] ?? match.phase}</small>
          </span>
        }
        aside={<StatusTag status={match.status} result={match.result} />}
      >
        <p className={`${styles.timeline} ${open ? styles.live : ''}`}>
          <span className="num">{timeline}</span>
          {match.official_url && (
            <a href={match.official_url} target="_blank" rel="noreferrer">공식 경기 정보</a>
          )}
        </p>

        <div className={styles.teams}>
          <div className={styles.team} style={{ color: teamTextColor(match.team_a.slug) }}>
            <strong>{match.team_a.name}</strong>
            {recA && <small>{recA}</small>}
          </div>
          <div className={styles.vs}>
            {match.team_points.a !== null ? (
              <span className={styles.final} role="img" aria-label={`최종 점수 ${match.team_points.a} 대 ${match.team_points.b}`}>
                {match.team_points.a}
                <i>−</i>
                {match.team_points.b}
              </span>
            ) : (
              'VS'
            )}
          </div>
          <div className={`${styles.team} ${styles.right}`} style={{ color: teamTextColor(match.team_b.slug) }}>
            <strong>{match.team_b.name}</strong>
            {recB && <small>{recB}</small>}
          </div>
        </div>

        {bettable && <PoolBar odds={teamOdds} teamA={match.team_a} teamB={match.team_b} />}

        {!bettable && (
          <p className={styles.notice}>
            {match.result ? '이 경기는 베팅이 열리지 않았어요' : '공식 사이트에 대진이 올라오면 베팅이 열려요'}
          </p>
        )}

        {bettable && (<>
        <div className={styles.sectionHead}>
          <h3>팀 승리</h3>
          <span>{oddsFinal ? '확정 배당' : '예상 배당'}</span>
        </div>
        <div className={styles.stubs}>
          {OUTCOMES.map((o, i) => (
            <TicketStub
              key={o}
              label={o === 'draw' ? '무승부' : o === 'a' ? match.team_a.name : match.team_b.name}
              name={o === 'draw' ? '무승부' : `${o === 'a' ? match.team_a.name : match.team_b.name} 승리`}
              odds={teamOdds[o]}
              share={teamShares[i]}
              color={o === 'a' ? colorA : o === 'b' ? colorB : undefined}
              selected={pick?.market === 'team' && pick.selection === o}
              closed={closed}
              won={match.result === o}
              trend={trends.team?.[o] ?? null}
              onSelect={(from) => choose('team', o, from)}
            />
          ))}
        </div>
        </>)}

        <div className={styles.sectionHead}>
          <h3>{bettable ? '매치별 단승' : '매치'}</h3>
          <span>{match.battles.length}매치</span>
        </div>
        <div>
          {match.battles.map((b) => (
            <BattleRow
              key={b.order}
              battle={b}
              match={match}
              odds={odds[`battle:${b.order}`]}
              trends={trends}
              selected={pick?.market === `battle:${b.order}` ? pick.selection : null}
              closed={closed}
              showStubs={bettable}
              onSelect={(o, from) => choose(`battle:${b.order}`, o, from)}
            />
          ))}
        </div>

        {bettable && match.battles.length > 0 && (
          <>
            <div className={styles.sectionHead}>
              <h3>연승식</h3>
              <span>전 매치 순서대로</span>
            </div>
            <ExactaPicker
              match={match}
              picks={exacta}
              odds={odds.exacta}
              trend={pick?.market === 'exacta' ? (trends.exacta?.[pick.selection] ?? null) : null}
              closed={closed}
              onChange={onExacta}
            />
          </>
        )}
      </Panel>

      <aside className={styles.side}>
        {toast && <p className={`${styles.toast} ${toast.tone === 'warn' ? styles.warn : ''}`} role="status">{toast.text}</p>}
        {slip && user && open && (
          <BetSlip
            key={`${slip.market}:${slip.selection}`}
            matchId={match.id}
            pick={slip}
            punchedFrom={punchedFrom}
            odds={odds[slip.market]?.[slip.selection]}
            oddsFinal={oddsFinal}
            balance={user.balance}
            config={config.data}
            onClosed={(text) => setToast({ text, tone: 'warn' })}
            onClear={() => {
              setPick(null)
              if (slip.market === 'exacta') setExacta([])
            }}
            onPlaced={() => {
              setPick(null)
              setExacta([])
              setToast({ text: '티켓을 뽑았어요', tone: 'ok' })
            }}
          />
        )}
      </aside>
    </div>
  )
}
