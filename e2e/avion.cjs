// Modo avión DE VERDAD en una partida en red 1 contra 1 (18/12/2026, Adriano: con el iPhone que creó la sala en modo
// avión, la partida no se reconectaba nunca y la PC no se enteraba del corte).
// El anfitrión corre en un Chromium aparte, como otro usuario de Linux, y se le corta la red con iptables (solo queda
// el puerto con el que Playwright lo maneja); además se le cierra la conexión con el servidor de encuentro, como hace
// iOS al poner el modo avión. El servidor no se entera (como el de PeerJS, que la guarda hasta 90 s).
// SOLO en un contenedor Linux con root (crea el usuario "avion" y toca iptables); no corre en CI.
// Uso:
//   node e2e/mini-peer.cjs &
//   VITE_PEER_HOST=localhost VITE_PEER_PORT=9000 npx vite build --outDir /tmp/e2e && npx vite preview --outDir /tmp/e2e --port 4175 &
//   BASE=http://localhost:4175/ node e2e/avion.cjs
// Con el servidor propio además del de respaldo (0.3.0): build con VITE_FEEDBACK_URL=http://localhost:8788, ese servidor
// andando con ORIGINS=http://localhost:4175, y ENCUENTRO=9000,8788.
const { chromium } = require('playwright');
const { execSync, spawn } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:4175/';
const CHROME = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const USER = 'avion';
const CDP = 9333;
/** Puertos de los servidores de encuentro (con el propio, también el de e2e/amigos-server.ts: ENCUENTRO=9000,8788). */
const PORTS = (process.env.ENCUENTRO || '9000').split(',');
const OFF_MS = Number(process.env.OFF_MS || 20000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (c) => execSync(c, { stdio: 'pipe' }).toString();
const fails = [];
const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!ok) fails.push(name); };
const net = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('truco-libre/v1/net') || 'null'));
const banner = (p) => p.locator('.net-banner').textContent({ timeout: 300 }).catch(() => '');
/** Cuánto tarda en cumplirse (o null). */
async function until(fn, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return Date.now() - t0; await sleep(250); }
  return null;
}

async function fresh(browser) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 780 } });
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('truco-libre/v1/prefs', JSON.stringify({ confirmPlay: false }));
    localStorage.setItem('truco-libre/v1/novedades', JSON.stringify({ visto: '99.0.0' }));
    localStorage.setItem('truco-libre/v1/sound', JSON.stringify({ muted: true, music: false, musicVolume: 0, sfx: false, sfxVolume: 0, voice: false }));
  });
  await page.reload();
  await sleep(600);
  return page;
}
/** Una jugada si le toca a esta pantalla. */
async function step(p) {
  const next = p.getByRole('button', { name: /^(Siguiente mano|Revancha)$/ });
  if (await next.count()) { if (await next.first().isEnabled()) { await next.first().click().catch(() => {}); return true; } return false; }
  const cards = p.locator('.card-hand.selectable');
  const n = await cards.count();
  if (n) { await cards.nth(Math.floor(Math.random() * n)).click().catch(() => {}); return true; }
  const btns = p.locator('.actions .btn:not([disabled]):not(.btn-mazo)');
  if (await btns.count()) { await btns.first().click().catch(() => {}); return true; }
  return false;
}

let uid = null;
// En modo avión las conexiones nuevas fallan enseguida (no hay red): TCP se rechaza al toque; lo demás (WebRTC) se pierde.
const rules = () => [
  `-m owner --uid-owner ${uid} -p tcp --sport ${CDP} -j ACCEPT`,
  `-m owner --uid-owner ${uid} -p tcp -j REJECT --reject-with tcp-reset`,
  `-m owner --uid-owner ${uid} -j DROP`,
];
function airplaneOn() {
  // De abajo para arriba: la excepción queda primera.
  for (const r of [...rules()].reverse()) sh(`iptables -I OUTPUT ${r}`);
  // El socket con el servidor de encuentro se cierra del lado del "celular" (el aviso no sale: está cortado).
  for (const line of sh(`ss -tnpe`).split('\n')) {
    const m = line.match(/\s(\S+):(\d+)\s+\S+:(\d+)\s.*uid:(\d+)/);
    if (m && PORTS.includes(m[3]) && m[4] === String(uid)) sh(`ss -K -tn 'sport = :${m[2]} and dport = :${m[3]}'`);
  }
}
function airplaneOff() {
  for (const r of rules()) { try { sh(`iptables -D OUTPUT ${r}`); } catch {} }
}

