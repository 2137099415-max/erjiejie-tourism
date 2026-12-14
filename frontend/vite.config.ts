import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const BACKEND = 'http://127.0.0.1:8787';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: '127.0.0.1',
    proxy: {
      // 所有后端接口统一转发，避免跨域
      '/api': { target: BACKEND, changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') },
      '/tile': { target: BACKEND, changeOrigin: true },
      '/weather': { target: BACKEND, changeOrigin: true },
      '/route': { target: BACKEND, changeOrigin: true },
      '/search': { target: BACKEND, changeOrigin: true },
      '/itinerary': { target: BACKEND, changeOrigin: true },
      '/health': { target: BACKEND, changeOrigin: true }
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
});