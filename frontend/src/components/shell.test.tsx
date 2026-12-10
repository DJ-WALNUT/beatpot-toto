import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { expect, test, vi } from 'vitest'

import BottomNav from './BottomNav'
import FlapNumber from './FlapNumber'
import GameTabs from './GameTabs'
import TokenBalance from './TokenBalance'

function cells(container: HTMLElement) {
  return container.querySelectorAll('[data-cell]')
}

test('flap number renders one cell per character and exposes the full value accessibly', () => {
  const { container } = render(<FlapNumber value="×1.78" />)
  expect(cells(container)).toHaveLength(5)
  expect(screen.getByText('×1.78')).toHaveClass('sr-only')
})

test('flap number animates only changed cells', () => {
  const { container, rerender } = render(<FlapNumber value="×1.78" />)
  expect(container.querySelectorAll('[data-flipping="true"]')).toHaveLength(0)
  rerender(<FlapNumber value="×1.92" />)
  expect(container.querySelectorAll('[data-flipping="true"]')).toHaveLength(2)
})

test('flap number swaps instantly under reduced motion', () => {
  vi.spyOn(window, 'matchMedia').mockImplementation((q: string) => ({
    matches: q.includes('reduce'), media: q, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
    dispatchEvent: () => false,
  }) as MediaQueryList)
  const { container, rerender } = render(<FlapNumber value="×1.78" />)
  rerender(<FlapNumber value="×1.92" />)
  expect(container.querySelectorAll('[data-flipping="true"]')).toHaveLength(0)
  expect(screen.getByText('×1.92')).toBeInTheDocument()
})

test('flap trend shows an up marker then clears', () => {
  vi.useFakeTimers()
  render(<FlapNumber value="×1.92" trend="up" />)
  expect(screen.getByLabelText('배당 오름')).toBeInTheDocument()
  act(() => { vi.advanceTimersByTime(2100) })
  expect(screen.queryByLabelText('배당 오름')).not.toBeInTheDocument()
  vi.useRealTimers()
})

function Where() {
  const loc = useLocation()
  return <output data-testid="loc">{loc.search}</output>
}

test('game tabs default to sdvx and update ?game=', async () => {
  render(
    <MemoryRouter initialEntries={['/']}>
      <GameTabs />
      <Where />
    </MemoryRouter>,
  )
  expect(screen.getByRole('tab', { name: 'SDVX' })).toHaveAttribute('aria-selected', 'true')
  await userEvent.click(screen.getByRole('tab', { name: 'DDR' }))
  expect(screen.getByTestId('loc')).toHaveTextContent('?game=ddr')
  expect(screen.getByRole('tab', { name: 'DDR' })).toHaveAttribute('aria-selected', 'true')
})

test('bottom nav hides 관리 for non-admin', () => {
  const { rerender } = render(<MemoryRouter><BottomNav isAdmin={false} /></MemoryRouter>)
  expect(screen.queryByRole('link', { name: /관리/ })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: /내 베팅/ })).toBeInTheDocument()
  rerender(<MemoryRouter><BottomNav isAdmin /></MemoryRouter>)
  expect(screen.getByRole('link', { name: /관리/ })).toBeInTheDocument()
})

test('token balance shows formatted balance', () => {
  render(<TokenBalance balance={10000} />)
  expect(screen.getByText('10,000')).toBeInTheDocument()
})
