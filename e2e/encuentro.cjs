// Juego en red con el servidor de encuentro propio y TURN (0.3.0, docs/PLAN-0.3.0.md), de punta a punta: por el propio,
// con el propio caído (antes y en medio de la partida), con el de respaldo caído, por TURN de verdad (coturn) y contra
// versiones anteriores, que tienen que poder jugar con esta. Levanta y corta sola todos los servidores.
// Uso (necesita playwright; para el TURN, turnserver: apt-get install coturn):
//   npx vite build -c e2e/amigos-server.config.ts
//   VITE_FEEDBACK_URL=http://localhost:8798 VITE_PEER_HOST=localhost VITE_PEER_PORT=9100 npx vite build --outDir /tmp/e2e-encuentro
//   node e2e/encuentro.cjs
// SOLO_VIEJAS=1 saltea el resto. Contra versiones viejas: OLD="nombre=carpeta,…" con builds de esas versiones hechas con las mismas variables.
const { chromium } = require('playwright');
const { spawn, execSync } = require('child_process');
const os = require('os');
const DIST = process.env.DIST || '/tmp/e2e-encuentro';
const SERVER_JS = process.env.SERVER_JS || '/tmp/amigos-server/amigos-server.mjs';
const OLD = (process.env.OLD || '').split(',').filter(Boolean).map((x) => x.split('='));
const SERVER = 'http://localhost:8798';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!ok) fails.push(name); };
async function until(fn, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await Promise.resolve(fn()).catch(() => false)) return Date.now() - t0; await sleep(150); }
  return null;
}
const secs = (ms) => (ms === null ? 'nunca' : `${(ms / 1000).toFixed(1)} s`);

const kids = new Set();
function run(cmd, args, env = {}) {
  const k = spawn(cmd, args, { stdio: 'ignore', env: { ...process.env, ...env } });
  kids.add(k);
  k.on('exit', () => kids.delete(k));
  return k;
}
const stop = (k) => new Promise((ok) => { if (k.exitCode !== null) return ok(); k.once('exit', ok); k.kill('SIGKILL'); });
const up = (url) => until(async () => !!(await fetch(url)), 20000);
const backup = () => run('node', [__dirname + '/mini-peer.cjs'], { PORT: '9100' });
const own = (on) => fetch(`${SERVER}/encuentro?on=${on ? 1 : 0}`);
const page = (dir, port) => run('node', [__dirname + '/../node_modules/vite/bin/vite.js', 'preview', '--bypass-lock', '--outDir', dir, '--port', String(port), '--strictPort']);

