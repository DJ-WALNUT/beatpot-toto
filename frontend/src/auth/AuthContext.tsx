import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'

import { api, getToken, resetUnauthorized, setOnUnauthorized, setToken } from '../lib/api'
import type { User } from '../lib/types'

interface AuthState {
  token: string | null
  user: User | null
  loading: boolean
  /** /api/me failed for a reason other than a lost session (server down, network) */
  unreachable: boolean
  login: (username: string, password: string) => Promise<void>
  changePassword: (current: string, next: string) => Promise<void>
  logout: () => void
  refreshMe: () => Promise<unknown>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setTokenState] = useState<string | null>(() => getToken())
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const logout = useCallback(() => {
    setToken(null)
    setTokenState(null)
    queryClient.clear()
    navigate('/login', { replace: true })
  }, [navigate, queryClient])

  // one handler for the app's lifetime; a ref keeps navigate current without re-registering
  const navigateRef = useRef(navigate)
  navigateRef.current = navigate
  useEffect(() => {
    setOnUnauthorized(() => {
      setTokenState(null)
      queryClient.clear()
      navigateRef.current('/login', { replace: true })
    })
    resetUnauthorized()
  }, [queryClient])

  const me = useQuery({
    queryKey: ['me', token],
    queryFn: () => api.me().then((r) => r.user),
    enabled: !!token,
  })

  const adopt = useCallback(
    (newToken: string, user: User) => {
      setToken(newToken)
      resetUnauthorized()
      queryClient.setQueryData(['me', newToken], user)
      setTokenState(newToken)
    },
    [queryClient],
  )

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await api.login(username, password)
      adopt(res.token, res.user)
      navigate(res.user.must_change_password ? '/change-password' : '/', { replace: true })
    },
    [adopt, navigate],
  )

  const changePassword = useCallback(
    async (current: string, next: string) => {
      const res = await api.changePassword(current, next)
      adopt(res.token, res.user)
      navigate('/', { replace: true })
    },
    [adopt, navigate],
  )

  const value = useMemo<AuthState>(
    () => ({
      token,
      user: me.data ?? null,
      loading: !!token && me.isPending,
      unreachable: !!token && me.isError,
      login,
      changePassword,
      logout,
      refreshMe: () => me.refetch(),
    }),
    [token, me, login, changePassword, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
