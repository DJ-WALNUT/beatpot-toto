/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ command, mode }) => {
  if (command === 'build' && mode === 'production' && !loadEnv(mode, process.cwd(), '').VITE_API_BASE_URL && !process.env.VITE_API_BASE_URL) {
    throw new Error('VITE_API_BASE_URL is not set: a production build would point at localhost. Set it in Cloudflare Pages (or .env.production).')
  }
  return {
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
  }
})
