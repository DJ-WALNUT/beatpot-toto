import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { useAuth } from '../auth/AuthContext'
import EmptyState from '../components/EmptyState'
import Unreachable from '../components/Unreachable'
import { api } from '../lib/api'
import { formatKst, formatNumber } from '../lib/format'
import type { RankingRow } from '../lib/types'
import styles from './RankingPage.module.css'

function RankingTable({ rows, meId }: { rows: RankingRow[]; meId?: number }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">순위</th>
            <th scope="col">닉네임</th>
            <th scope="col">조정 포인트</th>
            <th scope="col">회수율</th>
            <th scope="col">적중</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.user_id} aria-current={r.user_id === meId ? 'true' : undefined} className={r.rank <= 3 ? styles[`top${r.rank}`] : ''}>
              <td className={styles.rank}>{r.rank}</td>
              <td className={styles.name}>{r.nickname}</td>
              <td>
                {formatNumber(r.adjusted)}
                <small className={styles.sub}>{r.rank_points}위</small>
              </td>
              <td>
                {Math.round(r.roi * 100)}%
                <small className={styles.sub}>{r.rank_roi}위</small>
              </td>
              <td>
                {r.hits}
                <small className={styles.sub}>{r.rank_hits}위</small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function RankingPage() {
  const { user } = useAuth()
  const [view, setView] = useState<string>('live')
  const live = useQuery({ queryKey: ['ranking'], queryFn: () => api.ranking().then((r) => r.rows) })
  const snapshots = useQuery({ queryKey: ['snapshots'], queryFn: () => api.snapshots().then((r) => r.snapshots) })
  const snapshot = useQuery({
    queryKey: ['snapshot', view],
    queryFn: () => api.snapshot(Number(view)).then((r) => r.snapshot),
    enabled: view !== 'live',
  })

  const rows = view === 'live' ? live.data : snapshot.data?.data.rows
  const weights = view === 'live' ? null : snapshot.data?.data.weights

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>그룹 랭킹</h1>
        <label className={styles.picker}>
          <span>보기</span>
          <select value={view} onChange={(e) => setView(e.target.value)} aria-label="보기">
            <option value="live">현재 순위</option>
            {snapshots.data?.map((s) => (
              <option key={s.id} value={String(s.id)}>{s.name}</option>
            ))}
          </select>
        </label>
      </header>

      <p className={styles.explain}>
        {view === 'live'
          ? '보유 포인트(보충받은 만큼 뺀 값), 회수율, 적중 수를 각각 줄 세운 뒤 순위를 합쳐 정해요.'
          : snapshot.data && (
              <>
                <b>{snapshot.data.name}</b> · {formatKst(snapshot.data.created_at)} 발표
                {weights && ` · 가중치 포인트 ${weights.points} / 회수율 ${weights.roi} / 적중 ${weights.hits}`}
              </>
            )}
      </p>

      {rows && rows.length === 0 && <EmptyState title="아직 순위에 오른 사람이 없어요" />}
      {rows && rows.length > 0 && <RankingTable rows={rows} meId={user?.id} />}
      {(live.isError || snapshot.isError) && (
        <Unreachable title="순위를 불러오지 못했어요" onRetry={() => (view === 'live' ? live.refetch() : snapshot.refetch())} />
      )}
      {!rows && !live.isError && !snapshot.isError && <div aria-busy="true" className={styles.loading} />}
    </div>
  )
}
