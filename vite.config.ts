import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';
import { createApi } from './src/api';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'sethu-api',
      configureServer(server) {
        server.middlewares.use('/api', createApi());
      },
      configurePreviewServer(server) {
        server.middlewares.use('/api', createApi());
      },
    },
  ],
  resolve: { alias: { '@': path.resolve(__dirname, '.') } },
  server: { hmr: process.env.DISABLE_HMR !== 'true' },
});
