import type { ReactNode } from 'react'

import { marketLabel, payout, selectionLabel } from '../lib/domain'
import { formatKst, formatNumber, formatOdds } from '../lib/format'
import type { Bet, MatchDetail, MatchSummary } from '../lib/types'
import styles from './BetTicket.module.css'

const STATUS: Record<Bet['status'], string> = {
  pending: '진행 중',
  won: '적중',
  lost: '미적중',
  refunded: '환불',
  cancelled: '취소됨',
}

interface Props {
  bet: Bet
  match: MatchSummary | MatchDetail
  /** shown under the selection, e.g. the fixture on the My Bets page */
  context?: ReactNode
  action?: ReactNode
  liveOdds?: number
}

/** One placed bet, drawn as a torn-off counter ticket. */
export default function BetTicket({ bet, match, context, action, liveOdds }: Props) {
  const odds = bet.odds ?? liveOdds
  const settled = bet.status === 'won' || bet.status === 'lost'
  return (
    <article className={`${styles.ticket} ${styles[bet.status]}`}>
      <div className={styles.main}>
        <p className={styles.market}>{marketLabel(bet.market)}</p>
        <p className={styles.selection}>{selectionLabel(bet.market, bet.selection, match)}</p>
        {context && <div className={styles.context}>{context}</div>}
      </div>
      <dl className={styles.facts}>
        <div>
          <dt>금액</dt>
          <dd>{formatNumber(bet.stake)}pt</dd>
        </div>
        <div>
          <dt>{bet.odds !== null ? '확정 배당' : '예상 배당'}</dt>
          <dd className={odds ? '' : styles.later}>{odds ? formatOdds(odds) : '마감 때 확정'}</dd>
        </div>
        <div>
          <dt>{bet.status === 'won' ? '지급' : settled ? '결과' : bet.status === 'pending' ? '예상 지급' : '돌려받음'}</dt>
          <dd className={styles.pay}>
            {bet.status === 'won' && `+${formatNumber(bet.payout)}pt`}
            {bet.status === 'lost' && '0pt'}
            {bet.status === 'pending' && (odds ? `${formatNumber(payout(bet.stake, odds))}pt` : <span className={styles.later}>마감 때 확정</span>)}
            {(bet.status === 'refunded' || bet.status === 'cancelled') && `${formatNumber(bet.stake)}pt`}
          </dd>
        </div>
      </dl>
      <footer className={styles.foot}>
        <span className={styles.status}>{STATUS[bet.status]}</span>
        <time className={styles.time} dateTime={bet.created_at}>{formatKst(bet.created_at)}</time>
        {action && <div className={styles.actions}>{action}</div>}
      </footer>
    </article>
  )
}
