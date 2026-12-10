import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { useAuth } from '../../auth/AuthContext'
import Panel from '../../components/Panel'
import { api, ApiError } from '../../lib/api'
import { formatNumber } from '../../lib/format'
import type { AdminUser } from '../../lib/types'
import styles from './admin.module.css'

const CREATE_ERRORS: Record<string, string> = {
  username_taken: '이미 있는 아이디예요',
  missing_fields: '세 칸을 모두 채워주세요',
}

function UserRow({ user }: { user: AdminUser }) {
  const queryClient = useQueryClient()
  const { user: me } = useAuth()
  const isMe = me?.id === user.id
  const [temp, setTemp] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const patch = useMutation({
    mutationFn: (body: Parameters<typeof api.adminPatchUser>[1]) => api.adminPatchUser(user.id, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'users'] }),
    onError: (err) => setNote(`바꾸지 못했어요 (${err instanceof ApiError ? err.code : 'network_error'})`),
  })

  return (
    <li className={styles.item}>
      <div className={styles.itemHead}>
        <span>
          <span className={styles.itemTitle}>{user.nickname}</span>{' '}
          <span className={styles.meta}>@{user.username}{user.is_admin && ' · 관리자'}{user.must_change_password && ' · 첫 로그인 전'}</span>
        </span>
        <span className={styles.meta}>
          {formatNumber(user.balance)}pt · 보충 {formatNumber(user.refill_total)}pt
        </span>
      </div>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.ghost}
          disabled={isMe}
          title={isMe ? '내 계정은 비활성화할 수 없어요' : undefined}
          onClick={() => patch.mutate({ is_active: !user.is_active })}
        >
          {user.is_active ? '비활성화' : '다시 활성화'}
        </button>
        <button type="button" className={styles.ghost} onClick={() => patch.mutate({ in_ranking: !user.in_ranking })}>
          {user.in_ranking ? '랭킹에서 빼기' : '랭킹에 넣기'}
        </button>
        <input
          className={`${styles.input} ${styles.small}`}
          style={{ width: 120, textAlign: 'left' }}
          placeholder="임시 비밀번호"
          aria-label={`${user.nickname} 임시 비밀번호`}
          value={temp}
          onChange={(e) => setTemp(e.target.value)}
        />
        <button
          type="button"
          className={styles.ghost}
          disabled={temp.length < 4}
          onClick={() => patch.mutate({ reset_password: temp }, { onSuccess: () => { setNote(`임시 비밀번호로 바꿨어요: ${temp}`); setTemp('') } })}
        >
          비밀번호 초기화
        </button>
      </div>
      {note && <p className={note.startsWith('바꾸지') ? styles.error : styles.ok} role="status">{note}</p>}
      <PointsForm user={user} />
    </li>
  )
}

const POINT_ERRORS: Record<string, string> = {
  would_go_negative: '잔고보다 많이 회수할 수 없어요',
  invalid_amount: '금액을 확인해 주세요',
}

/** Grant (positive) or revoke (negative) points by hand; it counts toward the ranking. */
function PointsForm({ user }: { user: AdminUser }) {
  const queryClient = useQueryClient()
  const [raw, setRaw] = useState('')
  const [memo, setMemo] = useState('')
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const amount = /^-?\d+$/.test(raw.trim()) ? Number(raw.trim()) : NaN
  const valid = Number.isInteger(amount) && amount !== 0
  const revoking = valid && amount < 0

  const adjust = useMutation({
    mutationFn: () => api.adminAdjustPoints(user.id, amount, memo.trim() || undefined),
    onSuccess: (r) => {
      setResult({
        ok: true,
        text: `${formatNumber(Math.abs(amount))}pt ${revoking ? '회수' : '지급'}했어요 · 잔고 ${formatNumber(r.user.balance)}pt`,
      })
      setRaw('')
      setMemo('')
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
      queryClient.invalidateQueries({ queryKey: ['ranking'] })
    },
    onError: (err) => {
      const code = err instanceof ApiError ? err.code : 'network_error'
      setResult({ ok: false, text: POINT_ERRORS[code] ?? `처리하지 못했어요 (${code})` })
    },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setResult(null)
    if (valid) adjust.mutate()
  }

  return (
    <form className={styles.points} onSubmit={submit} aria-label={`${user.nickname} 포인트 지급`}>
      <input
        className={`${styles.input} ${styles.small}`}
        style={{ width: 110 }}
        inputMode="numeric"
        placeholder="+500 / -300"
        aria-label={`${user.nickname} 포인트`}
        value={raw}
        onChange={(e) => setRaw(e.target.value.replace(/[^\d-]/g, ''))}
      />
      <input
        className={`${styles.input} ${styles.small}`}
        style={{ width: 150, textAlign: 'left' }}
        placeholder="메모 (선택)"
        maxLength={50}
        aria-label={`${user.nickname} 메모`}
        value={memo}
        onChange={(e) => setMemo(e.target.value)}
      />
      <button type="submit" className={`${styles.ghost} ${revoking ? styles.danger : ''}`} disabled={!valid || adjust.isPending}>
        {revoking ? '회수' : '지급'}
      </button>
      {result && <p className={result.ok ? styles.ok : styles.error} role="status">{result.text}</p>}
    </form>
  )
}

export default function AdminUsers() {
  const queryClient = useQueryClient()
  const users = useQuery({ queryKey: ['admin', 'users'], queryFn: () => api.adminUsers().then((r) => r.users) })
  const [form, setForm] = useState({ username: '', nickname: '', password: '' })
  const [error, setError] = useState<string | null>(null)
  const create = useMutation({
    mutationFn: () => api.adminCreateUser(form),
    onSuccess: () => {
      setForm({ username: '', nickname: '', password: '' })
      setError(null)
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
    },
    onError: (err) => setError(CREATE_ERRORS[err instanceof ApiError ? err.code : ''] ?? '만들지 못했어요'),
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    create.mutate()
  }

  return (
    <div className={styles.stack}>
      <Panel title="계정 만들기">
        <form className={styles.form} aria-label="계정 만들기" onSubmit={submit}>
          <div className={styles.fields}>
            {([
              ['username', '아이디'],
              ['nickname', '닉네임'],
              ['password', '초기 비밀번호'],
            ] as const).map(([key, label]) => (
              <div key={key} className={styles.field}>
                <label htmlFor={`new-${key}`}>{label}</label>
                <input
                  id={`new-${key}`}
                  className={styles.input}
                  value={form[key]}
                  autoComplete="off"
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </div>
            ))}
          </div>
          <p className={styles.meta}>처음 로그인하면 본인이 비밀번호를 바꾸게 돼요. 시작 포인트는 설정값대로 들어가요.</p>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button type="submit" className={styles.primary} disabled={create.isPending || !form.username || !form.nickname || !form.password}>
            만들기
          </button>
        </form>
      </Panel>
      <Panel title="계정 목록" aside={users.data ? `${users.data.length}명` : undefined}>
        <ul className={styles.list}>
          {users.data?.map((u) => <UserRow key={u.id} user={u} />)}
        </ul>
      </Panel>
    </div>
  )
}
