import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: path.resolve(import.meta.dirname, '..'), // use the repo-root .env
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  server: {
    port: 5173, // must match the authorized origin in Google Cloud
    strictPort: true,
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
});
