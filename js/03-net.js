
window.HalcyonNet = (() => {
  'use strict';

  const sa = () => window.__halcyonStandalone;
  const hasWisp = () => !!(sa() && typeof sa().wispRequest === 'function');
  const dec = new TextDecoder('utf-8');

  const DIRECT_CORS_HOSTS = new Set([
    'itunes.apple.com',
    'lrclib.net',
    'cdn.jsdelivr.net',
    'raw.githubusercontent.com',
    'api.piped.private.coffee',
    'pipedapi.kavin.rocks',
    'pipedapi.adminforge.de',
    'yt.chocolatemoo53.com',
    'inv.nadeko.net',
    'invidious.nerdvpn.de',
    'monochrome.st',
    'monochrome-api.samidy.com', 'api.audius.co', 'discoveryprovider.audius.co',
  ]);

  function canTryDirect(url) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      if (DIRECT_CORS_HOSTS.has(host)) return true;
      if (location.protocol === 'http:' || location.protocol === 'https:') {
        if (host === location.hostname.toLowerCase()) return true;
      }
      return !hasWisp();
    } catch {
      return !hasWisp();
    }
  }

  function hdrsToObj(h) {
    if (!h) return {};
    if (Array.isArray(h)) {
      const o = {};
      h.forEach(p => { if (p && p[0]) o[String(p[0]).toLowerCase()] = Array.isArray(p[1]) ? p[1][0] : p[1]; });
      return o;
    }
    return h;
  }

  async function wisp(url, opts = {}) {
    if (!hasWisp()) throw new Error('no wisp');
    const res = await sa().wispRequest(url, {
      method: opts.method || 'GET',
      headers: opts.headers || {},
      body: opts.body,
      lane: opts.lane || 'fast',
      timeoutMs: opts.timeoutMs || 8000,
      maxAttempts: opts.maxAttempts || 1
    });
    if (!res || res.status < 200 || res.status >= 400 || !res.bodyBytes) throw new Error('wisp fail');
    return { status: res.status, bytes: res.bodyBytes, headers: hdrsToObj(res.headers) };
  }

  async function direct(url, timeoutMs = 4000, opts = {}) {
    const ac = new AbortController();
    const tm = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const r = await fetch(url, { ...opts, signal: ac.signal });
      if (!r.ok) throw new Error('http ' + r.status);
      return r;
    } finally { clearTimeout(tm); }
  }

  // straight to the site first; the relay only helps out when that fails or takes too long
  function either(url, straight, relay, patience) {
    if (!canTryDirect(url)) return hasWisp() ? relay() : Promise.reject(new Error('unreachable'));
    if (!hasWisp()) return straight();
    let t = 0; const second = new Promise((ok, no) => { const go = () => { clearTimeout(t); relay().then(ok, no); }; t = setTimeout(go, patience); straight().then(v => { clearTimeout(t); ok(v); }, go); });
    return second;
  }

  async function jsonSmart(url, timeoutMs = 4000, opts = {}) {
    try { return await either(url, () => direct(url, timeoutMs, opts).then(r => r.json()), () => wisp(url, { ...opts, timeoutMs: Math.max(timeoutMs, 5500) }).then(r => JSON.parse(dec.decode(r.bytes))), 3000); } catch { return null; }
  }

  async function jsonWisp(url, timeoutMs = 6000, opts = {}) {
    const r = await wisp(url, { ...opts, timeoutMs });
    return JSON.parse(dec.decode(r.bytes));
  }

  async function textSmart(url, timeoutMs = 15000, opts = {}) {
    return either(url, () => direct(url, timeoutMs, opts).then(r => r.text()), () => wisp(url, { lane: 'bulk', timeoutMs: Math.max(timeoutMs, 20000), maxAttempts: 2 }).then(r => dec.decode(r.bytes)), 5000);
  }

  function mimeOf(headers, fb) {
    const ct = headers['content-type'] || fb || 'application/octet-stream';
    return String(ct).split(';')[0].trim();
  }

  return { hasWisp, wisp, direct, jsonSmart, jsonWisp, textSmart, mimeOf, dec };
})();

