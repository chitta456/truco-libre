import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

/** Arma e2e/amigos-server.ts en un solo archivo para Node (OUT_DIR, por defecto /tmp/amigos-server). */
export default defineConfig({
  publicDir: false,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    ssr: true,
    outDir: process.env.OUT_DIR || '/tmp/amigos-server',
    emptyOutDir: true,
    minify: false,
    target: 'node22',
    rolldownOptions: {
      input: fileURLToPath(new URL('./amigos-server.ts', import.meta.url)),
      output: { format: 'es', entryFileNames: 'amigos-server.mjs' },
    },
  },
});
