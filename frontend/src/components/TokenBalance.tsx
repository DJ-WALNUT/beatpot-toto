import { formatNumber } from '../lib/format'
import FlapNumber from './FlapNumber'
import styles from './TokenBalance.module.css'

export default function TokenBalance({ balance }: { balance: number }) {
  return (
    <span className={styles.balance} title="보유 포인트">
      <span className={styles.coin} aria-hidden="true" />
      <FlapNumber value={formatNumber(balance)} tone="brass" size="sm" />
      <span className={styles.unit} aria-hidden="true">pt</span>
    </span>
  )
}