(async () => {
  try { sh(`id -u ${USER}`); } catch { sh(`useradd -M -s /usr/sbin/nologin ${USER}`); }
  uid = sh(`id -u ${USER}`).trim();
  sh(`rm -rf /tmp/avion-prof && mkdir -p /tmp/avion-prof && chown ${USER} /tmp/avion-prof`);
  const chrome = spawn('su', [USER, '-s', '/bin/sh', '-c', `${CHROME} --headless=new --no-sandbox --disable-gpu --remote-debugging-port=${CDP} --user-data-dir=/tmp/avion-prof about:blank`], { stdio: ['ignore', 'ignore', require('fs').openSync('/tmp/avion-chrome.log', 'w')], detached: true });
  let hostBrowser = null;
  for (let i = 0; i < 40 && !hostBrowser; i++) { await sleep(250); hostBrowser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP}`).catch(() => null); }
  const guestBrowser = await chromium.launch();
  try {
    const host = await fresh(hostBrowser);
    const guest = await fresh(guestBrowser);
    await host.evaluate(() => localStorage.setItem('truco-libre/v1/prefs', JSON.stringify({ confirmPlay: false, name: 'Ana' })));
    await host.getByRole('button', { name: /Con amigos/ }).click();
    await host.getByRole('button', { name: 'Crear sala' }).click();
    await host.locator('.room-code').waitFor({ timeout: 15000 });
    const code = (await host.locator('.room-code').textContent()).trim();
    await guest.goto(BASE + '?sala=' + code);
    await sleep(600);
    await guest.locator('.lobby input').fill('Beto');
    await guest.getByRole('button', { name: 'Entrar' }).click();
    await guest.locator('.game').waitFor({ timeout: 20000 });
    await host.locator('.game').waitFor({ timeout: 20000 });
    for (let i = 0; i < 6; i++) { await step(host); await step(guest); await sleep(250); }
    check('antes: juegan sin cartel de corte', !(await banner(host)) && !(await banner(guest)));

    airplaneOn();
    const offAt = Date.now();
    const hostName = (await net(guest))?.game?.config?.playerNames?.[0] ?? '';
    // Lo que no veía Adriano en la PC: que el otro se cortó.
    const gSees = await until(async () => /Se cortó la conexión con/.test(await banner(guest)), OFF_MS);
    check('la PC (invitado) ve que se cortó el otro, con su nombre', gSees !== null && (await banner(guest)).includes(hostName), gSees === null ? 'nunca' : `${(gSees / 1000).toFixed(1)} s: "${await banner(guest)}"`);
    const hSees = await until(async () => /Se cortó la conexión con/.test(await banner(host)), Math.max(1000, OFF_MS - (Date.now() - offAt)));
    check('el del modo avión (anfitrión) ve que se cortó', hSees !== null, hSees === null ? 'nunca' : `${((Date.now() - offAt) / 1000).toFixed(1)} s`);
    await sleep(Math.max(0, OFF_MS - (Date.now() - offAt)));

    airplaneOff();
    // Lo que le pasó a Adriano: después de sacar el modo avión seguía el cartel y no volvía.
    const onAt = Date.now();
    const seen = { host: null, guest: null };
    const back = await until(async () => {
      for (const [k, p] of [['host', host], ['guest', guest]]) if (seen[k] === null && !(await banner(p))) seen[k] = Date.now() - onAt;
      return seen.host !== null && seen.guest !== null;
    }, 45000);
    const secs = (ms) => (ms === null ? 'nunca' : `${(ms / 1000).toFixed(1)} s`);
    check('al sacar el modo avión vuelven a jugar solos (sin cartel en ninguno)', back !== null, `anfitrión ${secs(seen.host)}, invitado ${secs(seen.guest)}`);
    check('la sala sigue con el mismo código', (await net(host))?.net?.code === code, `${(await net(host))?.net?.code} / ${code}`);
    const before = (await net(host))?.game?.hand;
    let moved = false;
    for (let i = 0; i < 40 && !moved; i++) {
      await step(host); await step(guest); await sleep(300);
      const h = (await net(host))?.game?.hand;
      moved = !!h && JSON.stringify(h) !== JSON.stringify(before);
    }
    await sleep(1000);
    const hh = (await net(host))?.game?.hand?.number;
    const gh = (await net(guest))?.game?.hand?.number;
    check('después del corte la partida sigue y están sincronizados', moved && hh === gh, `mano host ${hh}, invitado ${gh}`);
  } finally {
    airplaneOff();
    await guestBrowser.close().catch(() => {});
    await hostBrowser?.close().catch(() => {});
    try { process.kill(-chrome.pid, 'SIGKILL'); } catch {}
    try { sh(`pkill -u ${USER} chrome`); } catch {}
  }
  console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { airplaneOff(); console.error(e); process.exit(2); });
