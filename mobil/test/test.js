// fatsa-kabuk.js sınaması: sahte "Claude" sayfası (Playwright, Chromium, telefon boyutu).
// Çalıştırma: node test/test.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ID = 'JXMG2pe3Gakn1a1Pamq7HL';
const KABUK = fs.readFileSync(path.join(__dirname, '..', 'www', 'fatsa-kabuk.js'), 'utf8');

const artifact = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0">
 <header id="claude-ust" style="height:56px;background:#333;color:#fff">Claude başlık <a id="sohbet" href="/new">Yeni sohbet</a></header>
 <main style="padding:20px"><div class="kap" style="transform:scale(1)">
   <iframe id="uyg" style="width:300px;height:400px;border:1px solid #000" srcdoc="<body style='background:#fffcf5'>Fatsa uygulaması</body>"></iframe>
 </div></main>
 <button id="spa" onclick="history.pushState({},'','/recents')">SPA geçiş</button>
 <button id="indir" onclick="indir()">İndir</button>
 <script>
  function indir(){ const b=new Blob(['{"a":1}'],{type:'application/json'}); const u=URL.createObjectURL(b);
    const a=document.createElement('a'); a.href=u; a.download='fatsa-tam-yedek-2026-12-08.json'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u); }
  function diyalog(){ const d=document.createElement('div'); d.setAttribute('role','dialog'); d.id='dlg'; d.style.cssText='position:fixed;top:100px;left:20px;width:200px;height:100px;background:#fff'; d.textContent='İndirilsin mi?'; document.body.appendChild(d); }
 </script></body></html>`;

const sunucu = http.createServer((q, s) => {
  s.setHeader('content-type', 'text/html; charset=utf-8');
  if (q.url.startsWith('/artifact/' + ID)) return s.end(artifact);
  if (q.url.startsWith('/login')) return s.end('<body>Giriş sayfası</body>');
  return s.end('<body>Claude başka sayfa ' + q.url + '</body>');
});

let gecen = 0, kalan = 0;
function kontrol(ad, kosul) { if (kosul) { gecen++; console.log('  ✓', ad); } else { kalan++; console.log('  ✗', ad); } }

(async () => {
  await new Promise(r => sunucu.listen(0, r));
  const T = 'http://127.0.0.1:' + sunucu.address().port;
  const tarayici = await chromium.launch();
  const bag = await tarayici.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await bag.addInitScript(() => {
    window.__fatsaKabukTest = true;
    window.__cagrilar = [];
    window.Capacitor = { nativePromise: (e, y, v) => { window.__cagrilar.push({ e, y, v }); return Promise.resolve(y === 'writeFile' ? { uri: 'file:///cache/' + v.path } : {}); } };
  });
  await bag.addInitScript(KABUK);
  const s = await bag.newPage();

  await s.goto(T + '/artifact/' + ID);
  await s.waitForTimeout(400);
  const kutu = await s.locator('#uyg').boundingBox();
  kontrol('uygulama tüm ekranı kaplıyor', kutu.x === 0 && kutu.y === 0 && kutu.width === 390 && kutu.height === 844);
  kontrol('Claude başlığı gizli', await s.evaluate(() => getComputedStyle(document.getElementById('claude-ust')).visibility === 'hidden'));
  kontrol('kilit sınıfı var', await s.evaluate(() => document.documentElement.classList.contains('fatsa-kilit')));
  await s.screenshot({ path: '/tmp/kabuk-kilit.png' });

  await s.evaluate(() => diyalog());
  await s.waitForTimeout(200);
  kontrol('Claude onay penceresi açılınca kilit kalkıyor', !(await s.evaluate(() => document.documentElement.classList.contains('fatsa-kilit'))));
  await s.evaluate(() => document.getElementById('dlg').remove());
  await s.waitForTimeout(200);
  kontrol('pencere kapanınca kilit geri geliyor', await s.evaluate(() => document.documentElement.classList.contains('fatsa-kilit')));

  await s.evaluate(() => indir());
  await s.waitForTimeout(400);
  const c = await s.evaluate(() => window.__cagrilar);
  kontrol('indirme dosyaya yazılıyor', c.some(x => x.e === 'Filesystem' && x.y === 'writeFile' && x.v.path === 'indirilen/fatsa-tam-yedek-2026-12-08.json' && x.v.data === Buffer.from('{"a":1}').toString('base64')));
  kontrol('paylaş penceresi açılıyor', c.some(x => x.e === 'Share' && x.y === 'share' && x.v.files[0] === 'file:///cache/indirilen/fatsa-tam-yedek-2026-12-08.json'));
  kontrol('sayfa indirme yüzünden gezinmedi', s.url().endsWith('/artifact/' + ID));

  await s.evaluate(() => document.getElementById('spa').click());
  await s.waitForURL(u => String(u).includes('/artifact/'), { timeout: 4000 }).catch(() => {});
  await s.waitForTimeout(300);
  kontrol('SPA ile başka Claude sayfasına geçince geri dönüyor', s.url().endsWith('/artifact/' + ID));

  await s.goto(T + '/new');
  await s.waitForTimeout(800);
  kontrol('/new açılınca Fatsa\'ya dönüyor', s.url().endsWith('/artifact/' + ID));

  await s.goto(T + '/login?x=1');
  await s.waitForTimeout(1500);
  kontrol('giriş sayfasında kalıyor', s.url().includes('/login'));

  // Döngü koruması: 60 sn içinde 4. geri göndermede serbest bırakır.
  await s.goto(T + '/artifact/' + ID);
  await s.evaluate(() => sessionStorage.setItem('fatsaGeri', JSON.stringify([Date.now(), Date.now(), Date.now()])));
  await s.goto(T + '/terms');
  await s.waitForTimeout(1500);
  kontrol('döngüde Claude sayfasına 3 dk izin veriyor', s.url().endsWith('/terms'));
  kontrol('kullanıcıya bildirim çıkıyor', await s.evaluate(() => !!document.getElementById('fatsa-bildirim')));

  await tarayici.close();
  sunucu.close();
  console.log(`\n${gecen} geçti, ${kalan} kaldı`);
  process.exit(kalan ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
