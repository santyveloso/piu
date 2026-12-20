import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Para testes, dá para apontar a outra API sem tocar nos dados da app a sério.
const api = process.env.PIU_API ?? 'http://127.0.0.1:8000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: api,
        changeOrigin: true,
      },
      '/health': {
        target: api,
        changeOrigin: true,
      },
    },
  },
});
