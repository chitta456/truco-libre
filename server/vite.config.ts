import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/** Arma el Worker en un solo archivo (server/worker.js), sin dependencias, para pegarlo en el panel de Cloudflare. */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: fileURLToPath(new URL('.', import.meta.url)),
    emptyOutDir: false,
    minify: false,
    target: 'es2022',
    lib: {
      entry: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
      formats: ['es'],
      fileName: () => 'worker.js',
    },
  },
});
