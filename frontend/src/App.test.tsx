import { screen } from '@testing-library/react'
import { expect, test } from 'vitest'

import App from './App'
import { renderWithProviders } from './test/render'

test('renders login when signed out', async () => {
  renderWithProviders(<App />, { route: '/' })
  expect(await screen.findByRole('heading', { name: /BEATOTOPOT/ })).toBeInTheDocument()
  expect(screen.getByText('비토토팟')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '로그인' })).toBeInTheDocument()
})
