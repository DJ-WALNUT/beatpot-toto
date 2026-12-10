import { Outlet } from 'react-router'

import { useAuth } from '../auth/AuthContext'
import styles from './AppLayout.module.css'
import BottomNav from './BottomNav'
import TopBar from './TopBar'

export default function AppLayout() {
  const { user } = useAuth()
  return (
    <div className={styles.shell}>
      <TopBar />
      <BottomNav isAdmin={!!user?.is_admin} />
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  )
}
