import { useState, type FormEvent } from 'react'

import { useAuth } from '../auth/AuthContext'
import { ApiError } from '../lib/api'
import styles from './auth.module.css'

const MESSAGES: Record<string, string> = {
  invalid_password: '지금 비밀번호가 맞지 않아요',
  password_too_short: '4자 이상으로 정해주세요',
}

export default function ChangePasswordPage() {
  const { user, changePassword, logout } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (next !== confirm) {
      setError('새 비밀번호가 서로 달라요')
      return
    }
    setError(null)
    setBusy(true)
    try {
      await changePassword(current, next)
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'network_error'
      setError(MESSAGES[code] ?? '서버에 연결할 수 없어요')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <h1 className={styles.wordmark}>비밀번호 바꾸기</h1>
          <p className={styles.lede}>
            {user?.must_change_password
              ? `${user.nickname}님, 처음 받은 비밀번호를 내 비밀번호로 바꿔주세요.`
              : '새 비밀번호로 바꾸면 다른 기기에서는 다시 로그인해야 해요.'}
          </p>
        </div>
        <form className={styles.form} onSubmit={submit} noValidate>
          <div className={styles.field}>
            <label htmlFor="current">지금 비밀번호</label>
            <input id="current" type="password" autoComplete="current-password" value={current}
              onChange={(e) => setCurrent(e.target.value)} />
          </div>
          <div className={styles.field}>
            <label htmlFor="next">새 비밀번호</label>
            <input id="next" type="password" autoComplete="new-password" value={next}
              onChange={(e) => setNext(e.target.value)} />
          </div>
          <div className={styles.field}>
            <label htmlFor="confirm">새 비밀번호 확인</label>
            <input id="confirm" type="password" autoComplete="new-password" value={confirm}
              onChange={(e) => setConfirm(e.target.value)} />
          </div>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.submit} type="submit" disabled={busy || !current || !next || !confirm}>
            바꾸기
          </button>
          <button type="button" className={styles.link} onClick={logout}>로그아웃</button>
        </form>
      </div>
    </main>
  )
}
