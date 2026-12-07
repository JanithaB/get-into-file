import { copyFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

function pagesFallback(): Plugin {
  return {
    name: 'pages-spa-fallback',
    apply: 'build',
    closeBundle() {
      const dist = new URL('dist/', import.meta.url)
      copyFileSync(new URL('index.html', dist), new URL('404.html', dist))
    }
  }
}

export default defineConfig({
  base: process.env.PAGES_BASE || '/',
  plugins: [react(), pagesFallback()],
  envDir: fileURLToPath(new URL('../..', import.meta.url)),
  server: {
    port: 5173
  }
})
