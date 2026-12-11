const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 720 }, deviceScaleFactor: 5 });
  const p = await ctx.newPage();
  await p.goto('http://localhost:4173/');
  await p.waitForTimeout(800);
  await p.addStyleTag({ content: `html,body{background:transparent!important} html:before,html:after,body:before,body:after{display:none!important}
    body *{visibility:hidden!important} .hero-fan,.hero-fan *{visibility:visible!important}` });
  await p.waitForTimeout(300);
  const box = await p.locator('.hero-fan').boundingBox();
  // Solo las cartas: 3 cartas de 84px con giro ±14° y corrimiento ±56px, más lugar para la sombra
  const cx = box.x + box.width / 2;
  await p.screenshot({ path: require('path').join(__dirname, 'raw', 'fan.png'), omitBackground: true, clip: { x: cx - 135, y: box.y - 22, width: 270, height: box.height + 40 } });
  await b.close();
})();
