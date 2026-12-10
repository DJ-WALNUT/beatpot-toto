import { useState } from 'react'

import styles from './admin.module.css'
import AdminMatches from './AdminMatches'
import AdminScrape from './AdminScrape'
import AdminSettings from './AdminSettings'
import AdminUsers from './AdminUsers'

const TABS = [
  { id: 'users', label: '계정', Component: AdminUsers },
  { id: 'settings', label: '설정', Component: AdminSettings },
  { id: 'matches', label: '경기', Component: AdminMatches },
  { id: 'scrape', label: '수집 · 순위 발표', Component: AdminScrape },
] as const

export default function AdminPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('users')
  const Active = TABS.find((t) => t.id === tab)!.Component
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>관리</h1>
      <div className={styles.tabs} role="tablist" aria-label="관리 메뉴">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        <Active />
      </div>
    </div>
  )
}
