import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'

import { AuthProvider } from '../auth/AuthContext'

export function renderWithProviders(ui: ReactElement, { route = '/' }: { route?: string } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const result = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { ...result, client }
}

type Handler = (url: string, init?: RequestInit) => { status?: number; body: unknown } | undefined

/** Replace fetch with a router over path suffixes. Returns the vi mock for call assertions. */
export function mockApi(routes: Record<string, unknown | Handler>) {
  const fn = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = new URL(url).pathname + new URL(url).search
    const key = Object.keys(routes).find((k) => {
      const [m, p] = k.includes(' ') ? k.split(' ') : ['GET', k]
      return m === method && (path === p || new URL(url).pathname === p)
    })
    if (!key) return new Response(JSON.stringify({ error: 'not_found' }), { status: 404 })
    const value = routes[key]
    const isResponseSpec = (v: unknown): v is { status: number; body: unknown } =>
      !!v && typeof v === 'object' && 'status' in v && 'body' in v
    const out = typeof value === 'function'
      ? (value as Handler)(url, init)
      : isResponseSpec(value) ? value : { body: value }
    return new Response(JSON.stringify(out?.body ?? {}), {
      status: out?.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  return fn
}
