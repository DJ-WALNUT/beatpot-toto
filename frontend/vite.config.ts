/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

/** Production builds must know where the API and the site live; nothing silently falls back to localhost. */
const REQUIRED_IN_PRODUCTION = {
  VITE_API_BASE_URL: 'a production build would point at localhost',
  VITE_SITE_URL: 'link previews (Open Graph) need the absolute site address, e.g. https://toto.example.com',
}

export default defineConfig(({ command, mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  if (command === 'build' && mode === 'production') {
    for (const [key, why] of Object.entries(REQUIRED_IN_PRODUCTION)) {
      if (!env[key]) throw new Error(`${key} is not set: ${why}. Set it in Cloudflare Pages (or .env.production).`)
    }
  }
  // dev/test: give the Open Graph placeholders a harmless local value
  if (!env.VITE_SITE_URL) process.env.VITE_SITE_URL = 'http://localhost:5173'

  return {
    plugins: [react()],
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: false,
    },
  }
})
