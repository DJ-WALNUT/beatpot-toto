import type { MatchStatus } from '../lib/types'
import styles from './StatusTag.module.css'

const LABELS: Record<MatchStatus, string> = {
  scheduled: '예정',
  open: '베팅 중',
  closed: '마감',
  settled: '정산 완료',
  void: '무효',
}

export default function StatusTag({ status }: { status: MatchStatus }) {
  return <span className={`${styles.tag} ${styles[status]}`}>{LABELS[status]}</span>
}
