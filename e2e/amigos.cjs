// Prueba de amigos de punta a punta (Playwright, dos y tres navegadores): agregarse por código y por link,
// aceptar, buscar por nombre, retar, aceptar el reto y jugar la partida en red hasta el final (se anotan ganadas y
// perdidas), mirar la partida de un amigo, rechazar un reto y bloquear. Contra el servidor de verdad corriendo en Node (e2e/amigos-server.ts).
// Uso (necesita playwright instalado):
//   node e2e/mini-peer.cjs &
//   npx vite build -c e2e/amigos-server.config.ts && node /tmp/amigos-server/amigos-server.mjs &
//     (con NO_PUSH=1 el servidor no tiene avisos y la app vuelve a preguntar seguido: correr también así)
//   VITE_TEST_AUTH=1 VITE_FEEDBACK_URL=http://localhost:8788 VITE_PEER_HOST=localhost VITE_PEER_PORT=9000 \
//     npx vite build --outDir /tmp/e2e-amigos && npx vite preview --outDir /tmp/e2e-amigos --port 4173 &
//   node e2e/amigos.cjs
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:4173/';
const SERVER = process.env.SERVER || 'http://localhost:8788';
/** El servidor de prueba sin avisos (NO_PUSH=1 también al arrancarlo). */
const NO_PUSH = !!process.env.NO_PUSH;
const stats = async (reset = false) => (await fetch(`${SERVER}/stats${reset ? '?reset=1' : ''}`)).json();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!ok) fails.push(name); };
const K = (k) => 'truco-libre/v1/' + k;

/** Una persona con cuenta (token del Google de mentira del servidor de prueba), con la app abierta en "Con amigos". */
async function person(browser, uid, name, url = BASE) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 780 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(name + ': ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|ERR_|favicon|Failed to load resource/.test(m.text())) p.errors.push(name + ' console: ' + m.text()); });
  p.on('dialog', (d) => d.accept());
  const token = await (await fetch(`${SERVER}/token?uid=${uid}`)).text();
  await p.goto(BASE);
  await p.evaluate(({ uid, name, token, K }) => {
    localStorage.clear();
    localStorage.setItem(K + 'prefs', JSON.stringify({ confirmPlay: false, name }));
    localStorage.setItem(K + 'novedades', JSON.stringify({ visto: '99.0.0' }));
    localStorage.setItem(K + 'sound', JSON.stringify({ muted: true, music: false, musicVolume: 0, sfx: false, sfxVolume: 0, voice: false }));
    localStorage.setItem(K + 'account', JSON.stringify({ uid, name, synced: false, pending: [] }));
    localStorage.setItem('prueba/token', token);
  }, { uid, name, token, K: K('') });
  await p.goto(url);
  await sleep(600);
  if (url === BASE) await p.getByRole('button', { name: /Con amigos/ }).click();
  return p;
}
/** La app pregunta cada 15 s (cada 4 s con un amigo conectado); "volvió internet" la hace preguntar ya. */
const poke = (p) => p.evaluate(() => window.dispatchEvent(new Event('online')));
async function until(p, fn, ms = 15000) {
  for (let t = 0; t < ms; t += 400) {
    if (await fn()) return true;
    await poke(p);
    await sleep(400);
  }
  return false;
}
async function step(p) {
  const next = p.getByRole('button', { name: /^(Siguiente (mano|duelo)|Revancha)$/ });
  if (await next.count()) { if (await next.first().isEnabled()) { await next.first().click().catch(() => {}); return 'next'; } return null; }
  const cards = p.locator('.hand-cards .card.selectable, .card-hand.selectable');
  const btns = p.locator('.actions .btn:not([disabled]):not(.btn-mazo)');
  const nc = await cards.count();
  const nb = await btns.count();
  if (nc && (Math.random() < 0.7 || !nb)) { await cards.nth(Math.floor(Math.random() * nc)).click().catch(() => {}); return 'card'; }
  if (nb) { await btns.nth(Math.floor(Math.random() * nb)).click().catch(() => {}); return 'btn'; }
  return null;
}
const net = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), K('net'));

