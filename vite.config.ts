import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

export default defineConfig(({ mode }) => {
  // Khi "npm run dev": chuyển tiếp API sang bộ Docker đang chạy, nên không cần mở CORS
  const env = loadEnv(mode, process.cwd(), '')
  const mayChu = `http://localhost:${env.CONG || 8686}`
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { port: 5173, host: '127.0.0.1', proxy: { '/auth/v1': mayChu, '/rest/v1': mayChu } },
    build: { chunkSizeWarningLimit: 1200 },
  }
})
