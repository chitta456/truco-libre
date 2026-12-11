const { chromium } = require('playwright');
const fs = require('fs');
const fan = fs.readFileSync(require('path').join(__dirname, 'raw', 'fan.png')).toString('base64');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
  await p.setContent(`<html><head><style>
    *{margin:0;box-sizing:border-box}
    body{width:1024px;height:500px;overflow:hidden;position:relative;font-family:Inter,sans-serif;
      background:radial-gradient(90% 120% at 70% 45%,#2a8b51 0%,#17613a 50%,#0b3820 100%)}
    body:before{content:'';position:absolute;inset:18px;border:3px dashed rgba(255,255,255,.16);border-radius:36px}
    .t{position:absolute;left:66px;top:160px}
    h1{font-family:'Bitstream Charter','DejaVu Serif',Georgia,serif;font-style:italic;font-weight:700;font-size:96px;color:#f6c945;
      text-shadow:0 6px 18px rgba(0,0,0,.45);letter-spacing:-1px}
    p{margin-top:8px;font-size:40px;font-weight:700;color:#fff;text-shadow:0 3px 10px rgba(0,0,0,.4)}
    img{position:absolute;right:50px;top:50%;transform:translateY(-50%);height:310px;filter:drop-shadow(0 14px 22px rgba(0,0,0,.45))}
  </style></head><body><div class="t"><h1>Trucardo</h1><p>Truco argentino</p></div>
  <img src="data:image/png;base64,${fan}"></body></html>`);
  await p.waitForTimeout(300);
  await p.screenshot({ path: require('path').join(__dirname, '..', 'grafico-destacado.jpg'), type: 'jpeg', quality: 92 });
  await b.close();
})();
