import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'

import { useAuth } from '../auth/AuthContext'
import { ApiError } from '../lib/api'
import styles from './auth.module.css'

export default function LoginPage() {
  const { token, login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (token) return <Navigate to="/" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await login(username.trim(), password)
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'network_error'
      setError(code === 'invalid_credentials' ? '아이디 또는 비밀번호가 맞지 않아요' : '서버에 연결할 수 없어요')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <img className={styles.logo} src="/logo.webp" alt="" width={132} height={151} />
          <h1 className={styles.wordmark}>
            BEA<span>TOTO</span>POT
          </h1>
          <p className={styles.kana}>비토토팟</p>
          <p className={styles.lede}>BPL 경기에 포인트를 걸어보세요. 진짜 돈은 쓰지 않아요.</p>
        </div>
        <form className={styles.form} onSubmit={submit} noValidate>
          <div className={styles.field}>
            <label htmlFor="username">아이디</label>
            <input id="username" autoComplete="username" autoCapitalize="none" value={username}
              onChange={(e) => setUsername(e.target.value)} required />
          </div>
          <div className={styles.field}>
            <label htmlFor="password">비밀번호</label>
            <input id="password" type="password" autoComplete="current-password" value={password}
              onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.submit} type="submit" disabled={busy || !username || !password}>
            로그인
          </button>
          <p className={styles.note}>계정은 관리자가 만들어 드려요.</p>
        </form>
      </div>
    </main>
  )
}
