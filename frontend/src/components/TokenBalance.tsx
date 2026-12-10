import { formatNumber } from '../lib/format'
import FlapNumber from './FlapNumber'
import styles from './TokenBalance.module.css'

export default function TokenBalance({ balance }: { balance: number }) {
  return (
    <span className={styles.balance} title="보유 포인트">
      <svg className={styles.coin} viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="9.25" fill="var(--brass)" />
        <circle cx="10" cy="10" r="6.25" fill="none" stroke="var(--ticket-ink)" strokeOpacity="0.45" strokeWidth="1.2" />
        <path d="M7.4 10h5.2M10 7.4v5.2" stroke="var(--ticket-ink)" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
      <FlapNumber value={formatNumber(balance)} tone="brass" size="sm" />
      <span className={styles.unit} aria-hidden="true">pt</span>
    </span>
  )
}
