import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import EmptyState from '../components/EmptyState'
import GameTabs, { useGame } from '../components/GameTabs'
import Panel from '../components/Panel'
import StatusTag from '../components/StatusTag'
import { api } from '../lib/api'
import { readableOn, teamColor, teamTextColor } from '../lib/domain'
import { formatKst, koreanDate } from '../lib/format'
import { useMatches, useStandings } from '../lib/matches'
import styles from './ResultsPage.module.css'

export default function ResultsPage() {
  const game = useGame()
  const matches = useMatches(game)
  const standings = useStandings(game)
  const schedule = useQuery({ queryKey: ['schedule'], queryFn: api.schedule, staleTime: 5 * 60_000 })

  const results = (matches.data ?? [])
    .filter((m) => m.result !== null || m.status === 'settled' || m.status === 'void')
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))
  const teamName = (slug: string) =>
    matches.data?.flatMap((m) => [m.team_a, m.team_b]).find((t) => t.slug === slug)?.name ?? slug

  return (
    <div className={styles.page}>
      <GameTabs />
      <div className={styles.grid}>
        <section className={styles.results} aria-labelledby="results-title">
          <h1 id="results-title" className={styles.title}>경기 결과</h1>
          {matches.data && results.length === 0 && <EmptyState title="아직 끝난 경기가 없어요" />}
          <ul className={styles.list}>
            {results.map((m) => (
              <li key={m.id}>
                <Link to={`/matches/${m.id}`} className={styles.row}>
                  <span className={styles.no}>제{m.number}경기 <time>{formatKst(m.starts_at)}</time></span>
                  <span className={styles.score}>
                    <b className={m.result === 'a' ? styles.win : styles.lose} style={{ color: teamTextColor(m.team_a.slug) }}>{m.team_a.name}</b>
                    <span className={styles.pts}>
                      {m.team_points.a ?? '–'}<i>−</i>{m.team_points.b ?? '–'}
                    </span>
                    <b className={m.result === 'b' ? styles.win : styles.lose} style={{ color: teamTextColor(m.team_b.slug) }}>{m.team_b.name}</b>
                  </span>
                  <StatusTag status={m.status} result={m.result} />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <aside className={styles.side}>
          {standings.data && standings.data.length > 0 && (
            <Panel title="공식 순위">
              <table className={styles.table}>
                <thead>
                  <tr><th>순위</th><th>팀</th><th>승점</th><th>승</th><th>무</th><th>패</th><th>pt</th></tr>
                </thead>
                <tbody>
                  {standings.data.map((r) => (
                    <tr key={r.team_slug}>
                      <td>{r.rank}</td>
                      <td><span className={styles.swatch} style={{ background: teamColor(r.team_slug) }} />{teamName(r.team_slug)}</td>
                      <td>{r.win_points}</td><td>{r.wins}</td><td>{r.draws}</td><td>{r.losses}</td><td>{r.pt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          )}
          {schedule.data && schedule.data.rows.length > 0 && (
            <Panel title="다가오는 일정">
              <ul className={styles.schedule}>
                {schedule.data.rows.map((r) => (
                  <li key={`${r.phase}-${r.num}`}>
                    <span className={styles.when}>제{r.num}경기 · {koreanDate(r.date)}</span>
                    <span>
                      <b style={{ color: readableOn(r.teamA.color) }}>{r.teamA.name}</b>
                      <i className={styles.vs}>vs</i>
                      <b style={{ color: readableOn(r.teamB.color) }}>{r.teamB.name}</b>
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </aside>
      </div>
    </div>
  )
}
