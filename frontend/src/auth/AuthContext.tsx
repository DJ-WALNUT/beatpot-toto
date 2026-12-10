import { createContext, useContext, useState, type ReactNode } from 'react'

const TOKEN_KEY = 'bt_token'

interface AuthState {
  token: string | null
}

const AuthContext = createContext<AuthState>({ token: null })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY))
  return <AuthContext.Provider value={{ token }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
