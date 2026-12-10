import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'

import BetTicket from '../components/BetTicket'
import StakeEditor from '../components/StakeEditor'
import CancelBet from '../components/CancelBet'
import EmptyState from '../components/EmptyState'
import Unreachable from '../components/Unreachable'
import { GAMES } from '../components/GameTabs'
import { api } from '../lib/api'
import { formatNumber } from '../lib/format'
import type { BetWithMatch } from '../lib/types'
import styles from './MyBetsPage.module.css'

type Tab = 'pending' | 'done'

export function betSummary(bets: BetWithMatch[]) {
  const settled = bets.filter((b) => b.status === 'won' || b.status === 'lost')
  const staked = settled.reduce((s, b) => s + b.stake, 0)
  const returned = settled.reduce((s, b) => s + b.payout, 0)
  return {
    staked,
    returned,
    roi: staked > 0 ? Math.round((returned / staked) * 100) : null,
    hits: settled.filter((b) => b.status === 'won').length,
    settledCount: settled.length,
  }
}

export default function MyBetsPage() {
  const [tab, setTab] = useState<Tab>('pending')
  const query = useQuery({ queryKey: ['myBets'], queryFn: () => api.myBets().then((r) => r.bets) })
  const bets = query.data ?? []
  const pending = bets.filter((b) => b.status === 'pending')
  const done = bets.filter((b) => b.status !== 'pending')
  const shown = tab === 'pending' ? pending : done
  const s = betSummary(bets)
  const gameLabel = (g: string) => GAMES.find((x) => x.id === g)?.label ?? g

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>내 베팅</h1>

      <section className={styles.summary} aria-label="내 성적">
        <dl>
          <div>
            <dt>정산된 베팅</dt>
            <dd><b>{formatNumber(s.staked)}</b><small>pt</small></dd>
          </div>
          <div>
            <dt>돌려받음</dt>
            <dd><b>{formatNumber(s.returned)}</b><small>pt</small></dd>
          </div>
          <div>
            <dt>회수율</dt>
            <dd><b>{s.roi === null ? '—' : `${s.roi}%`}</b></dd>
          </div>
          <div>
            <dt>적중</dt>
            <dd><b>{s.hits}</b><small>/ {s.settledCount}</small></dd>
          </div>
        </dl>
      </section>

      <div className={styles.tabs} role="tablist" aria-label="베팅 구분">
        <button type="button" role="tab" aria-selected={tab === 'pending'} onClick={() => setTab('pending')}>
          진행 중 <span>{pending.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'done'} onClick={() => setTab('done')}>
          정산 완료 <span>{done.length}</span>
        </button>
      </div>

      <div role="tabpanel" className={styles.list}>
        {query.isPending && <div aria-busy="true" />}
        {query.isError && <Unreachable title="내 베팅을 불러오지 못했어요" onRetry={() => query.refetch()} />}
        {query.data && bets.length === 0 && (
          <EmptyState title="아직 뽑은 티켓이 없어요" body="홈에서 다음 경기에 첫 티켓을 뽑아보세요." action={<Link to="/">홈으로</Link>} />
        )}
        {query.data && bets.length > 0 && shown.length === 0 && (
          <p className={styles.none}>{tab === 'pending' ? '결과를 기다리는 티켓이 없어요.' : '아직 정산된 티켓이 없어요.'}</p>
        )}
        {shown.map((b) => (
          <BetTicket
            key={b.id}
            bet={b}
            match={b.match}
            action={b.status === 'pending' && b.match.status === 'open' && Date.parse(b.match.closes_at) > Date.now()
              ? <><StakeEditor bet={b} /><CancelBet bet={b} /></>
              : undefined}
            context={
              <Link to={`/matches/${b.match.id}`}>
                {gameLabel(b.match.game_type)} 제{b.match.number}경기 · {b.match.team_a.name} vs {b.match.team_b.name}
              </Link>
            }
          />
        ))}
      </div>
    </div>
  )
}
