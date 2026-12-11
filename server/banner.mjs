// Le pone un aviso arriba a server/worker.js: es generado, no se edita a mano.
import { readFileSync, writeFileSync } from 'node:fs';
const file = new URL('./worker.js', import.meta.url);
const code = readFileSync(file, 'utf8');
const banner = '// ARCHIVO GENERADO con `npm run build:server` desde server/src/. No editarlo: se pega entero en el panel de Cloudflare.\n';
writeFileSync(file, code.startsWith('// ARCHIVO GENERADO') ? code : banner + code);