(async () => {
  const browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const ana = await person(browser, 'ana', 'Ana');
  const beto = await person(browser, 'beto', 'Beto');

  // Tu código y agregar por código.
  await ana.locator('.friend-code .room-code').waitFor({ timeout: 15000 });
  const anaCode = (await ana.locator('.friend-code .room-code').textContent()).trim();
  check('amigos: cada uno tiene su código de 6', /^[A-Z2-9]{6}$/.test(anaCode), anaCode);
  const wa = await ana.locator('a.wa-btn').getAttribute('href');
  check('amigos: el link de WhatsApp lleva el código y el link', wa.startsWith('https://wa.me/?text=') && decodeURIComponent(wa).includes(`?amigo=${anaCode}`));
  await beto.getByLabel('Código de amigo o nombre').fill(anaCode.toLowerCase());
  await beto.getByRole('button', { name: 'Agregar' }).click();
  check('amigos: el pedido queda esperando', await until(beto, async () => (await beto.getByText('Esperando que acepten: Ana.').count()) > 0));
  check('amigos: a Ana le llega el pedido', await until(ana, async () => (await ana.getByText('quiere ser tu amigo').count()) > 0));
  await ana.locator('.friend-ask').getByRole('button', { name: 'Aceptar' }).click();
  check('amigos: Ana ve a Beto conectado', await until(ana, async () => (await ana.locator('.friend-list li', { hasText: 'Beto' }).locator('.dot.on').count()) > 0));
  check('amigos: Beto ve a Ana', await until(beto, async () => (await beto.locator('.friend-list li', { hasText: 'Ana' }).count()) > 0));

  // Buscar por nombre.
  await ana.getByLabel('Código de amigo o nombre').fill('bet');
  await ana.getByRole('button', { name: 'Buscar' }).click();
  check('buscar: encuentra a Beto, que ya es amigo', await until(ana, async () => (await ana.locator('.friend-results', { hasText: 'ya es tu amigo' }).count()) > 0));

  // Link de amigo: Caro abre ?amigo=<código de Ana>.
  const caro = await person(browser, 'caro', 'Caro', `${BASE}?amigo=${anaCode}`);
  check('link: abre "Con amigos" con el código', await until(caro, async () => (await caro.getByText(`Te pasaron el código ${anaCode}`).count()) > 0));
  await caro.locator('.friend-ask').getByRole('button', { name: 'Agregar', exact: true }).click();
  check('link: a Ana le llega el pedido de Caro', await until(ana, async () => (await ana.locator('.friend-ask', { hasText: 'Caro' }).count()) > 0));
  await ana.locator('.friend-ask', { hasText: 'Caro' }).getByRole('button', { name: 'No' }).click();
  await sleep(500);
  // Caro se hace amiga de Beto (para mirar su partida después).
  await beto.locator('.friend-code .room-code').waitFor({ timeout: 15000 });
  const betoCode = (await beto.locator('.friend-code .room-code').textContent()).trim();
  await caro.getByLabel('Código de amigo o nombre').fill(betoCode);
  await caro.getByRole('button', { name: 'Agregar' }).click();
  check('amigos: a Beto le llega el pedido de Caro', await until(beto, async () => (await beto.locator('.friend-ask', { hasText: 'Caro' }).count()) > 0));
  await beto.locator('.friend-ask', { hasText: 'Caro' }).getByRole('button', { name: 'Aceptar' }).click();
  await sleep(500);

  // Eficiencia (regla de revisión aparte, 17/12/2026): con avisos, los tres con la lista de amigos a la vista casi no
  // preguntan (cada 60 s; antes cada 4 s con un amigo conectado = ~9 pedidos en 12 s).
  const opened = (await stats(true))['/cuenta/amigos/avisos'] ?? 0;
  if (!NO_PUSH) check('avisos: los tres abren el WebSocket', opened >= 3, `${opened} conexiones`);
  // El ⚡ al lado de "Amigos" dice si los avisos al instante andan (18/12/2026: para ver en el celular si hay WebSocket).
  const bolts = await Promise.all([ana, beto, caro].map((p) => p.locator('.friends .push-on').count()));
  check(NO_PUSH ? 'avisos: sin avisos no aparece el ⚡' : 'avisos: los tres ven el ⚡', bolts.every((n) => n === (NO_PUSH ? 0 : 1)), bolts.join(','));
  await sleep(12000);
  const asked = (await stats())['/cuenta/amigos'] ?? 0;
  if (NO_PUSH) console.log(`     (sin avisos: ${asked} pedidos de estado en 12 s con 3 personas)`);
  else check('avisos: en 12 s sin novedades, 3 personas preguntan como mucho 3 veces', asked <= 3, `${asked} pedidos`);
  if (!NO_PUSH) {
    // Se corta la señal de todos: la app se reconecta sola en pocos segundos.
    await stats(true);
    const cut = (await (await fetch(`${SERVER}/cortar`)).json()).cortados;
    // El primer reintento va entre 1 y 15 s al azar (para que no vuelvan todos juntos si se reinician los buzones).
    let again = 0;
    for (let t = 0; t < 17 && again < 3; t++) {
      await sleep(1000);
      again = (await stats())['/cuenta/amigos/avisos'] ?? 0;
    }
    check('avisos: si se corta, se reconecta solo', cut === 3 && again >= 3, `cortados ${cut}, reconectados ${again}`);
    // Pantalla apagada (revisión aparte 18/12/2026): iOS congela los temporizadores y el cierre de los 30 s no corre;
    // al volver, si estuvo oculta 30 s o más, abre otro WebSocket (el viejo puede estar muerto); si fue un ratito, no.
    const hideFor = (p, ms) =>
      p.evaluate((ms) => {
        const real = Date.now;
        const show = (v) => {
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
          document.dispatchEvent(new Event('visibilitychange'));
        };
        show('hidden');
        Date.now = () => real() + ms;
        show('visible');
        Date.now = real;
        delete document.visibilityState;
      }, ms);
    await sleep(1000);
    await stats(true);
    await hideFor(beto, 2000);
    await sleep(1500);
    const short = (await stats())['/cuenta/amigos/avisos'] ?? 0;
    await hideFor(beto, 40000);
    await sleep(2500);
    const long = (await stats())['/cuenta/amigos/avisos'] ?? 0;
    const bolt = await beto.locator('.friends .push-on').count();
    check('avisos: oculta un ratito sigue con la misma conexión; 30 s o más (pantalla apagada) abre otra', short === 0 && long === 1 && bolt === 1, `ratito ${short}, larga ${long}, ⚡ ${bolt}`);
  }

  // Retar, aceptar y jugar hasta el final.
  await ana.locator('.friend-list li', { hasText: 'Beto' }).getByRole('button', { name: 'Retar' }).click();
  await ana.getByRole('dialog', { name: 'Beto' }).getByRole('radio', { name: 'A 15' }).click();
  await ana.getByRole('button', { name: /^Retar a 15, sin flor$/ }).click();
  const sentAt = Date.now();
  check('reto: Ana ve el cartel "Esperando que Beto acepte"', await until(ana, async () => (await ana.locator('.challenge-wait', { hasText: 'Esperando que Beto acepte' }).count()) > 0));
  // Sin avisarle a la página: llega solo. Con avisos, al instante (el servidor le avisa a Beto por el WebSocket); sin
  // avisos, porque Beto pregunta seguido si tiene un amigo conectado (antes cada 15 s: tardaba de 10 a 20 s, Adriano
  // 17/12/2026).
  let arrived = false;
  for (let t = 0; t < 12000 && !arrived; t += 100) if (!(arrived = (await beto.getByText('Ana te reta').count()) > 0)) await sleep(100);
  const took = Date.now() - sentAt;
  const limit = NO_PUSH ? 7000 : 2500;
  check(`reto: a Beto le llega "Ana te reta" solo, en menos de ${limit / 1000} s`, arrived && took < limit, `tardó ${took} ms`);
  // (El cartel: en la lista de amigos también hay un "Aceptar" al lado de Ana.)
  await beto.locator('.challenge-notice').getByRole('button', { name: 'Aceptar' }).click();
  await ana.locator('.game').waitFor({ timeout: 20000 });
  await beto.locator('.game').waitFor({ timeout: 20000 });
  check('reto: empieza la partida para los dos', true);
  // Mirar desde la lista de amigos: Caro ve "Mirar" al lado de Beto (que juega) y entra a mirar.
  const watchBtn = caro.locator('.friend-list li', { hasText: 'Beto' }).getByRole('button', { name: /Mirar/ });
  check('mirar: Caro ve "Mirar" al lado de Beto, que está jugando', await until(caro, async () => (await watchBtn.count()) > 0, 20000));
  await watchBtn.click();
  check('mirar: Caro mira la partida sin ver cartas', await caro.locator('.watch-box').waitFor({ timeout: 20000 }).then(async () => (await caro.locator('.hand-cards .card').count()) === 0, () => false));
  check('mirar: Ana ve que Caro mira', await ana.locator('.watchers-chip[aria-label="1 mirando: Caro"]').waitFor({ timeout: 5000 }).then(() => true, () => false));
  await caro.getByRole('button', { name: 'Dejar de mirar' }).first().click();
  await sleep(800);
  let winner = null;
  // Hasta que termine la primera partida (sin tocar Revancha).
  for (let i = 0; i < 1200; i++) {
    winner = (await net(ana))?.game?.winner ?? null;
    if (winner !== null) break;
    await step(ana);
    await step(beto);
    await sleep(120);
  }
  check('reto: la partida termina', winner !== null);
  await sleep(1500);
  const played = [(await net(ana))?.net?.reto?.played, (await net(beto))?.net?.reto?.played];
  check('reto: las dos puntas anotan la partida', played[0] === 1 && played[1] === 1, JSON.stringify(played));
  await ana.getByRole('button', { name: 'Menú' }).first().click();
  await ana.locator('.menu-leave').click();
  await sleep(1500);
  await ana.getByRole('button', { name: /Con amigos/ }).click().catch(() => {});
  const score = winner === 0 ? '1–0' : '0–1';
  let shown = '';
  const scored = await until(ana, async () => (shown = await ana.locator('.friend-list li', { hasText: 'Beto' }).locator('.friend-score').textContent().catch(() => '')) === score);
  check('reto: ganadas–perdidas en la lista', scored, `esperaba ${score}, dice ${shown}`);

  // Rechazar.
  await beto.getByRole('button', { name: /Con amigos/ }).click().catch(() => {});
  await until(ana, async () => (await ana.locator('.friend-list li', { hasText: 'Beto' }).locator('.dot.on').count()) > 0);
  await ana.locator('.friend-list li', { hasText: 'Beto' }).getByRole('button', { name: 'Retar' }).click();
  await ana.getByRole('button', { name: /^Retar a / }).click();
  check('rechazo: llega el reto', await until(beto, async () => (await beto.getByText('Ana te reta').count()) > 0));
  await beto.getByRole('button', { name: 'No, gracias' }).click();
  check('rechazo: Ana vuelve con el aviso', await until(ana, async () => (await ana.getByText('Beto no aceptó el reto.').count()) > 0));

  // Si ya te retó, no se lo puede retar (0.1.1, Adriano: "como en clash Royale, que bloquea ese botón, sino se
  // superponen las notificaciones"): en la lista dice "te reta" y "Aceptar", y la hoja muestra su reto.
  const anaRow = ana.locator('.friend-list li', { hasText: 'Beto' });
  await until(ana, async () => (await ana.locator('.challenge-wait').count()) === 0 && (await anaRow.locator('.dot.on').count()) > 0);
  await anaRow.getByRole('button', { name: 'Retar' }).click();
  await ana.getByRole('button', { name: /^Retar a / }).click();
  await until(beto, async () => (await beto.locator('.challenge-notice').count()) > 0);
  await beto.locator('.modal.update-modal').click({ position: { x: 5, y: 5 } }); // tocar afuera: lo deja para después
  const row = beto.locator('.friend-list li', { hasText: 'Ana' });
  check(
    'ya te retó: Beto ve "te reta" y "Aceptar" al lado de Ana, sin "Retar"',
    await until(beto, async () => (await row.getByText('te reta').count()) > 0 && (await row.getByRole('button', { name: 'Aceptar' }).count()) === 1 && (await row.getByRole('button', { name: 'Retar' }).count()) === 0),
  );
  await row.locator('.friend-main').click();
  const sheet = beto.getByRole('dialog', { name: 'Ana' });
  check('ya te retó: la hoja muestra su reto y no deja retarla', (await sheet.getByText('te está retando').count()) > 0 && (await sheet.getByRole('button', { name: /^Retar a / }).count()) === 0);
  await sheet.getByRole('button', { name: 'No, gracias' }).click();
  check('ya te retó: al rechazarlo Ana sale de la espera', await until(ana, async () => (await ana.locator('.challenge-wait').count()) === 0));
  check('ya te retó: después Beto puede retarla', await until(beto, async () => (await row.getByRole('button', { name: 'Retar' }).count()) === 1));

  // Bloquear.
  await beto.locator('.friend-list li', { hasText: 'Ana' }).locator('.friend-main').click();
  await beto.getByRole('button', { name: 'Bloquear' }).click();
  check('bloquear: Beto la ve en bloqueados', await until(beto, async () => (await beto.getByText('Bloqueados (1)').count()) > 0));
  check('bloquear: Ana ya no lo tiene', await until(ana, async () => (await ana.locator('.friend-list li', { hasText: 'Beto' }).count()) === 0));

  const errors = [...ana.errors, ...beto.errors, ...caro.errors];
  check('sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK');
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
