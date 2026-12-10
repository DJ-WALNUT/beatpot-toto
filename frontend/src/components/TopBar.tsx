import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import { useAuth } from '../auth/AuthContext'
import TokenBalance from './TokenBalance'
import styles from './TopBar.module.css'

export default function TopBar() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  return (
    <header className={styles.bar}>
      <Link to="/" className={styles.mark} aria-label="BEATPOT TOTO 홈">
        BEATPOT <span>TOTO</span>
      </Link>
      {user && (
        <div className={styles.right} ref={menuRef}>
          <TokenBalance balance={user.balance} />
          <button
            type="button"
            className={styles.me}
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {user.nickname.slice(0, 1)}
            <span className="sr-only">{user.nickname} 메뉴</span>
          </button>
          {open && (
            <div className={styles.menu} role="menu">
              <p className={styles.who}>{user.nickname}</p>
              <Link role="menuitem" to="/guide" className={styles.menuItem} onClick={() => setOpen(false)}>
                베팅 가이드
              </Link>
              <Link role="menuitem" to="/change-password" className={styles.menuItem} onClick={() => setOpen(false)}>
                비밀번호 바꾸기
              </Link>
              <button role="menuitem" type="button" className={styles.menuItem} onClick={logout}>
                로그아웃
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  )
}
