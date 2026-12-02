import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base: './' 是关键 —— Capacitor 用 file:// / https://localhost 加载本地资源
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    target: 'es2020',
    assetsInlineLimit: 0,
  },
  server: {
    host: true,
    port: 5173,
  },
})
