
window.WavedState = (() => {
  'use strict';

  const STORE_KEY = 'wavedos.state.v5';
  const BOOT_TIME = Date.now();
  const BRAND = 'Halcyon';

  const THEMES = [
    { id: 'auto', name: 'Wallpaper', bg: '#13100d', acc: '#ffb35c' },
    { id: 'amber', name: 'Amber', bg: '#13100d', acc: '#ffb35c' },
    { id: 'halcyon', name: 'Blue', bg: '#16181d', acc: '#2f9bf0' },
    { id: 'graphite', name: 'Graphite', bg: '#18191b', acc: '#9aa0a8' },
    { id: 'mono', name: 'Mono', bg: '#0c0e14', acc: '#ffffff' },
    { id: 'waved', name: 'Sky', bg: '#101219', acc: '#8ab4f8' },
    { id: 'midnight', name: 'Midnight', bg: '#090c14', acc: '#60a5fa' },
    { id: 'void', name: 'Void', bg: '#09090b', acc: '#e4e4e7' },
    { id: 'rose', name: 'Rose', bg: '#180d13', acc: '#f472b6' },
    { id: 'violet', name: 'Violet', bg: '#110e1b', acc: '#a78bfa' },
    { id: 'ocean', name: 'Ocean', bg: '#09141a', acc: '#38bdf8' },
    { id: 'forest', name: 'Forest', bg: '#0b1410', acc: '#4ade80' },
    { id: 'ember', name: 'Ember', bg: '#170f0b', acc: '#fb923c' }
  ];

  const HOLIDAYS = {
    christmas: '#f87171', halloween: '#fb923c', valentines: '#f472b6',
    stpatricks: '#4ade80', spring: '#a3e635', summer: '#fbbf24'
  };

  const FONTS = {
    system: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    inter: '"Inter", sans-serif',
    segoe: '"Segoe UI", Tahoma, sans-serif',
    mono: '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace',
    serif: 'Georgia, "Times New Roman", serif',
    pixel: '"Silkscreen", "JetBrains Mono", monospace'
  };

  const DEFAULT_FAVICON = "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2032%2032%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23ffc27a%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23f08a35%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%2232%22%20height%3D%2232%22%20rx%3D%228%22%20fill%3D%22url%28%23g%29%22%2F%3E%3Cg%20transform%3D%22translate%284%204%29%22%20fill%3D%22%23fff%22%3E%3Cpath%20fill-rule%3D%22evenodd%22%20d%3D%22M2.500%208.400%2010.100%206.700C11.200%204.700%2013.200%203.500%2015.500%203.500c3.300%200%205.900%202.600%205.900%205.900%200%205.500-4.700%208.700-9.600%2011.300.6-2.600.4-4.600-.6-6.300-.9-1.600-1.400-3-1.200-4.400L2.500%208.400ZM15.600%206.700a1.150%201.150%200%201%200%200%202.300%201.150%201.150%200%200%200%200-2.300Z%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E";

  const CLOAK_PRESETS = [
    { id: 'none', name: 'None', title: BRAND, icon: DEFAULT_FAVICON },
    { id: 'docs', name: 'Google Docs', title: 'Untitled document - Google Docs', icon: 'https://ssl.gstatic.com/docs/documents/images/kix-favicon-2023q4.ico' },
    { id: 'classroom', name: 'Google Classroom', title: 'Home', icon: 'https://ssl.gstatic.com/classroom/ic_product_classroom_144.png' },
    { id: 'drive', name: 'Google Drive', title: 'My Drive - Google Drive', icon: 'https://ssl.gstatic.com/images/branding/product/1x/drive_2020q4_48dp.png' },
    { id: 'canvas', name: 'Canvas', title: 'Dashboard', icon: 'https://du11hjcvx0uqb.cloudfront.net/dist/images/favicon-e10d657a73.ico' },
    { id: 'google', name: 'Google', title: 'Google', icon: 'https://www.google.com/favicon.ico' },
    { id: 'wikipedia', name: 'Wikipedia', title: 'Wikipedia, the free encyclopedia', icon: 'https://en.wikipedia.org/static/favicon/wikipedia.ico' }
  ];

  const SEARCH_ENGINES = {
    duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
    brave: { name: 'Brave', url: 'https://search.brave.com/search?q=%s' },
    google: { name: 'Google', url: 'https://www.google.com/search?q=%s' },
    bing: { name: 'Bing', url: 'https://www.bing.com/search?q=%s' },
    startpage: { name: 'Startpage', url: 'https://www.startpage.com/do/search?q=%s' },
    ecosia: { name: 'Ecosia', url: 'https://www.ecosia.org/search?q=%s' },
    qwant: { name: 'Qwant', url: 'https://www.qwant.com/?q=%s' },
    yahoo: { name: 'Yahoo', url: 'https://search.yahoo.com/search?p=%s' },
    kagi: { name: 'Kagi', url: 'https://kagi.com/search?q=%s' }
  };

  const USER_AGENTS = {
    chrome_win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    chrome_mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    firefox_win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
    safari_mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
    chrome_android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
  };

  const DEFAULTS = {
    account: { username: 'guest', displayName: 'Guest', mode: 'guest-only' },

    wallpaper: 'vapor',
    customWallpaper: '',
    themeId: 'auto',
    wpQuality: 'auto',
    pickedWallpaper: false,
    glass: 'clear',
    font: 'system',
    animations: true,
    holiday: 'none',
    clockFont: '4max',
    clockStyle: 'modern',
    clockColor: 'auto',
    dockOrder: null,
    dockExtra: [],
    dockHidden: [],
    dockSize: 'medium',
    dockMagnify: true,
    dockAutoHide: false,
    iconStyle: 'clear',
    clock24h: true,
    showDesktopClock: true,
    widgets: { calendar: true, tasks: true, note: false, timer: false, system: false },
    widgetPos: {},
    stage: {},   // defaults are in js/16-stage.js

    terminalWsUrl: '',
    terminalToken: '',

    aiApiKey: '',
    aiInstructions: '',
    aiModel: 'gemini-3.8-flash',

    searchEngine: 'duckduckgo',
    browserIdentity: 'mirror',
    userAgent: 'auto',
    customUserAgent: '',
    adblock: true,
    catchPopups: true,
    popupsNewTab: true,
    holdTabs: false,
    wispUrl: '',
    expFlags: {
      riptide: false,
      membrane: true,
      blockWebRtc: true,
      stripReferer: false,
      spoofTz: false,
      verboseLogs: false
    },
    autoCloakMode: 'off',
    cloakPreset: 'none',
    cloakTitle: '',
    cloakIcon: '',
    panicKey: '',
    panicRedirect: 'https://www.google.com',
    dnd: false,
    webApps: []
  };

  // a deep copy, so nothing can change DEFAULTS by accident
  // a new visitor starts on a random wallpaper (the loading screen already picked it, so it doesn't change halfway)
  const VIDEOS = window.WavedWallpaper.PRESETS.map(p => p.id);
  const randomWp = () => VIDEOS.includes(window.__HAL_WP) ? window.__HAL_WP : VIDEOS[Math.floor(Math.random() * VIDEOS.length)];
  const fresh = () => ({ ...JSON.parse(JSON.stringify(DEFAULTS)), wallpaper: randomWp(), _uiV2: true, _uiV3: true, _uiV55: true, _uiV8: true, _uiV9: true, _uiV10: true });
  let state = load();
  const listeners = new Map();

  // the desktop player was replaced by Halcyon Stage: bring over what people had chosen
  function fromOldPlayer(o) {
    if (!o) return {}; const out = {}, put = (k, v) => { if (v !== undefined) out[k] = v; };
    for (const [k, was] of Object.entries({ lights: 'edgeEnabled', motion: 'motion', place: 'place', thickness: 'thickness', glow: 'glow', sparks: 'particles', artColors: 'useArtworkColors', c1: 'primaryHex', c2: 'secondaryHex', sensitivity: 'sensitivity', reaction: 'reaction', smooth: 'smoothness', player: 'playerEnabled', mini: 'miniPlayer', aura: 'auraEnabled', lyrics: 'lyricsEnabled', lyricOffset: 'lyricOffset', breaks: 'interludeEnabled', background: 'liveWallpaper', video: 'liveVideo', dim: 'videoDim', eco: 'chromebookMode', queue: 'continuePanelEnabled', queueSide: 'continuePanelSide' })) put(k, o[was]);
    put('look', { snake: 'comet', twin: 'duo', lava: 'molten', fireflies: 'glow', ripple: 'waves', breath: 'breathe', led: 'beads', ticker: 'caption', leaks: 'drift', smoke: 'haze', fire: 'flames', lightning: 'storm', butterflies: 'wings' }[o.look] || o.look); put('design', { albums: 'deck', arc: 'fan', pearl: 'disc', studio: 'console', spotlight: 'marquee', vision: 'wide', showcase: 'duet' }[o.playerStyle] || o.playerStyle);
    put('lyricStyle', { fisheye: 'lens', karaoke: 'flow', glitch: 'split', spread: 'poster', typewriter: 'typer', cinema: 'film', crt: 'tape', float: 'buoy', rain: 'rainfall', 'wet-glass': 'glass' }[o.lyricStyle] || o.lyricStyle); return out;
  }

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      const savedExp = (() => { try { return JSON.parse(localStorage.getItem('waved_exp_flags_v1') || 'null'); } catch { return null; } })();
      const merged = {
        ...fresh(), ...raw,
        account: { ...DEFAULTS.account },
        widgets: { ...DEFAULTS.widgets, ...(raw.widgets || {}) },
        stage: raw.stage || fromOldPlayer(raw.ibaila),
        expFlags: { ...DEFAULTS.expFlags, ...(savedExp && typeof savedExp === 'object' ? savedExp : {}), ...(raw.expFlags || {}) },
        webApps: Array.isArray(raw.webApps) ? raw.webApps : []
      };
      if (merged.wallpaper === 'wave-jpg' || merged.wallpaper === 'waved-motion') merged.wallpaper = 'aurora';
      // one-time move off the old busy default to the new Aurora background
      if (!raw._uiV2) {
        if (!raw.wallpaper || raw.wallpaper === 'kinetic-shapes') merged.wallpaper = 'aurora';
        if (!raw.clockStyle) merged.clockStyle = 'modern';
        merged._uiV2 = true;
      }
      // v3: 24-hour time is the default now (switch back any time in Settings or by clicking the clock)
      if (!raw._uiV3) { merged.clock24h = true; merged._uiV3 = true; }
      // v5.5: colour themes work now; people on the old defaults get the new look once
      if (!raw._uiV55) {
        if (!raw.themeId || raw.themeId === 'mono') merged.themeId = 'amber';
        if (!raw.wallpaper || merged.wallpaper === 'aurora') merged.wallpaper = 'vapor';
        merged._uiV55 = true;
      }
      // anyone who opened the short-lived blue version goes back to the amber look, unless they had changed it themselves
      if (raw._uiV7 && !raw._uiV8) {
        if (merged.themeId === 'halcyon') merged.themeId = 'amber';
        if (merged.wallpaper === 'bay') merged.wallpaper = 'vapor';
        if (merged.clockStyle === 'classic') { merged.clockStyle = 'modern'; merged.clockColor = 'copper'; }
      }
      merged._uiV8 = true;
      // the clock follows the colour setting now; copper was only the old default
      if (!raw._uiV9 && merged.clockColor === 'copper') merged.clockColor = 'auto';
      merged._uiV9 = true;
      if (!raw._uiV10) { merged.iconStyle = 'clear'; merged._uiV10 = true; }   // icons without backgrounds are the new look
      if (merged.wallpaper !== 'custom' && !VIDEOS.includes(merged.wallpaper)) merged.wallpaper = randomWp();   // the drawn backgrounds are gone
      if (merged.wpQuality === '2160') merged.wpQuality = '1440';   // the 4K files are gone

      delete merged.ibaila; for (const k of ['dockOrder', 'dockExtra', 'dockHidden']) if (Array.isArray(merged[k])) merged[k] = merged[k].map(x => x === 'ibaila' ? 'stage' : x);
      return merged;
    } catch {
      return fresh();
    }
  }

  let warnedFull = false;
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); warnedFull = false; }
    catch {
      if (warnedFull) return;
      warnedFull = true;
      setTimeout(() => toast('Browser storage is full, so new settings can\u2019t be saved. Delete some files or game saves to free space.', { title: 'Storage full', duration: 7000, force: true }), 0);
    }
  }
  function get(key) { return key ? state[key] : { ...state }; }

  function set(patch) {
    Object.assign(state, patch);
    save();
    applyVisuals();
    emit('change', state);
  }

  function on(evt, fn) {
    if (!listeners.has(evt)) listeners.set(evt, new Set());
    listeners.get(evt).add(fn);
    return () => listeners.get(evt)?.delete(fn);
  }

  function emit(evt, data) {
    listeners.get(evt)?.forEach(fn => { try { fn(data); } catch (err) { console.error(err); } });
  }

  const notifications = [];

  function getNotifications() { return notifications.slice(); }
  function clearNotifications() {
    notifications.length = 0;
    emit('notif:change', []);
  }

  function toast(text, opts = {}) {
    const msg = String(text || '').trim();
    if (!msg) return;
    const o = typeof opts === 'object' && opts ? opts : {};
    if (o.title !== undefined) o.title = String(o.title);
    const entry = {
      id: 'n-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      title: o.title || '',
      text: msg,
      time: Date.now()
    };
    notifications.unshift(entry);
    if (notifications.length > 30) notifications.length = 30;
    emit('notif:change', notifications.slice());

    if (state.dnd && !o.force) return;
    if (o.silent) return;

    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = 'wos-toast' + (entry.title ? ' has-title' : '');
    if (entry.title) {
      const t = document.createElement('div');
      t.className = 'wos-toast-title';
      t.textContent = entry.title;
      const b = document.createElement('div');
      b.className = 'wos-toast-body';
      b.textContent = msg;
      el.append(t, b);
    } else {
      el.textContent = msg;
    }
    if (o.action?.label) {
      const ab = document.createElement('button');
      ab.type = 'button';
      ab.className = 'wos-toast-act';
      ab.textContent = o.action.label;
      ab.addEventListener('click', e => { e.stopPropagation(); el.remove(); o.action.run?.(); });
      el.classList.add('has-act');
      el.appendChild(ab);
    }
    el.addEventListener('click', () => el.remove());
    stack.appendChild(el);
    while (stack.children.length > 4) stack.firstElementChild?.remove();
    const dur = Number(o.duration) || (entry.title ? 3400 : 2400);
    setTimeout(() => {
      if (!el.isConnected) return;
      el.classList.add('leaving');
      setTimeout(() => el.remove(), 220);
    }, dur);
  }

  function uptimeString() {
    const sec = Math.max(0, Math.floor((Date.now() - BOOT_TIME) / 1000));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const pad = n => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  const hexRgb = hex => {
    const n = parseInt(String(hex).replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  function autoHoliday() {
    const m = new Date().getMonth();
    if (m === 11) return 'christmas';
    if (m === 9) return 'halloween';
    if (m === 1) return 'valentines';
    if (m === 2) return 'stpatricks';
    if (m === 3 || m === 4) return 'spring';
    if (m >= 5 && m <= 7) return 'summer';
    return 'none';
  }

  function applyCloak() {
    const preset = CLOAK_PRESETS.find(c => c.id === state.cloakPreset) || CLOAK_PRESETS[0];
    document.title = state.cloakTitle || preset.title || BRAND;
    const icon = state.cloakIcon || preset.icon || DEFAULT_FAVICON;
    document.querySelectorAll('link[rel*="icon"]').forEach(n => n.remove());
    const link1 = document.createElement('link');
    link1.rel = 'icon';
    link1.href = icon;
    const link2 = document.createElement('link');
    link2.rel = 'shortcut icon';
    link2.href = icon;
    document.head.append(link1, link2);
  }

  function applyVisuals() {
    const root = document.documentElement;
    root.dataset.glass = state.glass || 'clear';
    root.dataset.blur = state.liveGlass ? 'live' : 'fast';
    root.dataset.anim = state.animations === false ? 'off' : 'on';
    let theme = THEMES.find(t => t.id === state.themeId) || THEMES[0];
    const wp = window.WavedWallpaper?.PRESETS.find(p => p.id === state.wallpaper);
    if (theme.id === 'auto' && wp) theme = { ...theme, acc: wp.acc, bg: wp.tint };
    const season = state.holiday === 'auto' ? HOLIDAYS[autoHoliday()] : HOLIDAYS[state.holiday];
    const acc = season || (state.themeId === 'custom' && /^#[0-9a-f]{6}$/i.test(state.customAccent || '') ? state.customAccent : theme.acc);
    const rgb = hexRgb(acc);
    const lum = (rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114) / 255;
    root.dataset.theme = state.themeId;
    root.dataset.wp = (state.wallpaper === 'custom' && state.customWallpaper) || wp?.kind === 'video' ? 'custom' : 'scene';
    root.style.setProperty('--pal-rgb', hexRgb(theme.bg).join(', '));
    root.style.setProperty('--accent', acc);
    root.style.setProperty('--accent-rgb', rgb.join(', '));
    root.style.setProperty('--accent-ink', lum > 0.66 ? '#14100b' : '#ffffff');
    root.style.setProperty('--accent-dim', `rgba(${rgb.join(', ')}, 0.18)`);
    root.style.setProperty('--accent-bd', `rgba(${rgb.join(', ')}, 0.45)`);
    root.dataset.dockSize = state.dockSize || 'medium';
    root.dataset.icons = state.iconStyle === 'tiles' ? 'tiles' : 'clear';
    root.classList.toggle('dock-autohide', !!state.dockAutoHide);
    root.style.setProperty('--font-sans', FONTS[state.font] || FONTS.system);

    window.WavedWallpaper?.apply(state.wallpaper, state.customWallpaper);
    applyCloak();

    if (state.expFlags && typeof state.expFlags === 'object') {
      window.__WAVED_EXP_FLAGS = { ...DEFAULTS.expFlags, ...state.expFlags, blockWebRtc: true };
      try { localStorage.setItem('waved_exp_flags_v1', JSON.stringify(window.__WAVED_EXP_FLAGS)); } catch { }
    }

    const wpEl = document.getElementById('lock-wp-name');
    if (wpEl) {
      const p = window.WavedWallpaper?.PRESETS.find(x => x.id === state.wallpaper);
      wpEl.textContent = p ? p.name : 'Custom';
    }
    const clockWidget = document.getElementById('desktop-clock-widget');
    if (clockWidget) clockWidget.hidden = !state.showDesktopClock;
  }

  function cycleWallpaper() {
    const list = window.WavedWallpaper.PRESETS;
    const idx = list.findIndex(w => w.id === state.wallpaper);
    const next = list[(idx + 1) % list.length];
    set({ wallpaper: next.id });
    toast(next.name);
  }

  // Modern clock -> each ASCII font -> back to Modern
  function cycleClockFont() {
    const order = window.WavedASCII.FONT_ORDER;
    if (state.clockStyle !== 'ascii') { set({ clockStyle: 'ascii', clockFont: order[0] }); toast(`Clock: ASCII ${order[0]}`); return; }
    const idx = order.indexOf(state.clockFont);
    if (idx >= order.length - 1) { set({ clockStyle: 'modern' }); toast('Clock: Modern'); return; }
    const next = order[idx + 1];
    set({ clockFont: next });
    toast(`Clock: ASCII ${next}`);
  }

  function getCloakMeta() {
    const preset = CLOAK_PRESETS.find(c => c.id === state.cloakPreset) || CLOAK_PRESETS[0];
    const title = state.cloakTitle || preset.title || BRAND;
    const link = document.querySelector('link[rel="icon"]');
    const icon = state.cloakIcon || preset.icon || (link ? link.href : '');
    return { title, icon };
  }

  function buildCleanCloakHtml() {
    const clone = document.documentElement.cloneNode(true);
    // multi-file build: the copy opens in about:blank / blob:, so its css/js files need full addresses
    clone.querySelectorAll('script[src], link[href]').forEach(el => {
      const at = el.hasAttribute('src') ? 'src' : 'href';
      try { el.setAttribute(at, new URL(el.getAttribute(at), location.href).href); } catch { }
    });
    const body = clone.querySelector('body');
    if (body) body.classList.remove('has-fullscreen-win');
    const clearIds = ['dock', 'window-layer', 'toast-stack', 'stage-player', 'stage-lyrics', 'stage-queue', 'spotlight-results'];
    clearIds.forEach(id => { const el = clone.querySelector('#' + id); if (el) el.innerHTML = ''; });
    clone.querySelectorAll('[data-na-dyn], .ws-menu, .ws-tip, .ws-dlg-backdrop, #wm-drag-shield').forEach(el => el.remove());
    const cg = clone.querySelector('#cloak-gate');
    if (cg) cg.hidden = true;
    const ls = clone.querySelector('#lock-screen');
    if (ls) ls.classList.add('unlocked');
    const ds = clone.querySelector('#desktop-shell');
    if (ds) { ds.classList.remove('locked'); ds.setAttribute('aria-hidden', 'false'); }
    const ib = clone.querySelector('#stage');
    if (ib) ib.hidden = true;
    const { title, icon } = getCloakMeta();
    const head = clone.querySelector('head');
    if (head) {
      const tEl = head.querySelector('title');
      if (tEl) tEl.textContent = title;
      const iEl = head.querySelector('link[rel="icon"]');
      if (iEl && icon) iEl.setAttribute('href', icon);
      const flag = document.createElement('script');
      flag.textContent = 'window.__HALCYON_IN_CLOAK=1;window.__HALCYON_SKIP_LOCK=1;';
      head.insertBefore(flag, head.firstChild);
    }
    return '<!doctype html>' + clone.outerHTML;
  }

  function isAlreadyCloaked() {
    return !!(window.__HALCYON_IN_CLOAK || location.href === 'about:blank' || location.protocol === 'blob:');
  }

  function normalizeRedirectUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return 'https://www.google.com';
    if (/^https?:\/\//i.test(s)) return s;
    return 'https://' + s;
  }

  function finishCloakRedirect(delayMs = 80) {
    const redir = normalizeRedirectUrl(state.panicRedirect);
    setTimeout(() => {
      try { location.replace(redir); }
      catch { try { location.href = redir; } catch { } }
    }, delayMs);
  }

  function openInAboutBlank() {
    const win = window.open('about:blank', '_blank');
    if (!win) { toast('Popup blocked — allow popups for cloaking'); return false; }
    const { title, icon } = getCloakMeta();
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
      const src = location.href.split('#')[0] + '#cloaked';
      win.document.open();
      win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>${icon ? `<link rel="icon" href="${esc(icon)}"><link rel="shortcut icon" href="${esc(icon)}">` : ''}<style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:0;overflow:hidden;background:#05070b;display:block;}</style></head><body><iframe src="${esc(src)}" allow="accelerometer *; autoplay *; clipboard-read *; clipboard-write *; encrypted-media *; fullscreen *; gamepad *; pointer-lock *; microphone *; camera *" allowfullscreen></iframe></body></html>`);
      win.document.close();
    } else {
      win.document.open();
      win.document.write(buildCleanCloakHtml());
      win.document.close();
    }
    finishCloakRedirect(80);
    return true;
  }

  function openInBlob() {
    const url = URL.createObjectURL(new Blob([buildCleanCloakHtml()], { type: 'text/html;charset=utf-8' }));
    const win = window.open(url, '_blank');
    if (!win) { toast('Popup blocked — allow popups for cloaking'); return false; }
    finishCloakRedirect(220);
    return true;
  }

  function wavedKeys() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('wavedos.')) keys.push(k);
    }
    return keys;
  }

  function exportData() {
    const out = {};
    wavedKeys().forEach(k => { out[k] = localStorage.getItem(k); });
    // a backup file gets shared and synced: never put keys or tokens in it
    try {
      const s = JSON.parse(out[STORE_KEY] || 'null');
      if (s) { delete s.aiApiKey; delete s.terminalToken; out[STORE_KEY] = JSON.stringify(s); }
    } catch { }
    return JSON.stringify(out, null, 2);
  }

  function importData(json) {
    const obj = JSON.parse(json);
    if (!obj || typeof obj !== 'object' || !Object.keys(obj).some(k => k.startsWith('wavedos.'))) throw new Error('Not a Halcyon backup');
    const keep = { aiApiKey: state.aiApiKey, terminalToken: state.terminalToken };
    Object.entries(obj).forEach(([k, v]) => { if (k.startsWith('wavedos.') && typeof v === 'string') localStorage.setItem(k, v); });
    state = load();
    for (const k of Object.keys(keep)) if (keep[k] && !state[k]) state[k] = keep[k];
    save();
    applyVisuals();
    emit('change', state);
  }

  function clearData(prefix) {
    wavedKeys().filter(k => !prefix || k.startsWith(prefix)).forEach(k => localStorage.removeItem(k));
  }

  function resetAll() {
    const picked = state.pickedWallpaper;
    const webApps = state.webApps;   // pinned sites are data, not a preference
    localStorage.removeItem(STORE_KEY);
    try { localStorage.removeItem('waved_exp_flags_v1'); } catch { }
    state = { ...fresh(), webApps, pickedWallpaper: picked };
    save();
    applyVisuals();
    emit('change', state);
    emit('dock:refresh');
    toast('Preferences reset');
  }

  return {
    BRAND, THEMES, HOLIDAYS, FONTS, USER_AGENTS, CLOAK_PRESETS, SEARCH_ENGINES,
    get WALLPAPERS() { return window.WavedWallpaper.PRESETS; },
    get, set, on, emit, toast, getNotifications, clearNotifications, uptimeString, applyVisuals,
    cycleWallpaper, cycleClockFont, openInAboutBlank, openInBlob, isAlreadyCloaked, getCloakMeta,
    exportData, importData, clearData, resetAll, cleanHtml: buildCleanCloakHtml
  };
})();

