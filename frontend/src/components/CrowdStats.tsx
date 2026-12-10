import { battleLabel, teamShort, teamTextColor } from '../lib/domain'
import { formatOdds } from '../lib/format'
import type { CrowdStats as Stats, MatchDetail } from '../lib/types'
import styles from './extras.module.css'
import Panel from './Panel'

const hits = (total: number | null, correct: number | null) =>
  total === null || correct === null ? '집계 없음' : `${total}명 중 ${correct}명 적중`

/** How bpl-predict's crowd called this finished match. */
export default function CrowdStats({ match, stats }: { match: MatchDetail; stats: Stats }) {
  const pick = (p: string, i: number) =>
    p === 'draw' ? (
      <span key={i} className={`${styles.chip} ${styles.draw}`}>무</span>
    ) : (
      <span key={i} className={styles.chip} style={{ color: teamTextColor((p === 'a' ? match.team_a : match.team_b).slug) }}>
        {teamShort(p === 'a' ? match.team_a : match.team_b)}
      </span>
    )

  return (
    <Panel title="BPL Predict 결과" aside={<span className={styles.source}>BPL Predict 기준</span>}>
      <dl className={styles.crowd}>
        <div>
          <dt>팀 승리</dt>
          <dd>
            <span>{hits(stats.team.total_votes, stats.team.correct)}</span>
            {stats.team.odds && <span className={styles.odds}>{formatOdds(stats.team.odds)}</span>}
          </dd>
        </div>
        {stats.battles.map((b, i) => (
          <div key={`${b.order ?? 'x'}-${i}`}>
            <dt>{b.order ? battleLabel(b.order) : `${i + 1}번째`} 단승</dt>
            <dd>
              <span>{hits(b.total_votes, b.correct)}</span>
              {b.odds && <span className={styles.odds}>{formatOdds(b.odds)}</span>}
            </dd>
          </div>
        ))}
        <div>
          <dt>연승식</dt>
          <dd>
            <span>
              {stats.exacta.winning_odds ? `적중 배당 ${formatOdds(stats.exacta.winning_odds)} · ` : ''}
              {hits(stats.exacta.total_votes, stats.exacta.correct)}
            </span>
          </dd>
        </div>
      </dl>
      {stats.exacta.combos.length > 0 && (
        <>
          <p className={styles.phase}>연승식 인기 조합</p>
          <ol className={styles.rank}>
            {stats.exacta.combos.map((c, i) => (
              <li key={`${c.picks.join('/')}-${i}`} className={`${styles.rankRow} ${c.is_winner ? styles.winnerRow : ''}`}>
                <span className={styles.pos}>{i + 1}</span>
                <span className={styles.chips}>{c.picks.map(pick)}</span>
                <span className={styles.votes}>{c.votes}명{c.is_winner ? ' · 적중' : ''}</span>
                <span className={styles.odds}>{formatOdds(c.odds)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </Panel>
  )
}
