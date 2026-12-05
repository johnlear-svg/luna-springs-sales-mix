import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

export default defineConfig({
  root: path.dirname(fileURLToPath(import.meta.url)),
  base: '/sales/',
  plugins: [react()],
  resolve: {
    alias: {
      '@weekly': path.join(rootDir, 'src'),
      '@year': path.join(rootDir, 'year-compare/src'),
    },
  },
  build: {
    outDir: path.join(rootDir, 'homepage-module/dist'),
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    proxy: {
      '/sales/api': {
        target: 'http://127.0.0.1:4177',
        changeOrigin: true,
      },
    },
  },
})
