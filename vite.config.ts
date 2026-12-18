import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/** Commit del build (en GitHub Actions viene en GITHUB_SHA; en la web de prueba, BUILD_SHA), para saber de qué versión es un reporte. */
function buildId(): string {
  const sha = process.env.BUILD_SHA || process.env.GITHUB_SHA;
  if (sha) return sha.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'local';
  }
}

const BUILD_ID = buildId();

/**
 * version.json en la web publicada: la app lo compara con su commit al volver y se recarga si cambió (desde el ícono del
 * iPhone, iOS retoma la página vieja en memoria; ver src/webUpdate.ts).
 */
const versionFile = {
  name: 'version-json',
  generateBundle(this: { emitFile(f: { type: 'asset'; fileName: string; source: string }): void }) {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID, version: pkg.version }) });
  },
};

export default defineConfig({
  plugins: [react(), versionFile],
  // Rutas relativas: funciona en GitHub Pages (/truco-libre/) y abriendo el build localmente.
  base: './',
  build: {
    // Dos páginas: el juego y la de borrar la cuenta (la pide Google Play; se sirve en /borrar-cuenta/).
    rolldownOptions: {
      input: { main: 'index.html', borrar: 'borrar-cuenta/index.html' },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
});
