import { Route, Routes } from 'react-router'

import { useAuth } from './auth/AuthContext'
import RequireAuth from './components/RequireAuth'
import ChangePasswordPage from './pages/ChangePasswordPage'
import LoginPage from './pages/LoginPage'

function Home() {
  const { user } = useAuth()
  return <main className="num">{user?.balance.toLocaleString('ko-KR')}</main>
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/change-password" element={<RequireAuth><ChangePasswordPage /></RequireAuth>} />
      <Route path="*" element={<RequireAuth><Home /></RequireAuth>} />
    </Routes>
  )
}
