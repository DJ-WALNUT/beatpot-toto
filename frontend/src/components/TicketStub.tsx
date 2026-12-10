import { shareDot as shareDotSize } from '../lib/domain'
import { formatOdds } from '../lib/format'
import FlapNumber, { type Trend } from './FlapNumber'
import styles from './TicketStub.module.css'

interface Props {
  label: string
  /** Full spoken name, e.g. "1st RAY 승리". */
  name: string
  odds: number | undefined
  share: number
  color?: string
  selected: boolean
  closed: boolean
  trend?: Trend
  won?: boolean
  size?: 'md' | 'sm'
  /** Receives the stub's on-screen box so the punched ticket can travel into the slip. */
  onSelect: (from: DOMRect) => void
}

/** A selectable odds ticket: hairline at rest, punched paper when picked, struck through when closed. */
export default function TicketStub({ label, name, odds, share, color, selected, closed, trend, won, size = 'md', onSelect }: Props) {
  const oddsText = odds ? formatOdds(odds) : '—'
  const dot = shareDotSize(share)
  return (
    <button
      type="button"
      className={`${styles.stub} ${styles[size]} ${selected ? styles.selected : ''} ${closed ? styles.closed : ''} ${won ? styles.won : ''}`}
      aria-pressed={selected}
      aria-label={`${name} ${oddsText}`}
      disabled={closed || !odds}
      onClick={(e) => onSelect(e.currentTarget.getBoundingClientRect())}
      style={color ? ({ '--team': color } as React.CSSProperties) : undefined}
    >
      <span className={styles.top}>
        <i data-dot className={styles.dot} style={{ width: dot, height: dot }} aria-hidden="true" />
        <span className={styles.labelText}>{label}</span>
      </span>
      <span className={styles.odds}>
        <FlapNumber value={oddsText} tone={selected ? 'ticket' : 'ink'} size={size === 'md' ? 'md' : 'sm'} trend={trend} />
      </span>
    </button>
  )
}
