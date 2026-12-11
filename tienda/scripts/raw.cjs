const { chromium } = require('playwright');
const OUT = require('path').join(__dirname, 'raw') + '/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VP = { width: 390, height: 720 };
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function open(seed) {
    const ctx = await browser.newContext({ viewport: VP, deviceScaleFactor: 3 });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|ERR_|favicon/.test(m.text())) errors.push(m.text()); });
    p.on('dialog', (d) => d.accept());
    await p.goto('http://localhost:4173/');
    await p.evaluate((seed) => {
      localStorage.clear();
      localStorage.setItem('truco-libre/v1/sound', JSON.stringify({ muted: true, music: false, musicVolume: 0, sfx: false, sfxVolume: 0, voice: false }));
      for (const [k, v] of Object.entries(seed)) localStorage.setItem('truco-libre/v1/' + k, JSON.stringify(v));
    }, seed);
    await p.reload();
    await sleep(800);
    return p;
  }
  const base = { prefs: { confirmPlay: false, name: 'Martín' }, progress: { pass: { season: 't0', xp: 2650, level: 9 } }, inventory: { coins: 1240, owned: [] } };
  const shot = (p, n) => p.screenshot({ path: OUT + n + '.png' });

  // Inicio
  let p = await open(base);
  await shot(p, 'inicio');

  // 1v1 contra la compu: jugar hasta que haya cartas en la mesa
  p = await open(base);
  await p.getByRole('button', { name: /Contra la compu/ }).click();
  await p.getByRole('radio', { name: 'Truco normal' }).or(p.getByRole('button', { name: 'Truco normal' })).first().click().catch(() => {});
  await p.getByRole('radio', { name: '1 contra 1' }).or(p.getByRole('button', { name: '1 contra 1' })).first().click().catch(() => {});
  await p.getByRole('button', { name: 'Empezar partida' }).click();
  await sleep(1500);
  for (let i = 0; i < 4; i++) {
    const n = await p.locator('.mesa .card, .table .card').count();
    await shot(p, `mesa1-${i}`);
    const cards = p.locator('.hand-cards .card.selectable, .card-hand.selectable');
    if (await cards.count()) await cards.first().click().catch(() => {});
    await sleep(2200);
  }

  // 2v2
  p = await open(base);
  await p.getByRole('button', { name: /Contra la compu/ }).click();
  await p.getByRole('radio', { name: 'Truco normal' }).or(p.getByRole('button', { name: 'Truco normal' })).first().click().catch(() => {});
  await p.getByRole('radio', { name: '2 contra 2' }).or(p.getByRole('button', { name: '2 contra 2' })).first().click();
  await p.getByRole('button', { name: 'Empezar partida' }).click();
  await sleep(2000);
  for (let i = 0; i < 4; i++) {
    await shot(p, `mesa2-${i}`);
    const cards = p.locator('.hand-cards .card.selectable, .card-hand.selectable');
    if (await cards.count()) await cards.first().click().catch(() => {});
    await sleep(6000);
  }

  // Con amigos
  p = await open(base);
  await p.getByRole('button', { name: /Con amigos/ }).click();
  await sleep(500);
  await shot(p, 'amigos');

  // Aprender
  p = await open({ ...base, learn: { done: ['cartas', 'bazas'] } });
  await p.getByRole('button', { name: 'Aprender', exact: true }).click();
  await sleep(500);
  await shot(p, 'aprender');

  // Anotador
  p = await open(base);
  await p.getByRole('button', { name: 'Anotador', exact: true }).click();
  await sleep(500);
  const sides = p.locator('.anot-tap');
  for (let i = 0; i < 17; i++) await sides.nth(0).click();
  for (let i = 0; i < 12; i++) await sides.nth(1).click();
  await sleep(600);
  await shot(p, 'anotador');

  // Tienda
  p = await open(base);
  await p.getByRole('button', { name: /Personalizar/ }).click();
  await sleep(500);
  await shot(p, 'tienda');
  await p.locator('.shop').first().scrollIntoViewIfNeeded().catch(() => {});
  await sleep(200);
  await shot(p, 'tienda2');

  // Pase
  p = await open(base);
  await p.locator('.pass-strip').click();
  await sleep(500);
  await shot(p, 'pase');

  console.log('errores:', errors.length ? errors : 'ninguno');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
