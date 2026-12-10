import { Navigate, Route, Routes } from 'react-router'

import { useAuth } from './auth/AuthContext'
import LoginPage from './pages/LoginPage'

export default function App() {
  const { token } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="*" element={token ? <div /> : <Navigate to="/login" replace />} />
    </Routes>
  )
}
