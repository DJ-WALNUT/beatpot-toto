import { formatNumber } from '../lib/format'
import FlapNumber from './FlapNumber'
import styles from './TokenBalance.module.css'

export default function TokenBalance({ balance }: { balance: number }) {
  return (
    <span className={styles.balance} title="보유 포인트">
      <svg className={styles.coin} viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="9.25" fill="var(--brass)" />
        <circle cx="10" cy="10" r="6.25" fill="none" stroke="var(--ticket-ink)" strokeOpacity="0.45" strokeWidth="1.2" />
        <text x="10" y="13.4" textAnchor="middle" fontFamily="'Alfa Slab One', serif" fontSize="9.5" fill="var(--ticket-ink)" fillOpacity="0.62">B</text>
      </svg>
      <FlapNumber value={formatNumber(balance)} tone="brass" size="sm" />
      <span className={styles.unit} aria-hidden="true">pt</span>
    </span>
  )
}
