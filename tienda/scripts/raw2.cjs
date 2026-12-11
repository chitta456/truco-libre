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
  const pick = (p, name) => p.getByRole('radio', { name }).or(p.getByRole('button', { name })).first().click().catch(() => {});

  // 1v1 a 30 con puntos y un truco
  for (let run = 0; run < 3; run++) {
    const p = await open(base);
    await p.getByRole('button', { name: /Contra la compu/ }).click();
    await pick(p, 'Truco normal'); await pick(p, '1 contra 1'); await pick(p, 'A 30');
    await p.getByRole('button', { name: 'Empezar partida' }).click();
    await sleep(1500);
    await p.evaluate(() => {
      const k = 'truco-libre/v1/game';
      const g = JSON.parse(localStorage.getItem(k));
      g.scores = [18, 21];
      localStorage.setItem(k, JSON.stringify(g));
    });
    await p.reload();
    await sleep(1200);
    const cards = p.locator('.hand-cards .card.selectable, .card-hand.selectable');
    if (await cards.count()) await cards.first().click().catch(() => {});
    await sleep(2500);
    const truco = p.getByRole('button', { name: /^Truco$/ });
    if (await truco.count()) {
      await truco.first().click().catch(() => {});
      for (const t of [300, 600, 900, 1300]) { await sleep(t === 300 ? 300 : 350); await shot(p, `t1-${run}-${t}`); }
    } else await shot(p, `t1-${run}-x`);
  }

  // 3v3
  {
    const p = await open(base);
    await p.getByRole('button', { name: /Contra la compu/ }).click();
    await pick(p, 'Truco normal'); await pick(p, '3 contra 3');
    await p.getByRole('button', { name: 'Empezar partida' }).click();
    await sleep(2500);
    for (let i = 0; i < 6; i++) {
      await shot(p, `t3-${i}`);
      const cards = p.locator('.hand-cards .card.selectable, .card-hand.selectable');
      if (await cards.count()) await cards.first().click().catch(() => {});
      await sleep(5000);
    }
  }

  // Desafíos
  {
    const p = await open({ ...base, progress: { ...base.progress } });
    await p.getByRole('button', { name: /Desafíos de hoy/ }).click().catch(async () => p.locator('.daily-strip').click());
    await sleep(500);
    await shot(p, 'desafios');
  }
  console.log('errores:', errors.length ? errors : 'ninguno');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
