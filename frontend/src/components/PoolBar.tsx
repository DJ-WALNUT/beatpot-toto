import { impliedShares, teamColor, teamTextColor } from '../lib/domain'
import type { Team } from '../lib/types'
import styles from './PoolBar.module.css'

interface Props {
  odds: Record<string, number>
  teamA: Team
  teamB: Team
}

/** Who the pool favours: team A, draw and team B as one split bar in team colours. */
export default function PoolBar({ odds, teamA, teamB }: Props) {
  const [a, draw, b] = impliedShares(odds, ['a', 'draw', 'b'])
  const pct = (x: number) => `${Math.round(x * 100)}%`
  return (
    <figure className={styles.pool}>
      <div
        className={styles.bar}
        role="img"
        aria-label={`인기 비율 ${teamA.name} ${pct(a)}, 무승부 ${pct(draw)}, ${teamB.name} ${pct(b)}`}
      >
        <span style={{ flexGrow: a, background: teamColor(teamA.slug) }} />
        <span style={{ flexGrow: draw }} className={styles.draw} />
        <span style={{ flexGrow: b, background: teamColor(teamB.slug) }} />
      </div>
      <figcaption className={styles.legend} aria-hidden="true">
        <span style={{ color: teamTextColor(teamA.slug) }}>{pct(a)}</span>
        <span className={styles.mid}>무 {pct(draw)}</span>
        <span style={{ color: teamTextColor(teamB.slug) }}>{pct(b)}</span>
      </figcaption>
    </figure>
  )
}
