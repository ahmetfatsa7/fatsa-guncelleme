/* Fatsa İnşaat masaüstü: Claude ortamının yerel karşılığı.
   index.html'in kullandığı window.claude.use(...) yeteneklerini bilgisayarda sağlar:
   db (veriler: Belgeler/FatsaInsaat/veri/veri.json), user (tek kullanıcı, yönetici), downloads (kaydet),
   assets (fiş/şantiye fotoğrafları), sample (yalnız Claude API anahtarı girilmişse). dictation yok. */
(() => {
  'use strict';
  const N = window.fatsaYerel;
  if (!N) return;

  // ---------- yardımcılar ----------
  const kopya = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const dondur = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const k in o) dondur(o[k]); } return o; };
  const duz = v => v && typeof v === 'object' && !Array.isArray(v);
  const hata = (code, message, ek) => Object.assign({ code, message: message || code }, ek || {});
  const yeniId = () => { const a = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'; let s = ''; const r = crypto.getRandomValues(new Uint8Array(20)); for (const x of r) s += a[x % a.length]; return s; };
  const SEG = /^[A-Za-z0-9_\-.~:@+]+$/;
  function parcala(p, cift) {
    if (typeof p !== 'string' || !p) throw new TypeError('Geçersiz yol');
    const s = p.split('/');
    for (const x of s) if (!x || x === '.' || x === '..' || !SEG.test(x)) throw new TypeError('Geçersiz yol parçası: ' + p);
    if ((s.length % 2 === 0) !== cift) throw new TypeError((cift ? 'Belge' : 'Koleksiyon') + ' yolu değil (' + s.length + ' parça): ' + p);
    return s;
  }

  // ---------- veri deposu ----------
  const STORE = new Map();
  const hazir = N.dbYukle().then(o => { for (const [k, v] of Object.entries(o || {})) STORE.set(k, v); });
  const META = Object.freeze({ fromCache: false, hasPendingWrites: false });
  const dinleyiciler = new Set();
  let bildirimBekliyor = false;
  function bildir() {
    if (bildirimBekliyor) return;
    bildirimBekliyor = true;
    setTimeout(() => { bildirimBekliyor = false; for (const d of [...dinleyiciler]) d.calis(); }, 0);
  }
  function yaz(yol, veri) {
    if (veri === undefined) { STORE.delete(yol); N.dbYaz(yol, null); }
    else { const k = kopya(veri); STORE.set(yol, k); N.dbYaz(yol, JSON.stringify(k)); }
    bildir();
  }
  // Ortak klasörde başka bilgisayarın kaydettikleri: belleğe al, ekranlar kendini yeniler (geri yazılmaz)
  if (N.disDegisiklik) N.disDegisiklik(L => {
    hazir.then(() => {
      for (const [yol, metin] of L || []) { if (metin == null) STORE.delete(yol); else STORE.set(yol, JSON.parse(metin)); }
      bildir();
    });
  });
  function belgeSnap(yol) {
    const id = yol.split('/').pop(), v = STORE.get(yol);
    const veri = v === undefined ? undefined : dondur(kopya(v));
    return Object.freeze({ id, exists: veri !== undefined, data: () => veri, metadata: META });
  }
  function birlestir(a, b) {
    const o = { ...a };
    for (const k of Object.keys(b)) o[k] = duz(b[k]) && duz(a[k]) ? birlestir(a[k], b[k]) : kopya(b[k]);
    return o;
  }

  function belgeRef(yol) {
    parcala(yol, true);
    return Object.freeze({
      id: yol.split('/').pop(), path: yol,
      get: async () => { await hazir; return belgeSnap(yol); },
      set: async (d) => { await hazir; if (!duz(d)) throw hata('invalid_argument', 'Belge bir nesne olmalı'); yaz(yol, d); },
      update: async (d) => { await hazir; if (!duz(d)) throw hata('invalid_argument', 'Belge bir nesne olmalı'); const v = STORE.get(yol); if (v === undefined) throw hata('invalid_argument', 'Belge yok: ' + yol); yaz(yol, birlestir(v, d)); },
      delete: async () => { await hazir; if (STORE.has(yol)) yaz(yol, undefined); },
      acquire: async (o) => ({ acquired: true, version: 1, expiresAt: new Date(Date.now() + ((o && o.ttlMs) || 30000)).toISOString(), holder: o && o.holder }),
      onSnapshot: (next, err) => {
        let son = null, kapali = false;
        const d = { calis() { if (kapali) return; const s = belgeSnap(yol); const j = JSON.stringify(STORE.get(yol) ?? null); if (j === son) return; son = j; try { next(s); } catch (e) { reportError(e); } } };
        hazir.then(() => { if (!kapali) { dinleyiciler.add(d); d.calis(); } }, e => err && err(hata('unavailable', String(e))));
        return () => { kapali = true; dinleyiciler.delete(d); };
      },
      collection: (alt) => koleksiyonRef(yol + '/' + alt)
    });
  }

  const ALAN = (v, f) => v == null ? undefined : v[f];
  function karsilastir(a, b) {
    if (a === b) return 0;
    if (a === undefined || a === null) return 1;
    if (b === undefined || b === null) return -1;
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
  }
  function uyar(deger, op, hedef) {
    switch (op) {
      case '==': return JSON.stringify(deger) === JSON.stringify(hedef);
      case '!=': return deger !== undefined && JSON.stringify(deger) !== JSON.stringify(hedef);
      case '<': return deger !== undefined && karsilastir(deger, hedef) < 0;
      case '<=': return deger !== undefined && karsilastir(deger, hedef) <= 0;
      case '>': return deger !== undefined && karsilastir(deger, hedef) > 0;
      case '>=': return deger !== undefined && karsilastir(deger, hedef) >= 0;
      case 'in': return Array.isArray(hedef) && hedef.some(h => JSON.stringify(h) === JSON.stringify(deger));
      case 'not-in': return deger !== undefined && Array.isArray(hedef) && !hedef.some(h => JSON.stringify(h) === JSON.stringify(deger));
      case 'array-contains': return Array.isArray(deger) && deger.some(x => JSON.stringify(x) === JSON.stringify(hedef));
      default: throw hata('invalid_argument', 'Bilinmeyen işleç: ' + op);
    }
  }
  function sorgu(kol, filtre, sira, sinir) {
    const on = kol + '/';
    let L = [];
    for (const [yol, v] of STORE) {
      if (!yol.startsWith(on)) continue;
      const id = yol.slice(on.length);
      if (id.includes('/')) continue;
      if (filtre.every(([f, op, h]) => uyar(ALAN(v, f), op, h))) L.push([id, yol]);
    }
    if (sira) { const [f, yon] = sira; L.sort((a, b) => { const r = karsilastir(ALAN(STORE.get(a[1]), f), ALAN(STORE.get(b[1]), f)); const x = yon === 'desc' ? -r : r; return x || (a[0] < b[0] ? -1 : 1); }); }
    else L.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
    if (sinir) L = L.slice(0, sinir);
    return L.map(x => x[1]);
  }
  function sorguSnap(yollar, onceki) {
    const docs = yollar.map(belgeSnap);
    const degisim = [];
    const simdi = new Map(yollar.map((y, i) => [y, i]));
    if (onceki) {
      onceki.yollar.forEach((y, i) => { if (!simdi.has(y)) degisim.push({ type: 'removed', doc: onceki.docs[i], oldIndex: i, newIndex: -1 }); });
      yollar.forEach((y, i) => { const j = onceki.yollar.indexOf(y); if (j < 0) degisim.push({ type: 'added', doc: docs[i], oldIndex: -1, newIndex: i }); else if (onceki.json[j] !== JSON.stringify(STORE.get(y))) degisim.push({ type: 'modified', doc: docs[i], oldIndex: j, newIndex: i }); });
    } else docs.forEach((d, i) => degisim.push({ type: 'added', doc: d, oldIndex: -1, newIndex: i }));
    return Object.freeze({ docs, size: docs.length, empty: !docs.length, docChanges: () => degisim, metadata: META });
  }
  function sorguRef(kol, filtre, sira, sinir) {
    const q = {
      where: (f, op, h) => { if (filtre.length >= 10) throw hata('invalid_argument', 'En çok 10 filtre'); return sorguRef(kol, [...filtre, [f, op, h]], sira, sinir); },
      orderBy: (f, yon) => sorguRef(kol, filtre, [f, yon === 'desc' ? 'desc' : 'asc'], sinir),
      limit: (n) => sorguRef(kol, filtre, sira, Math.max(1, Math.min(1000, n | 0))),
      get: async () => { await hazir; return sorguSnap(sorgu(kol, filtre, sira, sinir), null); },
      onSnapshot: (next, err) => {
        let son = null, kapali = false;
        const d = { calis() {
          if (kapali) return;
          const yollar = sorgu(kol, filtre, sira, sinir), json = yollar.map(y => JSON.stringify(STORE.get(y)));
          const imza = yollar.join('\n') + '\n' + json.join('\n');
          if (son && son.imza === imza) return;
          const s = sorguSnap(yollar, son);
          son = { imza, yollar, json, docs: s.docs };
          try { next(s); } catch (e) { reportError(e); }
        } };
        hazir.then(() => { if (!kapali) { dinleyiciler.add(d); d.calis(); } }, e => err && err(hata('unavailable', String(e))));
        return () => { kapali = true; dinleyiciler.delete(d); };
      }
    };
    return q;
  }
  function koleksiyonRef(kol) {
    parcala(kol, false);
    const q = sorguRef(kol, [], null, 0);
    return Object.freeze({
      ...q, path: kol,
      doc: (id) => belgeRef(kol + '/' + (id === undefined ? yeniId() : id)),
      add: async (d) => { const r = belgeRef(kol + '/' + yeniId()); await r.set(d); return r; }
    });
  }
  const DB = Object.freeze({ doc: belgeRef, collection: koleksiyonRef });

  // ---------- user: bu bilgisayardaki tek kullanıcı, yönetici ----------
  const UID = 'yerel-kullanici';
  const USER = Object.freeze({
    id: async () => UID, name: async () => 'Siz',
    canEdit: async () => true, isOwner: async () => true, can: async () => true,
    profiles: async (ids) => Object.fromEntries((ids || []).map(i => [i, { name: i === UID ? 'Siz' : '' }]))
  });

  // ---------- downloads ----------
  async function baytlar(v) {
    if (v instanceof Blob) return new Uint8Array(await v.arrayBuffer());
    if (v instanceof ArrayBuffer) return new Uint8Array(v);
    if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    return new TextEncoder().encode(String(v == null ? '' : v));
  }
  const DOWNLOADS = Object.freeze({
    save: async ({ filename, data } = {}) => {
      const r = await N.indir(String(filename || 'dosya'), await baytlar(data));
      if (r === 'declined') throw hata('declined', 'İndirme iptal edildi');
    }
  });

  // ---------- assets ----------
  const ASSETS = Object.freeze({
    upload: async (blob) => { const id = await N.assetYukle(await baytlar(blob), (blob && blob.type) || ''); return { id, url: '/_blob/' + id }; },
    delete: async (id) => { await N.assetSil(String(id)); },
    url: (id) => '/_blob/' + id
  });

  // ---------- sample: Claude API anahtarı varsa ----------
  const MODEL = { quick: 'claude-haiku-5-5', default: 'claude-opus-5-5', complex: 'claude-opus-5-5', inherit: 'claude-opus-5-5' };
  async function resimB64(blob) {
    const bmp = await createImageBitmap(blob);
    const olc = Math.min(1, Math.sqrt(1200000 / (bmp.width * bmp.height)));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * olc)); c.height = Math.max(1, Math.round(bmp.height * olc));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.85);
    return url.slice(url.indexOf(',') + 1);
  }
  function jsonCoz(t) {
    const s = String(t || '').trim();
    try { return JSON.parse(s); } catch (e) { }
    const f = s.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (f) { try { return JSON.parse(f[1]); } catch (e) { } }
    const i = s.search(/[\[{]/), j = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
    if (i >= 0 && j > i) { try { return JSON.parse(s.slice(i, j + 1)); } catch (e) { } }
    throw hata('invalid_json', 'Yanıt JSON değil', { text: s });
  }
  async function claudeCagir(girdi, o, jsonMu) {
    o = o || {};
    const sinyal = o.signal;
    if (sinyal && sinyal.aborted) throw hata('cancelled');
    let mesajlar;
    if (typeof girdi === 'string') mesajlar = [{ role: 'user', content: girdi }];
    else if (Array.isArray(girdi) && girdi.length) mesajlar = girdi.map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') }));
    else throw hata('invalid_request', 'Girdi boş');
    // Aynı roldeki ardışık turları birleştir
    const birl = [];
    for (const m of mesajlar) { const s = birl[birl.length - 1]; if (s && s.role === m.role) s.content += '\n\n' + m.content; else birl.push({ ...m }); }
    if (birl[0].role !== 'user' || birl[birl.length - 1].role !== 'user') throw hata('invalid_request', 'Konuşma kullanıcı turuyla başlayıp bitmeli');
    const resimler = o.images ? Array.from(o.images instanceof Blob ? [o.images] : o.images) : [];
    if (resimler.length) {
      const son = birl[birl.length - 1], bloklar = [];
      for (const r of resimler) bloklar.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await resimB64(r) } });
      bloklar.push({ type: 'text', text: son.content });
      son.content = bloklar;
    }
    const tier = MODEL[o.modelTier] ? o.modelTier : 'default';
    const araclar = (o.tools || []).map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema || { type: 'object', properties: {} } }));
    let sistem = 'Sen Fatsa İnşaat uygulamasının içinden çağrılıyorsun. Türkçe yanıt ver.';
    if (jsonMu) sistem += ' Yanıtın bir program tarafından JSON olarak okunacak: yalnız istenen JSON değerini yaz, başka metin ekleme.';
    const api = birl.slice();
    let metin = '', kesik = false;
    const yayin = ek => { if (!ek) return; const delta = (metin ? '\n\n' : '') + ek; metin += delta; if (o.onText) try { o.onText({ text: metin, delta }); } catch (e) { console.error(e); } };
    for (let tur = 0; tur < 8; tur++) {
      const govde = { model: MODEL[tier], max_tokens: 16000, system: sistem, messages: api };
      if (tier === 'complex') govde.output_config = { effort: 'high' };
      if (araclar.length) govde.tools = araclar;
      const r = await N.claudeMesaj(JSON.stringify(govde));
      if (sinyal && sinyal.aborted) throw hata('cancelled', '', { text: metin || undefined });
      if (r.hata) throw hata(r.hata.code, r.hata.message, metin ? { text: metin } : {});
      const y = r.yanit;
      if (y.stop_reason === 'refusal') throw hata('refused', 'Claude bu isteği yanıtlamadı');
      yayin((y.content || []).filter(b => b.type === 'text').map(b => b.text).join(''));
      if (y.stop_reason === 'tool_use' && araclar.length) {
        api.push({ role: 'assistant', content: y.content });
        const kontrol = new AbortController();
        if (sinyal) sinyal.addEventListener('abort', () => kontrol.abort(), { once: true });
        const sonuclar = await Promise.all(y.content.filter(b => b.type === 'tool_use').map(async b => {
          const t = o.tools.find(x => x.name === b.name);
          try {
            if (!t) throw new Error('Böyle bir araç yok: ' + b.name);
            const s = await t.execute(b.input || {}, { signal: kontrol.signal });
            return { type: 'tool_result', tool_use_id: b.id, content: typeof s === 'string' ? s : JSON.stringify(s === undefined ? null : s) };
          } catch (e) { return { type: 'tool_result', tool_use_id: b.id, content: 'Error: ' + ((e && e.message) || e), is_error: true }; }
        }));
        api.push({ role: 'user', content: sonuclar });
        continue;
      }
      kesik = y.stop_reason === 'max_tokens';
      break;
    }
    if (!metin.trim()) throw hata('empty_completion', 'Boş yanıt');
    return { text: metin, truncated: kesik, modelTierApplied: tier === 'inherit' ? 'default' : tier };
  }
  function sampleYap() {
    const f = (girdi, o) => claudeCagir(girdi, o, false);
    f.json = async (girdi, o) => jsonCoz((await claudeCagir(girdi, o, true)).text);
    f.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 10, maxInputBytes: 20 * 1024 * 1024, mediaTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] }, tools: { maxCount: 20 }, modelTiers: ['default', 'complex', 'quick'] });
    return Object.freeze(f);
  }

  // ---------- window.claude ----------
  let BAGLI = false;
  const durumHazir = N.claudeDurum().then(d => { BAGLI = !!(d && d.bagli); }, () => { });
  const use = async (ad) => {
    await new Promise(r => setTimeout(r, 0));
    switch (ad) {
      case 'db': await hazir; return DB;
      case 'user': return USER;
      case 'downloads': return DOWNLOADS;
      case 'assets': return ASSETS;
      case 'sample': await durumHazir; return BAGLI ? sampleYap() : null;
      default: return null;
    }
  };
  Object.defineProperty(window, 'claude', { value: Object.freeze({ use }), writable: false, configurable: false });
  window.__cerceve = false;

  // ---------- Üstte Claude durumu + ayarlar penceresi ----------
  const CSS = `
  #fz-durum{position:fixed;top:8px;right:10px;z-index:2147483000;font:600 12px/1 Inter,-apple-system,Segoe UI,sans-serif;padding:7px 11px;border-radius:999px;border:1px solid #d9d3c7;background:#fffdf8;color:#6b6760;cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,.08)}
  #fz-durum.bagli{border-color:#9bd3ae;background:#eefaf2;color:#1f7a44}
  #fz-durum i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#b9b2a6;margin-right:6px;vertical-align:-1px}
  #fz-durum.bagli i{background:#22a55a}
  #fz-gunc{position:fixed;top:8px;right:150px;z-index:2147483000;font:700 12px/1 Inter,-apple-system,Segoe UI,sans-serif;padding:7px 12px;border-radius:999px;border:1px solid #1f3a6e;background:#1f3a6e;color:#fff;cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,.15)}
  #fz-gunc[disabled]{opacity:.7;cursor:default}
  @media print{#fz-gunc{display:none!important}}
  @media print{#fz-durum,#fz-ayar{display:none!important}}
  #fz-ayar{position:fixed;inset:0;z-index:2147483001;background:rgba(20,18,15,.45);display:flex;align-items:center;justify-content:center;padding:16px}
  #fz-ayar .k{background:#fffdf8;color:#1d1d1f;border-radius:14px;max-width:520px;width:100%;max-height:90vh;overflow:auto;padding:22px;font:14px/1.5 Inter,-apple-system,Segoe UI,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.25)}
  #fz-ayar h2{margin:0 0 6px;font-size:19px}#fz-ayar h3{margin:18px 0 4px;font-size:15px}
  #fz-ayar p{margin:6px 0;color:#4a4640}#fz-ayar input[type=password]{width:100%;box-sizing:border-box;padding:10px;border:1px solid #d9d3c7;border-radius:8px;font:inherit}
  #fz-ayar button{font:600 14px Inter,-apple-system,sans-serif;padding:9px 14px;border-radius:8px;border:1px solid #1f3a6e;background:#1f3a6e;color:#fff;cursor:pointer;margin:8px 8px 0 0}
  #fz-ayar button.g{background:transparent;color:#1f3a6e}#fz-ayar .m{font-size:13px;margin-top:8px;min-height:1em}
  #fz-ayar .m.h{color:#b42318}#fz-ayar .m.o{color:#1f7a44}
  #fz-diger{position:fixed;top:44px;right:10px;z-index:2147483000;max-width:340px;font:13px/1.45 Inter,-apple-system,Segoe UI,sans-serif;padding:10px 12px;border-radius:10px;border:1px solid #e3c77a;background:#fff8e1;color:#5c4400;box-shadow:0 2px 8px rgba(0,0,0,.12)}
  #fz-diger button{margin-left:8px;border:0;background:transparent;color:#5c4400;font-weight:700;cursor:pointer}
  @media print{#fz-diger{display:none!important}}`;
  function durumCiz() {
    let el = document.getElementById('fz-durum');
    if (!el) {
      if (!document.body) return;
      const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
      el = document.createElement('button'); el.id = 'fz-durum'; el.type = 'button';
      el.addEventListener('click', () => ayarAc());
      document.body.appendChild(el);
    }
    el.className = BAGLI ? 'bagli' : '';
    el.innerHTML = '<i></i>' + (BAGLI ? 'Claude bağlı' : 'Claude bağlı değil');
    el.title = BAGLI ? 'Asistan ve fiş okuma açık. Ayarlar için tıklayın.' : 'Uygulama Claude olmadan çalışır. Asistan ve fiş okuma için tıklayıp bağlanın.';
  }
  function ayarAc() {
    if (document.getElementById('fz-ayar')) return;
    const w = document.createElement('div'); w.id = 'fz-ayar';
    w.innerHTML = `<div class="k" role="dialog" aria-modal="true">
      <h2>Ayarlar</h2>
      <h3>Claude bağlantısı (isteğe bağlı)</h3>
      <p>Uygulama Claude olmadan tam çalışır. Asistan, fişten okuma gibi yapay zekâ özellikleri için Claude API anahtarı girin. Anahtar console.anthropic.com adresinden alınır; kullandıkça ücretlenir (claude.ai aboneliğinden ayrıdır). Anahtar bu bilgisayarda şifreli saklanır.</p>
      <p><b>Durum:</b> <span id="fz-d">${BAGLI ? 'bağlı' : 'bağlı değil'}</span></p>
      <input type="password" id="fz-k" placeholder="sk-ant-..." autocomplete="off">
      <div><button id="fz-bag">Bağlan</button>${BAGLI ? '<button class="g" id="fz-kes">Bağlantıyı kes</button>' : ''}</div>
      <div class="m" id="fz-km"></div>
      <h3>Veri aktarma</h3>
      <p>Claude'daki eski uygulamadan aldığınız <b>tam yedek</b> (.json) dosyasını seçin. Veriler bu bilgisayara kopyalanır; aynı kimlikli kayıtlar yedektekiyle değişir.</p>
      <div><button id="fz-sec">Yedek dosyası seç…</button><input type="file" id="fz-dosya" accept=".json,application/json" hidden></div>
      <div class="m" id="fz-im"></div>
      <h3>Güncelleme</h3>
      <p>Uygulama sürümü: <b id="fz-sur">…</b>. Güncellemeler kendiliğinden denetlenir; yeni sürüm varsa üstte "Güncelleme var" düğmesi çıkar. Verileriniz güncellemeden etkilenmez.</p>
      <div><button class="g" id="fz-gd">Şimdi denetle</button></div>
      <div class="m" id="fz-gm"></div>
      <h3>Veri klasörü</h3>
      <p>Veriler şu klasörde: <b id="fz-vy">…</b></p>
      <p>İki bilgisayarda aynı verilerle çalışmak için her iki bilgisayarda da Dropbox gibi eşitlenen <b>aynı</b> klasörü seçin. Kayıtlar kayıt kayıt birleştirilir: bir bilgisayarın değişikliği diğerininkini silmez; ikisi aynı kaydı değiştirirse en son kaydedilen kalır. Diğer bilgisayarın kaydettikleri birkaç saniye içinde ekrana gelir.</p>
      <div><button class="g" id="fz-vs">Veri klasörünü değiştir…</button></div>
      <div class="m" id="fz-vm"></div>
      <h3>Klasörler</h3>
      <p>Yedekler: Belgeler › FatsaInsaat › Yedekler (her gün otomatik yedek alınır).</p>
      <div><button class="g" id="fz-vk">Veri klasörünü aç</button><button class="g" id="fz-yk">Yedek klasörünü aç</button></div>
      <div style="text-align:right;margin-top:14px"><button class="g" id="fz-kapat">Kapat</button></div></div>`;
    document.body.appendChild(w);
    const $ = s => w.querySelector(s), kapat = () => w.remove();
    w.addEventListener('click', e => { if (e.target === w) kapat(); });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { kapat(); document.removeEventListener('keydown', esc); } });
    $('#fz-kapat').onclick = kapat;
    if (N.arayuzBilgi) N.arayuzBilgi().then(b => { $('#fz-sur').textContent = b.surum + ' (uygulama ' + b.kabuk + ')'; });
    $('#fz-gd').onclick = async () => { const m = $('#fz-gm'); m.className = 'm'; m.textContent = 'Denetleniyor…'; const g = await guncelle(true); m.className = 'm ' + (g && g.hata ? 'h' : 'o'); m.textContent = g && g.hata ? g.hata : g && g.var ? 'Yeni sürüm var: ' + g.surum + '. Üstteki düğmeye basın.' : g && g.kabuk ? 'Uygulamanın yeni bir kurulumu gerekiyor (üstteki düğme).' : 'Uygulama güncel.'; };
    $('#fz-vk').onclick = () => N.klasorAc('veri');
    const vyYaz = () => N.veriBilgi && N.veriBilgi().then(b => { $('#fz-vy').textContent = b.yol + (b.varsayilan ? ' (bu bilgisayar)' : ''); });
    vyYaz();
    $('#fz-vs').onclick = async () => {
      const m = $('#fz-vm');
      if (!N.veriKlasoruSec) return;
      m.className = 'm'; m.textContent = 'Klasör seçin…';
      const r = await N.veriKlasoruSec();
      if (r && r.ok) { m.className = 'm o'; m.textContent = 'Veriler artık burada: ' + r.yol + '. Uygulama yenileniyor…'; setTimeout(() => location.reload(), 1500); }
      else m.textContent = '';
    };
    $('#fz-yk').onclick = () => N.klasorAc('yedek');
    $('#fz-bag').onclick = async () => {
      const k = $('#fz-k').value.trim(), m = $('#fz-km');
      if (!k) { m.className = 'm h'; m.textContent = 'Anahtarı yapıştırın.'; return; }
      m.className = 'm'; m.textContent = 'Deneniyor…';
      const r = await N.claudeAnahtar(k);
      if (r && r.ok) { m.className = 'm o'; m.textContent = 'Bağlandı. Uygulama yenileniyor…'; setTimeout(() => location.reload(), 900); }
      else { m.className = 'm h'; m.textContent = (r && r.mesaj) || 'Bağlanılamadı.'; }
    };
    if ($('#fz-kes')) $('#fz-kes').onclick = async () => { await N.claudeAnahtar(''); location.reload(); };
    $('#fz-sec').onclick = () => $('#fz-dosya').click();
    $('#fz-dosya').onchange = async (e) => {
      const f = e.target.files && e.target.files[0], m = $('#fz-im');
      if (!f) return;
      try {
        const o = JSON.parse(await f.text());
        let belgeler = null;
        if (o && o.belgeler && o.tur === 'fatsa-masaustu-veri') belgeler = o.belgeler;
        else if (o && o.k && (o.tur === 'fatsa-insaat-tam-yedek' || o.tur === 'fatsa-tam-yedek')) {
          belgeler = {};
          for (const [kol, L] of Object.entries(o.k)) for (const [id, v] of Object.entries(L || {})) belgeler[kol + '/' + id] = v;
        }
        if (!belgeler) { m.className = 'm h'; m.textContent = 'Bu bir tam yedek dosyası değil. Eski uygulamada Ana sayfa › "Yedeği indir (JSON)" ile alınan dosyayı seçin.'; return; }
        const n = Object.keys(belgeler).length;
        if (!confirm(n + ' kayıt bu bilgisayara aktarılacak. Devam edilsin mi?')) return;
        await hazir;
        for (const [yol, v] of Object.entries(belgeler)) { try { parcala(yol, true); if (duz(v)) yaz(yol, v); } catch (er) { } }
        m.className = 'm o'; m.textContent = n + ' kayıt aktarıldı. Uygulama yenileniyor…';
        setTimeout(() => location.reload(), 1200);
      } catch (er) { m.className = 'm h'; m.textContent = 'Dosya okunamadı: ' + ((er && er.message) || er); }
    };
  }
  window.__fatsaAyar = ayarAc;

  // ---------- Aynı veri başka bilgisayarda da açıksa uyar ----------
  let digerKapatildi = '';
  if (N.digerAcik) N.digerAcik(L => {
    const el = document.getElementById('fz-diger'), anahtar = (L || []).join(',');
    if (!L || !L.length || anahtar === digerKapatildi) { if (el) el.remove(); return; }
    const k = el || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'fz-diger' }));
    k.textContent = 'Veriler şu an ' + L.join(', ') + ' bilgisayarında da açık. Değişiklikler kayıt kayıt birleştirilir; aynı kaydı iki yerde aynı anda değiştirmeyin.';
    const b = document.createElement('button'); b.textContent = 'Tamam'; b.onclick = () => { digerKapatildi = anahtar; k.remove(); };
    k.appendChild(b);
  });

  // ---------- Güncelleme düğmesi ----------
  function guncDugme(g) {
    let el = document.getElementById('fz-gunc');
    if (!g || (!g.var && !g.kabuk)) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('button'); el.id = 'fz-gunc'; el.type = 'button'; document.body.appendChild(el); }
    if (g.kabuk) {
      el.textContent = 'Yeni kurulum gerekiyor';
      el.title = 'Bu güncelleme için uygulamanın yenisini kurmanız gerekiyor.' + (g.kabuk.indir ? ' Tıklayınca indirme sayfası açılır.' : '');
      el.onclick = () => { if (g.kabuk.indir) window.open(g.kabuk.indir); };
      return;
    }
    el.textContent = 'Güncelleme var · Yükle';
    el.title = 'Sürüm ' + g.surum + (g.notlar ? '\n' + g.notlar : '') + '\nVerileriniz etkilenmez.';
    el.disabled = false;
    el.onclick = async () => {
      if (!confirm('Sürüm ' + g.surum + ' yüklensin mi?' + (g.notlar ? '\n\n' + g.notlar : '') + '\n\nVerileriniz etkilenmez. Sorun çıkarsa uygulama önceki sürüme kendiliğinden döner.')) return;
      el.disabled = true; el.textContent = 'İndiriliyor…';
      const r = await N.guncellemeYukle();
      if (r && r.ok) el.textContent = 'Yükleniyor…';
      else { el.disabled = false; el.textContent = 'Güncelleme var · Yükle'; alert('Güncelleme yüklenemedi: ' + ((r && r.mesaj) || '')); }
    };
  }
  async function guncelle(elle) {
    if (!N.guncellemeDenetle) return null;
    const g = await N.guncellemeDenetle();
    guncDugme(g);
    return g;
  }
  window.__fatsaGuncelle = async (elle) => {
    const g = await guncelle(elle);
    if (elle && g && !g.var && !g.kabuk) alert(g.hata || 'Uygulama güncel.');
  };
  if (N.guncellemeDurum) N.guncellemeDurum(g => { if (document.body) guncDugme(g); });

  // ---------- Açılış denetimi: arayüz düzgün çizildiyse bildir (güncellemeden sonra geri dönüşü önler) ----------
  (function saglik() {
    let n = 0;
    const t = setInterval(() => {
      const m = document.querySelector('main');
      const yazi = m ? m.innerText || '' : '';
      if (m && yazi.length > 80 && !/^\s*Yükleniyor/.test(yazi)) { clearInterval(t); if (N.arayuzCalisti) N.arayuzCalisti(); }
      else if (++n > 50) clearInterval(t);
    }, 500);
  })();
  // İlk açılışta veri yoksa aktarma penceresini göster
  const ilkAcilis = hazir.then(() => ![...STORE.keys()].some(k => k.startsWith('projeler/')));
  durumHazir.then(() => {
    const basla = () => { durumCiz(); ilkAcilis.then(bos => { if (bos) ayarAc(); }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', basla); else basla();
  });
  if (N.claudeDegisti) N.claudeDegisti(d => { BAGLI = !!(d && d.bagli); durumCiz(); });
})();
