// Prueba de regresión de toda la app en un navegador (Playwright): contra la compu 1v1 y 2v2, elección libre,
// deshacer (solo en la partida guiada), retomar al recargar, consejos, lecciones, anotador, ajustes, juego en red 1v1 y 2v2
// y mirar partidas de otros.
// Uso (necesita playwright instalado):
//   node e2e/mini-peer.cjs &
//   VITE_PEER_HOST=localhost VITE_PEER_PORT=9000 npx vite build --outDir /tmp/e2e && npx vite preview --outDir /tmp/e2e --port 4173 &
//   node e2e/regress.cjs
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:4173/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!ok) fails.push(name); };
const K = (k) => 'truco-libre/v1/' + k;

async function fresh(browser, name, opts = { viewport: { width: 393, height: 780 } }) {
  const ctx = await browser.newContext({ ...opts, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(name + ': ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|ERR_|favicon/.test(m.text())) page.errors.push(name + ' console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('truco-libre/v1/prefs', JSON.stringify({ confirmPlay: false }));
    // "¿Qué hay de nuevo?" ya visto (se prueba aparte, en "novedades").
    localStorage.setItem('truco-libre/v1/novedades', JSON.stringify({ visto: '99.0.0' }));
    localStorage.setItem('truco-libre/v1/sound', JSON.stringify({ muted: true, music: false, musicVolume: 0, sfx: false, sfxVolume: 0, voice: false }));
  });
  await page.reload();
  await sleep(600);
  return page;
}
const get = (p, k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), K(k));
/** Manda una reacción (emoji, frase o sticker) desde la hoja. */
async function react(p, name) {
  await p.getByRole('button', { name: 'Reacciones' }).click();
  await p.locator('.react-sheet').getByRole('button', { name, exact: true }).click();
}
/** ¿Aparece esa reacción en la mesa? */
const sees = (p, label, ms = 4000) => p.locator(`.react-pop[aria-label="${label}"]`).first().waitFor({ timeout: ms }).then(() => true, () => false);

/** Una jugada si le toca a esta pantalla (cartas o botones al azar). */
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
async function play(p, n, others = []) {
  let done = 0;
  for (let i = 0; i < n * 12 && done < n; i++) {
    for (const q of [p, ...others]) if (await step(q)) done++;
    await sleep(250);
  }
  return done;
}
async function openCompu(p, { mode = 'Truco normal', size = '1 contra 1' } = {}) {
  await p.getByRole('button', { name: /Contra la compu/ }).click();
  await p.getByRole('radio', { name: mode }).or(p.getByRole('button', { name: mode })).first().click();
  if (mode === 'Truco normal') await p.getByRole('radio', { name: size }).or(p.getByRole('button', { name: size })).first().click();
  await p.getByRole('button', { name: 'Empezar partida' }).click();
  await sleep(500);
}
async function leaveGame(p) {
  await p.getByRole('button', { name: 'Menú' }).first().click();
  // El del menú (si la partida terminó, el resumen también tiene "Salir de la sala").
  await p.locator('.menu-leave').click();
  await sleep(400);
}

