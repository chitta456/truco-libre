import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

/** Arma el Worker en un solo archivo (server/worker.js), sin dependencias, para pegarlo en el panel de Cloudflare. */
export default defineConfig({
  publicDir: false,
  // La versión que publica GET /version como la última lanzada (src/compat.ts APP_VERSION).
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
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
