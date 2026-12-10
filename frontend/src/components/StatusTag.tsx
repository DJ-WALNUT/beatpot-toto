import type { MatchStatus, Outcome } from '../lib/types'
import styles from './StatusTag.module.css'

const LABELS: Record<MatchStatus | 'ended', string> = {
  scheduled: '예정',
  open: '베팅 중',
  closed: '마감',
  settled: '정산 완료',
  void: '무효',
  ended: '종료',
}

/** A match that already has a result but was never opened for betting reads "ended", not "scheduled". */
export default function StatusTag({ status, result = null }: { status: MatchStatus; result?: Outcome | null }) {
  const shown = status === 'scheduled' && result ? 'ended' : status
  return <span className={`${styles.tag} ${styles[shown]}`}>{LABELS[shown]}</span>
}