(async () => {
  const browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const errors = [];

  // 1. Contra la compu, 1 contra 1: jugar, deshacer, recargar, salir.
  {
    const p = await fresh(browser, 'solo');
    await openCompu(p);
    check('1v1: arranca la partida', (await p.locator('.game').count()) > 0);
    // Botones en orden de lectura (Adriano, "La 2"): Quiero/No quiero a la izquierda, Envido · Real · Falta, Truco a la derecha.
    await p.locator('.hand-foot .mazo-btn').waitFor({ timeout: 15000 }).catch(() => {});
    const labels = (await p.locator('.actions .buttons .btn').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    const at = (re) => labels.findIndex((t) => re.test(t));
    const env = [/^Envido$/, /^Real$/, /^Falta/].map(at).filter((i) => i >= 0);
    const tr = at(/^(Truco|Retruco|Vale 4)$/);
    check(
      '1v1: botones en orden de lectura',
      env.every((v, i) => i === 0 || v > env[i - 1]) && (tr < 0 || tr === labels.length - 1) && (at(/^Quiero$/) <= 0),
      labels.join(' · '),
    );
    // "Al mazo" abajo a la izquierda y con pregunta (Adriano, "Sí, así").
    const mazo = p.locator('.hand-foot .mazo-btn');
    check('1v1: "Al mazo" al pie de la mano, no en la cabecera', (await mazo.count()) === 1 && (await p.locator('.turn-head .mazo-btn, .actions .mazo-btn').count()) === 0);
    const hand0 = (await get(p, 'game'))?.hand.number;
    await mazo.click();
    const ask = p.getByRole('alertdialog', { name: '¿Te vas al mazo?' });
    check('1v1: "Al mazo" pregunta antes', (await ask.count()) === 1);
    await ask.getByRole('button', { name: 'No', exact: true }).click();
    await sleep(300);
    check('1v1: "No" sigue la mano', (await ask.count()) === 0 && (await get(p, 'game'))?.hand.phase !== 'over' && (await mazo.count()) === 1);
    await mazo.click();
    await ask.getByRole('button', { name: 'Sí', exact: true }).click();
    let afterMazo = null;
    for (let i = 0; i < 20 && afterMazo?.hand.phase !== 'over'; i++) { await sleep(200); afterMazo = await get(p, 'game'); }
    check('1v1: "Sí" se va al mazo', afterMazo?.hand.number === hand0 && afterMazo?.hand.phase === 'over');
    await play(p, 10);
    const before = await get(p, 'game');
    check('1v1: se guarda la partida', !!before && !!before.hand);
    check('1v1: sin flecha de deshacer (solo en la partida guiada)', (await p.getByRole('button', { name: 'Deshacer' }).count()) === 0);
    await sleep(1500);
    const saved = await get(p, 'game');
    await p.reload(); await sleep(800);
    check('1v1: se retoma al recargar', (await p.locator('.game').count()) > 0 && (await get(p, 'game'))?.hand.number === saved.hand.number);
    // Volver a abrir (no recargar): arranca en el inicio y ofrece seguir (Adriano 15/12/2026).
    await p.goto(BASE); await sleep(800);
    const resume = p.locator('.resume-card');
    check('1v1: al volver a abrir arranca en el inicio con "Seguir la partida"', (await p.locator('.game').count()) === 0 && (await resume.count()) === 1 && (await get(p, 'game'))?.hand.number === saved.hand.number);
    await resume.click(); await sleep(600);
    check('1v1: "Seguir la partida" vuelve a la misma mano', (await p.locator('.game').count()) > 0 && (await p.locator('.resume-card').count()) === 0 && (await get(p, 'game'))?.hand.number === saved.hand.number);
    await react(p, 'Risa');
    check('reacciones: la tuya aparece en la mesa', await sees(p, 'Risa'));
    check('reacciones: una cada 3 s', await p.getByRole('button', { name: 'Reacciones' }).isDisabled());
    check('1v1: se guardan las opciones', (await get(p, 'config'))?.mode === 'normal');
    await leaveGame(p);
    check('1v1: salir vuelve al inicio y borra la partida', (await p.locator('.tabbar').count()) > 0 && (await get(p, 'game')) === null);
    // Elección libre contra la compu.
    await openCompu(p, { mode: 'Elección libre' });
    await play(p, 6);
    check('libre: se juega', (await get(p, 'game'))?.config.mode !== 'normal');
    await leaveGame(p);
    errors.push(...p.errors);
    await p.context().close();
  }

  // 2. Equipos 2 contra 2 contra la compu.
  {
    const p = await fresh(browser, 'team');
    await openCompu(p, { size: '2 contra 2' });
    check('2v2: arranca', (await p.locator('.team-mesa').count()) > 0);
    await play(p, 8);
    await sleep(3000);
    const t = await get(p, 'team');
    check('2v2: se guarda', !!t && t.team === true);
    check('2v2: se guardan las opciones', (await get(p, 'teamconfig'))?.size === 2);
    await p.reload(); await sleep(800);
    check('2v2: se retoma al recargar', (await p.locator('.team-mesa').count()) > 0);
    await p.goto(BASE); await sleep(800);
    check('2v2: al volver a abrir ofrece seguir', (await p.locator('.team-mesa').count()) === 0 && /Nosotros/.test((await p.locator('.resume-card').textContent().catch(() => '')) ?? ''));
    await p.locator('.resume-card').click(); await sleep(600);
    check('2v2: "Seguir la partida" vuelve a la mesa', (await p.locator('.team-mesa').count()) > 0);
    await play(p, 4);
    await leaveGame(p);
    check('2v2: salir borra la partida', (await get(p, 'team')) === null);
    errors.push(...p.errors);
    await p.context().close();
  }

  // 3. Consejos, lecciones, anotador, nombre y sonido.
  {
    const p = await fresh(browser, 'misc');
    await p.getByRole('button', { name: 'Aprender', exact: true }).click();
    await p.getByRole('switch', { name: /Consejos/ }).first().click();
    await sleep(200);
    check('prefs: consejos guardados', (await get(p, 'prefs'))?.tips === true);
    await p.getByRole('button', { name: 'Jugar', exact: true }).click();
    await openCompu(p);
    let coach = false;
    for (let i = 0; i < 20 && !coach; i++) {
      coach = (await p.locator('.coach .coach-text, .coach b, .coach strong').count()) > 0 || ((await p.locator('.coach').count()) > 0 && !(await p.locator('.coach-wait').count()));
      if (!coach) await sleep(300);
    }
    check('consejos: aparece el consejo', coach);
    await leaveGame(p);
    // Lección 2 (las bazas): seguir los aros dorados hasta el final.
    await p.getByRole('button', { name: 'Aprender', exact: true }).click();
    await p.getByRole('button', { name: /Las bazas/ }).click();
    for (let k = 0; k < 40 && !(await p.locator('.summary').count()); k++) {
      const h = p.locator('.hand-cards .card.selectable.hinted, .actions .btn.hinted');
      if (await h.count()) await h.first().click().catch(() => {});
      else { const any = p.locator('.hand-cards .card.selectable'); if (await any.count()) await any.first().click().catch(() => {}); }
      await sleep(400);
    }
    await sleep(500);
    check('lección: se marca hecha', ((await get(p, 'learn')) || []).includes('bazas'));
    await p.goBack(); await sleep(500);
    check('lección: "atrás" sale', (await p.locator('.tabbar').count()) > 0);
    // Partida guiada (lección 5): la única con deshacer, y no paga nada.
    await p.getByRole('button', { name: 'Aprender', exact: true }).click();
    await p.getByRole('button', { name: /Partida guiada/ }).click();
    await sleep(500);
    const seen0 = ((await get(p, 'progress'))?.seen || []).length;
    const coins0 = (await get(p, 'inventory'))?.coins ?? null;
    for (let i = 0; i < 80 && ((await get(p, 'game'))?.hand.number ?? 1) < 2; i++) { await step(p); await sleep(250); }
    check('guiada: se jugó una mano entera', ((await get(p, 'game'))?.hand.number ?? 1) >= 2);
    const undoG = p.getByRole('button', { name: 'Deshacer' });
    check('guiada: tiene deshacer', (await undoG.count()) > 0);
    check('guiada: no paga monedas ni cuenta manos', ((await get(p, 'progress'))?.seen || []).length === seen0 && ((await get(p, 'inventory'))?.coins ?? null) === coins0);
    const beforeUndo = await get(p, 'game');
    if (await undoG.isEnabled()) { await undoG.click(); await sleep(300); }
    check('guiada: deshacer cambia el estado', JSON.stringify(await get(p, 'game')) !== JSON.stringify(beforeUndo) || !(await undoG.isEnabled()));
    await leaveGame(p);
    // Anotador.
    await p.getByRole('button', { name: 'Anotador', exact: true }).click();
    for (let i = 0; i < 3; i++) await p.locator('.anot-tap').first().click();
    await p.locator('.anot-name').first().fill('Los de acá');
    await sleep(200);
    await p.reload(); await sleep(800);
    await p.getByRole('button', { name: 'Anotador', exact: true }).click();
    const an = await get(p, 'anotador');
    check('anotador: se guarda y se retoma', an?.scores[0] === 3 && an?.names[0] === 'Los de acá' && (await p.locator('.anot-pts').first().textContent()).trim() === '3');
    // Nombre y sonido.
    await p.getByRole('button', { name: 'Personalizar' }).click();
    await p.getByLabel('Tu nombre').fill('Ana');
    await p.getByRole('button', { name: /Activar sonido|Silenciar/ }).first().click();
    await sleep(200);
    await p.reload(); await sleep(800);
    check('prefs: nombre guardado', (await get(p, 'prefs'))?.name === 'Ana');
    // Monedas de arranque (o más, si alguna partida de arriba pagó algo).
    check('monedas: se arranca con 300', ((await get(p, 'inventory'))?.coins ?? 0) >= 300);
    // Desafíos: tres del día y los logros.
    await p.getByRole('button', { name: 'Jugar', exact: true }).click();
    await p.getByRole('button', { name: /Desafíos de hoy/ }).click();
    check('desafíos: tres del día', (await p.locator('.reward-tier').count()) === 3);
    check('desafíos: logros', (await p.getByText('Primera victoria').count()) === 1);
    await p.goBack(); await sleep(300);
    // Tienda: con 450 monedas, comprar un mantel de 400, usarlo y que siga después de recargar; lo caro no alcanza.
    await p.evaluate((k) => localStorage.setItem(k, JSON.stringify({ coins: 450, owned: [] })), K('inventory'));
    await p.reload(); await sleep(800);
    await p.getByRole('button', { name: 'Personalizar' }).click();
    await p.getByRole('radio', { name: 'Manteles' }).click();
    await p.getByRole('button', { name: /Cuero/ }).click();
    check('tienda: si no alcanza, cuánto falta', (await p.getByRole('button', { name: /Te faltan 🪙 750/ }).isDisabled()) === true);
    await p.getByRole('button', { name: 'Cerrar' }).click();
    await p.getByRole('button', { name: /Paño azul/ }).click();
    await p.getByRole('button', { name: /Comprar por/ }).click();
    await p.getByRole('button', { name: 'Usar ahora' }).click();
    await sleep(200);
    await p.reload(); await sleep(800);
    const inv = await get(p, 'inventory');
    check('tienda: compra guardada y descontada', inv?.owned?.includes('mantel:azul') && inv?.coins === 50);
    check('tienda: mantel en uso', (await p.evaluate(() => document.documentElement.dataset.mantel)) === 'azul');
    check('sonido: guardado', (await get(p, 'sound'))?.muted === false);
    // Elecciones del inicio.
    await p.getByRole('button', { name: 'Jugar', exact: true }).click();
    await p.getByRole('button', { name: /Contra la compu/ }).click();
    await p.getByRole('radio', { name: '3 contra 3' }).or(p.getByRole('button', { name: '3 contra 3' })).first().click();
    await sleep(200);
    check('inicio: se recuerdan las opciones', (await get(p, 'home'))?.size === 3);
    errors.push(...p.errors);
    await p.context().close();
  }

  // 4. En red 1 contra 1: crear sala, entrar, jugar, recargar los dos.
  {
    const host = await fresh(browser, 'host');
    const guest = await fresh(browser, 'guest', { viewport: { width: 1366, height: 700 } });
    await host.getByRole('button', { name: /Con amigos/ }).click();
    await host.getByRole('radio', { name: '1 contra 1' }).or(host.getByRole('button', { name: '1 contra 1' })).first().click().catch(() => {});
    await host.getByRole('button', { name: 'Crear sala' }).click();
    await host.locator('.room-code').waitFor({ timeout: 15000 });
    const code = (await host.locator('.room-code').textContent()).trim();
    await guest.goto(BASE + '?sala=' + code);
    await sleep(600);
    await guest.locator('.lobby input').fill('Beto');
    await guest.getByRole('button', { name: 'Entrar' }).click();
    await guest.locator('.game').waitFor({ timeout: 20000 });
    check('red 1v1: se conectan', (await host.locator('.game').count()) > 0);
    const leak = await guest.evaluate(() => { const g = JSON.parse(localStorage.getItem('truco-libre/v1/net')).game; return g.seed === undefined || g.seed === null || g.seed === 0 ? 'ok' : 'seed'; });
    check('red 1v1: el invitado no ve la semilla', leak === 'ok', leak);
    await react(host, 'Risa');
    check('red 1v1: el invitado ve la reacción del anfitrión', await sees(guest, 'Risa'));
    await react(guest, '¡Tomá!');
    check('red 1v1: el anfitrión ve la reacción del invitado', await sees(host, '¡Tomá!'));
    await host.getByRole('button', { name: 'Reacciones' }).click({ timeout: 5000 });
    await host.getByRole('switch', { name: /Silenciar al rival/ }).click();
    await host.locator('.react-sheet').getByRole('button', { name: 'Cerrar' }).click();
    await sleep(3200);
    await react(guest, 'Bien jugado');
    check('red 1v1: silenciar al rival esconde sus reacciones', !(await sees(host, 'Bien jugado', 2500)));
    // Mirar: Caro entra con el código (no juega, no ve cartas, manda solo emojis).
    const caro = await fresh(browser, 'caro');
    await caro.evaluate(() => localStorage.setItem('truco-libre/v1/prefs', JSON.stringify({ confirmPlay: false, name: 'Caro' })));
    await caro.reload();
    await caro.getByRole('button', { name: /Con amigos/ }).click();
    await caro.getByLabel('Código de sala').fill(code);
    await caro.getByRole('button', { name: /Mirar/ }).click();
    await caro.locator('.watch-box').waitFor({ timeout: 20000 });
    const seenHands = (await get(caro, 'net'))?.game?.hand.hands;
    check('mirar 1v1: el que mira no ve ninguna mano', (await caro.locator('.hand-cards .card').count()) === 0 && JSON.stringify(seenHands) === '[[],[]]', JSON.stringify(seenHands));
    check('mirar 1v1: los dos jugadores ven "👀 1"', (await host.locator('.watchers-chip[aria-label="1 mirando: Caro"]').count()) === 1 && (await guest.locator('.watchers-chip').waitFor({ timeout: 4000 }).then(() => true, () => false)));
    await caro.getByRole('button', { name: 'Reacciones' }).click();
    check('mirar 1v1: el que mira tiene solo emojis', (await caro.locator('.react-frases, .react-stickers, .react-mute').count()) === 0);
    await caro.locator('.react-sheet').getByRole('button', { name: 'Risa', exact: true }).click();
    check('mirar 1v1: los jugadores ven el emoji con su nombre', await host.locator('.watch-pop[aria-label="Caro: Risa"]').waitFor({ timeout: 4000 }).then(() => true, () => false));
    await play(host, 4, [guest]);
    await sleep(800);
    check('mirar 1v1: sigue la partida', (await get(caro, 'net'))?.game?.hand.number === (await get(host, 'net'))?.game?.hand.number);
    await caro.getByRole('button', { name: 'Dejar de mirar' }).first().click();
    await sleep(1500);
    check('mirar 1v1: al dejar de mirar, desaparece de la lista', (await caro.locator('.tabbar').count()) > 0 && (await host.locator('.watchers-chip').count()) === 0);
    errors.push(...caro.errors);
    await caro.context().close();
    await play(host, 12, [guest]);
    await guest.reload();
    await guest.locator('.game').waitFor({ timeout: 20000 });
    await play(host, 6, [guest]);
    await host.reload();
    await host.locator('.game').waitFor({ timeout: 20000 });
    await sleep(4000);
    await play(host, 8, [guest]);
    await sleep(1500);
    const hn = (await get(host, 'net'))?.game?.hand.number;
    const gn = (await get(guest, 'net'))?.game?.hand.number;
    check('red 1v1: siguen sincronizados después de recargar', hn === gn && !(await host.locator('.net-banner').count()) && !(await guest.locator('.net-banner').count()), `host ${hn} guest ${gn}`);
    await leaveGame(host);
    await sleep(1500);
    check('red 1v1: al cerrar la sala el invitado vuelve al inicio', (await guest.locator('.tabbar').count()) > 0 && (await get(guest, 'net')) === null);
    errors.push(...host.errors, ...guest.errors);
    await host.context().close(); await guest.context().close();
  }

  // 5. En red 2 contra 2 (anfitrión + 1 invitado + compu).
  {
    const host = await fresh(browser, 'thost');
    const beto = await fresh(browser, 'beto');
    await host.getByRole('button', { name: /Con amigos/ }).click();
    await host.getByRole('radio', { name: '2 contra 2' }).or(host.getByRole('button', { name: '2 contra 2' })).first().click();
    await host.getByRole('button', { name: 'Crear sala' }).click();
    await host.locator('.room-code').waitFor({ timeout: 15000 });
    const code = (await host.locator('.room-code').textContent()).trim();
    await beto.getByRole('button', { name: /Con amigos/ }).click();
    await beto.getByLabel('Código de sala').fill(code);
    await beto.getByRole('button', { name: 'Unirme' }).click();
    await beto.locator('.lobby-teams').waitFor({ timeout: 20000 });
    await sleep(500);
    check('red 2v2: el invitado ve el lobby', (await beto.locator('.lobby-teams').count()) > 0);
    // El que creó la sala no deja mirar: Dani no puede entrar.
    const dani = await fresh(browser, 'dani');
    await host.getByRole('switch', { name: /Dejar mirar/ }).click();
    await dani.getByRole('button', { name: /Con amigos/ }).click();
    await dani.getByLabel('Código de sala').fill(code);
    await dani.getByRole('button', { name: /Mirar/ }).click();
    check('mirar 2v2: si la sala no deja, avisa', await dani.getByText('Esa partida no deja mirar.').waitFor({ timeout: 10000 }).then(() => true, () => false));
    await dani.locator('.error').click().catch(() => {});
    await host.getByRole('switch', { name: /Dejar mirar/ }).click();
    await host.getByRole('button', { name: 'Empezar' }).click();
    await beto.locator('.team-mesa').waitFor({ timeout: 10000 });
    await dani.getByRole('button', { name: /Con amigos/ }).click().catch(() => {});
    await dani.getByLabel('Código de sala').fill(code);
    await dani.getByRole('button', { name: /Mirar/ }).click();
    await dani.locator('.team-mesa').waitFor({ timeout: 20000 });
    await sleep(800);
    const names = await dani.locator('.team-score-name').allTextContents();
    check('mirar 2v2: ve la mesa sin cartas y los equipos por nombre', (await dani.locator('.watch-box').count()) === 1 && (await dani.locator('.hand-cards .card').count()) === 0 && names.every((n) => n.startsWith('Equipo de')), names.join(', '));
    check('mirar 2v2: el invitado ve "👀 1"', await beto.locator('.watchers-chip').waitFor({ timeout: 4000 }).then(() => true, () => false));
    errors.push(...dani.errors);
    await dani.context().close();
    await react(beto, 'Aplauso');
    check('red 2v2: el anfitrión ve la reacción en el asiento del invitado', await sees(host, 'Aplauso') && (await host.locator('.seat .react-pop').count()) > 0);
    await play(host, 10, [beto]);
    await beto.reload();
    await beto.locator('.team-mesa').waitFor({ timeout: 20000 });
    await sleep(3000);
    await play(host, 6, [beto]);
    await sleep(2000);
    const hn = (await get(host, 'net'))?.team?.hand.number;
    const bn = (await get(beto, 'net'))?.team?.hand.number;
    check('red 2v2: sincronizados', hn === bn, `host ${hn} beto ${bn}`);
    errors.push(...host.errors, ...beto.errors);
    await host.context().close(); await beto.context().close();
  }

  // --- "¿Qué hay de nuevo?": sale una vez al que viene de una versión anterior, nunca en una instalación nueva ---
  {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 780 }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    await p.goto(BASE);
    await sleep(800);
    check('novedades: no sale en una instalación nueva', !(await p.locator('#novedades-title').isVisible()));
    await p.evaluate(() => { localStorage.clear(); localStorage.setItem('truco-libre/v1/prefs', JSON.stringify({ name: 'Viejo' })); });
    await p.reload();
    await sleep(800);
    // La entrada más nueva de src/novedades.ts es la de package.json (LANZAMIENTO.md): tiene que salir.
    check('novedades: sale al que viene de antes', await p.locator('#novedades-title').isVisible());
    await p.getByRole('button', { name: '¡A jugar!' }).click();
    await p.reload();
    await sleep(800);
    check('novedades: sale una vez y no vuelve', !(await p.locator('#novedades-title').isVisible()));
    await ctx.close();
  }

  check('sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK');
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
