import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('src/data/') || id.includes('src\\data\\')) {
            return 'catalog-data';
          }
          return undefined;
        },
      },
    },
  },
});
