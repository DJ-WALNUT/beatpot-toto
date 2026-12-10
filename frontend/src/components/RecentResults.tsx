import { Link } from 'react-router'

import { teamTextColor } from '../lib/domain'
import { formatKst } from '../lib/format'
import type { MatchSummary } from '../lib/types'
import styles from './extras.module.css'
import Panel from './Panel'

/** The game's last two finished matches, from our own results. */
export default function RecentResults({ matches }: { matches: MatchSummary[] }) {
  const recent = matches
    .filter((m) => m.result !== null)
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))
    .slice(0, 2)
  if (recent.length === 0) return null
  return (
    <Panel title="최근 경기 결과" aside={<Link to="/results" className={styles.more}>전체 결과</Link>}>
      <ul className={styles.recent}>
        {recent.map((m) => (
          <li key={m.id}>
            <Link to={`/matches/${m.id}`} className={styles.recentRow}>
              <span className={styles.recentNo}>제{m.number}경기 · {formatKst(m.starts_at)}</span>
              <span className={styles.recentScore}>
                <b className={m.result === 'a' ? styles.win : ''} style={{ color: teamTextColor(m.team_a.slug) }}>{m.team_a.name}</b>
                <span className={styles.pts}>{m.team_points.a ?? '–'}<i>−</i>{m.team_points.b ?? '–'}</span>
                <b className={m.result === 'b' ? styles.win : ''} style={{ color: teamTextColor(m.team_b.slug) }}>{m.team_b.name}</b>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
