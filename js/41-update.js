// Reopening Halcyon in place, and noticing when a newer version is up.
//
// On a website a reopen is an ordinary reload. The ICH launcher (and about:blank cloaking) runs Halcyon in a page with no address of its own, where a
// reload has nothing to load. There, this puts the page together again from the files it already has, or from newer ones on GitHub, and swaps it in.
// version.json is written by build_loader.py: a hash of every file. When the copy online has another id than this page, there is an update.
window.HalcyonUpdate = (() => {
  'use strict';
  const MINE = window.__HAL_BUILD || '', EVERY = 5 * 60000, CODE = /\.(html?|js|css|json)$/i, LAZY = /\.(mp4|bin|wasm)$/i, ENTRY = 'index.html';
  const TYPES = { js: 'application/javascript', css: 'text/css', html: 'text/html', json: 'application/json', wasm: 'application/wasm', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2', mp4: 'video/mp4', txt: 'text/plain' };
  const typeOf = p => TYPES[(/\.(\w+)$/.exec(p) || [])[1]?.toLowerCase()] || 'application/octet-stream';
  const homeless = /^(about|blob):/.test(location.protocol), ST = () => window.HalcyonState;
  // the frame Halcyon sits in, when the page around it is ours to use
  const frame = (() => { try { const f = window.frameElement; return f && f.ownerDocument.defaultView ? f : null; } catch { return null; } })();
  const host = frame ? frame.ownerDocument.defaultView : window;
  const path = p => p.split('/').map(encodeURIComponent).join('/');

  /* ---------- the launcher's file system: a script at the top of the page holding { path: address } ---------- */
  const kit = (() => {
    if (!homeless) return null;
    for (const s of document.querySelectorAll('head script:not([src])')) {
      const t = s.textContent, a = t.indexOf(')({"'), z = t.indexOf(');\n(function(){try{if(window.__rlCam'); if (a < 0 || z < a) continue;
      const m = /^([\s\S]*\}),("https:[^"]*\/"),(?:true|false)$/.exec(t.slice(a + 2, z)); if (!m) continue;
      try { return { pre: t.slice(0, a + 2), map: JSON.parse(m[1]), base: JSON.parse(m[2]), post: t.slice(z) }; } catch { }
    }
    return null;
  })();
  // the same place on GitHub written the short way, so the launcher's file system doesn't answer with the copy we already have
  const online = kit ? kit.base.replace('/refs/heads/', '/') : homeless ? '' : new URL('./', location.href).href;

  async function get(url, opts, ms = 30000) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try { const r = await fetch(url, { ...opts, signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return { url: r.url, buf: await r.arrayBuffer() }; } finally { clearTimeout(t); }
  }
  const hash = async buf => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)).subarray(0, 16), x => x.toString(16).padStart(2, '0')).join('');
  async function each(list, n, f) { const todo = list.slice(); await Promise.all(Array.from({ length: n }, async () => { while (todo.length) await f(todo.shift()); })); }
  async function manifest(url) { const m = JSON.parse(new TextDecoder().decode((await get(url, { cache: 'no-store' }, 15000)).buf)); if (!m || typeof m.id !== 'string' || !m.files?.[ENTRY]) throw new Error('bad version.json'); return m; }
  async function download(p, want) {
    for (let i = 0; i < 3; i++) {
      try { const { buf } = await get(`${online}${path(p)}?v=${want}${i ? '&t=' + Date.now() : ''}`, {}, 60000); if (await hash(buf) === want) return buf; } catch { }
      await new Promise(r => setTimeout(r, 900 * (i + 1)));
    }
    throw new Error('The new files aren\u2019t all available yet.');
  }

  /* ---------- putting the page together ---------- */
  async function build(next, progress) {
    const old = kit.map, now = next ? await manifest('version.json').catch(() => null) : null;   // through the file system: the version.json this page came with
    const names = next ? Object.keys(next.files) : Object.keys(old), got = {}, raw = {}, urls = {}, swap = {}, made = [];
    const size = p => next ? next.files[p][1] : 1, later = p => next ? LAZY.test(p) : /^https:/i.test(old[p]), load = names.filter(p => !later(p));
    const total = load.reduce((n, p) => n + size(p), 0) || 1; let done = 0;
    await each(load, 6, async p => {
      try {
        if (!next || (old[p] && now?.files[p]?.[0] === next.files[p][0])) { try { const r = await get(p); got[p] = r.buf; if (/^blob:/i.test(r.url)) swap[r.url] = p; } catch (e) { if (!next) throw e; } }
        if (!got[p] && next) { got[p] = await download(p, next.files[p][0]); raw[p] = 1; }
      } catch (e) { if (CODE.test(p)) throw e; urls[p] = kit.base + path(p); }   // a picture that won't load is no reason to stop
      done += size(p); progress?.(done / total);
    });
    for (const [p, u] of Object.entries(old)) if (/^blob:/i.test(u)) swap[u] = p;
    for (const p of names) if (later(p)) urls[p] = !next ? old[p] : now?.files[p]?.[0] === next.files[p][0] && old[p] ? old[p] : `${kit.base}${path(p)}?v=${next.files[p][0]}`;
    const add = (p, data) => { made.push(urls[p] = host.URL.createObjectURL(new host.Blob([data], { type: typeOf(p) }))); };
    const text = p => new TextDecoder().decode(got[p]).replace(/blob:[^"'\s)<>\\]+/g, u => urls[swap[u]] || u);   // links to this page's copies go to the new ones
    const find = (from, ref) => { if (!ref || /^(#|\/\/|[a-z][a-z0-9+.-]*:)/i.test(ref)) return ''; let u; try { u = decodeURIComponent(new URL(ref, 'https://x.invalid/' + from).pathname.slice(1)); } catch { return ''; } return urls[u] || ''; };
    const css = (from, t) => t.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, u) => { const b = find(from, u.trim()); return b ? `url(${q}${b}${q})` : m; });
    const page = (p, keep) => {
      const t = css(p, text(p).replace(/(\s(?:src|href|poster|data-src)\s*=\s*)(["'])(.*?)\2/gi, (m, a, q, v) => { const b = find(p, v); return b ? a + q + b + q : m; }));
      const dir = p.replace(/[^/]*$/, ''), map = {}; for (const k in urls) { map[k] = urls[k]; if (dir && k.startsWith(dir)) map[k.slice(dir.length)] = urls[k]; }
      const code = `${kit.pre}${JSON.stringify(map)},${JSON.stringify(kit.base)},${keep}${kit.post}`.replace(/<\/script/gi, '<\\/script');
      return t.replace(/<head(\s[^>]*)?>/i, m => `${m}<base href="${(kit.base + path(dir)).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"><script>${code}<\/script>`);
    };
    const kind = r => load.filter(p => got[p] && r.test(p));
    for (const p of load) if (got[p] && !/\.(css|html?)$/i.test(p)) add(p, got[p]);
    for (const p of kind(/\.css$/i)) add(p, css(p, text(p)));
    for (const p of kind(/\.html?$/i)) if (p !== ENTRY) add(p, raw[p] ? page(p, false) : text(p));
    if (!got[ENTRY]) throw new Error('no page'); add(ENTRY, got[ENTRY]);
    return { html: page(ENTRY, true), made };
  }
  function swapIn({ html, made }) {
    if (frame) { const was = frame.__halFiles; frame.__halFiles = made; frame.srcdoc = html; (was || []).forEach(u => host.URL.revokeObjectURL(u)); return; }
    // nothing around us: stop everything here and carry on in a frame that fills the window
    const d = document, title = d.title, icon = d.querySelector('link[rel="icon"]')?.href || ''; d.querySelectorAll('audio, video').forEach(m => m.pause());
    for (let i = setTimeout(() => { }, 0); i > 0; i--) { clearTimeout(i); clearInterval(i); } for (let i = requestAnimationFrame(() => { }); i > 0; i--) cancelAnimationFrame(i);
    d.open(); d.write('<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;background:#0a0b0e}iframe{border:0;width:100%;height:100%;display:block}</style></head><body></body></html>'); d.close();
    d.title = title; if (icon) { const l = d.createElement('link'); l.rel = 'icon'; l.href = icon; d.head.appendChild(l); }
    const f = d.createElement('iframe'); f.allow = 'fullscreen; clipboard-read; clipboard-write; autoplay; microphone; camera; gamepad; picture-in-picture'; f.allowFullscreen = true; f.srcdoc = html; f.__halFiles = made; d.body.appendChild(f);
  }

  // start Halcyon again with the files it has: after logging in or out, or when the account changed on another device
  async function reopen() {
    if (!homeless) return location.reload();
    try {
      if (!kit) { if (location.protocol === 'blob:') return location.reload(); return swapIn({ html: ST().cleanHtml(), made: [] }); }
      let b; try { b = await build(null); } catch (e) { console.warn('[reopen]', e); b = await build(await manifest(`${online}version.json?t=${Date.now()}`)); }
      swapIn(b);
    } catch (e) { console.warn('[reopen]', e); window.HalcyonDialog?.alert({ title: 'Open Halcyon again', message: 'Halcyon couldn\u2019t restart by itself. Close this window and open it again to finish.' }); }
  }

  /* ---------- updates ---------- */
  let next = null, box = null, ignored = false, busy = false, last = 0;
  const TRIED = 'halcyon.update.tried', DONE = 'halcyon.update.done';
  // a website keeps files in the browser's cache for a while, so ask for each one again or a reload could bring back old ones
  const refresh = (m, progress) => { const list = Object.keys(m.files).filter(p => CODE.test(p)); let n = 0; return each(['./', ...list], 6, async p => { await get(p === './' ? location.href.split('#')[0] : online + path(p), { cache: 'reload' }, 60000); progress?.(++n / (list.length + 1)); }); };
  async function update() {
    if (busy || !next) return; busy = true; const m = next, say = box.querySelector('p'), bs = [...box.querySelectorAll('button')], bar = box.querySelector(':scope > i');
    bs.forEach(b => b.disabled = true); box.classList.add('busy'); say.textContent = 'Getting the new files\u2026';
    const progress = x => { bar.style.transform = `scaleX(${Math.min(1, x).toFixed(3)})`; };
    try {
      let b = null; if (homeless) b = await build(m, progress); else await refresh(m, progress);
      say.textContent = 'Reopening\u2026'; await Promise.race([Promise.resolve(window.HalcyonAccount?.saveNow?.()).catch(() => { }), new Promise(r => setTimeout(r, 8000))]);
      try { sessionStorage.setItem(TRIED, m.id); sessionStorage.setItem(DONE, m.id); if (window.HalcyonAccount?.info().signedIn) sessionStorage.setItem('halcyon.enter', '1'); } catch { }
      if (b) { if (frame) frame.__halFresh = true; swapIn(b); } else location.reload();
    } catch (e) { console.warn('[update]', e); busy = false; box.classList.remove('busy'); bs.forEach(b => b.disabled = false); say.textContent = 'Couldn\u2019t get the update. Try again in a minute.'; }
  }
  function ignore() { ignored = true; const b = box; box = null; b.classList.add('leaving'); setTimeout(() => b.remove(), 300); if (!homeless && next) refresh(next).catch(() => { }); }
  function show() {
    if (box || ignored || !next) return;
    if (window.HalcyonGate?.open || document.getElementById('halcyon-loader') || document.getElementById('na-picker')) return void setTimeout(show, 3000);   // not on top of the loading, log in or wallpaper screens
    box = document.createElement('div'); box.id = 'hal-update'; box.dataset.naDyn = ''; box.setAttribute('role', 'status');
    box.innerHTML = '<span class="bird"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M2.500 8.400 10.100 6.700C11.200 4.700 13.200 3.500 15.500 3.500c3.300 0 5.900 2.600 5.900 5.900 0 5.500-4.700 8.700-9.600 11.300.6-2.600.4-4.600-.6-6.300-.9-1.600-1.400-3-1.200-4.400L2.500 8.400ZM15.600 6.700a1.150 1.150 0 1 0 0 2.300 1.150 1.150 0 0 0 0-2.300Z"/></svg></span><div class="say"><b></b><p>Reopening closes your windows.</p></div><div class="acts"><button type="button" class="go">Reopen now</button><button type="button">Ignore</button></div><i></i>';
    box.querySelector('b').textContent = next.version && next.version !== window.HalcyonShell?.VERSION ? `Halcyon ${next.version} is ready` : 'A Halcyon update is ready';
    const [a, b] = box.querySelectorAll('button'); a.onclick = update; b.onclick = ignore; b.title = 'You get it the next time you refresh or open Halcyon'; document.body.appendChild(box); quietLauncher();
  }
  async function check() {
    if (!online || !MINE || busy || box || ignored || Date.now() - last < 20000) return; last = Date.now();
    try { const m = await manifest(`${online}version.json?t=${last}`); let tried = ''; try { tried = sessionStorage.getItem(TRIED); } catch { } if (m.id !== MINE && m.id !== tried) { next = m; show(); } } catch { }   // offline, or no version.json there: nothing to say
  }
  // the launcher has an offer of its own. One is enough, so its bar steps aside when this one is handling the update
  function quietLauncher() { if (!frame) return; for (const n of host.document.querySelectorAll('body > div[role="status"]')) if (/^Halcyon has an update/.test(n.textContent) && (box || ignored || frame.__halFresh)) [...n.querySelectorAll('button')].pop()?.click(); }

  function init() {
    try { if (sessionStorage.getItem(DONE)) { const ok = sessionStorage.getItem(DONE) === MINE; sessionStorage.removeItem(DONE); if (ok) setTimeout(() => ST()?.toast(`You\u2019re on version ${window.HalcyonShell?.VERSION || ''} now.`, { title: 'Halcyon updated', duration: 5000 }), 3500); } } catch { }
    if (location.protocol === 'file:') return;
    setTimeout(check, 15000); setInterval(check, EVERY); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 60000) check(); });
    if (frame && kit) try { new MutationObserver(quietLauncher).observe(host.document.body, { childList: true }); } catch { }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  return Object.freeze({ reopen, check, build: MINE, online });
})();
