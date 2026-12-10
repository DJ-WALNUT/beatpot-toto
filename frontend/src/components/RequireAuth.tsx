import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'

import { useAuth } from '../auth/AuthContext'
import EmptyState from './EmptyState'
import Unreachable from './Unreachable'

export default function RequireAuth({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { token, user, loading, unreachable, refreshMe } = useAuth()
  const location = useLocation()

  if (!token) return <Navigate to="/login" replace />
  if (unreachable) return <Unreachable onRetry={() => refreshMe()} />
  if (loading || !user) return <div aria-busy="true" />
  if (user.must_change_password && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />
  }
  if (admin && !user.is_admin) {
    return <EmptyState title="관리자만 볼 수 있어요" body="관리자 계정으로 로그인해 주세요." />
  }
  return <>{children}</>
}
