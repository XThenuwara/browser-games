import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// BASE_PATH is the folder the site is served from: "/my-repo" on a GitHub
// project page, empty or "/" at a domain root. Slashes are added when missing.
function basePath(value = '') {
  const inner = value.replace(/^\/+|\/+$/g, '')
  return inner ? `/${inner}/` : '/'
}

export default defineConfig({
  base: basePath(process.env.BASE_PATH),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    maxWorkers: 2,
    // Building whole 3D scenes takes over 5 s while other work keeps the computer busy.
    testTimeout: 30_000,
  },
})
