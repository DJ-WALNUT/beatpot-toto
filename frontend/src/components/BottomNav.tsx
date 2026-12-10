import { House, ListChecks, Settings2, Ticket, Trophy } from 'lucide-react'
import { NavLink } from 'react-router'

import styles from './BottomNav.module.css'

const ITEMS = [
  { to: '/', label: '홈', icon: House, end: true },
  { to: '/bets', label: '내 베팅', icon: Ticket, end: false },
  { to: '/results', label: '결과', icon: ListChecks, end: false },
  { to: '/ranking', label: '랭킹', icon: Trophy, end: false },
]

export default function BottomNav({ isAdmin }: { isAdmin: boolean }) {
  const items = isAdmin ? [...ITEMS, { to: '/admin', label: '관리', icon: Settings2, end: false }] : ITEMS
  return (
    <nav className={styles.nav} aria-label="주 메뉴">
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => `${styles.item} ${isActive ? styles.active : ''}`}>
          <Icon className={styles.icon} strokeWidth={1.75} aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