const K = 'truco-libre/v1/';
/** Un jugador. relay: solo puede conectarse por TURN (como dos celulares con datos móviles). */
async function person(browser, name, { base = 'http://localhost:4180/', relay = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 780 }, deviceScaleFactor: 1 });
  ctx.setDefaultTimeout(8000);
  const p = await ctx.newPage();
  p.base = base;
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(`${name}: ${e.message}`));
  p.on('dialog', (d) => d.accept());
  await p.addInitScript((relay) => {
    const RTC = window.RTCPeerConnection;
    window.pcs = [];
    window.RTCPeerConnection = class extends RTC {
      constructor(c) { super(relay ? { ...c, iceTransportPolicy: 'relay' } : c); window.pcs.push(this); }
    };
    const WS = window.WebSocket;
    window.wss = [];
    window.WebSocket = class extends WS { constructor(u, x) { super(u, x); window.wss.push(this); } };
  }, relay);
  await p.goto(base);
  await p.evaluate(({ K, name }) => {
    localStorage.clear();
    localStorage.setItem(K + 'prefs', JSON.stringify({ confirmPlay: false, name }));
    localStorage.setItem(K + 'novedades', JSON.stringify({ visto: '99.0.0' }));
    localStorage.setItem(K + 'sound', JSON.stringify({ muted: true, music: false, musicVolume: 0, sfx: false, sfxVolume: 0, voice: false }));
  }, { K, name });
  await p.reload();
  await sleep(500);
  return p;
}
/** A qué servidores de encuentro está conectado ahora. */
const places = (p) => p.evaluate(() => window.wss.filter((w) => w.readyState === 1).map((w) => (w.url.includes('/sala/') ? 'propio' : w.url.includes(':9100') ? 'respaldo' : 'otro')).filter((x) => x !== 'otro').sort().join('+'));
/** Tipo de camino elegido por la conexión que está andando. */
const route = (p) => p.evaluate(async () => {
  for (const pc of window.pcs.filter((x) => x.connectionState === 'connected')) {
    const all = new Map();
    (await pc.getStats()).forEach((s) => all.set(s.id, s));
    const t = [...all.values()].find((s) => s.type === 'transport' && s.selectedCandidatePairId);
    const pair = t && all.get(t.selectedCandidatePairId);
    if (pair) return `${all.get(pair.localCandidateId)?.candidateType}/${all.get(pair.remoteCandidateId)?.candidateType}`;
  }
  return null;
});
const net = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), K + 'net');
const banner = (p) => p.locator('.net-banner').textContent({ timeout: 200 }).catch(() => '');
async function create(p) {
  await p.getByRole('button', { name: /Con amigos/ }).click();
  await p.getByRole('button', { name: 'Crear sala' }).click();
  await p.locator('.room-code').waitFor({ timeout: 25000 });
  return (await p.locator('.room-code').textContent()).trim();
}
async function join(p, code) {
  await p.goto(`${p.base}?sala=${code}`);
  await p.locator('.lobby input').waitFor({ timeout: 5000 });
  if (!(await p.locator('.lobby input').inputValue())) await p.locator('.lobby input').fill('Beto');
  await p.getByRole('button', { name: 'Entrar' }).click();
}
async function step(p) {
  const next = p.getByRole('button', { name: /^(Siguiente mano|Revancha)$/ });
  if (await next.count()) { if (await next.first().isEnabled()) await next.first().click({ timeout: 500 }).catch(() => {}); return; }
  const cards = p.locator('.card-hand.selectable');
  const n = await cards.count();
  if (n) return void (await cards.nth(Math.floor(Math.random() * n)).click({ timeout: 500 }).catch(() => {}));
  const btns = p.locator('.actions .btn:not([disabled]):not(.btn-mazo)');
  if (await btns.count()) await btns.first().click({ timeout: 500 }).catch(() => {});
}
/** ¿La partida avanza y los dos ven lo mismo? */
async function plays(a, b) {
  const hand = async (p) => JSON.stringify((await net(p))?.game?.hand ?? null);
  const before = await hand(a);
  let moved = false;
  for (let i = 0; i < 40 && !moved; i++) { await step(a); await step(b); await sleep(250); moved = (await hand(a)) !== before; }
  return moved && (await until(async () => (await net(a)).game.hand.number === (await net(b)).game.hand.number, 4000)) !== null;
}
const inGame = async (a, b, ms = 30000) => {
  const t0 = Date.now();
  const ok = await Promise.all([a, b].map((p) => p.locator('.game').waitFor({ timeout: ms }).then(() => true, () => false)));
  return ok.every(Boolean) ? Date.now() - t0 : null;
};
const bye = (...ps) => Promise.all(ps.map((p) => p.context().close()));

