import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import GameTabs, { useGame } from '../../components/GameTabs'
import StatusTag from '../../components/StatusTag'
import { api, ApiError } from '../../lib/api'
import { formatKst } from '../../lib/format'
import type { AdminMatch, BattlePatch } from '../../lib/types'
import styles from './admin.module.css'

const toInt = (s: string): number | null => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : null)

function ResultEditor({ match, onDone }: { match: AdminMatch; onDone: () => void }) {
  const queryClient = useQueryClient()
  const [team, setTeam] = useState({ a: match.team_points.a?.toString() ?? '', b: match.team_points.b?.toString() ?? '' })
  const [battles, setBattles] = useState(
    match.battles.map((b) => ({ order: b.order, a: b.points_a?.toString() ?? '', b: b.points_b?.toString() ?? '' })),
  )
  const [error, setError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () => {
      const original = new Map(match.battles.map((b) => [b.order, b]))
      const patches: BattlePatch[] = battles.flatMap((b): BattlePatch[] => {
        if (b.a !== '' || b.b !== '') return [{ order: b.order, points_a: toInt(b.a), points_b: toInt(b.b), played: true }]
        const was = original.get(b.order)
        // both cells emptied on a battle that had a score: un-play it
        return was && (was.played || was.points_a !== null || was.points_b !== null)
          ? [{ order: b.order, points_a: null, points_b: null, played: false }]
          : []
      })
      const teamField = (v: string, was: number | null) => (v !== '' ? toInt(v) : was !== null ? null : undefined)
      const pa = teamField(team.a, match.team_points.a)
      const pb = teamField(team.b, match.team_points.b)
      return api.adminPatchMatch(match.id, {
        ...(pa !== undefined ? { team_points_a: pa } : {}),
        ...(pb !== undefined ? { team_points_b: pb } : {}),
        ...(patches.length ? { battles: patches } : {}),
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'matches'] })
      onDone()
    },
    onError: (err) => setError(err instanceof ApiError && err.code === 'invalid_value' ? '점수는 0 이상의 정수로, 진행한 매치는 양쪽 다 적어주세요' : '저장하지 못했어요'),
  })

  const invalid = [team.a, team.b, ...battles.flatMap((b) => [b.a, b.b])].some((v) => v !== '' && toInt(v) === null)
    || battles.some((b) => (b.a === '') !== (b.b === ''))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }

  return (
    <form className={styles.editor} aria-label="결과 입력" onSubmit={submit}>
      <div className={styles.editorRow}>
        <span>팀</span>
        <label><span>{match.team_a.name}</span>
          <input className={`${styles.input} ${styles.small}`} inputMode="numeric" aria-label={`${match.team_a.name} 팀 포인트`}
            value={team.a} onChange={(e) => setTeam({ ...team, a: e.target.value })} />
        </label>
        <span className={styles.meta}>:</span>
        <label><input className={`${styles.input} ${styles.small}`} inputMode="numeric" aria-label={`${match.team_b.name} 팀 포인트`}
          value={team.b} onChange={(e) => setTeam({ ...team, b: e.target.value })} /><span>{match.team_b.name}</span>
        </label>
      </div>
      {match.battles.map((b, i) => (
        <div key={b.order} className={styles.editorRow}>
          <span>{b.label}</span>
          <label><span>{b.players_a.join(' · ')}</span>
            <input className={`${styles.input} ${styles.small}`} inputMode="numeric" aria-label={`${b.label} ${match.team_a.name} 포인트`}
              value={battles[i].a} onChange={(e) => setBattles(battles.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))} />
          </label>
          <span className={styles.meta}>:</span>
          <label><input className={`${styles.input} ${styles.small}`} inputMode="numeric" aria-label={`${b.label} ${match.team_b.name} 포인트`}
            value={battles[i].b} onChange={(e) => setBattles(battles.map((x, j) => (j === i ? { ...x, b: e.target.value } : x)))} />
            <span>{b.players_b.join(' · ')}</span>
          </label>
        </div>
      ))}
      <p className={styles.meta}>매치 승패는 포인트로 자동 판정돼요. 칸을 비우고 저장하면 그 점수는 지워져요. 저장한 뒤 "정산"을 눌러야 지급돼요.</p>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button type="submit" className={styles.primary} disabled={invalid || save.isPending}>결과 저장</button>
        <button type="button" className={styles.ghost} onClick={onDone}>닫기</button>
      </div>
    </form>
  )
}

