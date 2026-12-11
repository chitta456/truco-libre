const { chromium } = require('playwright');
const fs = require('fs');
const RAW = require('path').join(__dirname, 'raw') + '/';
const OUT = require('path').join(__dirname, '..') + '/';
const b64 = (f) => fs.readFileSync(f).toString('base64');
const SHOTS = [
  ['t1-1-600', 'Truco argentino,<br><em>como en la mesa</em>', 'Envido, truco, retruco, vale cuatro y flor'],
  ['inicio', 'Contra la compu<br><em>o con amigos</em>', 'Sin publicidad · Contra la compu anda sin internet'],
  ['t3-1', 'En equipos<br><em>de 2 y de 3</em>', 'Con señas, “¿tenés tantos?” y pica-pica'],
  ['amigos', 'Armá una sala<br><em>y pasá el código</em>', 'Cada uno desde su celular, cerca o lejos'],
  ['aprender', '¿No sabés jugar?<br><em>Aprendé de cero</em>', '5 lecciones cortas y consejos en tu turno'],
  ['anotador', 'Anotador<br><em>con fósforos</em>', 'Para cuando jugás con cartas de verdad'],
  ['tienda', 'Mazos, dorsos<br><em>y manteles</em>', 'Se ganan jugando y con desafíos diarios'],
];
const css = `
  *{box-sizing:border-box;margin:0}
  body{width:1080px;height:1920px;overflow:hidden;font-family:Inter,system-ui,sans-serif;
    background:radial-gradient(120% 70% at 50% 0%,#5a3a22 0%,#3a2416 55%,#24150c 100%);color:#fff;position:relative}
  body:before{content:'';position:absolute;inset:0;background:repeating-linear-gradient(92deg,rgba(255,255,255,.025) 0 3px,transparent 3px 11px);}
  .cap{position:absolute;top:96px;left:70px;right:70px;text-align:center}
  h1{font-size:84px;line-height:1.08;font-weight:800;letter-spacing:-1px}
  h1 em{font-style:normal;color:#f6c945}
  p{margin-top:26px;font-size:38px;color:#e9dcc8;font-weight:500}
  .phone{position:absolute;left:50%;top:470px;transform:translateX(-50%);width:780px;border-radius:56px;padding:14px;
    background:#120a05;box-shadow:0 30px 70px rgba(0,0,0,.6),0 0 0 3px rgba(246,201,69,.35)}
  .phone img{display:block;width:100%;border-radius:44px}`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  let i = 1;
  for (const [file, title, sub] of SHOTS) {
    await p.setContent(`<html><head><style>${css}</style></head><body><div class="cap"><h1>${title}</h1><p>${sub}</p></div>
      <div class="phone"><img src="data:image/png;base64,${b64(RAW + file + '.png')}"></div></body></html>`);
    await p.waitForTimeout(200);
    await p.screenshot({ path: `${OUT}captura-${i}.jpg`, type: 'jpeg', quality: 90 });
    i++;
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
