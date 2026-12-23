
(() => {
  'use strict';

  const GAMES_COVER_BASE = 'https://cdn.jsdelivr.net/gh/freebuisness/covers@main';
  const GAMES_HTML_BASE = 'https://cdn.jsdelivr.net/gh/freebuisness/html@main';
  const GAMES_TRUFFLED_BASE = 'https://truffled.lol';
  const GAMES_UGS_BASE = 'https://cdn.jsdelivr.net/gh/gmshelf/ugs@main';

  const CACHE_KEY = 'wavedos.games.cache.v3';
  const FAV_KEY = 'wavedos.games.favs.v1';
  const REC_KEY = 'wavedos.games.recent.v1';
  const REAL_COVERS_KEY = 'wavedos.games.realcovers.v1';
  const SAVE_PREFIX = 'wavedos.gsave.';

  const lsGet = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v === null ? fb : v; } catch { return fb; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };

  const realCovers = lsGet(REAL_COVERS_KEY, {});
  const coverBlobCache = new Map();
  const coverInflight = new Map();
  const coverQueue = [];
  let coverBusy = 0, coverSaveTimer = 0;

  function flushRealCovers() {
    if (coverSaveTimer) return;
    coverSaveTimer = setTimeout(() => { coverSaveTimer = 0; lsSet(REAL_COVERS_KEY, realCovers); }, 900);
  }

  function pumpCovers() {
    while (coverBusy < 4 && coverQueue.length) {
      const fn = coverQueue.shift();
      coverBusy++;
      fn().finally(() => { coverBusy--; pumpCovers(); });
    }
  }

  function fetchRealCover(name) {
    const clean = String(name || '').trim();
    const key = normKey(clean);
    if (!key) return Promise.resolve('');
    if (Object.prototype.hasOwnProperty.call(realCovers, key)) return Promise.resolve(realCovers[key] || '');
    if (coverInflight.has(key)) return coverInflight.get(key);
    const p = new Promise(resolve => {
      coverQueue.push(async () => {
        let found = '';
        try {
          const d = await window.WavedNet.jsonSmart('https://itunes.apple.com/search?term=' + encodeURIComponent(clean) + '&media=software&entity=software&limit=4', 4500);
          for (const r of (Array.isArray(d?.results) ? d.results : [])) {
            const tn = normKey(r.trackName);
            if (tn && (tn === key || tn.startsWith(key) || key.startsWith(tn))) {
              found = r.artworkUrl512 || r.artworkUrl100 || '';
              if (found) break;
            }
          }
        } catch { }
        realCovers[key] = found;
        flushRealCovers();
        coverInflight.delete(key);
        resolve(found);
      });
      pumpCovers();
    });
    coverInflight.set(key, p);
    return p;
  }

  function jsdelivrToRaw(url) {
    const m = String(url || '').match(/^https?:\/\/cdn\.jsdelivr\.net\/gh\/([^/]+)\/([^/@]+)@([^/]+)\/(.+)$/i);
    return m ? `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}/${m[4]}` : '';
  }

  async function loadViaWispBlob(url) {
    if (!url || !window.WavedNet?.hasWisp?.()) return '';
    if (coverBlobCache.has(url)) return coverBlobCache.get(url);
    try {
      const r = await window.WavedNet.wisp(url, { lane: 'ui', timeoutMs: 8500 });
      if (r?.bytes?.length) {
        const mime = window.WavedNet.mimeOf(r.headers, 'image/png');
        if (!/^text\/html/i.test(mime)) {
          const bUrl = URL.createObjectURL(new Blob([r.bytes], { type: mime }));
          coverBlobCache.set(url, bUrl);
          return bUrl;
        }
      }
    } catch { }
    return '';
  }

  const normKey = n => String(n || '').toLowerCase().replace(/,\s*webport\b|\(webport\)|\bwebport\b/gi, '').replace(/[^a-z0-9]+/g, '').trim();
  const normLoose = n => String(n || '')
    .toLowerCase()
    .replace(/\bviii\b/g, '8').replace(/\bvii\b/g, '7').replace(/\bvi\b/g, '6')
    .replace(/\biv\b/g, '4').replace(/\biii\b/g, '3').replace(/\bii\b/g, '2')
    .replace(/^the\s+/i, '')
    .replace(/\b(unblocked|html5|flash|game|online|webport|port|remastered|deluxe|hd|free)\b/gi, '')
    .replace(/[^a-z0-9]+/g, '').trim();

  function resolveAsset(u) {
    return String(u || '')
      .replace('{COVER_URL}', GAMES_COVER_BASE)
      .replace('{HTML_URL}', GAMES_HTML_BASE)
      .replace('{TRUFFLED_URL}', GAMES_TRUFFLED_BASE)
      .replace('{UGS_URL}', GAMES_UGS_BASE);
  }

  function buildSources(truffledRaw, gnRaw, ugsRaw) {
    const dedupe = arr => {
      const seen = new Set(), out = [];
      for (const e of arr) {
        if (!e || !e.name || !e.url) continue;
        const k = normKey(e.name);
        if (!k || seen.has(k)) continue;
        seen.add(k); out.push(e);
      }
      return out;
    };

    const gn = [];
    for (const z of Array.isArray(gnRaw) ? gnRaw : []) {
      if (!z || z.id === -1 || !z.name || !z.url) continue;
      const spec = Array.isArray(z.special) ? z.special : (z.special ? [z.special] : []);
      gn.push({
        id: 'gn-' + z.id,
        name: String(z.name).trim(),
        url: z.url,
        cover: z.cover || '',
        isWebport: spec.some(s => /port/i.test(String(s))) || /webport|\bport\b/i.test(String(z.name)),
        src: 'gn'
      });
    }

    const truffled = [];
    for (const g of Array.isArray(truffledRaw) ? truffledRaw : []) {
      if (!g || !g.name || !g.url) continue;
      const rawUrl = String(g.url).trim();
      if (!rawUrl || (/^https?:\/\//i.test(rawUrl) && !/truffled\.lol/i.test(rawUrl))) continue;
      const fullUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : (GAMES_TRUFFLED_BASE + (rawUrl.startsWith('/') ? rawUrl : '/' + rawUrl));
      const rawThumb = String(g.thumbnail || g.img || g.cover || '').trim();
      const fullCov = rawThumb && !/placeholder/i.test(rawThumb)
        ? (/^https?:\/\//i.test(rawThumb) ? rawThumb : (GAMES_TRUFFLED_BASE + (rawThumb.startsWith('/') ? rawThumb : '/' + rawThumb)))
        : '';
      truffled.push({
        id: 'trf-' + normKey(g.name),
        name: String(g.name).trim(),
        url: fullUrl,
        inPlayer: true,
        cover: fullCov,
        src: 'truffled'
      });
    }

    const ugs = [];
    for (const u of Array.isArray(ugsRaw) ? ugsRaw : []) {
      if (!u || !u.name || !u.url) continue;
      const rawPath = String(u.url).replace(/^\/+/, '');
      if (!rawPath) continue;
      const rawCov = String(u.img || u.cover || u.image || u.icon || u.thumbnail || u.thumb || '').trim();
      const ugsCov = rawCov && !/placeholder/i.test(rawCov)
        ? (/^https?:\/\//i.test(rawCov) ? rawCov : '{UGS_URL}/' + rawCov.replace(/^\/+/, ''))
        : '';
      ugs.push({
        id: 'ugs-' + normKey(u.name),
        name: String(u.name).trim(),
        url: '{UGS_URL}/' + rawPath,
        cover: ugsCov,
        src: 'ugs'
      });
    }

    const covExact = new Map(), covLoose = new Map();
    for (const e of [...gn, ...truffled]) {
      if (!e.cover) continue;
      const k = normKey(e.name), lk = normLoose(e.name);
      if (k && !covExact.has(k)) covExact.set(k, e.cover);
      if (lk && !covLoose.has(lk)) covLoose.set(lk, e.cover);
    }
    for (const e of ugs) {
      if (!e.cover) e.cover = covExact.get(normKey(e.name)) || covLoose.get(normLoose(e.name)) || '';
    }

    return { truffled: dedupe(truffled), gn: dedupe(gn), ugs: dedupe(ugs) };
  }

  function mergeAll(src) {
    const seen = new Set(), out = [];
    for (const k of ['gn', 'truffled', 'ugs']) {
      for (const g of src[k] || []) {
        const key = normKey(g.name);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        out.push(g);
      }
    }
    return out;
  }

  function prepareGameHtml(raw, baseHref, gameId) {
    const saved = lsGet(SAVE_PREFIX + gameId, {});
    const payload = JSON.stringify({ id: gameId, data: saved }).replace(/</g, '\\u003c');

    const bridge = `<script>(function(){var p=${payload},t=0;function mk(m,keep){function push(){if(!keep)return;clearTimeout(t);t=setTimeout(function(){var o={};m.forEach(function(v,k){o[k]=v});try{parent.postMessage({type:"halcyon:gsave",id:p.id,data:o},"*")}catch(e){}},500)}var a={getItem:function(k){k=String(k);return m.has(k)?m.get(k):null},setItem:function(k,v){m.set(String(k),String(v));push()},removeItem:function(k){m.delete(String(k));push()},clear:function(){m.clear();push()},key:function(i){return Array.from(m.keys())[i]||null}};return new Proxy(a,{get:function(o,k){return k==="length"?m.size:k in o?o[k]:m.has(k)?m.get(k):undefined},set:function(o,k,v){a.setItem(k,v);return true},deleteProperty:function(o,k){a.removeItem(k);return true},has:function(o,k){return k in o||m.has(k)},ownKeys:function(){return Array.from(m.keys())},getOwnPropertyDescriptor:function(o,k){return m.has(k)?{value:m.get(k),writable:true,enumerable:true,configurable:true}:undefined}})}var L=mk(new Map(Object.entries(p.data||{}).filter(function(e){return typeof e[1]==="string"})),true),S=mk(new Map(),false);function def(o,n,g){try{Object.defineProperty(o,n,{configurable:true,get:function(){return g}})}catch(e){}}def(window,"localStorage",L);def(window,"sessionStorage",S);def(window,"caches",undefined);def(navigator,"serviceWorker",undefined);try{document.cookie}catch(e){try{Object.defineProperty(document,"cookie",{configurable:true,get:function(){return""},set:function(){}})}catch(x){}}})();<\/script>`;
    const shim = `<script>(function(){var fixU=function(u){if(typeof u!=="string")return u;var bi=u.indexOf("blob:");if(bi>0&&/^https?:\\/\\//i.test(u))return u.slice(bi);return u.replace(/https?:\\/\\/cdn\\.jsdelivr\\.net\\/gh\\/gn-math\\/(assets|html|covers)(?:@[^\\/\\s"'>]+)?/gi,"https://cdn.jsdelivr.net/gh/freebuisness/$1@main");};try{var ox=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){arguments[1]=fixU(u);return ox.apply(this,arguments);};}catch{}try{if(window.fetch){var of=window.fetch.bind(window);window.fetch=function(r,i){if(typeof r==="string")r=fixU(r);else if(r&&r.url){var nu=fixU(r.url);if(nu!==r.url)r=new Request(nu,r);}return of(r,i);};}}catch{}try{if(window.WebAssembly&&WebAssembly.instantiateStreaming){var wi=WebAssembly.instantiate.bind(WebAssembly);WebAssembly.instantiateStreaming=async function(s,im){var r=await s;return wi(await r.arrayBuffer(),im);};}}catch{}})();<\/script>`;

    let out = String(raw || '')
      .replace(/<script[^>]+googletagmanager\.com[^>]*><\/script>\s*(?:<script>[\s\S]*?gtag\([\s\S]*?<\/script>)?/gi, '')
      .replace(/<script[^>]+src=["']\/js\/all\.min\.js["'][^>]*><\/script>/gi, '')
      .replace(/<script[^>]+src=["'][^"']*storage\/js\/cloak\.js["'][^>]*><\/script>/gi, '')
      .replace(/<ModulePrefs[\s\S]*?<\/ModulePrefs>/gi, '')
      .replace(/<\/?Module\b[^>]*>/gi, '')
      .replace(/<Content\b[^>]*>\s*<!\[CDATA\[/gi, '')
      .replace(/\]\]>\s*<\/Content>/gi, '')
      .replace(/<script[^>]+src=["'][^"']*ruffle(?:\.min)?\.js(?:\?[^"']*)?["'][^>]*><\/script>/gi,
        '<script>window.RufflePlayer=window.RufflePlayer||{};window.RufflePlayer.config=Object.assign({},window.RufflePlayer.config,{publicPath:"https://cdn.jsdelivr.net/npm/@ruffle-rs/ruffle@0.2.0-nightly.2025.10.2/",autoplay:"on",unmuteOverlay:"hidden",allowScriptAccess:true});<\/script><script src="https://cdn.jsdelivr.net/npm/@ruffle-rs/ruffle@0.2.0-nightly.2025.10.2/ruffle.js"><\/script>')
      .replace(/https?:\/\/cdn\.jsdelivr\.net\/gh\/gn-math\/(assets|html|covers)(?:@[^/"'\s>]+)?/gi, 'https://cdn.jsdelivr.net/gh/freebuisness/$1@main');

    if ((/<(?:embed|object)\b/i.test(out) || /\.swf(?:["'?#\s>]|$)/i.test(out)) && !/@ruffle-rs\/ruffle/i.test(out)) {
      out = '<script>window.RufflePlayer=window.RufflePlayer||{};window.RufflePlayer.config={publicPath:"https://cdn.jsdelivr.net/npm/@ruffle-rs/ruffle@0.2.0-nightly.2025.10.2/",autoplay:"on",unmuteOverlay:"hidden",allowScriptAccess:true};<\/script><script src="https://cdn.jsdelivr.net/npm/@ruffle-rs/ruffle@0.2.0-nightly.2025.10.2/ruffle.js"><\/script>' + out;
    }

    const hasBase = /<base\b[^>]*href=/i.test(out);
    const inject = (!hasBase && baseHref ? `<base href="${baseHref}">` : '') + bridge + shim;
    if (/<head[^>]*>/i.test(out)) return out.replace(/<head[^>]*>/i, m => m + inject);
    if (/<html[^>]*>/i.test(out)) return out.replace(/<html[^>]*>/i, m => m + '<head>' + inject + '</head>');
    return `<!doctype html><html><head>${inject}</head><body>${out}</body></html>`;
  }

  // Games are other people's code: this box keeps them away from Halcyon's storage, accounts and pages.
  const GAME_BOX = 'allow-scripts allow-forms allow-modals allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-downloads allow-presentation allow-orientation-lock';
  function writeFrameHtml(frame, markup) { frame.setAttribute('sandbox', GAME_BOX); frame.srcdoc = markup; }
  let playing = null;   // { frame, id }: only the open game may write its own save
  window.addEventListener('message', e => {
    const m = e.data; if (!m || m.type !== 'halcyon:gsave' || !playing || e.source !== playing.frame.contentWindow || m.id !== playing.id || !m.data || typeof m.data !== 'object') return;
    const clean = {}; let size = 0;
    for (const [k, v] of Object.entries(m.data)) { if (typeof v !== 'string') continue; size += k.length + v.length; if (size > 4e6) return; clean[k] = v; }
    lsSet(SAVE_PREFIX + playing.id, clean);
  });

  let bySource = lsGet(CACHE_KEY, null) || { truffled: [], gn: [], ugs: [] };
  let mergedAll = mergeAll(bySource);
  let loadedOnce = mergedAll.length > 0;

  async function fetchCatalog(force = false) {
    const qs = force ? '?t=' + Date.now() : '';
    const fetchTruffled = async () => {
      for (const ep of [GAMES_TRUFFLED_BASE + '/js/json/g.json' + qs, GAMES_TRUFFLED_BASE + '/games.json' + qs]) {
        const d = await window.WavedNet.jsonSmart(ep, 6000);
        const arr = Array.isArray(d) ? d : (Array.isArray(d?.games) ? d.games : []);
        if (arr.length) return arr;
      }
      return [];
    };
    const fetchGn = async () => {
      for (const u of [
        'https://cdn.jsdelivr.net/gh/freebuisness/assets@main/zones.json' + qs,
        'https://cdn.jsdelivr.net/gh/freebuisness/assets@latest/zones.json' + qs,
        'https://raw.githubusercontent.com/freebuisness/assets/main/zones.json' + qs
      ]) {
        const d = await window.WavedNet.jsonSmart(u, 6000);
        if (Array.isArray(d) && d.length) return d;
      }
      return [];
    };
    const fetchUgs = async () => {
      for (const u of [
        GAMES_UGS_BASE + '/ugs.json' + qs,
        'https://raw.githubusercontent.com/gmshelf/ugs/main/ugs.json' + qs,
        'https://cdn.jsdelivr.net/gh/gmshelf/ugs@latest/ugs.json' + qs
      ]) {
        const d = await window.WavedNet.jsonSmart(u, 11000);
        const arr = Array.isArray(d) ? d : (Array.isArray(d?.games) ? d.games : []);
        if (arr.length) return arr;
      }
      return [];
    };

    const [trf, gn, ugs] = await Promise.all([fetchTruffled(), fetchGn(), fetchUgs()]);
    const built = buildSources(trf, gn, ugs);
    const all = mergeAll(built);
    if (all.length) {
      bySource = built;
      mergedAll = all;
      loadedOnce = true;
      lsSet(CACHE_KEY, built);
    }
    return { bySource, mergedAll };
  }

  window.WavedWM.registerApp({
    id: 'games',
    name: 'Games',
    short: 'Games',
    title: 'Games',
    width: 1080,
    height: 680,
    mount(container, win) {
      const I = window.WavedIcons;
      let activeSrc = 'all';
      let activeFilter = 'all';
      let favs = lsGet(FAV_KEY, []);
      let recents = lsGet(REC_KEY, []);

      container.innerHTML = `
        <div class="games-wrap">
          <div class="app-toolbar g-browse-bar" style="flex-wrap:wrap;">
            <input type="text" class="wos-input g-search" style="flex:1;min-width:180px;height:30px;" placeholder="Search games" autocomplete="off" spellcheck="false" />
            <div class="set-seg g-src-seg">
              <button type="button" data-src="all" class="active">All</button>
              <button type="button" data-src="gn">GN-Math</button>
              <button type="button" data-src="truffled">Truffled</button>
              <button type="button" data-src="ugs">UGS</button>
            </div>
            <div class="set-seg g-flt-seg">
              <button type="button" data-flt="all" class="active">All</button>
              <button type="button" data-flt="webports">Webports</button>
              <button type="button" data-flt="recent">Saved</button>
            </div>
            <button type="button" class="wos-btn g-rand" style="height:29px;">Random</button>
            <button type="button" class="wos-btn g-refresh" style="width:30px;height:29px;padding:0;" title="Refresh">${I.ui('reload')}</button>
            <span class="dim mono g-count" style="font-size:11px;"></span>
          </div>
          <div class="games-grid"></div>
          <div class="g-player" hidden>
            <div class="app-toolbar">
              <button type="button" class="wos-btn g-back-btn" style="height:28px;">${I.ui('back')}<span>Catalog</span></button>
              <span class="g-playing-title" style="flex:1;font-size:13px;font-weight:500;"></span>
              <button type="button" class="wos-btn g-fs-btn" style="height:28px;">Fullscreen</button>
              <button type="button" class="wos-btn g-pop-btn" style="height:28px;">${I.ui('ext')}<span>New Tab</span></button>
            </div>
            <div class="g-stage"></div>
          </div>
        </div>
      `;

      const browseBar = container.querySelector('.g-browse-bar');
      const gridEl = container.querySelector('.games-grid');
      const searchEl = container.querySelector('.g-search');
      const countEl = container.querySelector('.g-count');
      const playerEl = container.querySelector('.g-player');
      const playTitle = container.querySelector('.g-playing-title');
      const stageEl = container.querySelector('.g-stage');
      const popBtn = container.querySelector('.g-pop-btn');

      const recordRecent = id => {
        recents = [id, ...recents.filter(x => x !== id)].slice(0, 40);
        lsSet(REC_KEY, recents);
      };

      const toggleFav = id => {
        if (favs.includes(id)) favs = favs.filter(x => x !== id);
        else favs = [id, ...favs];
        lsSet(FAV_KEY, favs);
      };

      function getFilteredPool() {
        const base = activeSrc === 'all' ? mergedAll : (bySource[activeSrc] || []);
        let pool = base;
        if (activeFilter === 'webports') {
          pool = base.filter(g => g.isWebport || /webport|\bport\b/i.test(g.name));
        } else if (activeFilter === 'recent') {
          const map = new Map();
          [...mergedAll, ...(bySource.gn || []), ...(bySource.truffled || []), ...(bySource.ugs || [])].forEach(g => map.set(g.id, g));
          const ids = [...new Set([...favs, ...recents])];
          pool = ids.map(id => map.get(id)).filter(Boolean);
        }
        const q = searchEl.value.trim().toLowerCase();
        return q ? pool.filter(g => g.name.toLowerCase().includes(q)) : pool;
      }

      function updateSourceCounts() {
        const names = { all: 'All', gn: 'GN-Math', truffled: 'Truffled', ugs: 'UGS' };
        const cnts = {
          all: mergedAll.length,
          gn: (bySource.gn || []).length,
          truffled: (bySource.truffled || []).length,
          ugs: (bySource.ugs || []).length
        };
        container.querySelectorAll('.g-src-seg button').forEach(b => {
          const k = b.dataset.src;
          b.classList.toggle('active', k === activeSrc);
          b.textContent = cnts[k] ? `${names[k]} (${cnts[k]})` : names[k];
        });
      }

      function showCatalog() {
        stageEl.innerHTML = '';
        playerEl.hidden = true;
        browseBar.hidden = false;
        gridEl.hidden = false;
        win.setTitle('Games');
      }

      function findAlt(game, tried) {
        const k = normKey(game.name);
        for (const s of ['gn', 'ugs', 'truffled']) {
          if (tried.has(s)) continue;
          const hit = (bySource[s] || []).find(g => normKey(g.name) === k);
          if (hit) return hit;
        }
        return null;
      }

      async function launchGame(game, tried = new Set()) {
        if (!game || !game.url) return;
        tried.add(game.src || 'custom');
        recordRecent(game.id);

        const targetUrl = resolveAsset(game.url);
        const coverUrl = resolveAsset(game.cover);

        if (window.WavedWM?.getApp?.('browser')) {
          window.WavedWM.open('browser', {
            game: {
              id: game.id,
              name: game.name,
              url: targetUrl,
              cover: coverUrl,
              src: game.src,
              inPlayer: Boolean(game.inPlayer || (/^https?:/i.test(targetUrl) && !/cdn\.jsdelivr\.net/i.test(targetUrl)))
            }
          });
          return;
        }

        browseBar.hidden = true;
        gridEl.hidden = true;
        playerEl.hidden = false;
        playTitle.textContent = `${game.name} · ${game.src || ''}`;
        win.setTitle(game.name);
        stageEl.innerHTML = `<div class="dim mono">Loading ${game.name}…</div>`;

        popBtn.onclick = () => window.open(targetUrl, '_blank', 'noopener');

        const iframe = document.createElement('iframe');
        iframe.setAttribute('allow', 'autoplay *; fullscreen *; gamepad *; pointer-lock *; clipboard-read *; clipboard-write *');
        iframe.setAttribute('allowfullscreen', '');
        iframe.referrerPolicy = 'no-referrer';

        const useProxy = Boolean(game.inPlayer || (/^https?:/i.test(targetUrl) && !/cdn\.jsdelivr\.net/i.test(targetUrl)));

        if (useProxy && window.__wavedStandalone && typeof window.__wavedStandalone.render === 'function') {
          stageEl.innerHTML = '';
          stageEl.appendChild(iframe);
          try {
            await window.__wavedStandalone.render(iframe, targetUrl, false);
            return;
          } catch {
            const alt = findAlt(game, tried);
            if (alt) return launchGame(alt, tried);
          }
        }

        try {
          const baseHref = /^https?:/i.test(targetUrl) ? targetUrl.replace(/[^/]*$/, '') : '';
          let rawHtml = '';
          const rawMirror = jsdelivrToRaw(targetUrl);
          try {
            rawHtml = await window.WavedNet.textSmart(targetUrl, 12000);
          } catch {
            if (rawMirror) rawHtml = await window.WavedNet.textSmart(rawMirror, 12000);
            else throw new Error('fetch failed');
          }
          if (!rawHtml || rawHtml.trim().length < 24) throw new Error('empty game html');
          const html = prepareGameHtml(rawHtml, baseHref, game.id);
          stageEl.innerHTML = '';
          stageEl.appendChild(iframe);
          playing = { frame: iframe, id: game.id };
          writeFrameHtml(iframe, html);
          setTimeout(() => { try { iframe.focus(); iframe.contentWindow?.focus(); } catch { } }, 120);
        } catch {
          const alt = findAlt(game, tried);
          if (alt) return launchGame(alt, tried);
          if (window.__wavedStandalone && typeof window.__wavedStandalone.render === 'function') {
            stageEl.innerHTML = '';
            stageEl.appendChild(iframe);
            try { await window.__wavedStandalone.render(iframe, targetUrl, false); return; } catch { }
          }
          stageEl.innerHTML = '';
          iframe.setAttribute('sandbox', GAME_BOX);
          iframe.src = targetUrl;
          stageEl.appendChild(iframe);
        }
      }

      function attachCover(img, covUrl, game) {
        const candidates = [];
        if (covUrl) {
          candidates.push(covUrl);
          const rawMirror = jsdelivrToRaw(covUrl);
          if (rawMirror) candidates.push(rawMirror);
        }
        const cachedReal = realCovers[normKey(game.name)];
        if (cachedReal && !candidates.includes(cachedReal)) candidates.push(cachedReal);

        let step = 0;
        let triedWisp = false;
        let triedReal = false;

        const known = goodCover.get(game.id);   // seen before: straight to the picture that worked
        if (known) candidates.unshift(known);
        img.onload = () => { img.classList.add('loaded'); goodCover.set(game.id, img.src); };

        const nextStep = async () => {
          if (step < candidates.length) {
            const url = candidates[step++];
            if (coverBlobCache.has(url)) { img.src = coverBlobCache.get(url); return; }
            img.src = url;
            return;
          }
          if (!triedWisp && covUrl && window.WavedNet?.hasWisp?.()) {
            triedWisp = true;
            const bUrl = await loadViaWispBlob(covUrl);
            if (bUrl) { img.src = bUrl; return; }
          }
          if (!triedReal) {
            triedReal = true;
            const realUrl = await fetchRealCover(game.name);
            if (realUrl) { img.src = realUrl; return; }
          }
          img.onerror = null;
          img.hidden = true;
        };

        img.onerror = () => { nextStep(); };
        nextStep();
      }

      // Only the cards on screen (and a couple of rows around them) exist. Scrolling makes the next ones and throws the old ones away.
      const space = document.createElement('div'); space.className = 'g-space';
      const live = new Map(), goodCover = new Map(), GAP = 14, NAME = 42, OVER = 2;
      let pool = [], cols = 1, cardW = 0, rowH = 0, raf = 0;
      function measure() {
        const w = gridEl.clientWidth - 32; if (w <= 0) return false;
        cols = Math.max(1, Math.floor((w + GAP) / ((w < 520 ? 140 : 196) + GAP)));
        cardW = (w - GAP * (cols - 1)) / cols; rowH = Math.round(cardW * 0.64) + NAME + GAP;
        space.style.height = Math.max(0, Math.ceil(pool.length / cols) * rowH - GAP) + 'px';
        return true;
      }
      function drop(i) {
        const c = live.get(i); live.delete(i); if (!c) return;
        const img = c.querySelector('img'); if (img) { img.onload = img.onerror = null; if (!img.complete) img.removeAttribute('src'); }   // stop a cover that's still downloading
        c.remove();
      }
      function paintRows(fresh) {
        raf = 0; if (!pool.length || !rowH) return;
        const top = gridEl.scrollTop - 16, a = Math.max(0, Math.floor(top / rowH) - OVER) * cols, b = Math.min(pool.length, (Math.ceil((top + gridEl.clientHeight) / rowH) + OVER) * cols);
        for (const i of [...live.keys()]) if (i < a || i >= b) drop(i);
        const frag = document.createDocumentFragment();
        for (let i = a; i < b; i++) {
          let c = live.get(i);
          if (!c) { c = makeCard(pool[i]); live.set(i, c); if (fresh) c.style.setProperty('--d', Math.min(i - a, 18)); else c.classList.add('quick'); frag.appendChild(c); }
          c.style.width = cardW + 'px'; c.style.height = rowH - GAP + 'px';
          c.style.left = (i % cols) * (cardW + GAP) + 'px'; c.style.top = Math.floor(i / cols) * rowH + 'px';
        }
        space.appendChild(frag);
      }
      const later = () => { if (!raf) raf = requestAnimationFrame(() => paintRows(false)); };
      gridEl.addEventListener('scroll', later, { passive: true });
      const sizer = new ResizeObserver(() => { const keep = rowH ? Math.floor(gridEl.scrollTop / rowH) * cols : 0; if (measure()) { if (keep) gridEl.scrollTop = Math.floor(keep / cols) * rowH; later(); } });
      sizer.observe(gridEl);
      // a mouse wheel jumps in steps: turn the steps into a glide (trackpads already glide, so they're left alone)
      let goal = 0, gliding = 0;
      gridEl.addEventListener('wheel', e => {
        if (e.ctrlKey || e.deltaX || document.documentElement.dataset.anim === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const step = e.deltaMode === 1 ? e.deltaY * 34 : e.deltaY; if (Math.abs(step) < 60) { cancelAnimationFrame(gliding); gliding = 0; return; }
        e.preventDefault();
        if (!gliding) goal = gridEl.scrollTop;
        goal = Math.max(0, Math.min(gridEl.scrollHeight - gridEl.clientHeight, goal + step * 1.25));
        if (gliding) return;
        let last = performance.now(), at = gridEl.scrollTop;
        const go = now => { const k = 1 - Math.pow(0.86, Math.min(50, now - last) / 16.7); last = now; at += (goal - at) * k; if (Math.abs(goal - at) < 0.6) { gridEl.scrollTop = goal; gliding = 0; return; } gridEl.scrollTop = at; gliding = requestAnimationFrame(go); };
        gliding = requestAnimationFrame(go);
      }, { passive: false });
      gridEl.addEventListener('pointerdown', () => { cancelAnimationFrame(gliding); gliding = 0; });

      function makeCard(g) {
        const card = document.createElement('button'); card.type = 'button'; card.className = 'g-card'; card.title = g.name;
        const isFav = favs.includes(g.id), initials = String(g.name || 'G').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || 'G';
        card.innerHTML = `<span class="g-thumb"><span class="g-monogram"></span><span class="g-fav-btn ${isFav ? 'on' : ''}" role="button" tabindex="0" title="${isFav ? 'Remove from Saved' : 'Save game'}" aria-label="${isFav ? 'Remove from Saved' : 'Save game'}">${I.ui(isFav ? 'bookmarkFill' : 'bookmark')}</span></span><span class="g-name"></span>`;
        card.querySelector('.g-monogram').textContent = initials; card.querySelector('.g-name').textContent = g.name;
        const img = document.createElement('img'); img.decoding = 'async'; img.alt = ''; img.referrerPolicy = 'no-referrer';
        card.querySelector('.g-thumb').appendChild(img);
        attachCover(img, resolveAsset(g.cover), g);
        const fav = card.querySelector('.g-fav-btn'), flip = e => { e.stopPropagation(); e.preventDefault(); toggleFav(g.id); if (activeFilter === 'recent') return renderGrid(false); const on = favs.includes(g.id); fav.classList.toggle('on', on); fav.innerHTML = I.ui(on ? 'bookmarkFill' : 'bookmark'); fav.title = on ? 'Remove from Saved' : 'Save game'; };
        fav.addEventListener('click', flip); fav.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') flip(e); });
        card.addEventListener('click', () => launchGame(g));
        return card;
      }
      function renderGrid(toTop = true) {
        updateSourceCounts();
        pool = getFilteredPool();
        countEl.textContent = pool.length ? `${pool.length.toLocaleString()} games` : '';
        for (const i of [...live.keys()]) drop(i);
        gridEl.innerHTML = '';
        if (!pool.length) {
          gridEl.innerHTML = `<div class="dim g-none">${loadedOnce ? 'No games match that. Try another word or filter.' : 'Loading games\u2026'}</div>`;
          return;
        }
        gridEl.appendChild(space);
        if (toTop) gridEl.scrollTop = 0;
        if (measure()) paintRows(true);
      }

      container.querySelector('.g-back-btn').addEventListener('click', showCatalog);
      container.querySelector('.g-fs-btn').addEventListener('click', () => {
        const f = stageEl.querySelector('iframe');
        if (f && f.requestFullscreen) f.requestFullscreen().catch(() => { });
      });
      container.querySelector('.g-rand').addEventListener('click', () => {
        const pool = getFilteredPool();
        if (pool.length) launchGame(pool[Math.floor(Math.random() * pool.length)]);
      });
      container.querySelector('.g-refresh').addEventListener('click', () => {
        countEl.textContent = '…';
        fetchCatalog(true).then(() => renderGrid(true));
      });
      container.querySelectorAll('.g-src-seg button').forEach(b => {
        b.addEventListener('click', () => {
          activeSrc = b.dataset.src;
          if (activeFilter === 'webports') {
            activeFilter = 'all';
            container.querySelectorAll('.g-flt-seg button').forEach(x => x.classList.toggle('active', x.dataset.flt === 'all'));
          }
          renderGrid(true);
        });
      });
      container.querySelectorAll('.g-flt-seg button').forEach(b => {
        b.addEventListener('click', () => {
          activeFilter = b.dataset.flt;
          container.querySelectorAll('.g-flt-seg button').forEach(x => x.classList.toggle('active', x === b));
          renderGrid(true);
        });
      });
      let sTimer = 0;
      searchEl.addEventListener('input', () => { clearTimeout(sTimer); sTimer = setTimeout(() => renderGrid(true), 90); });

      renderGrid(true);
      const had = mergedAll.length;
      fetchCatalog(false).then(() => { if (container.isConnected && mergedAll.length !== had) renderGrid(false); else updateSourceCounts(); });
      return { cleanup() { sizer.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(gliding); } };
    }
  });
})();