function MatchItem({ match }: { match: AdminMatch }) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState<'settle' | 'resettle' | 'void' | null>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'matches'] })
    queryClient.invalidateQueries({ queryKey: ['match', match.id] })
  }
  const run = useMutation({
    mutationFn: async (action: 'open' | 'close' | 'settle' | 'resettle' | 'void') => {
      if (action === 'open') return api.adminPatchMatch(match.id, { status: 'open' })
      if (action === 'close') return api.adminPatchMatch(match.id, { status: 'closed' })
      if (action === 'settle') return api.adminSettle(match.id)
      if (action === 'resettle') return api.adminResettle(match.id)
      return api.adminVoid(match.id)
    },
    onSuccess: (_r, action) => {
      setConfirming(null)
      setNote({ ok: true, text: { open: '베팅을 열었어요', close: '마감하고 배당을 확정했어요', settle: '정산했어요', resettle: '재정산했어요', void: '무효 처리하고 환불했어요' }[action] })
      refresh()
    },
    onError: (err) => setNote({ ok: false, text: `실패했어요 (${err instanceof ApiError ? err.code : 'network_error'})` }),
  })

  const confirmLabel = { settle: '정말 정산', resettle: '정말 재정산', void: '정말 무효 처리' }

  return (
    <li className={styles.item}>
      <div className={styles.itemHead}>
        <span className={styles.itemTitle}>제{match.number}경기 · {match.team_a.name} vs {match.team_b.name}</span>
        <StatusTag status={match.status} result={match.result} />
      </div>
      <p className={styles.meta}>
        {formatKst(match.starts_at)} 시작 · 베팅 {match.bet_count}장 · 사설 데이터 {match.ext_fetched_at ? formatKst(match.ext_fetched_at) : '없음'}
        {match.result && ` · 결과 ${match.team_points.a ?? '-'}:${match.team_points.b ?? '-'}`}
      </p>
      <div className={styles.actions}>
        {match.status === 'scheduled' && <button type="button" className={styles.ghost} onClick={() => run.mutate('open')}>베팅 열기</button>}
        {match.status === 'open' && <button type="button" className={styles.ghost} onClick={() => run.mutate('close')}>지금 마감</button>}
        <button type="button" className={styles.ghost} onClick={() => setEditing((v) => !v)} aria-expanded={editing}>결과 입력</button>
        {match.status === 'closed' && <button type="button" className={styles.ghost} onClick={() => setConfirming('settle')}>정산</button>}
        {match.status === 'settled' && <button type="button" className={styles.ghost} onClick={() => setConfirming('resettle')}>재정산</button>}
        {match.status !== 'void' && <button type="button" className={`${styles.ghost} ${styles.danger}`} onClick={() => setConfirming('void')}>무효 처리</button>}
      </div>
      {confirming && (
        <div className={styles.actions} role="group" aria-label="확인">
          <span className={styles.meta}>
            {confirming === 'void' ? '모든 베팅을 환불하고 되돌릴 수 없어요.' : '지급이 실제로 일어나요.'}
          </span>
          <button type="button" className={styles.dangerSolid} disabled={run.isPending} onClick={() => run.mutate(confirming)}>
            {confirmLabel[confirming]}
          </button>
          <button type="button" className={styles.ghost} onClick={() => setConfirming(null)}>그만두기</button>
        </div>
      )}
      {note && <p className={note.ok ? styles.ok : styles.error} role="status">{note.text}</p>}
      {editing && <ResultEditor match={match} onDone={() => setEditing(false)} />}
    </li>
  )
}

export default function AdminMatches() {
  const game = useGame()
  const query = useQuery({ queryKey: ['admin', 'matches', game], queryFn: () => api.adminMatches(game).then((r) => r.matches) })
  const matches = [...(query.data ?? [])].sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))
  return (
    <div className={styles.stack}>
      <GameTabs />
      {query.data && matches.length === 0 && <p className={styles.meta}>이 기종에는 아직 경기가 없어요.</p>}
      <ul className={styles.list}>
        {matches.map((m) => <MatchItem key={m.id} match={m} />)}
      </ul>
    </div>
  )
}
