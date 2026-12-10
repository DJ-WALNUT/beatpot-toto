import { Route, Routes } from 'react-router'

import AppLayout from './components/AppLayout'
import EmptyState from './components/EmptyState'
import RequireAuth from './components/RequireAuth'
import ChangePasswordPage from './pages/ChangePasswordPage'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/change-password" element={<RequireAuth><ChangePasswordPage /></RequireAuth>} />
      <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
        <Route index element={<HomePage />} />
        <Route path="*" element={<EmptyState title="없는 페이지예요" />} />
      </Route>
    </Routes>
  )
}
