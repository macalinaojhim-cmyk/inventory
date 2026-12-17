import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Allow the Arena preview host (and any other dev host) through Vite's
    // host check so the live preview loads.
    allowedHosts: true,
    // Dev-only proxy mirroring the vercel.json rewrite: the client calls
    // relative `/api/*` URLs (VITE_API_URL=/api), and the dev server forwards
    // them to the local backend. Production builds are unaffected — Vercel
    // handles /api via vercel.json instead.
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
