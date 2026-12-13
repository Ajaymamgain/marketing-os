import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    build: {
      rolldownOptions: {
        input: {
          app: path.resolve(import.meta.dirname, 'index.html'),
          conversionSimulator: path.resolve(import.meta.dirname, 'conversion-simulator.html'),
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/v1': {
          target: process.env.DUAL_MOTION_URL || 'http://127.0.0.1:8000',
          changeOrigin: true,
        },
        '/healthz': {
          target: process.env.DUAL_MOTION_URL || 'http://127.0.0.1:8000',
          changeOrigin: true,
        },
        '/readyz': {
          target: process.env.DUAL_MOTION_URL || 'http://127.0.0.1:8000',
          changeOrigin: true,
        },
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâ€”file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