async function main() {
  const ip = Object.values(os.networkInterfaces()).flat().find((x) => x.family === 'IPv4' && !x.internal)?.address;
  let hasTurn = true;
  try { execSync('which turnserver'); } catch { hasTurn = false; }
  if (hasTurn)
    run('turnserver', ['-n', '--no-cli', '--no-tls', '--no-dtls', '--lt-cred-mech', '--realm=prueba', '--user=prueba:clave', '--listening-port=3479', `--listening-ip=${ip}`, `--relay-ip=${ip}`, '--pidfile=/tmp/turn-prueba.pid', '--log-file=/dev/null', '--userdb=/tmp/turn-prueba.db']);
  const ports = [4180, ...OLD.map((_, i) => 4181 + i)];
  const server = (turn) => run('node', [SERVER_JS], { PORT: '8798', ORIGINS: ports.map((x) => `http://localhost:${x}`).join(','), ...(turn ? { TURN_URL: `turn:${ip}:3479?transport=udp`, TURN_USER: 'prueba', TURN_PASS: 'clave' } : {}) });
  let srv = server(hasTurn);
  let mini = backup();
  page(DIST, 4180);
  OLD.forEach(([, dir], i) => page(dir, 4181 + i));
  await Promise.all([up(SERVER + '/version'), ...ports.map((x) => up(`http://localhost:${x}/`))]);
  const browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const errors = [];
  const people = async (o) => { const ps = [await person(browser, 'Ana', o), await person(browser, 'Beto', o)]; ps.forEach((p) => errors.push(p.errors)); return ps; };

  let a, b, code, ms;
  if (!process.env.SOLO_VIEJAS) {
    console.log('\n— Todo andando —');
    [a, b] = await people();
    code = await create(a);
    check('la sala queda en los dos servidores', (await until(async () => (await places(a)) === 'propio+respaldo', 5000)) !== null, await places(a));
    await join(b, code);
    ms = await inGame(a, b);
    check('el que entra lo hace por el propio', ms !== null && (await places(b)) === 'propio', `${secs(ms)}, ${await places(b)}`);
    check('juegan sincronizados', await plays(a, b));

    console.log('\n— Se cae el propio en medio de la partida —');
    await own(false);
    await sleep(6000);
    check('la partida sigue sin cartel', !(await banner(a)) && !(await banner(b)) && (await plays(a, b)));
    await b.reload();
    ms = await until(async () => (await b.locator('.game').count()) && !(await banner(b)) && !(await banner(a)) && (await places(b)) === 'respaldo', 30000);
    check('el que entró recarga la página y vuelve por el de respaldo', ms !== null, secs(ms));
    check('siguen jugando', await plays(a, b));
    await own(true);
    ms = await until(async () => (await places(a)) === 'propio+respaldo', 45000);
    check('cuando vuelve el propio, la sala se anota de nuevo', ms !== null, secs(ms));
    await a.reload();
    ms = await until(async () => (await a.locator('.game').count()) && !(await banner(a)) && !(await banner(b)) && (await a.evaluate(() => window.pcs.some((x) => x.connectionState === 'connected'))), 40000);
    check('el que creó la sala recarga y se vuelven a encontrar, con el mismo código', ms !== null && (await net(a)).net.code === code, secs(ms));
    check('y siguen jugando', await plays(a, b));
    await bye(a, b);

    console.log('\n— Con el propio caído desde antes —');
    await own(false);
    [a, b] = await people();
    code = await create(a);
    await join(b, code);
    ms = await inGame(a, b);
    check('crean, entran y juegan por el de respaldo', ms !== null && (await places(b)) === 'respaldo' && (await plays(a, b)), secs(ms));
    await bye(a, b);
    await own(true);

    console.log('\n— Con el de respaldo caído —');
    await stop(mini);
    [a, b] = await people();
    code = await create(a);
    await join(b, code);
    ms = await inGame(a, b);
    check('crean, entran y juegan por el propio', ms !== null && (await places(b)) === 'propio' && (await plays(a, b)), secs(ms));
    await bye(a, b);
    mini = backup();
    await sleep(500);

    console.log('\n— Código equivocado —');
    a = await person(browser, 'Ana');
    await join(a, 'ZZZZZ');
    ms = await until(async () => (await a.getByText(/No se encontró la sala ZZZZZ/).count()) > 0, 15000);
    check('avisa que no existe', ms !== null, secs(ms));
    await bye(a);

    console.log('\n— Datos móviles: solo por TURN —');
    if (hasTurn) {
      [a, b] = await people({ relay: true });
      code = await create(a);
      await join(b, code);
      ms = await inGame(a, b);
      check('conectan y juegan por TURN', ms !== null && /relay/.test(await route(b)) && (await plays(a, b)), `${secs(ms)}, ${await route(b)}`);
      await bye(a, b);
    } else console.log('     (sin turnserver: no se prueba)');
    await stop(srv);
    srv = server(false);
    await up(SERVER + '/version');
    [a, b] = await people({ relay: true });
    code = await create(a);
    await join(b, code);
    ms = await until(async () => (await b.getByText(/No se puede conectar directo/).count()) > 0, 20000);
    check('sin la clave TURN no conectan (control) y lo avisa', ms !== null && !(await b.locator('.game').count()), secs(ms));
    await bye(a, b);

  }
  if (OLD.length) {
    await stop(srv);
    srv = server(hasTurn);
    await up(SERVER + '/version');
  }
  // Las versiones anteriores solo conocen el servidor de PeerJS (el de respaldo): ahí se encuentran con esta.
  for (const [i, [version]] of OLD.entries()) {
    const old = { base: `http://localhost:${4181 + i}/` };
    console.log(`\n— Contra la versión ${version} —`);
    a = await person(browser, 'Ana');
    b = await person(browser, 'Beto', old);
    code = await create(a);
    await until(async () => (await places(a)) === 'propio+respaldo', 5000);
    await join(b, code);
    ms = await inGame(a, b);
    check('la vieja entra a una sala nueva y juegan', ms !== null && (await plays(a, b)), secs(ms));
    await b.reload();
    ms = await until(async () => (await b.locator('.game').count()) && !(await banner(b)) && !(await banner(a)), 30000);
    check('la vieja recarga la página, vuelve y siguen', ms !== null && (await plays(a, b)), secs(ms));
    await a.reload();
    ms = await until(async () => (await a.locator('.game').count()) && !(await banner(a)) && !(await banner(b)) && (await a.evaluate(() => window.pcs.some((x) => x.connectionState === 'connected'))), 40000);
    check('la nueva (que creó la sala) recarga y se vuelven a encontrar', ms !== null && (await plays(a, b)), secs(ms));
    await bye(a, b);

    a = await person(browser, 'Ana');
    b = await person(browser, 'Beto', old);
    code = await create(b);
    await join(a, code);
    ms = await inGame(a, b);
    check('la nueva entra a una sala vieja y juegan', ms !== null && (await plays(b, a)), `${secs(ms)}, por el ${await places(a)}`);
    await a.reload();
    ms = await until(async () => (await a.locator('.game').count()) && !(await banner(a)) && !(await banner(b)), 40000);
    check('la nueva recarga la página, vuelve y siguen', ms !== null && (await plays(b, a)), secs(ms));
    await bye(a, b);

    // Equipos 2 contra 2 (los otros dos, la compu), con la sala creada por cada una.
    for (const host of ['nueva', 'vieja']) {
      a = await person(browser, 'Ana', host === 'nueva' ? {} : old);
      b = await person(browser, 'Beto', host === 'nueva' ? old : {});
      await a.getByRole('button', { name: /Con amigos/ }).click();
      await a.getByRole('radio', { name: '2 contra 2' }).or(a.getByRole('button', { name: '2 contra 2' })).first().click();
      await a.getByRole('button', { name: 'Crear sala' }).click();
      await a.locator('.room-code').waitFor({ timeout: 25000 });
      code = (await a.locator('.room-code').textContent()).trim();
      if (host === 'nueva') await until(async () => (await places(a)) === 'propio+respaldo', 5000);
      await join(b, code);
      await b.locator('.lobby-teams').waitFor({ timeout: 25000 });
      await a.getByRole('button', { name: 'Empezar' }).click();
      const team = async (p) => JSON.stringify((await net(p))?.team?.hand ?? null);
      await b.locator('.team-mesa').waitFor({ timeout: 10000 });
      const before = await team(a);
      for (let k = 0; k < 40 && (await team(a)) === before; k++) { await step(a); await step(b); await sleep(250); }
      const num = async (p) => (await net(p))?.team?.hand.number;
      check(`equipos 2 contra 2, sala de la ${host}: juegan`, (await team(a)) !== before && (await until(async () => (await num(b)) !== undefined && (await num(a)) === (await num(b)), 5000)) !== null);
      await bye(a, b);
    }

    // Con datos móviles del lado de la nueva: alcanza con que una de las dos tenga nuestro TURN.
    if (hasTurn)
      for (const host of ['nueva', 'vieja']) {
        a = await person(browser, 'Ana', { relay: true });
        b = await person(browser, 'Beto', old);
        const [h, g] = host === 'nueva' ? [a, b] : [b, a];
        code = await create(h);
        if (h === a) await until(async () => (await places(a)) === 'propio+respaldo', 5000);
        await join(g, code);
        ms = await inGame(a, b);
        check(`la nueva solo por TURN, sala de la ${host}: juegan`, ms !== null && /relay/.test(await route(a)) && (await plays(h, g)), `${secs(ms)}, ${await route(a)}`);
        await bye(a, b);
      }

    b = await person(browser, 'Beto', old);
    await b.context().setOffline(true);
    const back = b.getByRole('button', { name: /sin jugar en red|Ahora no|Seguir/i });
    if (await back.count()) await back.first().click();
    await b.getByRole('button', { name: /Contra la compu/ }).click();
    await b.getByRole('button', { name: 'Empezar partida' }).click();
    check('sin conexión (contra la compu) la vieja sigue andando', await b.locator('.game').waitFor({ timeout: 5000 }).then(() => true, () => false));
    await bye(b);
  }
  check('sin errores de la página', errors.flat().length === 0, errors.flat().join(' | '));
  await browser.close();
}
main().catch((e) => { console.error(e); fails.push('se cortó'); }).finally(async () => {
  for (const k of [...kids]) k.kill('SIGTERM');
  console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK');
  setTimeout(() => process.exit(fails.length ? 1 : 0), 300);
});
