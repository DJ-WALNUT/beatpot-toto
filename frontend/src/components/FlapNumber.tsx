import { ChevronDown, ChevronUp } from 'lucide-react'
import { useEffect, useState } from 'react'

import styles from './FlapNumber.module.css'

export type Trend = 'up' | 'down' | null

interface Props {
  value: string
  tone?: 'ink' | 'brass' | 'ticket'
  size?: 'sm' | 'md' | 'lg'
  trend?: Trend
  /** Accessible text when it should differ from `value`. */
  label?: string
}

const FOLD_MS = 120
const STAGGER_MS = 40
const NARROW = new Set(['.', ',', ':', ' ', '×', '−'])

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** A number on the prize counter's mechanical flap cells; changed characters fold over one by one. */
export default function FlapNumber({ value, tone = 'ink', size = 'md', trend = null, label }: Props) {
  const [shown, setShown] = useState(value)
  const [previous, setPrevious] = useState<string | null>(null)
  const [generation, setGeneration] = useState(0)
  const [visibleTrend, setVisibleTrend] = useState<Trend>(trend)

  if (value !== shown) {
    setPrevious(reducedMotion() ? null : shown)
    setShown(value)
    setGeneration((g) => g + 1)
  }

  const chars = [...shown]
  const old = previous === null ? null : [...previous.padStart(shown.length, ' ')].slice(-chars.length)
  let changedSoFar = 0
  const cells = chars.map((char, i) => {
    const before = old ? old[i] : char
    const flipping = old !== null && before !== char
    const delay = flipping ? changedSoFar++ * STAGGER_MS : 0
    return { char, before, flipping, delay }
  })
  const changedCount = changedSoFar

  useEffect(() => {
    if (previous === null) return
    const t = setTimeout(() => setPrevious(null), FOLD_MS * 2 + changedCount * STAGGER_MS + 40)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generation])

  useEffect(() => {
    setVisibleTrend(trend)
    if (!trend) return
    const t = setTimeout(() => setVisibleTrend(null), 2000)
    return () => clearTimeout(t)
  }, [trend, value])

  return (
    <span className={`${styles.flap} ${styles[tone]} ${styles[size]}`}>
      <span className="sr-only">{label ?? shown}</span>
      <span className={styles.cells} aria-hidden="true">
        {cells.map((c, i) => (
          <span
            key={`${i}-${chars.length}`}
            data-cell
            data-flipping={c.flipping ? 'true' : undefined}
            className={`${styles.cell} ${NARROW.has(c.char) ? styles.narrow : ''}`}
            style={c.flipping ? ({ '--delay': `${c.delay}ms` } as React.CSSProperties) : undefined}
          >
            <span className={styles.face}>{c.char}</span>
            {c.flipping && (
              <>
                <span className={`${styles.half} ${styles.bottomOld}`}>{c.before}</span>
                <span className={`${styles.half} ${styles.topOld}`}>{c.before}</span>
                <span className={`${styles.half} ${styles.bottomNew}`}>{c.char}</span>
              </>
            )}
          </span>
        ))}
      </span>
      {visibleTrend === 'up' && (
        <ChevronUp className={`${styles.trend} ${styles.up}`} aria-label="배당 오름" role="img" strokeWidth={3} />
      )}
      {visibleTrend === 'down' && (
        <ChevronDown className={`${styles.trend} ${styles.down}`} aria-label="배당 내림" role="img" strokeWidth={3} />
      )}
    </span>
  )
}
