import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  worker: {
    format: 'es',
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('real-world-db.json')) return 'real-world-db';
          if (id.includes('legacy-uefa-hydration.json')) return 'legacy-uefa-hydration';
          if (id.includes('datapack-runtime-data.json')) return 'datapack-runtime-data';
          if (id.includes('season-26-27-overlay') || id.includes('season-2026-27-reconciler')) {
            return 'season-db-26-27';
          }
          if (id.includes('season-25-26-overlay')) {
            return 'season-db-25-26';
          }
          if (id.includes('season-20-overlay')) return 'season-db-20';
          if (id.includes('season-15-overlay')) return 'season-db-15';
          if (id.includes('season-10-overlay')) return 'season-db-10';
          if (id.includes('season-05-overlay')) return 'season-db-05';
          if (id.includes('season-00-overlay')) return 'season-db-00';
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/motion/') || id.includes('node_modules/framer-motion/')) {
            return 'vendor-motion';
          }
          if (id.includes('node_modules/lucide-react/')) return 'vendor-icons';
          return undefined;
        },
      },
    },
  },
});
