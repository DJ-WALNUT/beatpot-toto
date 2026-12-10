import { OUTCOMES, teamColor } from '../lib/domain'
import { formatOdds } from '../lib/format'
import type { MatchDetail, Outcome } from '../lib/types'
import styles from './ExactaPicker.module.css'
import FlapNumber, { type Trend } from './FlapNumber'

interface Props {
  match: MatchDetail
  picks: (Outcome | null)[]
  odds: Record<string, number> | undefined
  trend: Trend
  closed: boolean
  onChange: (picks: (Outcome | null)[]) => void
}

/** Exacta: pick every battle in order; the combined odds appear once the line is complete. */
export default function ExactaPicker({ match, picks, odds = {}, trend, closed, onChange }: Props) {
  const complete = picks.length === match.battles.length && picks.every(Boolean)
  const key = complete ? picks.join('/') : null
  const shortA = match.team_a.name.split(' ')[0]
  const shortB = match.team_b.name.split(' ')[0]

  const optionName = (label: string, o: Outcome) =>
    o === 'draw' ? `${label} 무승부` : `${label} ${o === 'a' ? match.team_a.name : match.team_b.name} 쪽`

  return (
    <div className={styles.picker} role="group" aria-label="연승식">
      {match.battles.map((b, i) => (
        <div key={b.order} className={styles.line} role="radiogroup" aria-label={`${b.label} 결과`}>
          <span className={styles.order}>{b.label}</span>
          <div className={styles.segments}>
            {OUTCOMES.map((o) => {
              const checked = picks[i] === o
              return (
                <button
                  key={o}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  aria-label={optionName(b.label, o)}
                  disabled={closed}
                  className={`${styles.segment} ${checked ? styles.checked : ''}`}
                  style={{ '--team': o === 'a' ? teamColor(match.team_a.slug) : o === 'b' ? teamColor(match.team_b.slug) : 'var(--muted)' } as React.CSSProperties}
                  onClick={() => {
                    const next = match.battles.map((_, j) => picks[j] ?? null)
                    next[i] = checked ? null : o
                    onChange(next)
                  }}
                >
                  {o === 'a' ? shortA : o === 'b' ? shortB : '무'}
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <div className={styles.total}>
        <span>{complete ? '이 조합의 배당' : `${match.battles.length}개 매치를 모두 고르면 배당이 나와요`}</span>
        {key && <FlapNumber value={odds[key] ? formatOdds(odds[key]) : '—'} trend={trend} />}
      </div>
    </div>
  )
}
