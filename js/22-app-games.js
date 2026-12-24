
(() => {
  'use strict';

  const GAMES_COVER_BASE = 'https://cdn.jsdelivr.net/gh/freebuisness/covers@main';
  const GAMES_HTML_BASE = 'https://cdn.jsdelivr.net/gh/freebuisness/html@main';
  const GAMES_TRUFFLED_BASE = 'https://truffled.lol';
  const GAMES_UGS_BASE = 'https://cdn.jsdelivr.net/gh/gmshelf/ugs@main';

  const CACHE_KEY = 'hal.games.cache.v3';
  const FAV_KEY = 'hal.games.favs.v1';
  const REC_KEY = 'hal.games.recent.v1';
  const REAL_COVERS_KEY = 'hal.games.realcovers.v1';
  const SAVE_PREFIX = 'hal.gsave.';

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
          const d = await window.HalcyonNet.jsonSmart('https://itunes.apple.com/search?term=' + encodeURIComponent(clean) + '&media=software&entity=software&limit=4', 4500);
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
    if (!url || !window.HalcyonNet?.hasWisp?.()) return '';
    if (coverBlobCache.has(url)) return coverBlobCache.get(url);
    try {
      const r = await window.HalcyonNet.wisp(url, { lane: 'ui', timeoutMs: 8500 });
      if (r?.bytes?.length) {
        const mime = window.HalcyonNet.mimeOf(r.headers, 'image/png');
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

  async function fetchCatalog(force = false, part = null) {
    const qs = force ? '?t=' + Date.now() : '';
    const fetchTruffled = async () => {
      for (const ep of [GAMES_TRUFFLED_BASE + '/js/json/g.json' + qs, GAMES_TRUFFLED_BASE + '/games.json' + qs]) {
        const d = await window.HalcyonNet.jsonSmart(ep, 6000);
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
        const d = await window.HalcyonNet.jsonSmart(u, 6000);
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
        const d = await window.HalcyonNet.jsonSmart(u, 11000);
        const arr = Array.isArray(d) ? d : (Array.isArray(d?.games) ? d.games : []);
        if (arr.length) return arr;
      }
      return [];
    };

    // the first list to arrive is shown right away when there's nothing yet; one slow or blocked source no longer holds the rest up
    const got = [[], [], []], early = i => l => { got[i] = l; if (!l.length || loadedOnce || !part) return l; const b = buildSources(...got), m = mergeAll(b); if (m.length > mergedAll.length) { bySource = b; mergedAll = m; part(); } return l; };
    const [trf, gn, ugs] = await Promise.all([fetchTruffled().then(early(0)), fetchGn().then(early(1)), fetchUgs().then(early(2))]);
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

  // The lists don't say what kind of game each one is, so it's worked out from the name. A game can be in more than one, or in none.
  const KINDS = [
    ['racing', 'Racing and driving', /\b(rac(e|er|ing)|drift\w*|car|cars|kart|moto\w*|bike|biker|truck|traffic|driv\w+|parking|rally|highway|slope|road|nitro|asphalt|taxi|bus|madalin|burnout|wheelie|speed)\b/i],
    ['action', 'Action and shooting', /\b(gun\w*|shoot\w*|shot|sniper|war|wars|battle\w*|strike|combat|army|tank\w*|zombie\w*|kill\w*|bullet|weapon|doom|fps|krunker|arena|attack|assassin|ninja|sword\w*|hero\w*|raid|commando|soldier|superhot|half.?life|quake|duke|gladi\w+|boxhead|bowmasters|archer\w*)\b/i],
    ['sports', 'Sports', /\b(soccer|football|basket\w*|dunk\w*|golf|tennis|baseball|hockey|bowling|pool|billiard\w*|box(ing|ers?)|wrestl\w*|skat\w+|ski\w*|snowboard\w*|cricket|volley\w*|sport\w*|fifa|nba|retro bowl|madden|penalty|goal|stadium|ping pong|surf\w*|fishing)\b/i],
    ['puzzle', 'Puzzle and thinking', /\b(puzzle\w*|block\w*|2048|1024|tetris|sudoku|wordle|word\w*|match|merge|chess|checkers|mahjong|solitaire|sort|maze|brain|logic|quiz|jigsaw|bloxorz|minesweeper|connect|sokoban|portal|factory balls|unblock|cut the rope|water|color|colou?r|little alchemy|escape|scratch|crossword|sugar)\b/i],
    ['platform', 'Jump and run', /\b(jump\w*|run|runner|running|ovo|vex|dash|platform\w*|mario|sonic|kirby|celeste|meat boy|fireboy|watergirl|climb\w*|parkour|doodle|temple|subway|jetpack|stick\w*|hook|bounce\w*|swing\w*|bob the robber|geometry|ball|wall|getting over it|fancy pants|hollow|dino\w*|hill)\b/i],
    ['idle', 'Clickers and tycoons', /\b(idle|click\w*|cookie|tycoon|incremental|miner|mining|capitalist|simulator|farm\w*|empire|factory|business|shop|store|restaurant|papa'?s|cafe|burger|pizz\w+|diner|baker\w*|kitty|grass|swarm)\b/i],
    ['scary', 'Scary', /\b(horror|scary|fnaf|five nights|freddy\w*|granny|backrooms?|slender|creepy|haunt\w*|ghost\w*|poppy|baldi\w*|nightmare|evil|dead|dark\w*|bendy|hello neighbou?r|amanda|sprunki\w*|exe)\b/i],
    ['friends', 'With other people', /\b(io|multiplayer|2 player|two player|1v1|online|party|friends|versus|vs|among us|smash karts|shell shockers|agar|slither|paper|skribbl|gartic|uno|duel\w*|bonk|gang beasts|rooftop snipers)\b|\.io\b/i],
    ['music', 'Music and rhythm', /\b(friday night|fnf|funkin\w*|music|rhythm|piano|osu|beat\w*|song|incredibox|sprunki\w*|guitar|dance|dj|a dance of|tiles)\b/i],
    ['classic', 'Classics', /\b(pokemon|pok\u00e9mon|zelda|mario|sonic|pac.?man|space invaders|asteroids|snake|pong|breakout|arkanoid|kirby|metroid|doom|donkey|galaga|frogger|street fighter|mega ?man|castlevania|final fantasy|earthbound|contra|bomberman|crossy|flappy|happy wheels|bloons|btd\d?|run 3|fancy pants|henry stickmin|stick rpg)\b/i]
  ];
  // names people look for first; only the ones the lists really have are shown
  const KNOWN = ['Slope', 'Retro Bowl', 'Cookie Clicker', '1v1.LOL', 'Subway Surfers', 'Minecraft', 'Eaglercraft', 'Geometry Dash', 'Friday Night Funkin', 'OvO', 'Drift Hunters', 'Basket Random', 'Bloons TD 5', 'Temple Run 2', 'Block Blast', 'Smash Karts', 'Run 3', 'Among Us', 'Jetpack Joyride', 'Sprunki', '2048', 'Crossy Road', 'Bowmasters', 'Vex 7', 'Moto X3M', 'Snow Rider 3D', 'Paper.io 2', 'Stickman Hook', 'Tunnel Rush', 'Basketball Stars', 'Monkey Mart', 'Gladihoppers', 'Happy Wheels', 'Papas Freezeria', 'Hill Climb Racing', 'Flappy Bird', 'Getting Over It', 'Rooftop Snipers', 'Cut the Rope', 'Fireboy and Watergirl'];

  window.HalcyonWM.registerApp({
    id: 'games',
    name: 'Games',
    short: 'Games',
    title: 'Games',
    width: 1160,
    height: 720,
    mount(container, win) {
      const I = window.HalcyonIcons;
      let activeSrc = 'all', view = 'home', sort = 'list';
      let favs = lsGet(FAV_KEY, []);
      let recents = lsGet(REC_KEY, []);
      const SIDE = [['home', 'Home', I.ui('home')], ['all', 'All games', I.ui('grid')], ['saved', 'Saved', I.ui('bookmark')], ['recent', 'Played lately', I.ui('clock')], ['ports', 'Ports', I.ui('screen')]];

      container.innerHTML = `<div class="gx">
        <aside class="gx-side"><nav>${SIDE.map(([v, n, i]) => `<button type="button" data-v="${v}">${i}<span>${n}</span><small></small></button>`).join('')}</nav><h4>Categories</h4><nav class="gx-kinds">${KINDS.map(([v, n]) => `<button type="button" data-v="${v}"><span>${n}</span><small></small></button>`).join('')}</nav></aside>
        <section class="gx-main">
          <div class="gx-bar g-browse-bar"><label class="fx-find">${I.ui('search')}<input type="search" class="g-search" placeholder="Search every game" autocomplete="off" spellcheck="false" aria-label="Search games"></label><button type="button" class="wos-btn g-rand">${I.ui('dice')}<span>Surprise me</span></button><button type="button" class="ib g-refresh" title="Refresh the list" aria-label="Refresh the list">${I.ui('reload')}</button></div>
          <div class="gx-home"></div>
          <div class="gx-all" hidden><header><h2></h2><span class="g-count"></span><button type="button" class="wos-btn gx-src">${I.ui('sliders')}<span></span></button><button type="button" class="wos-btn gx-sort">${I.ui('sort')}<span></span></button></header><div class="games-grid"></div></div>
          <div class="g-player" hidden><div class="gx-bar"><button type="button" class="wos-btn g-back-btn">${I.ui('back')}<span>All games</span></button><b class="g-playing-title"></b><button type="button" class="wos-btn g-fs-btn">${I.ui('fullscreen')}<span>Full screen</span></button><button type="button" class="wos-btn g-pop-btn">${I.ui('ext')}<span>New tab</span></button></div><div class="g-stage"></div></div>
        </section>
      </div>`;

      const homeEl = container.querySelector('.gx-home'), allEl = container.querySelector('.gx-all'), titleEl = allEl.querySelector('h2'), srcBtn = container.querySelector('.gx-src'), sortBtn = container.querySelector('.gx-sort');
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
        lsSet(REC_KEY, recents); if (view === 'home' || view === 'recent') setTimeout(() => renderGrid(false), 600);
      };

      const toggleFav = id => {
        if (favs.includes(id)) favs = favs.filter(x => x !== id);
        else favs = [id, ...favs];
        lsSet(FAV_KEY, favs);
      };

      let kindOf = null;   // kind -> its games, made once per list
      const byId = () => { const map = new Map(); for (const g of [...mergedAll, ...(bySource.gn || []), ...(bySource.truffled || []), ...(bySource.ugs || [])]) if (!map.has(g.id)) map.set(g.id, g); return map; };
      const pickIds = ids => { const map = byId(); return ids.map(id => map.get(id)).filter(Boolean); };
      const kinds = () => kindOf ||= Object.fromEntries(KINDS.map(([k, , re]) => [k, mergedAll.filter(g => re.test(g.name))]));
      const isPort = g => g.isWebport || /webport|\bport\b/i.test(g.name);
      const SRC = { all: 'Every source', gn: 'GN-Math', truffled: 'Truffled', ugs: 'UGS' }, SORT = { list: 'Usual order', az: 'A to Z', za: 'Z to A' };
      function getFilteredPool() {
        const base = activeSrc === 'all' ? mergedAll : (bySource[activeSrc] || []), q = searchEl.value.trim().toLowerCase();
        let pool = q || view === 'home' || view === 'all' ? base : view === 'saved' ? pickIds(favs) : view === 'recent' ? pickIds(recents) : view === 'ports' ? base.filter(isPort) : activeSrc === 'all' ? kinds()[view] : base.filter(g => KINDS.find(k => k[0] === view)[2].test(g.name));
        if (q) { const words = q.split(/\s+/); pool = pool.filter(g => { const n = g.name.toLowerCase(); return words.every(w => n.includes(w)); }).sort((a, b) => b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)); }
        else if (sort !== 'list') pool = pool.slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) * (sort === 'az' ? 1 : -1));
        return pool;
      }
      function updateSourceCounts() {
        const n = { all: mergedAll.length, saved: favs.length, recent: recents.length, ports: mergedAll.filter(isPort).length, ...Object.fromEntries(Object.entries(kinds()).map(([k, l]) => [k, l.length])) }, q = searchEl.value.trim();
        container.querySelectorAll('.gx-side [data-v]').forEach(b => { const on = !q && b.dataset.v === view; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); b.querySelector('small').textContent = n[b.dataset.v] ? n[b.dataset.v].toLocaleString() : ''; });
        srcBtn.lastElementChild.textContent = SRC[activeSrc]; sortBtn.lastElementChild.textContent = SORT[sort];
      }

      function showCatalog() {
        stageEl.innerHTML = '';
        playerEl.hidden = true;
        browseBar.hidden = false;
        win.setTitle('Games');
        renderGrid(false);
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

        if (window.HalcyonWM?.getApp?.('browser')) {
          window.HalcyonWM.open('browser', {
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
        homeEl.hidden = allEl.hidden = true;
        playerEl.hidden = false;
        playTitle.textContent = game.name;
        win.setTitle(game.name);
        stageEl.innerHTML = `<div class="dim mono">Loading ${game.name}…</div>`;

        popBtn.onclick = () => window.open(targetUrl, '_blank', 'noopener');

        const iframe = document.createElement('iframe');
        iframe.setAttribute('allow', 'autoplay *; fullscreen *; gamepad *; pointer-lock *; clipboard-read *; clipboard-write *');
        iframe.setAttribute('allowfullscreen', '');
        iframe.referrerPolicy = 'no-referrer';

        const useProxy = Boolean(game.inPlayer || (/^https?:/i.test(targetUrl) && !/cdn\.jsdelivr\.net/i.test(targetUrl)));

        if (useProxy && window.__halcyonStandalone && typeof window.__halcyonStandalone.render === 'function') {
          stageEl.innerHTML = '';
          stageEl.appendChild(iframe);
          try {
            await window.__halcyonStandalone.render(iframe, targetUrl, false);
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
            rawHtml = await window.HalcyonNet.textSmart(targetUrl, 12000);
          } catch {
            if (rawMirror) rawHtml = await window.HalcyonNet.textSmart(rawMirror, 12000);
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
          if (window.__halcyonStandalone && typeof window.__halcyonStandalone.render === 'function') {
            stageEl.innerHTML = '';
            stageEl.appendChild(iframe);
            try { await window.__halcyonStandalone.render(iframe, targetUrl, false); return; } catch { }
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
          if (!triedWisp && covUrl && window.HalcyonNet?.hasWisp?.()) {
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
        let h = 7; for (const c of g.name) h = (h * 31 + c.codePointAt(0)) % 360; card.style.setProperty('--h', h);
        const isFav = favs.includes(g.id), initials = String(g.name || 'G').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || 'G';
        card.innerHTML = `<span class="g-thumb"><span class="g-monogram"></span><span class="g-fav-btn ${isFav ? 'on' : ''}" role="button" tabindex="0" title="${isFav ? 'Remove from Saved' : 'Save game'}" aria-label="${isFav ? 'Remove from Saved' : 'Save game'}">${I.ui(isFav ? 'bookmarkFill' : 'bookmark')}</span></span><span class="g-name"></span>`;
        card.querySelector('.g-monogram').textContent = initials; card.querySelector('.g-name').textContent = g.name;
        const img = document.createElement('img'); img.decoding = 'async'; img.alt = ''; img.referrerPolicy = 'no-referrer';
        card.querySelector('.g-thumb').appendChild(img);
        attachCover(img, resolveAsset(g.cover), g);
        const fav = card.querySelector('.g-fav-btn'), flip = e => { e.stopPropagation(); e.preventDefault(); toggleFav(g.id); if (view === 'saved' || view === 'home') return renderGrid(false); const on = favs.includes(g.id); fav.classList.toggle('on', on); fav.innerHTML = I.ui(on ? 'bookmarkFill' : 'bookmark'); fav.title = on ? 'Remove from Saved' : 'Save game'; };
        fav.addEventListener('click', flip); fav.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') flip(e); });
        card.addEventListener('click', () => launchGame(g));
        return card;
      }
      // Home: a few rows to start from
      function row(title, list, go, big) {
        const s = document.createElement('section'), h = document.createElement('header'), r = document.createElement('div'); s.className = big ? 'big' : ''; r.className = 'gx-row'; h.innerHTML = '<h3></h3>'; h.firstChild.textContent = title;
        if (go) { const b = document.createElement('button'); b.type = 'button'; b.className = 'gx-more'; b.innerHTML = `See all${I.ui('chevron')}`; b.onclick = () => goTo(go); h.append(b); }
        for (const d of [-1, 1]) { const b = document.createElement('button'); b.type = 'button'; b.className = 'ib'; b.innerHTML = I.ui(d < 0 ? 'back' : 'fwd'); b.setAttribute('aria-label', d < 0 ? 'Back' : 'More'); b.onclick = () => r.scrollBy({ left: d * r.clientWidth * .85, behavior: 'smooth' }); h.append(b); }
        r.append(...list.slice(0, 18).map(g => makeCard(g))); s.append(h, r); return s;
      }
      let homeKey = '';
      function drawHome() {
        const key = [mergedAll.length, favs.join(), recents.join()].join('|'); if (key === homeKey && homeEl.childElementCount) return; homeKey = key; const y = homeEl.scrollTop;
        if (!mergedAll.length) { homeEl.innerHTML = `<div class="g-none">${loadedOnce ? 'Couldn\u2019t load the games. Check your connection, then press refresh.' : 'Loading games\u2026'}</div>`; return; }
        const names = new Map(mergedAll.map(g => [normLoose(g.name), g])), top = [...new Set(KNOWN.map(n => names.get(normLoose(n))).filter(Boolean))], k = kinds(), out = [], last = pickIds(recents), saved = pickIds(favs);
        if (last.length) out.push(row('Jump back in', last, 'recent', true)); if (saved.length) out.push(row('Saved', saved, 'saved')); if (top.length > 3) out.push(row('Good places to start', top, '', !last.length));
        for (const [id, name] of KINDS) if (k[id].length > 5) out.push(row(name, k[id], id)); homeEl.replaceChildren(...out); homeEl.scrollTop = y;
      }
      function goTo(v) { view = v; searchEl.value = ''; renderGrid(true); }
      function renderGrid(toTop = true) {
        updateSourceCounts(); const q = searchEl.value.trim(), home = view === 'home' && !q; homeEl.hidden = !home; allEl.hidden = home;
        for (const i of [...live.keys()]) drop(i);
        if (home) { pool = []; drawHome(); if (toTop) homeEl.scrollTop = 0; return; }
        pool = getFilteredPool(); titleEl.textContent = q ? 'Search' : [...SIDE, ...KINDS].find(x => x[0] === view)?.[1] || 'Games';
        countEl.textContent = pool.length ? `${pool.length.toLocaleString()} game${pool.length === 1 ? '' : 's'}` : '';
        gridEl.innerHTML = '';
        if (!pool.length) {
          gridEl.innerHTML = `<div class="g-none">${!loadedOnce ? 'Loading games\u2026' : q ? 'No games match that. Try fewer letters.' : view === 'saved' ? 'Press the bookmark on any game to keep it here.' : view === 'recent' ? 'Games you play show up here.' : 'Nothing here from this source.'}</div>`;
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
        const pool = view === 'home' ? mergedAll : getFilteredPool();
        if (pool.length) launchGame(pool[Math.floor(Math.random() * pool.length)]);
      });
      container.querySelector('.g-refresh').addEventListener('click', async e => { const b = e.currentTarget; b.classList.add('spin'); await fetchCatalog(true).catch(() => { }); kindOf = null; homeKey = ''; b.classList.remove('spin'); if (container.isConnected) renderGrid(false); });
      container.querySelectorAll('.gx-side [data-v]').forEach(b => b.addEventListener('click', () => goTo(b.dataset.v)));
      const under = (el, items) => { const q = el.getBoundingClientRect(); window.HalcyonMenu.open(items, q.right - 236, q.bottom + 6); };
      srcBtn.addEventListener('click', () => under(srcBtn, Object.entries(SRC).map(([k, n]) => ({ label: `${n} (${(k === 'all' ? mergedAll : bySource[k] || []).length.toLocaleString()})`, checked: activeSrc === k, action: () => { activeSrc = k; renderGrid(true); } }))));
      sortBtn.addEventListener('click', () => under(sortBtn, Object.entries(SORT).map(([k, n]) => ({ label: n, checked: sort === k, action: () => { sort = k; renderGrid(true); } }))));
      let sTimer = 0;
      searchEl.addEventListener('input', () => { clearTimeout(sTimer); sTimer = setTimeout(() => renderGrid(true), 110); });

      renderGrid(true);
      const had = mergedAll.length;
      fetchCatalog(false, () => { if (container.isConnected) { kindOf = null; homeKey = ''; renderGrid(false); } }).catch(() => { }).then(() => { loadedOnce = true; if (!container.isConnected) return; if (mergedAll.length !== had || !had) { kindOf = null; homeKey = ''; renderGrid(false); } else updateSourceCounts(); });
      return { cleanup() { sizer.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(gliding); } };
    }
  });
})();

