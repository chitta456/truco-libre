// Voces armadas en un navegador de verdad (Playwright + Chromium): pone dos voces de prueba (tonos WAV, cada frase
// con su duración) en la web compilada y toca Ajustes › "Probar" (¡Quiero retruco!, asiento 2).
// Tiene que sonar el audio de la 2ª voz, sin la voz del navegador; si a esa voz le falta la frase, la del navegador.
// Al terminar deja voces.json como estaba.
// Uso (necesita playwright instalado):
//   npx vite build --outDir /tmp/e2e && npx vite preview --outDir /tmp/e2e --port 4173 &
//   OUT=/tmp/e2e node e2e/voces.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:4173/';
const OUT = process.env.OUT || '/tmp/e2e';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!ok) fails.push(name); };

// Las frases, de la tabla de docs/VOCES.md (cantos.test.ts controla que sea la misma lista que cantos.ts).
const doc = fs.readFileSync(path.join(__dirname, '../docs/VOCES.md'), 'utf8');
const ids = [...doc.matchAll(/^\| `([a-z0-9-]+)\.mp3` \|/gm)].map((m) => m[1]);
if (ids.length !== 33) throw new Error(`docs/VOCES.md: ${ids.length} frases`);
const VOCES = ['prueba-1', 'prueba-2'];
/** Cada frase de cada voz dura distinto: así se sabe cuál sonó. */
const dur = (v, j) => 0.25 + 0.01 * j + 0.4 * v;

function wav(seconds) {
  const rate = 24000;
  const n = Math.round(seconds * rate);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(3000 * Math.sin((2 * Math.PI * 220 * i) / rate)), 44 + i * 2);
  return b;
}

const dir = path.join(OUT, 'voces');
const original = fs.readFileSync(path.join(dir, 'voces.json'));
function setUp(missing = []) {
  fs.writeFileSync(path.join(dir, 'voces.json'), JSON.stringify({ voces: VOCES }));
  VOCES.forEach((v, i) => {
    fs.mkdirSync(path.join(dir, v), { recursive: true });
    const frases = {};
    ids.forEach((id, j) => {
      if (missing.includes(`${v}/${id}`)) return;
      frases[id] = `${id}.wav`;
      fs.writeFileSync(path.join(dir, v, `${id}.wav`), wav(dur(i, j)));
    });
    fs.writeFileSync(path.join(dir, v, 'voz.json'), JSON.stringify({ nombre: v, frases }));
  });
}

async function probar(browser) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 780 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.__starts = [];
    window.__said = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) {
      window.__starts.push({ d: this.buffer ? this.buffer.duration : 0, rate: this.playbackRate.value });
      return start.apply(this, a);
    };
    if (window.speechSynthesis) {
      const speak = speechSynthesis.speak.bind(speechSynthesis);
      speechSynthesis.speak = (u) => { window.__said.push(u.text); return speak(u); };
    }
  });
  await p.goto(BASE);
  await p.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('truco-libre/v1/novedades', JSON.stringify({ visto: '99.0.0' }));
    localStorage.setItem('truco-libre/v1/sound', JSON.stringify({ muted: false, music: false, musicVolume: 0, sfx: true, sfxVolume: 0.6, voice: true }));
  });
  await p.reload();
  await sleep(600);
  await p.getByRole('button', { name: 'Ajustes' }).click(); // primer toque: baja las voces
  await sleep(800);
  await p.getByRole('button', { name: 'Probar', exact: true }).click();
  await sleep(1500);
  // El primer toque hace decir algo mudo a la voz del navegador (iPhone): eso no es un canto.
  const r = await p.evaluate(() => ({ starts: window.__starts, said: window.__said.filter((t) => t.trim()) }));
  await ctx.close();
  return { ...r, errors };
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const retruco = ids.indexOf('retruco');
    setUp();
    let r = await probar(browser).catch((e) => ({ starts: [], said: [], errors: [String(e).split('\n')[0]] }));
    const want = dur(1, retruco);
    check('suena el audio de la 2ª voz (asiento 2)', r.starts.some((s) => Math.abs(s.d - want) < 0.003 && s.rate === 1), JSON.stringify(r.starts));
    check('sin la voz del navegador', r.said.length === 0, JSON.stringify(r.said));
    check('sin errores en la página', r.errors.length === 0, r.errors.join(' | '));

    setUp(['prueba-2/retruco']);
    r = await probar(browser).catch((e) => ({ starts: [], said: [], errors: [String(e).split('\n')[0]] }));
    check('si a esa voz le falta la frase: la voz del navegador', r.said.includes('¡Quiero retruco!'), JSON.stringify(r.said));
    check('y ningún audio de voz', !r.starts.some((s) => s.d >= 0.25 && s.d < 1.2), JSON.stringify(r.starts));
  } finally {
    fs.writeFileSync(path.join(dir, 'voces.json'), original);
    for (const v of VOCES) fs.rmSync(path.join(dir, v), { recursive: true, force: true });
    await browser.close();
  }
  console.log(fails.length ? `FALLAS: ${fails.length}` : 'TODO OK');
  process.exit(fails.length ? 1 : 0);
})();
