// Fatsa İnşaat mobil kabuğu: Claude sayfasına (yalnız üst çerçeve) eklenen betik.
// iPhone'da WKUserScript, Android'de addDocumentStartJavaScript ile her sayfa
// açılışında çalışır. Üç işi var:
//  1) Gezinme kilidi: claude.ai'de Fatsa uygulaması ve giriş sayfaları dışında
//     bir sayfaya gidilirse (ör. girişten sonra /new) Fatsa'ya geri döner.
//  2) Görünüm kilidi: Claude'un başlık ve düğmelerini gizler, Fatsa uygulamasını
//     (en büyük iframe) tüm ekrana yayar. Claude bir onay penceresi açınca
//     (ör. "indirilsin mi?") kilit o pencere kapanana kadar kalkar.
//  3) İndirmeler: blob/data bağlantıları telefonda indirilemediği için dosya
//     önce uygulamanın geçici klasörüne yazılır, sonra paylaş penceresi açılır
//     (Dosyalar'a kaydet, WhatsApp, Mail…).
(() => {
  if (window.top !== window) return;            // yalnız üst çerçeve
  if (window.__fatsaKabuk) return;
  window.__fatsaKabuk = true;

  const ARTIFACT_ID = 'JXMG2pe3Gakn1a1Pamq7HL';
  const GIRIS = [/^\/login(\/|$)/, /^\/logout(\/|$)/, /^\/magic-link(\/|$)/, /^\/verify/, /^\/auth(\/|$)/,
    /^\/oauth(\/|$)/, /^\/sso/, /^\/api\//, /^\/cdn-cgi\//, /^\/onboarding/, /^\/legal/, /^\/consent/];
  const TEST = !!window.__fatsaKabukTest;       // testte claude.ai yerine sahte sunucu
  const ANA = (TEST ? location.origin : 'https://claude.ai') + '/artifact/' + ARTIFACT_ID;

  function claudeMu() { return TEST || location.hostname === 'claude.ai'; }
  function artifactMi(yol) { return yol === '/artifact/' + ARTIFACT_ID || yol.startsWith('/artifact/' + ARTIFACT_ID + '/'); }
  function girisMi(yol) { return GIRIS.some(r => r.test(yol)); }

  // ---------------------------------------------------------------- 1) Gezinme kilidi
  // Döngü koruması: 60 sn içinde 4 kez geri gönderdiysek Claude bir şey
  // onaylatmak istiyordur (yeni şartlar vb.); 3 dakika serbest bırak.
  function oku(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch { return null; } }
  function yaz(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} }
  function denetle() {
    if (!claudeMu()) return;
    const yol = location.pathname;
    if (artifactMi(yol) || girisMi(yol)) return;
    const simdi = Date.now();
    if ((oku('fatsaSerbest') || 0) > simdi) return;
    const gecmis = (oku('fatsaGeri') || []).filter(t => simdi - t < 60000);
    gecmis.push(simdi);
    if (gecmis.length >= 4) {
      yaz('fatsaGeri', []);
      yaz('fatsaSerbest', simdi + 3 * 60 * 1000);
      bildir('Claude bir onay istiyor. Bitirince uygulamayı kapatıp açın.');
      return;
    }
    yaz('fatsaGeri', gecmis);
    location.replace(ANA);
  }
  for (const ad of ['pushState', 'replaceState']) {
    const asil = history[ad];
    history[ad] = function () { const s = asil.apply(this, arguments); setTimeout(denetle, 0); return s; };
  }
  addEventListener('popstate', () => setTimeout(denetle, 0));
  setInterval(denetle, 1000);
  denetle();

  // ---------------------------------------------------------------- Küçük bildirim
  function bildir(metin, sure) {
    const ciz = () => {
      let el = document.getElementById('fatsa-bildirim');
      if (!el) {
        el = document.createElement('div');
        el.id = 'fatsa-bildirim';
        el.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(16px + env(safe-area-inset-bottom,0px));' +
          'z-index:2147483646;background:#1f3d75;color:#fff;font:600 15px -apple-system,Roboto,sans-serif;' +
          'padding:12px 14px;border-radius:12px;box-shadow:0 6px 18px rgba(0,0,0,.25);text-align:center';
        document.body.appendChild(el);
      }
      el.textContent = metin;
      el.style.display = 'block';
      clearTimeout(el._t);
      el._t = setTimeout(() => { el.style.display = 'none'; }, sure || 6000);
    };
    if (document.body) ciz(); else addEventListener('DOMContentLoaded', ciz);
  }

  // ---------------------------------------------------------------- 2) Görünüm kilidi
  const CSS = `
    html.fatsa-kilit, html.fatsa-kilit body { overflow: hidden !important; background: #f6f0e4 !important; overscroll-behavior: none !important; }
    html.fatsa-kilit .fatsa-ata > :not(.fatsa-ata):not(.fatsa-tam) { visibility: hidden !important; pointer-events: none !important; }
    html.fatsa-kilit .fatsa-ata { transform: none !important; filter: none !important; backdrop-filter: none !important;
      perspective: none !important; contain: none !important; will-change: auto !important; }
    html.fatsa-kilit iframe.fatsa-tam { position: fixed !important;
      top: env(safe-area-inset-top, 0px) !important; bottom: env(safe-area-inset-bottom, 0px) !important;
      left: env(safe-area-inset-left, 0px) !important; right: env(safe-area-inset-right, 0px) !important;
      width: calc(100% - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)) !important;
      height: calc(100% - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)) !important; max-width: none !important; max-height: none !important;
      margin: 0 !important; border: 0 !important; border-radius: 0 !important; z-index: 2147483000 !important;
      visibility: visible !important; pointer-events: auto !important; background: #f6f0e4; }
  `;
  let st = null;
  let bekliyor = false;
  function gorunur(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(el);
    return s.display !== 'none' && s.opacity !== '0';
  }
  function diyalogVar() {
    for (const el of document.querySelectorAll('[role="dialog"],[role="alertdialog"],dialog[open]')) {
      if (gorunur(el)) return true;
    }
    return false;
  }
  function enBuyukIframe() {
    let en = null, alan = 0;
    for (const f of document.querySelectorAll('iframe')) {
      const r = f.getBoundingClientRect();
      const a = r.width * r.height;
      if (a > alan) { alan = a; en = f; }
    }
    return alan >= 150 * 150 ? en : null;
  }
  function kilitSinifi(v) {
    const h = document.documentElement;
    if (h.classList.contains('fatsa-kilit') !== v) h.classList.toggle('fatsa-kilit', v);
  }
  function uygula() {
    bekliyor = false;
    if (!st) { st = document.createElement('style'); st.id = 'fatsa-kilit-stil'; st.textContent = CSS; }
    if (!st.isConnected) (document.head || document.documentElement).appendChild(st);
    if (!claudeMu() || !artifactMi(location.pathname)) { kilitSinifi(false); return; }
    const f = enBuyukIframe();
    if (!f) { kilitSinifi(false); return; }
    if (!f.classList.contains('fatsa-tam')) {
      document.querySelectorAll('.fatsa-tam').forEach(e => e.classList.remove('fatsa-tam'));
      f.classList.add('fatsa-tam');
    }
    const atalar = new Set();
    for (let e = f.parentElement; e; e = e.parentElement) atalar.add(e);
    document.querySelectorAll('.fatsa-ata').forEach(e => { if (!atalar.has(e)) e.classList.remove('fatsa-ata'); });
    atalar.forEach(e => { if (!e.classList.contains('fatsa-ata')) e.classList.add('fatsa-ata'); });
    kilitSinifi(!diyalogVar());
  }
  function planla() {
    if (bekliyor) return;
    bekliyor = true;
    requestAnimationFrame(uygula);
  }
  function kilitBaslat() {
    new MutationObserver(planla).observe(document.documentElement,
      { childList: true, subtree: true, attributes: true, attributeFilter: ['role', 'open', 'style', 'class', 'hidden'] });
    addEventListener('resize', planla);
    setInterval(planla, 1500);
    planla();
  }
  if (document.documentElement) kilitBaslat(); else addEventListener('DOMContentLoaded', kilitBaslat);

  // ---------------------------------------------------------------- 3) İndirmeler
  // Claude dosyayı genelde URL.createObjectURL + <a download>.click() ile indirir.
  // Blob'u hemen geri alabileceği (revoke) için oluşturulan blob'lar kısa süre saklanır.
  const bloblar = new Map();
  const asilOlustur = URL.createObjectURL;
  URL.createObjectURL = function (nesne) {
    const u = asilOlustur.apply(this, arguments);
    if (nesne instanceof Blob) {
      bloblar.set(u, nesne);
      setTimeout(() => bloblar.delete(u), 5 * 60 * 1000);
    }
    return u;
  };
  function yerli(eklenti, yontem, veri) {
    const C = window.Capacitor;
    if (!C || typeof C.nativePromise !== 'function') return Promise.reject(new Error('Capacitor yok'));
    return C.nativePromise(eklenti, yontem, veri);
  }
  function base64(blob) {
    return new Promise((ok, hata) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ''));
      r.onerror = () => hata(r.error);
      r.readAsDataURL(blob);
    });
  }
  function temizAd(ad) {
    ad = String(ad || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
    return ad || ('fatsa-' + new Date().toISOString().slice(0, 10));
  }
  async function blobAl(href) {
    if (bloblar.has(href)) return bloblar.get(href);
    const y = await fetch(href);
    return y.blob();
  }
  async function paylas(href, ad) {
    try {
      bildir('Dosya hazırlanıyor…', 3000);
      const blob = await blobAl(href);
      const data = await base64(blob);
      const yol = 'indirilen/' + temizAd(ad);
      const { uri } = await yerli('Filesystem', 'writeFile', { path: yol, data, directory: 'CACHE', recursive: true });
      await yerli('Share', 'share', { title: temizAd(ad), files: [uri], dialogTitle: 'Kaydet veya gönder' });
    } catch (e) {
      const m = String((e && e.message) || e);
      if (/cancel|iptal|abort/i.test(m)) return;
      bildir('Dosya kaydedilemedi: ' + m, 8000);
    }
  }
  window.__fatsaPaylas = paylas;                  // test ve Android indirme dinleyicisi için
  function indirmeMi(a) {
    if (!a || !a.href) return false;
    return /^(blob|data):/i.test(a.href) && (a.hasAttribute('download') || /^data:/i.test(a.href));
  }
  function adBul(a) {
    const d = a.getAttribute('download');
    if (d) return d;
    const m = /^data:([^;,]+)/i.exec(a.href);
    const uz = m ? ({ 'application/pdf': 'pdf', 'application/json': 'json', 'text/csv': 'csv' }[m[1]] || 'dat') : 'dat';
    return 'fatsa-' + new Date().toISOString().slice(0, 10) + '.' + uz;
  }
  const asilTikla = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (indirmeMi(this)) { paylas(this.href, adBul(this)); return; }
    return asilTikla.apply(this, arguments);
  };
  document.addEventListener('click', e => {
    const a = e.target && e.target.closest ? e.target.closest('a') : null;
    if (indirmeMi(a)) { e.preventDefault(); e.stopPropagation(); paylas(a.href, adBul(a)); }
  }, true);
})();
