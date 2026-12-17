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
