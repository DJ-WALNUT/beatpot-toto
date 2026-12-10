import { teamShort, teamTextColor } from '../lib/domain'
import { formatOdds } from '../lib/format'
import type { MatchSummary } from '../lib/types'
import styles from './extras.module.css'
import Panel from './Panel'

/** bpl-predict's most-backed exacta lines for the featured match. */
export default function ExactaRanking({ match, ranking }: { match: MatchSummary; ranking: { picks: string[]; odds: number }[] }) {
  const chip = (p: string, i: number) => {
    if (p === 'draw') return <span key={i} className={`${styles.chip} ${styles.draw}`}>무</span>
    const team = p === 'a' ? match.team_a : match.team_b
    return (
      <span key={i} className={styles.chip} style={{ color: teamTextColor(team.slug) }}>
        {teamShort(team)}
      </span>
    )
  }
  return (
    <Panel title="연승식 인기" aside={<span className={styles.source}>BPL Predict 기준</span>}>
      <ol className={styles.rank}>
        {ranking.slice(0, 5).map((r, i) => (
          <li key={r.picks.join('/')} className={styles.rankRow}>
            <span className={styles.pos}>{i + 1}</span>
            <span className={styles.chips}>{r.picks.map(chip)}</span>
            <span className={styles.odds}>{formatOdds(r.odds)}</span>
          </li>
        ))}
      </ol>
    </Panel>
  )
}
