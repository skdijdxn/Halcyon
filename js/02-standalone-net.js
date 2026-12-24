
(function () {
  "use strict";

  // Free public relays, run by other people (credited in Settings, About). The fastest one that answers is used, unless someone picked one or added their own.
  const PUBLIC_WISP = [
    { url: "wss://wisp.freewisp.org/", name: "FreeWisp", by: "FreeWisp" },
    { url: "wss://anura.pro/", name: "Anura", by: "Mercury Workshop" },
    { url: "wss://wisp.mercurywork.shop/", name: "Mercury Workshop", by: "Mercury Workshop" }
  ];
  const DEFAULT_WISP_URLS = PUBLIC_WISP.map((r) => r.url);
  const DEFAULT_WISP_URL = DEFAULT_WISP_URLS[0];
  const WISP_COOLDOWN_MS = 60000;
  const MAX_REDIRECTS = 8;
  const standaloneHistory = [];
  let standaloneHistIdx = -1;
  let activeWispUrl = null;
  let customWispUrl = "";
  let userPinnedWisp = false;
  let wispBgOptimizeDone = false;
  let wispConsecSlow = 0;
  let lastMidHealAt = 0;
  const wispFailedUntil = new Map();
  const wispLatencies = new Map();
  const wispLatencyHistory = new Map();
  const wispInFlightProbes = new Map();
  let wispProbePromise = null;
  let probeAllWispPromise = null;
  let wispUiNotifyTimer = 0;
  let lastAllWispFailedAt = 0;
  let wispAllFailStreak = 0;
  let lastWispProbeSucceeded = false;
  let wispReconnectTimer = 0;
  const wispConsecFails = new Map();
  let NativeParentWebSocketRef = typeof window !== "undefined" && typeof window.WebSocket === "function" ? window.WebSocket : null;

  function scheduleWispUiNotify() {
    if (wispUiNotifyTimer) return;
    wispUiNotifyTimer = setTimeout(() => {
      wispUiNotifyTimer = 0;
      try { window.dispatchEvent(new CustomEvent("halcyon-wisp-change")); } catch { }
    }, 40);
  }

  function normalizeWispUrl(u) {
    if (typeof u !== "string") return "";
    const s = u.trim();
    if (!/^wss:\/\//i.test(s)) return "";
    return s.endsWith("/") ? s : (s + "/");
  }

  function getWispPool() {
    const out = [];
    const seen = new Set();
    const add = (u) => {
      const n = normalizeWispUrl(u);
      if (!n) return;
      const key = n.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(n);
      }
    };
    if (customWispUrl) add(customWispUrl);
    for (const u of DEFAULT_WISP_URLS) add(u);
    return out;
  }

  function isKnownWispUrl(url) {
    const low = String(url || "").toLowerCase();
    if (!low) return false;
    for (const candidate of getWispPool()) {
      const base = candidate.replace(/\/+$/, "").toLowerCase();
      if (low === base || low.startsWith(base + "/") || low.startsWith(base + "?")) return true;
    }
    return false;
  }

  function isWispInCooldown(url) {
    const until = wispFailedUntil.get(normalizeWispUrl(url).toLowerCase()) || 0;
    return until > Date.now();
  }

  function getWispUrl() {
    if (activeWispUrl && !isWispInCooldown(activeWispUrl)) return activeWispUrl;
    const pool = getWispPool();
    for (const u of pool) {
      if (!isWispInCooldown(u)) return u;
    }
    return pool[0] || DEFAULT_WISP_URL;
  }

  function probeWispEndpoint(url, timeoutMs = 4500, opts = {}) {
    const WSCtor = NativeParentWebSocketRef || (typeof window !== "undefined" ? window.WebSocket : null);
    if (typeof WSCtor !== "function") return Promise.resolve(true);
    const normUrl = normalizeWispUrl(url) || String(url || "");
    const lkey = normUrl.toLowerCase();
    if (wispInFlightProbes.has(lkey)) {
      return wispInFlightProbes.get(lkey);
    }
    const p = new Promise((resolve) => {
      const t0 = performance.now();
      let settled = false;
      let ws = null;
      let openGraceTimer = 0;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearTimeout(openGraceTimer);
        if (ok) {
          const sample = Math.max(1, Math.round(performance.now() - t0));
          const hist = wispLatencyHistory.get(lkey) || [];
          hist.push(sample);
          if (hist.length > 5) hist.shift();
          wispLatencyHistory.set(lkey, hist);
          const avg = Math.round(hist.reduce((a, b) => a + b, 0) / hist.length);
          wispLatencies.set(lkey, avg);
          wispFailedUntil.delete(lkey);
        } else {
          const prev = wispLatencies.get(lkey);
          if (!(opts && opts.keepOnFail && typeof prev === "number" && prev > 0)) {
            wispLatencyHistory.delete(lkey);
            wispLatencies.set(lkey, -1);
          }
        }
        if (ws) {
          try { ws.onmessage = ws.onerror = ws.onclose = null; } catch { }
          try {
            if (ws.readyState === 1) {
              ws.onopen = null;
              ws.close(1000);
            } else if (ws.readyState === 0) {
              const closingWs = ws;
              closingWs.onopen = () => { try { closingWs.close(1000); } catch { } };
            } else {
              ws.onopen = null;
            }
          } catch { }
        }
        scheduleWispUiNotify();
        resolve(ok);
      };
      const timer = setTimeout(() => done(false), timeoutMs);
      try {
        ws = new WSCtor(normUrl);
        ws.binaryType = "arraybuffer";
        ws.onopen = () => {
          openGraceTimer = setTimeout(() => done(true), 250);
        };
        ws.onmessage = (ev) => {
          if (ev.data instanceof ArrayBuffer && ev.data.byteLength >= 5) {
            const view = new Uint8Array(ev.data);
            if (view[0] === 0x03 || view[0] === 0x05) {
              done(true);
              return;
            }
          }
          done(true);
        };
        ws.onerror = () => done(false);
        ws.onclose = () => done(false);
      } catch {
        done(false);
      }
    }).finally(() => {
      if (wispInFlightProbes.get(lkey) === p) {
        wispInFlightProbes.delete(lkey);
      }
    });
    wispInFlightProbes.set(lkey, p);
    return p;
  }

  async function probeWispPoolAll(pool, timeoutMs = 4500, concurrency = 5, opts = {}) {
    const list = Array.isArray(pool) ? pool.slice() : [];
    if (!list.length) return;
    let idx = 0;
    const workers = Array.from({ length: Math.min(concurrency, list.length) }, async () => {
      while (idx < list.length) {
        const u = list[idx++];
        await probeWispEndpoint(u, timeoutMs, opts).catch(() => false);
      }
    });
    await Promise.allSettled(workers);
  }

  function selectLowestAvgWisp(ignorePin = false) {
    if (userPinnedWisp && !ignorePin) return null;
    const cur = activeWispUrl || getWispUrl();
    const pool = getWispPool();
    let bestUrl = null;
    let bestAvg = Infinity;
    for (const u of pool) {
      if (isWispInCooldown(u)) continue;
      const avg = wispLatencies.get(u.toLowerCase());
      if (typeof avg === "number" && avg > 0 && avg < bestAvg) {
        bestAvg = avg;
        bestUrl = u;
      }
    }
    if (!bestUrl) return null;
    if (cur && bestUrl.toLowerCase() === cur.toLowerCase()) return bestUrl;
    if (!ignorePin && cur && !isWispInCooldown(cur) && isLaneSocketHealthy("fast")) {
      const curAvg = wispLatencies.get(cur.toLowerCase());
      if (typeof curAvg === "number" && curAvg > 0 && curAvg <= bestAvg + 40) {
        return cur;
      }
    }
    activeWispUrl = bestUrl;
    wispFailedUntil.delete(bestUrl.toLowerCase());
    wispConsecFails.delete(bestUrl.toLowerCase());
    try { window.__HALCYON_WISP_URL = bestUrl; } catch { }
    invalidateWispTransport("fast");
    invalidateWispTransport("bulk");
    getWispTransport("fast").catch(() => { });
    debugLog(`Locked best ping Wisp -> ${bestUrl} (${bestAvg}ms)`);
    try { window.dispatchEvent(new CustomEvent("halcyon-wisp-change")); } catch { }
    return bestUrl;
  }

  function runBgWispAvgOptimize() {
    wispBgOptimizeDone = true;
  }

  function triggerMidSessionWispHeal() {
    if (userPinnedWisp || Date.now() - lastMidHealAt < 30000) return;
    if (activeWispUrl && !isWispInCooldown(activeWispUrl) && isLaneSocketHealthy("fast")) return;
    lastMidHealAt = Date.now();
    wispConsecSlow = 0;
    resolveWorkingWispUrl(true).then(() => {
      scheduleWispUiNotify();
    }).catch(() => { });
  }

  async function resolveWorkingWispUrl(forceProbe = false) {
    if (!forceProbe && activeWispUrl && !isWispInCooldown(activeWispUrl)) {
      return activeWispUrl;
    }
    if (forceProbe && lastAllWispFailedAt > 0) {
      const backoffMs = Math.min(60000, 5000 * Math.pow(2, Math.min(Math.max(0, wispAllFailStreak - 1), 4)));
      if (Date.now() - lastAllWispFailedAt < backoffMs) {
        lastWispProbeSucceeded = false;
        return activeWispUrl || getWispUrl();
      }
    }
    if (wispProbePromise) return wispProbePromise;
    wispProbePromise = (async () => {
      const pool = getWispPool();
      const primary = pool[0];
      const fresh = pool.filter((u) => !isWispInCooldown(u)).sort((a, b) => {
        const la = wispLatencies.get(a.toLowerCase());
        const lb = wispLatencies.get(b.toLowerCase());
        const va = typeof la === "number" && la > 0 ? la : 99999;
        const vb = typeof lb === "number" && lb > 0 ? lb : 99999;
        return va - vb;
      });
      const cooled = pool.filter((u) => isWispInCooldown(u));
      const candidates = fresh.length ? fresh.concat(cooled) : pool;

      const acceptCandidate = (candidate) => {
        const prev = activeWispUrl;
        activeWispUrl = candidate;
        wispFailedUntil.delete(candidate.toLowerCase());
        lastAllWispFailedAt = 0;
        wispAllFailStreak = 0;
        lastWispProbeSucceeded = true;
        try { window.__HALCYON_WISP_URL = candidate; } catch { }
        if (prev && prev !== candidate) {
          debugLog(`Switched Wisp server -> ${candidate}`);
        } else if (candidate !== primary) {
          debugLog(`Primary Wisp unavailable; using fallback -> ${candidate}`);
        } else {
          debugLog(`Primary Wisp verified -> ${candidate}`);
        }
        try { window.dispatchEvent(new CustomEvent("halcyon-wisp-change")); } catch { }
        runBgWispAvgOptimize();
        return candidate;
      };

      let slowPrimary = null;
      if (primary && !isWispInCooldown(primary)) {
        if (!forceProbe) {
          return acceptCandidate(primary);
        }
        const primaryOk = await probeWispEndpoint(primary, 3500);
        if (primaryOk) {
          const pMs = wispLatencies.get(primary.toLowerCase());
          if (!(typeof pMs === "number" && pMs > 500)) return acceptCandidate(primary);
          slowPrimary = primary;
          debugLog(`Primary Wisp slow (${pMs}ms > 500ms); checking fallbacks...`);
        } else {
          wispFailedUntil.set(primary.toLowerCase(), Date.now() + WISP_COOLDOWN_MS);
          debugLog(`Primary Wisp failed probe: ${primary}`);
        }
      }
      const rest = candidates.filter((c) => !primary || c.toLowerCase() !== primary.toLowerCase());
      let racedWinner = null;
      for (let i = 0; i < rest.length && !racedWinner; i += 6) {
        const batch = rest.slice(i, i + 6);
        racedWinner = await new Promise((resolve) => {
          let pending = batch.length;
          let won = false;
          batch.forEach((cand) => {
            probeWispEndpoint(cand, 3500).then((ok) => {
              if (ok && !won) {
                won = true;
                resolve(cand);
              } else {
                if (!ok) {
                  wispFailedUntil.set(cand.toLowerCase(), Date.now() + WISP_COOLDOWN_MS);
                  debugLog(`Wisp server failed probe: ${cand}`);
                }
                pending--;
                if (pending === 0 && !won) resolve(null);
              }
            });
          });
        });
      }
      if (racedWinner) return acceptCandidate(racedWinner);
      if (slowPrimary) return acceptCandidate(slowPrimary);

      lastAllWispFailedAt = Date.now();
      wispAllFailStreak = Math.min(wispAllFailStreak + 1, 6);
      lastWispProbeSucceeded = false;
      activeWispUrl = primary || DEFAULT_WISP_URL;
      try { window.__HALCYON_WISP_URL = activeWispUrl; } catch { }
      return activeWispUrl;
    })().finally(() => {
      wispProbePromise = null;
    });
    return wispProbePromise;
  }

  function markWispFailed(failedUrl) {
    const norm = normalizeWispUrl(failedUrl || activeWispUrl || getWispUrl());
    if (!norm) return;
    wispFailedUntil.set(norm.toLowerCase(), Date.now() + WISP_COOLDOWN_MS);
    if (activeWispUrl && activeWispUrl.toLowerCase() === norm.toLowerCase()) {
      activeWispUrl = null;
    }
    for (const laneKey of ["fast", "bulk"]) {
      const client = resolvedTransports[laneKey];
      const ws = laneSockets[laneKey];
      const clientUrl = normalizeWispUrl(client?.__wispUrl || client?.wisp || ws?.__wispUrl || "");
      if (!clientUrl || clientUrl.toLowerCase() === norm.toLowerCase()) {
        resolvedTransports[laneKey] = null;
        transportPromises[laneKey] = null;
        laneSockets[laneKey] = null;
      }
    }
    const next = getWispUrl();
    try { window.__HALCYON_WISP_URL = next; } catch { }
    debugLog(`Marked Wisp failed (${norm}); next candidate: ${next}`);
  }

  const debugState = {
    logs: [],
    errors: [],
    statusText: "Idle",
    panel: null,
    statusEl: null,
    errSummaryEl: null,
    logEl: null,
    minimized: false
  };

  const debugFromInitQuery = (() => {
    try { return /(?:^|[?&])debug=(?:1|true)(?:&|$)/i.test(location.search); } catch { return false; }
  })();

  function isDebugMode() {
    if (window.__HALCYON_DEBUG === true || debugFromInitQuery) return true;
    try { return /(?:^|[?&])debug=(?:1|true)(?:&|$)/i.test(location.search); } catch { return false; }
  }

  function ensureDebugPanel() {
    if (!isDebugMode() || debugState.panel || !document.body) return;
    const wrap = document.createElement("div");
    wrap.id = "halcyon-debug-panel";
    wrap.style.cssText = "position:fixed;right:12px;bottom:12px;width:min(560px,calc(100vw - 24px));max-height:52vh;display:flex;flex-direction:column;background:#111215;color:#e5e7eb;border:1px solid #2b2e36;border-radius:8px;font:12px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;z-index:2147483647;box-shadow:0 12px 32px rgba(0,0,0,.6)";

    const bar = document.createElement("div");
    bar.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-bottom:1px solid #23252c;background:#17191e;border-radius:8px 8px 0 0";

    const st = document.createElement("div");
    st.style.cssText = "font-weight:600;color:#f3f4f6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1";
    st.textContent = debugState.statusText;

    const btns = document.createElement("div");
    btns.style.cssText = "display:flex;gap:6px;flex-shrink:0";
    const mkBtn = (label, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.style.cssText = "background:#22252c;border:1px solid #323642;color:#d1d5db;border-radius:4px;padding:2px 8px;font:11px inherit;cursor:pointer";
      b.onclick = fn;
      return b;
    };

    const errBanner = document.createElement("div");
    errBanner.style.cssText = "padding:6px 10px;border-bottom:1px solid #2b2024;background:#1c1316;color:#fca5a5;max-height:110px;overflow:auto;display:none;white-space:pre-wrap;word-break:break-word";

    const logBox = document.createElement("div");
    logBox.style.cssText = "padding:8px 10px;overflow:auto;flex:1;white-space:pre-wrap;word-break:break-word;color:#a1a7b3";

    const toggleBtn = mkBtn("Hide", () => {
      debugState.minimized = !debugState.minimized;
      logBox.style.display = debugState.minimized ? "none" : "block";
      errBanner.style.display = (!debugState.minimized && debugState.errors.length) ? "block" : "none";
      toggleBtn.textContent = debugState.minimized ? "Show" : "Hide";
    });
    const copyBtn = mkBtn("Copy", () => {
      const out = [
        "STATUS: " + debugState.statusText,
        "ERRORS (" + debugState.errors.length + "):",
        ...debugState.errors,
        "",
        "TRACE:",
        ...debugState.logs
      ].join("\n");
      navigator.clipboard?.writeText(out).then(() => {
        copyBtn.textContent = "Copied";
        setTimeout(() => { copyBtn.textContent = "Copy"; }, 1200);
      }).catch(() => { });
    });
    const clearBtn = mkBtn("Clear", () => {
      debugState.logs.length = 0;
      debugState.errors.length = 0;
      renderDebugPanel();
    });

    btns.append(copyBtn, clearBtn, toggleBtn);
    bar.append(st, btns);
    wrap.append(bar, errBanner, logBox);
    document.body.appendChild(wrap);

    debugState.panel = wrap;
    debugState.statusEl = st;
    debugState.errSummaryEl = errBanner;
    debugState.logEl = logBox;
    renderDebugPanel();
  }

  function renderDebugPanel() {
    ensureDebugPanel();
    if (!debugState.panel) return;
    debugState.statusEl.textContent = debugState.statusText + (debugState.errors.length ? ` | Errors (${debugState.errors.length})` : "");
    if (debugState.errors.length && !debugState.minimized) {
      debugState.errSummaryEl.style.display = "block";
      debugState.errSummaryEl.textContent = "Errors:\n" + debugState.errors.slice(-25).join("\n");
    } else {
      debugState.errSummaryEl.style.display = "none";
    }
    debugState.logEl.textContent = debugState.logs.slice(-120).join("\n");
    debugState.logEl.scrollTop = debugState.logEl.scrollHeight;
  }

  function stampTime() {
    const d = new Date();
    return d.toTimeString().slice(0, 8) + "." + String(d.getMilliseconds()).padStart(3, "0");
  }

  function debugStatus(text) {
    debugState.statusText = text;
    debugLog(text);
  }

  function debugLog(msg) {
    if (!isDebugMode()) return;
    debugState.logs.push(`[${stampTime()}] ${msg}`);
    if (debugState.logs.length > 400) debugState.logs.splice(0, debugState.logs.length - 400);
    renderDebugPanel();
  }

  function debugError(msg) {
    const line = `[${stampTime()}] ERROR: ${msg}`;
    if (isDebugMode()) {
      debugState.errors.push(line);
      if (debugState.errors.length > 100) debugState.errors.splice(0, debugState.errors.length - 100);
      debugState.logs.push(line);
      renderDebugPanel();
    }
  }

  async function gunzipText(b64, label) {
    if (!b64) throw new Error("Embedded " + label + " payload missing");
    let u8;
    if (typeof Uint8Array.fromBase64 === "function") {
      u8 = Uint8Array.fromBase64(b64);
    } else {
      const bin = atob(b64);
      u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    }
    if (typeof DecompressionStream === "undefined") {
      throw new Error("DecompressionStream is required for standalone Wisp mode");
    }
    const ds = new DecompressionStream("gzip");
    const stream = new Blob([u8]).stream().pipeThrough(ds);
    return await new Response(stream).text();
  }

  const COOKIE_STORAGE_KEY = "hal_proxy_cookies_v1";
  const MAX_COOKIE_BYTES = 4096;
  const MAX_COOKIES_PER_DOMAIN = 180;
  const MAX_COOKIE_HEADER_BYTES = 12288;

  const SESSION_DB_NAME = "hal_session_db_v1";
  const SESSION_STORE_NAME = "state";
  const STORAGE_LS_KEY = "halcyon.wisp.storage.v1";

  function openSessionDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") return reject(new Error("no idb"));
      const req = indexedDB.open(SESSION_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SESSION_STORE_NAME)) {
          db.createObjectStore(SESSION_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function sessionDbGet(key) {
    try {
      const db = await openSessionDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(SESSION_STORE_NAME, "readonly");
        const r = tx.objectStore(SESSION_STORE_NAME).get(key);
        r.onsuccess = () => { try { db.close(); } catch {} resolve(r.result); };
        r.onerror = () => { try { db.close(); } catch {} reject(r.error); };
      });
    } catch {
      return null;
    }
  }

  async function sessionDbPut(key, val) {
    try {
      const db = await openSessionDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(SESSION_STORE_NAME, "readwrite");
        tx.objectStore(SESSION_STORE_NAME).put(val, key);
        tx.oncomplete = () => { try { db.close(); } catch {} resolve(); };
        tx.onerror = tx.onabort = () => { try { db.close(); } catch {} reject(tx.error); };
      });
    } catch {}
  }

  class WispCookieJar {
    constructor() {
      this.store = new Map();
      this._saveTimer = 0;
      this._seq = 0;
      this._loadPersisted();
      this._loadIdb();
      if (typeof window !== "undefined") {
        window.addEventListener("pagehide", () => this._flushPersist());
      }
    }

    _ingestSerialized(arr) {
      if (!Array.isArray(arr)) return;
      const now = Date.now();
      for (const entry of arr) {
        if (!entry || !entry.key || !entry.val) continue;
        const exp = entry.val.expires === null || entry.val.expires === undefined ? Infinity : Number(entry.val.expires);
        if (exp <= now) continue;
        if ((String(entry.val.name || "").length + String(entry.val.value || "").length) > MAX_COOKIE_BYTES) continue;
        const val = Object.assign({}, entry.val, {
          expires: exp,
          httpOnly: Boolean(entry.val.httpOnly),
          createdAt: Number(entry.val.createdAt) || now,
          seq: ++this._seq
        });
        if (!this.store.has(entry.key)) {
          this.store.set(entry.key, val);
        }
      }
    }

    _loadPersisted() {
      try {
        const raw = localStorage.getItem(COOKIE_STORAGE_KEY);
        if (!raw) return;
        this._ingestSerialized(JSON.parse(raw));
      } catch { }
    }

    async _loadIdb() {
      const arr = await sessionDbGet("cookies");
      if (Array.isArray(arr)) this._ingestSerialized(arr);
    }

    _isEphemeralCookie(c, now = Date.now()) {
      return /^ST-/i.test(c.name) || (Number.isFinite(c.expires) && (c.expires - now) <= 120000);
    }

    _evictDomainExcess(domain, now = Date.now()) {
      const domEntries = [];
      for (const [k, c] of this.store.entries()) {
        if (c.domain === domain) domEntries.push([k, c]);
      }
      if (domEntries.length <= MAX_COOKIES_PER_DOMAIN) return;
      domEntries.sort(([, a], [, b]) => {
        const ea = this._isEphemeralCookie(a, now) ? 0 : 1;
        const eb = this._isEphemeralCookie(b, now) ? 0 : 1;
        if (ea !== eb) return ea - eb;
        if (a.expires !== b.expires) return a.expires - b.expires;
        return ((a.createdAt || 0) - (b.createdAt || 0)) || ((a.seq || 0) - (b.seq || 0));
      });
      const excess = domEntries.length - MAX_COOKIES_PER_DOMAIN;
      for (let i = 0; i < excess; i++) {
        this.store.delete(domEntries[i][0]);
      }
    }

    exportCookies() {
      const now = Date.now();
      const out = [];
      for (const [key, val] of this.store.entries()) {
        if (val.expires > now) {
          out.push({
            key,
            val: Object.assign({}, val, { expires: Number.isFinite(val.expires) ? val.expires : null })
          });
          if (out.length >= 1600) break;
        }
      }
      return out;
    }

    importCookies(arr) {
      if (!Array.isArray(arr)) return 0;
      const now = Date.now();
      let count = 0;
      for (const entry of arr) {
        if (!entry || !entry.key || !entry.val) continue;
        const exp = entry.val.expires === null || entry.val.expires === undefined ? Infinity : Number(entry.val.expires);
        if (exp <= now) continue;
        if ((String(entry.val.name || "").length + String(entry.val.value || "").length) > MAX_COOKIE_BYTES) continue;
        this.store.set(entry.key, Object.assign({}, entry.val, {
          expires: exp,
          httpOnly: Boolean(entry.val.httpOnly),
          createdAt: Number(entry.val.createdAt) || now,
          seq: ++this._seq
        }));
        count++;
      }
      this._flushPersist();
      return count;
    }

    clearAll() {
      this.store.clear();
      try { localStorage.removeItem(COOKIE_STORAGE_KEY); } catch {}
      sessionDbPut("cookies", []);
    }

    getStats() {
      const now = Date.now();
      const domains = new Set();
      let count = 0;
      for (const val of this.store.values()) {
        if (val.expires > now) {
          count++;
          if (val.domain) domains.add(val.domain);
        }
      }
      return { cookies: count, domains: domains.size };
    }

    _flushPersist() {
      if (this._saveTimer) {
        clearTimeout(this._saveTimer);
        this._saveTimer = 0;
      }
      const out = this.exportCookies();
      try {
        localStorage.setItem(COOKIE_STORAGE_KEY, JSON.stringify(out));
      } catch { }
      sessionDbPut("cookies", out);
    }

    _schedulePersist() {
      if (this._saveTimer) return;
      this._saveTimer = setTimeout(() => {
        this._saveTimer = 0;
        this._flushPersist();
      }, 200);
    }

    _domainMatches(reqHost, cookieDomain, hostOnly) {
      const h = reqHost.toLowerCase();
      const d = cookieDomain.toLowerCase().replace(/^\./, "");
      if (!d) return false;
      if (hostOnly) return h === d;
      return h === d || h.endsWith("." + d);
    }

    _pathMatches(reqPath, cookiePath) {
      if (!cookiePath || cookiePath === "/") return true;
      if (reqPath === cookiePath) return true;
      if (reqPath.startsWith(cookiePath)) {
        return cookiePath.endsWith("/") || reqPath.charAt(cookiePath.length) === "/";
      }
      return false;
    }

    setCookie(rawCookie, urlObj, fromJs = false) {
      if (!rawCookie || typeof rawCookie !== "string") return;
      const parts = rawCookie.split(";").map((s) => s.trim()).filter(Boolean);
      if (!parts.length) return;
      const eqIdx = parts[0].indexOf("=");
      if (eqIdx <= 0) return;
      const name = parts[0].slice(0, eqIdx).trim();
      const value = parts[0].slice(eqIdx + 1).trim();
      if (!name) return;

      let domain = urlObj.hostname.toLowerCase();
      let hostOnly = true;
      const slashIdx = urlObj.pathname.lastIndexOf("/");
      let cookiePath = slashIdx > 0 ? urlObj.pathname.slice(0, slashIdx) : "/";
      let secure = false;
      let httpOnly = false;
      let expires = Infinity;
      let hasMaxAge = false;

      for (let i = 1; i < parts.length; i++) {
        const attr = parts[i];
        const aEq = attr.indexOf("=");
        const k = (aEq >= 0 ? attr.slice(0, aEq) : attr).trim().toLowerCase();
        const v = aEq >= 0 ? attr.slice(aEq + 1).trim() : "";
        if (k === "domain" && v) {
          const cleanDom = v.replace(/^\./, "").toLowerCase();
          if (this._domainMatches(urlObj.hostname, cleanDom, false)) {
            domain = cleanDom;
            hostOnly = false;
          }
        } else if (k === "path" && v.startsWith("/")) {
          cookiePath = v;
        } else if (k === "secure") {
          secure = true;
        } else if (k === "httponly") {
          if (!fromJs) httpOnly = true;
        } else if (k === "max-age") {
          const secs = parseInt(v, 10);
          if (!Number.isNaN(secs)) {
            hasMaxAge = true;
            expires = secs <= 0 ? 0 : Date.now() + secs * 1000;
          }
        } else if (k === "expires" && v && !hasMaxAge) {
          const t = Date.parse(v);
          if (!Number.isNaN(t)) expires = t;
        }
      }

      const now = Date.now();
      const key = `${domain}\t${cookiePath}\t${name}`;
      if (fromJs && this.store.get(key)?.httpOnly) return;
      if (expires <= now) {
        if (this.store.delete(key)) this._schedulePersist();
        return;
      }
      if (name.length + value.length > MAX_COOKIE_BYTES) return;

      this.store.set(key, {
        name,
        value,
        domain,
        path: cookiePath,
        hostOnly,
        secure,
        httpOnly,
        expires,
        createdAt: now,
        seq: ++this._seq
      });
      this._evictDomainExcess(domain, now);
      if (Number.isFinite(expires)) this._schedulePersist();
    }

    ingestHeaders(headersEntries, urlObj) {
      if (!Array.isArray(headersEntries)) return false;
      let ingested = false;
      for (const entry of headersEntries) {
        if (!entry || entry.length < 2) continue;
        if (String(entry[0]).toLowerCase() === "set-cookie") {
          this.setCookie(String(entry[1]), urlObj);
          ingested = true;
        }
      }
      return ingested;
    }

    getCookieString(urlObj, includeHttpOnly = true) {
      const now = Date.now();
      const matched = [];
      for (const [key, c] of this.store.entries()) {
        if (c.expires <= now) {
          this.store.delete(key);
          continue;
        }
        if (!includeHttpOnly && c.httpOnly) continue;
        if (c.secure && urlObj.protocol !== "https:") continue;
        if (!this._domainMatches(urlObj.hostname, c.domain, c.hostOnly)) continue;
        if (!this._pathMatches(urlObj.pathname || "/", c.path)) continue;
        matched.push(c);
      }
      if (!matched.length) return "";

      const byRfcOrder = (a, b) =>
        (b.path.length - a.path.length) ||
        ((a.createdAt || 0) - (b.createdAt || 0)) ||
        ((a.seq || 0) - (b.seq || 0));

      matched.sort(byRfcOrder);
      const joined = matched.map((c) => `${c.name}=${c.value}`).join("; ");
      if (joined.length <= MAX_COOKIE_HEADER_BYTES) return joined;

      const persistent = [];
      const ephemeral = [];
      for (const c of matched) {
        if (this._isEphemeralCookie(c, now)) ephemeral.push(c);
        else persistent.push(c);
      }

      const selected = [];
      let totalLen = 0;
      const tryAdd = (c) => {
        const pairLen = c.name.length + 1 + c.value.length;
        const added = (selected.length ? 2 : 0) + pairLen;
        if (totalLen + added <= MAX_COOKIE_HEADER_BYTES) {
          selected.push(c);
          totalLen += added;
          return true;
        }
        return false;
      };

      const persistentLen = persistent.reduce((sum, c, idx) => sum + (idx ? 2 : 0) + c.name.length + 1 + c.value.length, 0);
      if (persistentLen <= MAX_COOKIE_HEADER_BYTES) {
        for (const c of persistent) tryAdd(c);
      } else {
        persistent.sort((a, b) =>
          ((b.createdAt || 0) - (a.createdAt || 0)) ||
          ((b.seq || 0) - (a.seq || 0)) ||
          (a.path.length - b.path.length)
        );
        for (const c of persistent) tryAdd(c);
      }

      ephemeral.sort((a, b) =>
        ((b.createdAt || 0) - (a.createdAt || 0)) ||
        ((b.seq || 0) - (a.seq || 0))
      );
      for (const c of ephemeral) tryAdd(c);

      selected.sort(byRfcOrder);
      return selected.map((c) => `${c.name}=${c.value}`).join("; ");
    }
  }

  const cookieJar = new WispCookieJar();

  const originStorageMap = new Map();
  let storageSaveTimer = 0;

  function loadPersistedOriginStorage(obj) {
    if (!obj || typeof obj !== "object") return;
    for (const [orig, entries] of Object.entries(obj)) {
      if (!orig || !entries || typeof entries !== "object") continue;
      if (!originStorageMap.has(orig)) originStorageMap.set(orig, Object.create(null));
      const target = originStorageMap.get(orig);
      for (const [k, v] of Object.entries(entries)) {
        if (typeof v === "string" && !(k in target)) target[k] = v;
      }
    }
  }

  try {
    const rawSt = localStorage.getItem(STORAGE_LS_KEY);
    if (rawSt) loadPersistedOriginStorage(JSON.parse(rawSt));
  } catch {}
  sessionDbGet("storage").then((data) => {
    if (data) loadPersistedOriginStorage(data);
  });

  function exportOriginStorage() {
    const out = {};
    for (const [orig, entries] of originStorageMap.entries()) {
      const keys = Object.keys(entries);
      if (keys.length) out[orig] = Object.assign({}, entries);
    }
    return out;
  }

  function flushOriginStorage() {
    if (storageSaveTimer) {
      clearTimeout(storageSaveTimer);
      storageSaveTimer = 0;
    }
    const out = exportOriginStorage();
    try { localStorage.setItem(STORAGE_LS_KEY, JSON.stringify(out)); } catch {}
    sessionDbPut("storage", out);
  }

  function scheduleOriginStoragePersist() {
    if (storageSaveTimer) return;
    storageSaveTimer = setTimeout(flushOriginStorage, 250);
  }

  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", flushOriginStorage);
  }

  function getOriginStorageSnapshot(urlStr) {
    try {
      const orig = new URL(urlStr).origin;
      const entries = originStorageMap.get(orig);
      return entries ? Object.assign({}, entries) : {};
    } catch {
      return {};
    }
  }

  function applyOriginStorageOp(origin, op, key, val) {
    if (!origin) return;
    if (!originStorageMap.has(origin)) originStorageMap.set(origin, Object.create(null));
    const bucket = originStorageMap.get(origin);
    if (op === "set" && typeof key === "string") {
      bucket[key] = String(val ?? "");
    } else if (op === "remove" && typeof key === "string") {
      delete bucket[key];
    } else if (op === "clear") {
      originStorageMap.set(origin, Object.create(null));
    }
    scheduleOriginStoragePersist();
  }

  function exportFullSession() {
    return {
      v: 1,
      exportedAt: Date.now(),
      cookies: cookieJar.exportCookies(),
      storage: exportOriginStorage()
    };
  }

  function importFullSession(data) {
    if (!data || typeof data !== "object") return { cookies: 0, sites: 0 };
    const cookiesCount = Array.isArray(data.cookies) ? cookieJar.importCookies(data.cookies) : 0;
    let sitesCount = 0;
    if (data.storage && typeof data.storage === "object") {
      for (const [orig, entries] of Object.entries(data.storage)) {
        if (!orig || !entries || typeof entries !== "object") continue;
        const bucket = originStorageMap.get(orig) || Object.create(null);
        for (const [k, v] of Object.entries(entries)) {
          if (typeof v === "string") bucket[k] = v;
        }
        originStorageMap.set(orig, bucket);
        sitesCount++;
      }
      flushOriginStorage();
    }
    return { cookies: cookiesCount, sites: sitesCount };
  }

  function clearFullSession() {
    cookieJar.clearAll();
    originStorageMap.clear();
    try { localStorage.removeItem(STORAGE_LS_KEY); } catch {}
    sessionDbPut("storage", {});
  }

  function getSessionStats() {
    const cs = cookieJar.getStats();
    let storageSites = 0;
    for (const entries of originStorageMap.values()) {
      if (Object.keys(entries).length) storageSites++;
    }
    return { cookies: cs.cookies, domains: Math.max(cs.domains, storageSites) };
  }

  let epoxyModulePromise = null;
  const transportPromises = { fast: null, bulk: null };
  const resolvedTransports = { fast: null, bulk: null };
  const laneSockets = { fast: null, bulk: null };
  let pendingSocketLane = null;
  let initQueuePromise = Promise.resolve();
  let scramjetPromise = null;
  let cachedSjCtx = null;

  function isLaneSocketHealthy(laneKey) {
    const ws = laneSockets[laneKey === "bulk" ? "bulk" : "fast"];
    return Boolean(ws && (ws.readyState === 0 || ws.readyState === 1));
  }

  function invalidateWispTransport(lane, failedClient) {
    const laneKey = lane === "bulk" ? "bulk" : "fast";
    if (!failedClient || resolvedTransports[laneKey] === failedClient) {
      resolvedTransports[laneKey] = null;
      transportPromises[laneKey] = null;
      laneSockets[laneKey] = null;
    }
  }

  if (typeof window !== "undefined" && typeof window.WebSocket === "function") {
    const NativeParentWebSocket = window.WebSocket;
    NativeParentWebSocketRef = NativeParentWebSocket;
    const TrackedWispWebSocket = function (url, protocols) {
      const ws = arguments.length > 1
        ? new NativeParentWebSocket(url, protocols)
        : new NativeParentWebSocket(url);
      try {
        if (isKnownWispUrl(url)) {
          ws.__wispUrl = normalizeWispUrl(String(url || ""));
          ws.__wispOpened = false;
          const wrapSafe = (fn) => {
            if (typeof fn !== "function") return fn;
            return function () {
              try { return fn.apply(this, arguments); } catch (e) {
                if (/closure invoked after being dropped/i.test(String(e?.message || e))) return;
                throw e;
              }
            };
          };
          const origAdd = ws.addEventListener.bind(ws);
          ws.addEventListener = function (type, listener, options) {
            return origAdd(type, wrapSafe(listener), options);
          };
          for (const prop of ["onopen", "onmessage", "onerror", "onclose"]) {
            const desc = Object.getOwnPropertyDescriptor(NativeParentWebSocket.prototype, prop);
            if (desc && desc.set && desc.get) {
              Object.defineProperty(ws, prop, {
                configurable: true,
                get: () => desc.get.call(ws),
                set: (v) => desc.set.call(ws, wrapSafe(v))
              });
            }
          }
          const wsT0 = performance.now();
          ws.addEventListener("open", () => {
            ws.__wispOpened = true;
            try {
              const lkey = ws.__wispUrl.toLowerCase();
              const sample = Math.max(1, Math.round(performance.now() - wsT0));
              const hist = wispLatencyHistory.get(lkey) || [];
              hist.push(sample);
              if (hist.length > 5) hist.shift();
              wispLatencyHistory.set(lkey, hist);
              const avg = Math.round(hist.reduce((a, b) => a + b, 0) / hist.length);
              wispLatencies.set(lkey, avg);
              wispFailedUntil.delete(lkey);
              wispConsecFails.delete(lkey);
              scheduleWispUiNotify();
            } catch { }
          }, { once: true });
          const tagLane = pendingSocketLane ||
            (resolvedTransports.fast && !laneSockets.fast ? "fast" : (resolvedTransports.bulk && !laneSockets.bulk ? "bulk" : null));
          if (tagLane) {
            if (pendingSocketLane === tagLane) pendingSocketLane = null;
            laneSockets[tagLane] = ws;
            let laneDropped = false;
            const dropLane = () => {
              if (laneDropped) return;
              laneDropped = true;
              const neverOpened = !ws.__wispOpened;
              if (laneSockets[tagLane] === ws) {
                laneSockets[tagLane] = null;
                resolvedTransports[tagLane] = null;
                transportPromises[tagLane] = null;
                debugLog(`Wisp socket [${tagLane}] disconnected (${ws.__wispUrl || "unknown"}); auto-reconnect armed.`);
              }
              if (neverOpened && ws.__wispUrl) {
                const fKey = ws.__wispUrl.toLowerCase();
                const fails = (wispConsecFails.get(fKey) || 0) + 1;
                wispConsecFails.set(fKey, fails);
                if (fails >= 2 || !activeWispUrl) {
                  markWispFailed(ws.__wispUrl);
                }
                if (tagLane === "fast" && !wispReconnectTimer) {
                  const delay = wispAllFailStreak > 0 ? Math.min(60000, 5000 * Math.pow(2, Math.min(wispAllFailStreak - 1, 4))) : 0;
                  const runReconnect = () => {
                    wispReconnectTimer = 0;
                    resolveWorkingWispUrl(true).then(() => {
                      if (lastWispProbeSucceeded) prewarmLane("fast");
                    }).catch(() => { });
                  };
                  if (delay > 0) {
                    wispReconnectTimer = setTimeout(runReconnect, delay);
                  } else {
                    runReconnect();
                  }
                }
              }
            };
            ws.addEventListener("close", dropLane, { once: true });
            ws.addEventListener("error", dropLane, { once: true });
          }
        }
      } catch { }
      return ws;
    };
    TrackedWispWebSocket.prototype = NativeParentWebSocket.prototype;
    Object.setPrototypeOf(TrackedWispWebSocket, NativeParentWebSocket);
    window.WebSocket = TrackedWispWebSocket;

    const healDroppedLanes = () => {
      if (wispAllFailStreak > 0 && Date.now() - lastAllWispFailedAt < Math.min(60000, 5000 * Math.pow(2, Math.min(wispAllFailStreak - 1, 4)))) {
        return;
      }
      if (!transportPromises.fast && !isLaneSocketHealthy("fast")) {
        getWispTransport("fast").catch(() => { });
      }
      if (laneSockets.bulk && !isLaneSocketHealthy("bulk")) {
        invalidateWispTransport("bulk");
      }
    };
    setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      healDroppedLanes();
    }, 25000);
    window.addEventListener("online", healDroppedLanes);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) healDroppedLanes();
      });
    }
    window.addEventListener("unhandledrejection", (ev) => {
      const msg = String(ev.reason?.message || ev.reason || "");
      if (/Wisp server closed|Multiplexor.*closed|Invalid websocket response status code|Hyper:\s*hyper::Error|IncompleteMessage|connection closed before message completed/i.test(msg)) {
        ev.preventDefault();
        debugLog("Recovered from Wisp background close: " + msg.slice(0, 80));
        if (!isLaneSocketHealthy("fast")) invalidateWispTransport("fast");
        if (!isLaneSocketHealthy("bulk")) invalidateWispTransport("bulk");
      }
    });
  }

  async function loadEpoxyModule() {
    if (window.EpoxyTransport) return window.EpoxyTransport;
    if (epoxyModulePromise) return epoxyModulePromise;

    epoxyModulePromise = (async () => {
      debugLog("Decompressing EpoxyTransport...");
      const code = await gunzipText(window.__EPOXY_GZ_B64, "EpoxyTransport");
      (0, eval)(code);
      if (!window.EpoxyTransport) throw new Error("Failed to evaluate EpoxyTransport");
      debugLog("EpoxyTransport evaluated.");
      return window.EpoxyTransport;
    })();

    epoxyModulePromise.catch((e) => {
      debugError("loadEpoxyModule: " + (e?.message || e));
      epoxyModulePromise = null;
    });
    return epoxyModulePromise;
  }

  async function getWispTransport(lane = "fast", forceReset = false) {
    if (typeof lane === "boolean") {
      forceReset = lane;
      lane = "fast";
    }
    const laneKey = lane === "bulk" ? "bulk" : "fast";
    if (forceReset && resolvedTransports[laneKey]) {

      resolvedTransports[laneKey] = null;
      transportPromises[laneKey] = null;
      laneSockets[laneKey] = null;
    }
    if (transportPromises[laneKey]) return transportPromises[laneKey];

    const p = initQueuePromise.catch(() => { }).then(async () => {
      const mod = await loadEpoxyModule();
      const EpoxyCtor = mod.default || mod.EpoxyTransport || mod;
      const wispUrl = await resolveWorkingWispUrl(false);
      debugLog(`Initializing EpoxyTransport [${laneKey}] + Wisp (${wispUrl})...`);
      const connectClient = async (targetWisp) => {
        const c = new EpoxyCtor({
          wisp: targetWisp,
          redirect_limit: 0,
          buffer_size: laneKey === "fast" ? 262144 : 524288
        });
        c.__wispUrl = targetWisp;
        const prevLane = pendingSocketLane;
        pendingSocketLane = laneKey;
        try {
          await c.init();
        } finally {
          if (pendingSocketLane === laneKey) pendingSocketLane = prevLane;
        }
        return c;
      };
      let client;
      try {
        client = await connectClient(wispUrl);
      } catch (initErr) {
        markWispFailed(wispUrl);
        const fallbackUrl = await resolveWorkingWispUrl(true);
        if (!fallbackUrl || fallbackUrl.toLowerCase() === wispUrl.toLowerCase()) throw initErr;
        client = await connectClient(fallbackUrl);
      }
      resolvedTransports[laneKey] = client;
      debugLog(`EpoxyTransport [${laneKey}] ready (${wispUrl}).`);
      return client;
    });
    initQueuePromise = p;
    transportPromises[laneKey] = p;

    p.catch((e) => {
      debugError(`getWispTransport[${laneKey}]: ` + (e?.message || e));
      if (transportPromises[laneKey] === p) {
        transportPromises[laneKey] = null;
        resolvedTransports[laneKey] = null;
      }
    });
    return p;
  }

  let scramjetCodePromise = null;
  function getScramjetSource() {
    if (!scramjetCodePromise) {
      scramjetCodePromise = gunzipText(window.__SCRAMJET_GZ_B64, "Scramjet").then((code) => {
        return code.replace(/\/\/#\s*sourceMappingURL=.*$/m, "");
      });
      scramjetCodePromise.catch(() => {
        scramjetCodePromise = null;
      });
    }
    return scramjetCodePromise;
  }

  async function loadScramjetModule() {
    if (window.$scramjet && typeof window.$scramjet.rewriteJs === "function") return window.$scramjet;
    if (scramjetPromise) return scramjetPromise;

    scramjetPromise = (async () => {
      debugLog("Decompressing Scramjet oxc JS rewriter...");
      const code = await getScramjetSource();
      (0, eval)(code);
      if (!window.$scramjet) throw new Error("Failed to initialize Scramjet rewriter");
      const sj = window.$scramjet;
      const flags = Object.assign({}, sj.defaultConfig.flags, {
        rewritejs: true,
        sourcemaps: false,
        cleanerrors: false,
        scramitize: false
      });
      cachedSjCtx = {
        config: Object.assign({}, sj.defaultConfig, { flags }),
        prefix: new URL("https://wisp.local/scramjet/"),
        interface: {
          codecEncode: (u) => encodeURIComponent(u),
          codecDecode: (u) => decodeURIComponent(u),
          getWorkerInjectScripts: () => ""
        }
      };
      debugLog("Scramjet rewriter ready.");
      return sj;
    })();

    scramjetPromise.catch((e) => {
      debugError("loadScramjetModule: " + (e?.message || e));
      scramjetPromise = null;
      cachedSjCtx = null;
    });
    return scramjetPromise;
  }

  function scramjetWorkerMain() {
    const sj = self.$scramjet;
    if (!sj || typeof sj.rewriteJs !== "function") {
      self.postMessage({ type: "init-error", error: "Scramjet rewriter unavailable in worker" });
      return;
    }

    const flags = Object.assign({}, sj.defaultConfig.flags, {
      rewritejs: true,
      sourcemaps: false,
      cleanerrors: false,
      scramitize: false
    });
    const ctx = {
      config: Object.assign({}, sj.defaultConfig, { flags }),
      prefix: new URL("https://wisp.local/scramjet/"),
      interface: {
        codecEncode: (u) => encodeURIComponent(u),
        codecDecode: (u) => decodeURIComponent(u),
        getWorkerInjectScripts: () => ""
      }
    };
    const decoder = new TextDecoder();

    try {
      sj.rewriteJs("void 0;", "https://wisp.local/", ctx, { base: new URL("https://wisp.local/") }, false);
    } catch {}

    self.onmessage = function (ev) {
      const msg = ev && ev.data;
      if (!msg || typeof msg.id !== "number") return;
      try {
        const out = sj.rewriteJs(
          msg.code,
          msg.targetUrl,
          ctx,
          { base: new URL(msg.baseUrl) },
          Boolean(msg.isModule)
        );
        const text = typeof out === "string" ? out : decoder.decode(out);
        self.postMessage({ type: "result", id: msg.id, out: text });
      } catch (err) {
        self.postMessage({
          type: "result",
          id: msg.id,
          out: msg.code,
          error: err && err.message ? err.message : String(err)
        });
      }
    };

    self.postMessage({ type: "ready" });
  }

  const SCRAMJET_POOL_SIZE = (() => {
    const cores = (typeof navigator !== "undefined" && Number(navigator.hardwareConcurrency)) || 4;
    return Math.max(2, Math.min(4, cores - 1));
  })();
  const SCRAMJET_JOB_TIMEOUT_MS = 60000;
  const SCRAMJET_MAX_RESPAWNS = 8;

  const scramjetPool = {
    workers: [],
    queue: [],
    nextJobId: 1,
    blobUrl: null,
    initPromise: null,
    firstReadyResolve: null,
    firstReadyReject: null,
    firstReadySettled: false,
    disabled: false,
    readyCount: 0,
    respawns: 0,
    totalJobs: 0,
    completedJobs: 0
  };

  async function rewriteJsMainThread(code, targetUrl, baseUrl, isModule) {
    try {
      const sj = await loadScramjetModule();
      const ctx = cachedSjCtx;
      const out = sj.rewriteJs(code, targetUrl, ctx, { base: new URL(baseUrl) }, Boolean(isModule));
      return typeof out === "string" ? out : new TextDecoder().decode(out);
    } catch {
      return code;
    }
  }

  function flushScramjetQueueToMainThread() {
    while (scramjetPool.queue.length > 0) {
      const job = scramjetPool.queue.shift();
      rewriteJsMainThread(job.code, job.targetUrl, job.baseUrl, job.isModule).then(
        (out) => {
          scramjetPool.completedJobs++;
          job.resolve(out);
        },
        () => {
          scramjetPool.completedJobs++;
          job.resolve(job.code);
        }
      );
    }
  }

  function pumpScramjetQueue() {
    while (scramjetPool.queue.length > 0) {
      const slot = scramjetPool.workers.find((w) => w.ready && !w.busy && !w.dead);
      if (!slot) break;
      const job = scramjetPool.queue.shift();
      slot.busy = true;
      slot.currentJob = job;
      job.timer = setTimeout(() => {
        handleScramjetWorkerFailure(slot, "timeout");
      }, SCRAMJET_JOB_TIMEOUT_MS);
      try {
        slot.worker.postMessage({
          id: job.id,
          code: job.code,
          targetUrl: job.targetUrl,
          baseUrl: job.baseUrl,
          isModule: job.isModule
        });
      } catch (err) {
        handleScramjetWorkerFailure(slot, err?.message || "postMessage-error");
      }
    }
  }

  function handleScramjetWorkerFailure(slot, reason) {
    if (!slot || slot.dead) return;
    slot.dead = true;
    clearTimeout(slot.initTimer);
    if (slot.ready) {
      slot.ready = false;
      scramjetPool.readyCount = Math.max(0, scramjetPool.readyCount - 1);
    }
    try { slot.worker.terminate(); } catch {}

    const activeJob = slot.currentJob;
    slot.currentJob = null;
    slot.busy = false;
    if (activeJob) {
      clearTimeout(activeJob.timer);
      scramjetPool.completedJobs++;
      activeJob.resolve(activeJob.code);
    }

    const idx = scramjetPool.workers.indexOf(slot);
    if (idx !== -1) scramjetPool.workers.splice(idx, 1);

    if (!scramjetPool.firstReadySettled) {
      if (scramjetPool.workers.length === 0) {
        scramjetPool.disabled = true;
        scramjetPool.firstReadySettled = true;
        scramjetPool.firstReadyReject?.(new Error("Scramjet worker pool failed: " + reason));
      }
      return;
    }

    if (!scramjetPool.disabled && scramjetPool.blobUrl && scramjetPool.respawns < SCRAMJET_MAX_RESPAWNS) {
      scramjetPool.respawns++;
      try {
        spawnScramjetWorker(slot.index);
        return;
      } catch {}
    }

    if (scramjetPool.workers.length === 0) {
      scramjetPool.disabled = true;
      flushScramjetQueueToMainThread();
    }
  }

  function spawnScramjetWorker(index) {
    const worker = new Worker(scramjetPool.blobUrl);
    const slot = {
      index,
      worker,
      ready: false,
      busy: false,
      dead: false,
      currentJob: null,
      initTimer: null
    };
    scramjetPool.workers.push(slot);

    slot.initTimer = setTimeout(() => {
      if (!slot.ready && !slot.dead) {
        handleScramjetWorkerFailure(slot, "init-timeout");
      }
    }, 15000);

    worker.onmessage = (ev) => {
      if (slot.dead) return;
      const msg = ev && ev.data;
      if (!msg) return;
      if (msg.type === "ready") {
        clearTimeout(slot.initTimer);
        slot.ready = true;
        scramjetPool.readyCount++;
        if (!scramjetPool.firstReadySettled) {
          scramjetPool.firstReadySettled = true;
          debugLog(`Scramjet worker pool ready (${SCRAMJET_POOL_SIZE} workers).`);
          scramjetPool.firstReadyResolve?.(true);
        }
        pumpScramjetQueue();
      } else if (msg.type === "init-error") {
        handleScramjetWorkerFailure(slot, msg.error || "init-error");
      } else if (msg.type === "result") {
        const job = slot.currentJob;
        if (job && job.id === msg.id) {
          clearTimeout(job.timer);
          slot.currentJob = null;
          slot.busy = false;
          scramjetPool.completedJobs++;
          job.resolve(typeof msg.out === "string" ? msg.out : job.code);
          pumpScramjetQueue();
        }
      }
    };

    worker.onerror = (ev) => {
      handleScramjetWorkerFailure(slot, ev?.message || "worker-error");
    };
    worker.onmessageerror = () => {
      handleScramjetWorkerFailure(slot, "message-error");
    };
    return slot;
  }

  function ensureScramjetWorkerPool() {
    if (
      scramjetPool.disabled ||
      typeof Worker !== "function" ||
      typeof Blob !== "function" ||
      typeof URL === "undefined" ||
      typeof URL.createObjectURL !== "function"
    ) {
      scramjetPool.disabled = true;
      return Promise.resolve(false);
    }
    if (scramjetPool.firstReadySettled) {
      return Promise.resolve(!scramjetPool.disabled && scramjetPool.workers.length > 0);
    }
    if (scramjetPool.initPromise) return scramjetPool.initPromise;

    scramjetPool.initPromise = (async () => {
      debugLog(`Starting Scramjet rewriter pool (${SCRAMJET_POOL_SIZE} workers)...`);
      const code = await getScramjetSource();
      const workerSource = code + "\n;(" + scramjetWorkerMain.toString() + ")();\n";
      const blob = new Blob([workerSource], { type: "text/javascript" });
      scramjetPool.blobUrl = URL.createObjectURL(blob);

      const readyWait = new Promise((resolve, reject) => {
        scramjetPool.firstReadyResolve = resolve;
        scramjetPool.firstReadyReject = reject;
      });

      let spawned = 0;
      for (let i = 0; i < SCRAMJET_POOL_SIZE; i++) {
        try {
          spawnScramjetWorker(i);
          spawned++;
        } catch (err) {
          if (spawned === 0) throw err;
          break;
        }
      }
      if (spawned === 0) throw new Error("Unable to spawn Scramjet workers");
      await readyWait;
      return true;
    })().catch((err) => {
      debugError("Scramjet worker pool unavailable, falling back to main thread: " + (err?.message || err));
      scramjetPool.disabled = true;
      scramjetPool.firstReadySettled = true;
      for (const s of scramjetPool.workers.slice()) {
        s.dead = true;
        clearTimeout(s.initTimer);
        try { s.worker.terminate(); } catch {}
      }
      scramjetPool.workers.length = 0;
      scramjetPool.readyCount = 0;
      if (scramjetPool.blobUrl) {
        try { URL.revokeObjectURL(scramjetPool.blobUrl); } catch {}
        scramjetPool.blobUrl = null;
      }
      flushScramjetQueueToMainThread();
      return false;
    });

    return scramjetPool.initPromise;
  }

  const prewarmPromises = { fast: null, bulk: null };
  function prewarmLane(laneKey) {
    const key = laneKey === "bulk" ? "bulk" : "fast";
    if (isLaneSocketHealthy(key)) return Promise.resolve();
    if (prewarmPromises[key]) return prewarmPromises[key];
    prewarmPromises[key] = (async () => {
      try {
        await getWispTransport(key);
        debugLog(`Wisp socket [${key}] preconnected.`);
      } catch {
      }
    })().finally(() => {
      prewarmPromises[key] = null;
    });
    return prewarmPromises[key];
  }

  let warmupPromise = null;
  function warmup() {
    if (!warmupPromise) {
      warmupPromise = Promise.allSettled([
        loadEpoxyModule(),
        ensureScramjetWorkerPool().then((ok) => (ok ? true : loadScramjetModule())),
        ensureIdbReady(),
        prewarmLane("fast")
      ]);
    }
    return warmupPromise;
  }
  // not at start-up: the relay and the page rewriter are only loaded once the Browser or something else needs them

  const inlineJsRewriteCache = new Map();
  const MAX_INLINE_REWRITE_CACHE = 120;
  function fastStrHash(s) {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    const n = s.length;
    const step = n > 2048 ? (n >> 8) : 1;
    for (let i = 0; i < n; i += step) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619);
      h2 = Math.imul(h2 ^ (c + i), 2246822519);
    }
    return (h1 >>> 0).toString(36) + "_" + (h2 >>> 0).toString(36);
  }

  async function rewriteJsWithScramjet(code, scriptUrl, baseUrl, isModule = false) {
    if (!code || typeof code !== "string") return "";
    if (!isModule && !/\b(?:location|top|parent|eval|postMessage|domain)\b/.test(code)) {
      return code;
    }
    const targetUrl = scriptUrl || baseUrl;
    let cacheKey = "";
    if (code.length <= 262144) {
      let orig = "";
      try { orig = new URL(baseUrl || targetUrl).origin; } catch { }
      cacheKey = `${isModule ? "m" : "s"}:${code.length}:${orig}:${fastStrHash(code)}`;
      const hit = inlineJsRewriteCache.get(cacheKey);
      if (typeof hit === "string") {
        inlineJsRewriteCache.delete(cacheKey);
        inlineJsRewriteCache.set(cacheKey, hit);
        return hit;
      }
    }
    const storeCache = (out) => {
      if (cacheKey && typeof out === "string") {
        if (inlineJsRewriteCache.size >= MAX_INLINE_REWRITE_CACHE) {
          inlineJsRewriteCache.delete(inlineJsRewriteCache.keys().next().value);
        }
        inlineJsRewriteCache.set(cacheKey, out);
      }
      return out;
    };
    const poolReady = await ensureScramjetWorkerPool();
    if (!poolReady || scramjetPool.disabled || scramjetPool.workers.length === 0) {
      return storeCache(await rewriteJsMainThread(code, targetUrl, baseUrl, isModule));
    }
    return new Promise((resolve) => {
      scramjetPool.totalJobs++;
      scramjetPool.queue.push({
        id: scramjetPool.nextJobId++,
        code,
        targetUrl,
        baseUrl,
        isModule: Boolean(isModule),
        timer: null,
        resolve: (out) => resolve(storeCache(out))
      });
      pumpScramjetQueue();
    });
  }

  const FORBIDDEN_REQ_HEADERS = new Set([
    "host", "content-length", "connection", "upgrade", "keep-alive",
    "transfer-encoding", "te", "trailer", "proxy-connection",
    "http2-settings", "priority"
  ]);

  function getCleanUserAgent() {
    const idCfg = typeof window !== "undefined" ? window.__HALCYON_IDENTITY : null;
    if (idCfg && idCfg.profile && idCfg.profile.ua) return idCfg.profile.ua;
    const raw = (typeof navigator !== "undefined" && navigator.userAgent) || "";
    if (idCfg && idCfg.mode === "mirror" && raw) return raw;
    const fallback = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    if (!raw || /Firefox\/|Edg(?:A|iOS)?\/|OPR\/|Brave\//i.test(raw) || (!/Chrome\/\d+/i.test(raw) && /Safari\//i.test(raw))) {
      return fallback;
    }
    return raw.replace(/(?:Headless)?Chrome\/(\d+)(?:\.\d+)*/g, (full, majStr) => {
      const maj = parseInt(majStr, 10) || 0;
      if (maj < 120) return "Chrome/131.0.0.0";
      return full.startsWith("Headless") ? full.slice(8) : full;
    });
  }

  function normalizeRequestHeaders(rawHeaders, targetUrlObj, defaultReferer, method = "GET", sendOrigin = false) {
    const map = new Map();
    const put = (k, v) => {
      const low = String(k).trim().toLowerCase();
      if (!low || low.startsWith(":") || low.startsWith("sec-fetch-") || FORBIDDEN_REQ_HEADERS.has(low)) return;
      map.set(low, [low, String(v)]);
    };

    if (rawHeaders instanceof Headers) {
      rawHeaders.forEach((v, k) => put(k, v));
    } else if (Array.isArray(rawHeaders)) {
      for (const pair of rawHeaders) {
        if (pair && pair.length >= 2) put(pair[0], pair[1]);
      }
    } else if (rawHeaders && typeof rawHeaders === "object") {
      for (const [k, v] of Object.entries(rawHeaders)) {
        if (v !== undefined) put(k, v);
      }
    }

    if (!map.has("user-agent")) {
      put("user-agent", getCleanUserAgent());
    }
    if (!map.has("accept-encoding")) {
      put("accept-encoding", "gzip, deflate, br");
    }
    if (!map.has("accept-language")) {
      put("accept-language", navigator.language || "en-US,en;q=0.9");
    }
    if (!map.has("accept")) {
      put("accept", "*/*");
    }
    let refOrigin = "";
    if (typeof defaultReferer === "string" && /^https?:\/\//i.test(defaultReferer)) {
      if (!map.has("referer")) put("referer", defaultReferer);
      try { refOrigin = new URL(defaultReferer).origin; } catch { }
    }
    const upperM = String(method || "GET").toUpperCase();
    const isSameOrigin = Boolean(refOrigin && refOrigin !== "null" && refOrigin === targetUrlObj.origin);
    if (!map.has("origin") && refOrigin && refOrigin !== "null" &&
        ((upperM !== "GET" && upperM !== "HEAD") || sendOrigin === "always" || (sendOrigin && !isSameOrigin))) {
      put("origin", refOrigin);
    }
    const idCfg = typeof window !== "undefined" ? window.__HALCYON_IDENTITY : null;
    const idProf = idCfg && idCfg.profile ? idCfg.profile : null;
    const expF = typeof window !== "undefined" ? (window.__HALCYON_EXP_FLAGS || {}) : {};
    if (expF.stripReferer && !isSameOrigin) {
      map.delete("referer");
      if (upperM === "GET" || upperM === "HEAD") map.delete("origin");
    }
    const uaVal = (map.get("user-agent") && map.get("user-agent")[1]) || getCleanUserAgent();
    const cm = /Chrome\/(\d+)/.exec(uaVal);
    const chMaj = cm ? cm[1] : "131";
    if (!map.has("sec-ch-ua")) {
      if (idProf) {
        if (idProf.secChUa) {
          map.set("sec-ch-ua", ["sec-ch-ua", idProf.secChUa]);
          map.set("sec-ch-ua-mobile", ["sec-ch-ua-mobile", idProf.mobile ? "?1" : "?0"]);
          map.set("sec-ch-ua-platform", ["sec-ch-ua-platform", `"${idProf.chPlatform || "Windows"}"`]);
        }
      } else if (cm) {
        const platGuess = /CrOS/i.test(uaVal) ? "Chrome OS" : (/Mac OS X/i.test(uaVal) ? "macOS" : (/Android/i.test(uaVal) ? "Android" : (/Linux/i.test(uaVal) ? "Linux" : "Windows")));
        map.set("sec-ch-ua", ["sec-ch-ua", `"Google Chrome";v="${chMaj}", "Chromium";v="${chMaj}", "Not_A Brand";v="24"`]);
        map.set("sec-ch-ua-mobile", ["sec-ch-ua-mobile", /Mobile|Android/i.test(uaVal) ? "?1" : "?0"]);
        map.set("sec-ch-ua-platform", ["sec-ch-ua-platform", `"${platGuess}"`]);
      }
    }
    let sfSite = !refOrigin || refOrigin === "null" ? "cross-site" : (isSameOrigin ? "same-origin" : "cross-site");
    if (refOrigin && refOrigin !== "null" && !isSameOrigin) {
      try {
        const rh = new URL(defaultReferer).hostname.split(".").slice(-2).join(".");
        const th = targetUrlObj.hostname.split(".").slice(-2).join(".");
        if (rh && rh === th) sfSite = "same-site";
      } catch { }
    }
    const acceptHdr = (map.get("accept") && map.get("accept")[1]) || "";
    const isDocNav = !sendOrigin && /\btext\/html\b/i.test(acceptHdr);
    if (isDocNav) {
      map.set("sec-fetch-site", ["sec-fetch-site", refOrigin && refOrigin !== "null" ? sfSite : "none"]);
      map.set("sec-fetch-mode", ["sec-fetch-mode", "navigate"]);
      map.set("sec-fetch-dest", ["sec-fetch-dest", "document"]);
    } else if (sendOrigin) {
      map.set("sec-fetch-site", ["sec-fetch-site", sfSite]);
      map.set("sec-fetch-mode", ["sec-fetch-mode", "cors"]);
      map.set("sec-fetch-dest", ["sec-fetch-dest", "empty"]);
    } else {
      const p = targetUrlObj.pathname;
      const dest = /\.(?:m?js)(?:[?#]|$)/i.test(p) ? "script" : (/\.css(?:[?#]|$)/i.test(p) ? "style" : "empty");
      map.set("sec-fetch-site", ["sec-fetch-site", sfSite]);
      map.set("sec-fetch-mode", ["sec-fetch-mode", "no-cors"]);
      map.set("sec-fetch-dest", ["sec-fetch-dest", dest]);
    }
    if (!map.has("cookie")) {
      const ck = cookieJar.getCookieString(targetUrlObj);
      if (ck) put("cookie", ck);
    }
    return Array.from(map.values());
  }

  function getHeaderValue(entries, targetName) {
    const low = targetName.toLowerCase();
    for (const entry of entries || []) {
      if (entry && String(entry[0]).toLowerCase() === low) return String(entry[1]);
    }
    return "";
  }

  async function readTransportBodyBytes(body, throwOnError = false) {
    if (!body) return new Uint8Array(0);
    if (body instanceof Uint8Array) return body;
    if (body instanceof ArrayBuffer) return new Uint8Array(body);
    if (typeof body === "string") return new TextEncoder().encode(body);
    try {
      const ab = await new Response(body).arrayBuffer();
      return new Uint8Array(ab);
    } catch (err) {
      if (throwOnError) {
        throw new Error("Body read failed: " + (err && err.message ? err.message : String(err)));
      }
      return new Uint8Array(0);
    }
  }

  async function wispRequest(initialUrl, opts = {}) {
    let curUrl = String(initialUrl);
    let method = String(opts.method || "GET").toUpperCase();
    let body = opts.body !== undefined ? opts.body : null;
    if (method === "GET" || method === "HEAD") body = null;
    const followRedirects = opts.redirect !== "manual";
    const timeoutMs = Number(opts.timeoutMs) || 20000;
    const lane = opts.lane === "bulk" ? "bulk" : "fast";
    let redirected = false;
    let hadSetCookie = false;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const urlObj = new URL(curUrl);
      if (urlObj.protocol !== "http:" && urlObj.protocol !== "https:") {
        throw new TypeError("Unsupported protocol: " + urlObj.protocol);
      }

      const headerTuples = normalizeRequestHeaders(opts.headers, urlObj, opts.referrer, method, opts.sendOrigin || false);
      let res = null;
      let resHeaders = [];
      let status = 0;
      let isRedirect = false;
      let bodyBytes = new Uint8Array(0);

      const maxAttempts = Math.max(1, Number(opts.maxAttempts) || 2);
      const overallDeadline = Date.now() + timeoutMs;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const remainingMs = overallDeadline - Date.now();
        if (remainingMs <= 0) throw new Error("Request timeout after " + timeoutMs + "ms");
        const ac = new AbortController();
        const onOuterAbort = () => ac.abort(opts.signal.reason || new DOMException("Aborted", "AbortError"));
        if (opts.signal) {
          if (opts.signal.aborted) ac.abort(opts.signal.reason || new DOMException("Aborted", "AbortError"));
          else opts.signal.addEventListener("abort", onOuterAbort, { once: true });
        }
        const timer = setTimeout(() => ac.abort(new Error("Request timeout after " + timeoutMs + "ms")), remainingMs);
        let usedTransport = null;
        const needTag = !laneSockets[lane];
        const prevLane = pendingSocketLane;
        if (needTag) pendingSocketLane = lane;
        const raceAbort = () => new Promise((_, rej) => {
          if (ac.signal.aborted) rej(ac.signal.reason || new Error("Request timed out: " + curUrl));
          else ac.signal.addEventListener("abort", () => rej(ac.signal.reason || new Error("Request timed out: " + curUrl)), { once: true });
        });
        try {
          usedTransport = await Promise.race([getWispTransport(lane), raceAbort()]);
          if (laneSockets[lane] && !isLaneSocketHealthy(lane)) {
            invalidateWispTransport(lane, usedTransport);
            usedTransport = await Promise.race([getWispTransport(lane), raceAbort()]);
          }
          const reqT0 = performance.now();
          const reqPromise = usedTransport.request(urlObj, method, body, headerTuples, ac.signal);
          reqPromise.catch(() => { });
          res = await Promise.race([reqPromise, raceAbort()]);
          const reqElapsed = performance.now() - reqT0;
          if (reqElapsed >= 3500) {
            wispConsecSlow++;
            if (wispConsecSlow >= 2) triggerMidSessionWispHeal();
          } else {
            wispConsecSlow = 0;
          }

          resHeaders = (Array.isArray(res.headers) ? res.headers : Object.entries(res.headers || {}))
            .filter((entry) => {
              if (!entry || entry.length < 2) return false;
              const k = String(entry[0]).toLowerCase();
              return k !== "content-encoding" && k !== "content-length";
            });
          status = Number(res.status) || 0;
          const loc = getHeaderValue(resHeaders, "location");
          isRedirect = Boolean(followRedirects && loc && status >= 300 && status < 400 && hop < MAX_REDIRECTS);
          if (!isRedirect) {
            const noBody = method === "HEAD" || status === 204 || status === 205 || status === 304;
            if (noBody) {
              bodyBytes = new Uint8Array(0);
            } else {
              const bodyPromise = readTransportBodyBytes(res.body, true);
              bodyPromise.catch(() => { });
              bodyBytes = await Promise.race([bodyPromise, raceAbort()]);
            }
          }
          break;
        } catch (err) {
          if (res && res.body && typeof res.body.cancel === "function") {
            res.body.cancel().catch(() => { });
          }
          if (opts.signal && opts.signal.aborted) throw err;
          const msgStr = String(err?.message || err || "");
          const socketOk = isLaneSocketHealthy(lane);
          const isTlsOrConnDrop = /tls handshake|UnexpectedEof/i.test(msgStr);
          const isRemoteUpstreamErr = socketOk && !isTlsOrConnDrop &&
            /error code (?:6|7|28|35|51|52|56|60)\b|Error\(Connect,|dns error|failed to lookup|ConnectionRefused/i.test(msgStr);
          if (attempt >= maxAttempts - 1 || isRemoteUpstreamErr) throw err;
          const failedWispUrl = usedTransport?.__wispUrl || usedTransport?.wisp || getWispUrl();
          invalidateWispTransport(lane, usedTransport);
          const isHardWispErr = /Invalid websocket/i.test(msgStr);
          if (isHardWispErr && failedWispUrl) {
            const fKey = failedWispUrl.toLowerCase();
            const fails = (wispConsecFails.get(fKey) || 0) + 1;
            wispConsecFails.set(fKey, fails);
            if (fails >= 2) {
              markWispFailed(failedWispUrl);
              triggerMidSessionWispHeal();
            }
          }
          debugLog(`Retrying ${method} ${curUrl} (${msgStr})`);
          await new Promise((r) => setTimeout(r, 150));
        } finally {
          if (needTag && pendingSocketLane === lane) pendingSocketLane = prevLane;
          clearTimeout(timer);
          if (opts.signal) opts.signal.removeEventListener("abort", onOuterAbort);
        }
      }

      if (cookieJar.ingestHeaders(resHeaders, urlObj)) hadSetCookie = true;

      if (isRedirect) {
        const loc = getHeaderValue(resHeaders, "location");
        await readTransportBodyBytes(res.body).catch(() => { });
        const nextUrl = new URL(loc, urlObj).href;
        if (status === 301 || status === 302 || status === 303) {
          if (method !== "GET" && method !== "HEAD") {
            method = "GET";
            body = null;
          }
        }
        curUrl = nextUrl;
        redirected = true;
        continue;
      }

      return {
        status,
        statusText: res.statusText || "",
        headers: resHeaders,
        bodyBytes,
        finalUrl: curUrl,
        redirected,
        hadSetCookie
      };
    }

    throw new Error("Too many redirects");
  }

  function wispGuestMain() {
    const win = window;
    const doc = document;
    const init = win.__WISP_INIT__;
    if (!init) return;

    const native = {
      eval: win.eval,
      location: win.location,
      top: win.top,
      parent: win.parent,
      fetch: win.fetch.bind(win),
      Request: win.Request,
      Response: win.Response,
      Headers: win.Headers,
      reqUrlGet: Object.getOwnPropertyDescriptor(win.Request.prototype, "url")?.get,
      reqMethodGet: Object.getOwnPropertyDescriptor(win.Request.prototype, "method")?.get,
      reqHeadersGet: Object.getOwnPropertyDescriptor(win.Request.prototype, "headers")?.get,
      reqRedirectGet: Object.getOwnPropertyDescriptor(win.Request.prototype, "redirect")?.get,
      reqSignalGet: Object.getOwnPropertyDescriptor(win.Request.prototype, "signal")?.get,
      reqClone: win.Request.prototype.clone,
      XMLHttpRequest: win.XMLHttpRequest,
      WebSocket: win.WebSocket,
      setTimeout: win.setTimeout.bind(win),
      clearTimeout: win.clearTimeout.bind(win),
      setInterval: win.setInterval.bind(win),
      clearInterval: win.clearInterval.bind(win),
      requestAnimationFrame: win.requestAnimationFrame.bind(win),
      cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
      getComputedStyle: win.getComputedStyle.bind(win),
      addEventListener: EventTarget.prototype.addEventListener,
      removeEventListener: EventTarget.prototype.removeEventListener,
      dispatchEvent: EventTarget.prototype.dispatchEvent,
      docAddEventListener: Document.prototype.addEventListener,
      setAttribute: Element.prototype.setAttribute,
      getAttribute: Element.prototype.getAttribute,
      removeAttribute: Element.prototype.removeAttribute,
      cookieDesc: Object.getOwnPropertyDescriptor(Document.prototype, "cookie"),
      urlDesc: Object.getOwnPropertyDescriptor(Document.prototype, "URL"),
      docUriDesc: Object.getOwnPropertyDescriptor(Document.prototype, "documentURI"),
      baseUriDesc: Object.getOwnPropertyDescriptor(Node.prototype, "baseURI"),
      domainDesc: Object.getOwnPropertyDescriptor(Document.prototype, "domain"),
      referrerDesc: Object.getOwnPropertyDescriptor(Document.prototype, "referrer"),
      readyStateDesc: Object.getOwnPropertyDescriptor(Document.prototype, "readyState"),
      currentScriptDesc: Object.getOwnPropertyDescriptor(Document.prototype, "currentScript"),
      titleDesc: Object.getOwnPropertyDescriptor(Document.prototype, "title"),
      imgSrc: Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src"),
      linkHref: Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, "href"),
      scriptSrc: Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, "src"),
      sourceSrc: Object.getOwnPropertyDescriptor(HTMLSourceElement.prototype, "src"),
      mediaSrc: Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "src"),
      videoPoster: Object.getOwnPropertyDescriptor(HTMLVideoElement.prototype, "poster"),
      iframeSrc: Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, "src")
    };

    let curUrl = init.url;
    let curBase = init.baseUrl || init.url;
    let curCookies = init.cookies || "";
    let readyStateStr = "loading";
    let activeScriptEl = null;
    let reqSeq = 0;

    let port = null;
    const outboundQueue = [];
    const pendingRequests = new Map();
    const pendingSockets = new Map();
    const blobUrlCache = new Map();
    const hydratedEls = new WeakSet();
    const executedScriptUrls = new Set();
    const isWebmssdkUrl = (u) => /\/webmssdk(?:_ex)?\.js(?:[?#]|$)/i.test(String(u || ""));

    function sendToParent(msg, transfer) {
      if (port) {
        port.postMessage(msg, transfer || []);
      } else {
        outboundQueue.push([msg, transfer || []]);
      }
    }

    function resolveVirtualUrl(raw, base = curBase) {
      try {
        return new URL(String(raw), base).href;
      } catch {
        return String(raw || "");
      }
    }

    function isSkippableScheme(val) {
      return /^(?:blob:|data:|about:|javascript:|mailto:|tel:|#|$)/i.test(String(val || "").trim());
    }

    win.__HALCYON_CRX_FILES = win.__HALCYON_CRX_FILES || {};
    win.__HALCYON_CRX_BLOBS = win.__HALCYON_CRX_BLOBS || {};
    win.__HALCYON_RESOLVE_CRX_URL = function(extId, rawPath) {
      const clean = String(rawPath || "")
        .replace(/^chrome-extension:\/\/[^/]+\//i, "")
        .split(/[?#]/)[0]
        .trim()
        .replace(/^(?:\.\/|\/)+/, "");
      const parts = [];
      for (const part of clean.split("/")) {
        if (!part || part === ".") continue;
        if (part === "..") parts.pop();
        else parts.push(part);
      }
      const k = parts.join("/");
      if (!k) return "chrome-extension://" + extId + "/";
      const ck = extId + "\0" + k;
      if (win.__HALCYON_CRX_BLOBS[ck]) return win.__HALCYON_CRX_BLOBS[ck];
      const files = win.__HALCYON_CRX_FILES[extId];
      const entry = files && (files[k] || files["/" + k]);
      if (entry && entry.d !== undefined) {
        try {
          let blob;
          const mime = entry.m || "application/octet-stream";
          if (entry.t === 1) {
            blob = new Blob([entry.d], { type: mime });
          } else if (typeof entry.d === "string" && entry.d.indexOf("data:") === 0) {
            const comma = entry.d.indexOf(",");
            const b64 = comma >= 0 ? entry.d.slice(comma + 1) : "";
            const bin = atob(b64);
            const u8 = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
            blob = new Blob([u8], { type: mime });
          }
          if (blob) {
            const bUrl = URL.createObjectURL(blob);
            win.__HALCYON_CRX_BLOBS[ck] = bUrl;
            return bUrl;
          }
        } catch {}
      }
      try {
        const br = (win.parent && win.parent.__HALCYON_CRX_BRIDGE) || (win.top && win.top.__HALCYON_CRX_BRIDGE);
        if (br && typeof br.getResourceUrl === "function") return br.getResourceUrl(extId, k) || ("chrome-extension://" + extId + "/" + k);
      } catch {}
      return "chrome-extension://" + extId + "/" + k;
    };

    function resolveChromeExtUrl(raw) {
      const s = String(raw || "").trim();
      const mm = s.match(/^chrome-extension:\/\/([^/]+)\/(.+)$/i);
      if (!mm) return s;
      return win.__HALCYON_RESOLVE_CRX_URL(mm[1], mm[2]) || s;
    }

    function onPortMessage(ev) {
      const msg = ev.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "response" && pendingRequests.has(msg.id)) {
        const entry = pendingRequests.get(msg.id);
        pendingRequests.delete(msg.id);
        if (typeof msg.cookies === "string") curCookies = msg.cookies;
        entry.resolve(msg);
      } else if (msg.type === "request-error" && pendingRequests.has(msg.id)) {
        const entry = pendingRequests.get(msg.id);
        pendingRequests.delete(msg.id);
        entry.reject(new TypeError(msg.error || "Network request failed"));
      } else if (msg.type === "cookies" && typeof msg.value === "string") {
        curCookies = msg.value;
      } else if (pendingSockets.has(msg.id)) {
        const sock = pendingSockets.get(msg.id);
        if (msg.type === "ws-open") {
          sock.readyState = 1;
          sock._fire(new Event("open"));
        } else if (msg.type === "ws-message") {
          let payload = msg.data;
          if (typeof payload !== "string") {
            payload = sock.binaryType === "arraybuffer"
              ? new Uint8Array(payload).buffer
              : new Blob([payload]);
          }
          sock._fire(new MessageEvent("message", { data: payload, origin: new URL(sock.url).origin }));
        } else if (msg.type === "ws-close") {
          sock.readyState = 3;
          pendingSockets.delete(msg.id);
          sock._fire(new CloseEvent("close", { code: msg.code || 1000, reason: msg.reason || "", wasClean: true }));
        } else if (msg.type === "ws-error") {
          sock._fire(new Event("error"));
          sock.readyState = 3;
          pendingSockets.delete(msg.id);
          sock._fire(new CloseEvent("close", { code: 1006, reason: "", wasClean: false }));
        }
      }
    }

    try {
      const __mkUuid = function randomUUID() {
        const b = new Uint8Array(16);
        if (win.crypto && typeof win.crypto.getRandomValues === "function") win.crypto.getRandomValues(b);
        else for (let i = 0; i < 16; i++) b[i] = (Math.random() * 256) | 0;
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
        return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
      };
      if (win.Crypto && win.Crypto.prototype && typeof win.Crypto.prototype.randomUUID !== "function") {
        Object.defineProperty(win.Crypto.prototype, "randomUUID", { value: __mkUuid, configurable: true, writable: true });
      }
      if (win.crypto && typeof win.crypto.randomUUID !== "function") {
        Object.defineProperty(win.crypto, "randomUUID", { value: __mkUuid, configurable: true, writable: true });
      }
      if (win.navigator && !win.navigator.clipboard) {
        Object.defineProperty(win.navigator, "clipboard", {
          value: {
            writeText: (t) => {
              try {
                const ta = doc.createElement("textarea");
                ta.value = String(t ?? "");
                ta.style.cssText = "position:fixed;opacity:0;pointer-events:none;";
                (doc.body || doc.documentElement).appendChild(ta);
                ta.select();
                doc.execCommand("copy");
                ta.remove();
              } catch {}
              return Promise.resolve();
            },
            readText: () => Promise.resolve("")
          },
          configurable: true
        });
      }
    } catch {}
    win.__HALCYON_CRX_LOG = (msg) => {
      try { sendToParent({ type: "debug-log", message: String(msg || "") }); } catch { }
    };
    const extRan = doc.__halcyonExtRan || (doc.__halcyonExtRan = new Set());
    const runExtCode = (key, code) => {
      if (!code || extRan.has(key)) return;
      extRan.add(key);
      try { (0, native.eval)(code); } catch (e) {
        try { sendToParent({ type: "debug-log", message: "Ext " + key + " error: " + (e && e.message ? e.message : String(e)) }); } catch { }
      }
    };
    const applyGuestExtensions = (list, phase = "all") => {
      try {
        const arr = Array.isArray(list) ? list : [];
        const activeIds = new Set(arr.map((e) => e && e.id).filter(Boolean));
        const head = doc.head || doc.documentElement;
        if (!head) return;
        doc.querySelectorAll("style[data-halcyon-ext]").forEach((el) => {
          const id = el.getAttribute("data-halcyon-ext");
          if (!activeIds.has(id)) el.remove();
        });
        if (win.__halcyonExtCleanup && typeof win.__halcyonExtCleanup === "object") {
          for (const k of Object.keys(win.__halcyonExtCleanup)) {
            if (!activeIds.has(k)) {
              try { win.__halcyonExtCleanup[k](); } catch { }
              delete win.__halcyonExtCleanup[k];
              extRan.delete(k);
              extRan.delete(k + ":start");
              extRan.delete(k + ":end");
            }
          }
        }
        for (const ext of arr) {
          if (!ext || !ext.id) continue;
          if (ext.crxId && ext.files && typeof ext.files === "object") {
            win.__HALCYON_CRX_FILES[ext.crxId] = ext.files;
          }
          const sel = "style[data-halcyon-ext=\"" + String(ext.id).replace(/"/g, "") + "\"]";
          if (ext.css && !doc.querySelector(sel)) {
            const st = doc.createElement("style");
            st.setAttribute("data-halcyon-ext", ext.id);
            st.textContent = ext.css;
            head.appendChild(st);
          }
          if (ext.jsStart) runExtCode(ext.id + ":start", ext.jsStart);
          if (ext.js) runExtCode(ext.id, ext.js);
          if (phase !== "start" && ext.jsEnd) runExtCode(ext.id + ":end", ext.jsEnd);
        }
      } catch { }
    };
    if (Array.isArray(init.extensions) && init.extensions.length) {
      const earlyInternal = init.extensions.filter((e) => e && (e.id === "__hal_membrane__" || e.id === "__hal_exp_flags__"));
      if (earlyInternal.length) applyGuestExtensions(earlyInternal, "start");
    }

    native.addEventListener.call(win, "message", (ev) => {
      if ((ev.source === native.parent || ev.source === native.top) && ev.data && ev.data.type === "wisp-port" && ev.data.token === init.token && !port) {
        port = ev.ports[0];
        port.onmessage = onPortMessage;
        while (outboundQueue.length) {
          const item = outboundQueue.shift();
          port.postMessage(item[0], item[1]);
        }
      } else if ((ev.source === native.parent || ev.source === native.top) && ev.data && ev.data.type === "halcyon-ext-sync") {
        applyGuestExtensions(ev.data.extensions);
      }
    });

    // sites are sealed off from the page around them, so they say their title and icon themselves
    let lastInfo = ""; setInterval(() => { if (!port) return; let icon = ""; try { for (const l of document.querySelectorAll('link[rel*="icon" i][href]')) { const h = l.getAttribute("href") || ""; if (/^(data:|blob:)/i.test(h)) { icon = h; break; } if (!icon && /^https?:/i.test(l.href || h)) icon = l.href || h; } } catch { } const info = { type: "page-info", title: String(document.title || "").slice(0, 300), icon: icon.slice(0, 200000) }, k = info.title + "|" + info.icon.length + info.icon.slice(0, 80); if (k !== lastInfo) { lastInfo = k; port.postMessage(info); } }, 700);
    try { native.parent.postMessage({ type: "wisp-ready", token: init.token }, "*"); } catch {} try { if (native.top && native.top !== native.parent) native.top.postMessage({ type: "wisp-ready", token: init.token }, "*"); } catch {}

    function wispRpcFetch(targetUrl, fetchInit = {}) {
      const absUrl = resolveVirtualUrl(targetUrl);
      const id = ++reqSeq;
      return new Promise((resolve, reject) => {
        if (fetchInit.signal && fetchInit.signal.aborted) {
          reject(new DOMException("Aborted", "AbortError"));
          return;
        }
        const onAbort = () => {
          pendingRequests.delete(id);
          sendToParent({ type: "cancel", id });
          reject(new DOMException("Aborted", "AbortError"));
        };
        if (fetchInit.signal) {
          native.addEventListener.call(fetchInit.signal, "abort", onAbort, { once: true });
        }
        pendingRequests.set(id, {
          resolve: (res) => {
            if (fetchInit.signal) fetchInit.signal.removeEventListener("abort", onAbort);
            resolve(res);
          },
          reject: (err) => {
            if (fetchInit.signal) fetchInit.signal.removeEventListener("abort", onAbort);
            reject(err);
          }
        });
        sendToParent({
          type: "request",
          id,
          url: absUrl,
          method: fetchInit.method || "GET",
          headers: fetchInit.headers || [],
          body: fetchInit.body ?? null,
          redirect: fetchInit.redirect || "follow",
          referrer: curUrl,
          sendOrigin: Boolean(fetchInit.sendOrigin),
          rewriteJs: Boolean(fetchInit.rewriteJs),
          isModule: Boolean(fetchInit.isModule),
          priority: fetchInit.priority || (fetchInit.rewriteJs ? "high" : "normal")
        });
      });
    }

    function buildResponseObject(msg) {
      const status = Number(msg.status) || 200;
      const noBody = status === 204 || status === 205 || status === 304;
      const body = noBody
        ? null
        : (typeof msg.code === "string"
          ? msg.code
          : (msg.body instanceof ArrayBuffer ? msg.body : new Uint8Array(msg.body || 0).buffer));
      const res = new native.Response(body, {
        status,
        statusText: msg.statusText || "",
        headers: msg.headers || []
      });
      const wrapClone = (origRes) => {
        Object.defineProperties(origRes, {
          url: { value: msg.url || curUrl },
          type: { value: "basic" },
          redirected: { value: Boolean(msg.redirected) },
          clone: {
            value: function () {
              return wrapClone(native.Response.prototype.clone.call(this));
            }
          }
        });
        return origRes;
      };
      return wrapClone(res);
    }

    async function proxiedFetch(input, fetchInit = {}) {
      const isReq = input instanceof native.Request;
      const rawUrl = isReq
        ? (native.reqUrlGet ? native.reqUrlGet.call(input) : input.url)
        : resolveVirtualUrl(input);
      if (/^chrome-extension:\/\//i.test(rawUrl)) {
        const mapped = resolveChromeExtUrl(rawUrl);
        if (mapped !== rawUrl) return native.fetch(mapped, fetchInit && Object.keys(fetchInit).length ? fetchInit : undefined);
      }
      if (/^(?:blob:|data:)/i.test(rawUrl)) {
        return native.fetch(isReq ? input : rawUrl, fetchInit && Object.keys(fetchInit).length ? fetchInit : undefined);
      }
      if (!/^https?:/i.test(rawUrl)) {
        throw new TypeError("Unsupported fetch scheme: " + rawUrl);
      }

      const reqMethod = isReq ? (native.reqMethodGet ? native.reqMethodGet.call(input) : input.method) : "GET";
      const reqHeaders = isReq ? (native.reqHeadersGet ? native.reqHeadersGet.call(input) : input.headers) : undefined;
      const reqRedirect = isReq ? (native.reqRedirectGet ? native.reqRedirectGet.call(input) : input.redirect) : "follow";
      const reqSignal = isReq ? (native.reqSignalGet ? native.reqSignalGet.call(input) : input.signal) : undefined;

      const method = (fetchInit.method || reqMethod || "GET").toUpperCase();
      const hdrs = [];
      const hObj = new native.Headers(fetchInit.headers || reqHeaders);
      hObj.forEach((v, k) => hdrs.push([k, v]));

      let body = null;
      if (method !== "GET" && method !== "HEAD") {
        if (fetchInit.body !== undefined && fetchInit.body !== null) {
          if (typeof fetchInit.body === "string") body = fetchInit.body;
          else if (fetchInit.body instanceof URLSearchParams) {
            body = fetchInit.body.toString();
            if (!hdrs.some((pair) => String(pair[0]).toLowerCase() === "content-type")) {
              hdrs.push(["content-type", "application/x-www-form-urlencoded;charset=UTF-8"]);
            }
          }
          else if (fetchInit.body instanceof ArrayBuffer) {
            body = new Uint8Array(fetchInit.body).slice();
          } else if (ArrayBuffer.isView(fetchInit.body)) {
            body = new Uint8Array(fetchInit.body.buffer, fetchInit.body.byteOffset, fetchInit.body.byteLength).slice();
          } else {
            try {
              const tmpRes = new native.Response(fetchInit.body);
              const autoCt = tmpRes.headers.get("content-type");
              if (autoCt && !hdrs.some((pair) => String(pair[0]).toLowerCase() === "content-type")) {
                hdrs.push(["content-type", autoCt]);
              }
              body = new Uint8Array(await tmpRes.arrayBuffer());
            } catch { }
          }
        } else if (isReq) {
          try {
            const cloned = native.reqClone ? native.reqClone.call(input) : input.clone();
            body = new Uint8Array(await cloned.arrayBuffer());
          } catch { }
        }
      }

      const msg = await wispRpcFetch(rawUrl, {
        method,
        headers: hdrs,
        body,
        redirect: fetchInit.redirect || reqRedirect || "follow",
        sendOrigin: true,
        signal: fetchInit.signal || reqSignal
      });
      return buildResponseObject(msg);
    }

    function triggerNavigate(rawUrl, opts = {}) {
      const target = resolveVirtualUrl(rawUrl);
      if (!target || isSkippableScheme(target)) return;
      sendToParent({
        type: "navigate",
        url: target,
        method: opts.method || "GET",
        body: opts.body || null,
        contentType: opts.contentType || ""
      });
    }

    const wispLocation = {
      assign: (u) => triggerNavigate(u),
      replace: (u) => triggerNavigate(u),
      reload: () => triggerNavigate(curUrl),
      toString: () => curUrl,
      valueOf: () => curUrl
    };
    for (const prop of ["href", "origin", "protocol", "host", "hostname", "port", "pathname", "search", "hash"]) {
      Object.defineProperty(wispLocation, prop, {
        enumerable: true,
        get() { return new URL(curUrl)[prop]; },
        set(val) {
          const prev = new URL(curUrl);
          const next = prop === "href" ? new URL(String(val), curUrl) : new URL(curUrl);
          if (prop !== "href") next[prop] = val;
          const isHashOnly = next.origin === prev.origin && next.pathname === prev.pathname && next.search === prev.search && next.hash !== prev.hash;
          if (prop === "hash" || isHashOnly) {
            const oldHref = curUrl;
            curUrl = next.href;
            sendToParent({ type: "history", url: curUrl });
            native.dispatchEvent.call(win, new HashChangeEvent("hashchange", { oldURL: oldHref, newURL: curUrl }));
          } else {
            triggerNavigate(next.href);
          }
        }
      });
    }

    let curHistState = null;
    function handleHistoryUpdate(state, unusedTitle, url) {
      curHistState = state !== undefined ? state : null;
      if (url !== undefined && url !== null) {
        curUrl = resolveVirtualUrl(url);
        curBase = curUrl;
        sendToParent({ type: "history", url: curUrl });
      }
    }
    function patchHistoryWindow(targetWin) {
      try {
        if (!targetWin || targetWin.__wispHistPatched) return;
        const Hist = targetWin.History;
        if (!Hist || !Hist.prototype) return;
        targetWin.__wispHistPatched = true;
        const nativeStateGet = Object.getOwnPropertyDescriptor(Hist.prototype, "state")?.get;
        const nativePush = Hist.prototype.pushState;
        const nativeReplace = Hist.prototype.replaceState;
        Object.defineProperty(Hist.prototype, "state", {
          configurable: true,
          get() {
            if (this === win.history) return curHistState;
            return nativeStateGet ? nativeStateGet.call(this) : null;
          }
        });
        Hist.prototype.pushState = function (s, t, u) {
          if (this === win.history || !this) {
            handleHistoryUpdate(s, t, u);
            return;
          }
          try { return nativePush.call(this, s, t, u); } catch { }
        };
        Hist.prototype.replaceState = function (s, t, u) {
          if (this === win.history || !this) {
            handleHistoryUpdate(s, t, u);
            return;
          }
          try { return nativeReplace.call(this, s, t, u); } catch { }
        };
      } catch { }
    }
    patchHistoryWindow(win);

    try {
      Object.defineProperty(Navigator.prototype, "onLine", { configurable: true, get: () => true });
    } catch {
      try { Object.defineProperty(win.navigator, "onLine", { configurable: true, get: () => true }); } catch { }
    }
    try {
      const origETAdd = native.addEventListener;
      EventTarget.prototype.addEventListener = function (type, listener, opts) {
        if ((this === win || this === doc) && String(type).toLowerCase() === "offline") return;
        return origETAdd.call(this, type, listener, opts);
      };
    } catch { }
    try { Object.defineProperty(win, "onoffline", { configurable: true, get: () => null, set: () => { } }); } catch { }

    const applyNavigatorUa = (nav) => {
      try {
        if (!nav || typeof init.userAgent !== "string" || !init.userAgent) return;
        Object.defineProperty(nav, "userAgent", { configurable: true, get: () => init.userAgent });
        Object.defineProperty(nav, "appVersion", { configurable: true, get: () => init.userAgent.replace(/^Mozilla\//, "") });
      } catch { }
    };
    applyNavigatorUa(Navigator.prototype);

    const fakeStorages = Object.create(null);
    let fakeIdbInstance = null;
    const createMemoryStorage = (initialData, syncToHost = false) => {
      const storeMap = new Map();
      if (initialData && typeof initialData === "object") {
        for (const [k, v] of Object.entries(initialData)) {
          if (typeof v === "string") storeMap.set(String(k), v);
        }
      }
      const sync = (op, key, val) => {
        if (!syncToHost) return;
        try {
          sendToParent({ type: "storage-sync", origin: new URL(curUrl).origin, op, key, val });
        } catch {}
      };
      const api = {
        getItem: (k) => (storeMap.has(String(k)) ? storeMap.get(String(k)) : null),
        setItem: (k, v) => {
          const sk = String(k), sv = String(v);
          storeMap.set(sk, sv);
          sync("set", sk, sv);
        },
        removeItem: (k) => {
          const sk = String(k);
          storeMap.delete(sk);
          sync("remove", sk);
        },
        clear: () => {
          storeMap.clear();
          sync("clear");
        },
        key: (i) => Array.from(storeMap.keys())[i] ?? null,
        get length() { return storeMap.size; }
      };
      return new Proxy(api, {
        get(t, p) {
          if (typeof p !== "string") return Reflect.get(t, p);
          if (Object.prototype.hasOwnProperty.call(t, p)) return typeof t[p] === "function" ? t[p] : t[p];
          return storeMap.has(p) ? storeMap.get(p) : undefined;
        },
        set(t, p, v) {
          if (typeof p === "string" && !Object.prototype.hasOwnProperty.call(t, p)) {
            const sv = String(v);
            storeMap.set(p, sv);
            sync("set", p, sv);
          }
          return true;
        },
        deleteProperty(t, p) {
          if (typeof p === "string") {
            storeMap.delete(p);
            sync("remove", p);
          }
          return true;
        },
        has(t, p) {
          return Object.prototype.hasOwnProperty.call(t, p) || (typeof p === "string" && storeMap.has(p));
        },
        ownKeys() { return Array.from(storeMap.keys()); },
        getOwnPropertyDescriptor(t, p) {
          if (typeof p === "string" && storeMap.has(p)) {
            return { configurable: true, enumerable: true, writable: true, value: storeMap.get(p) };
          }
          return undefined;
        }
      });
    };
    ["localStorage", "sessionStorage"].forEach((name) => {
      const isLocal = name === "localStorage";
      if (!isLocal) {
        try {
          const testKey = "__wisp_st_test__";
          win[name].setItem(testKey, "1");
          win[name].removeItem(testKey);
          return;
        } catch { }
      }
      const fake = createMemoryStorage(isLocal ? init.storage : null, isLocal);
      fakeStorages[name] = fake;
      try {
        Object.defineProperty(win, name, { get: () => fake, configurable: true });
      } catch { }
      try {
        const proto = Object.getPrototypeOf(win);
        if (proto) Object.defineProperty(proto, name, { get: () => fake, configurable: true });
      } catch { }
      try {
        if (typeof Window !== "undefined" && Window.prototype) {
          Object.defineProperty(Window.prototype, name, { get: () => fake, configurable: true });
        }
      } catch { }
    });

    (() => {
      let needCachesShim = false;
      try {
        if (!win.caches || typeof win.caches.open !== "function") needCachesShim = true;
      } catch {
        needCachesShim = true;
      }
      if (needCachesShim) {
        const cacheBuckets = new Map();
        const normKey = (req) => {
          try {
            if (typeof req === "string") return resolveVirtualUrl(req);
            if (req && typeof req.url === "string") return resolveVirtualUrl(req.url);
          } catch { }
          return String(req || "");
        };
        if (typeof win.Cache !== "function") {
          try { win.Cache = function Cache() { }; } catch { }
        }
        if (typeof win.CacheStorage !== "function") {
          try { win.CacheStorage = function CacheStorage() { }; } catch { }
        }
        const makeCacheObj = (bucket) => {
          const obj = Object.create(typeof win.Cache === "function" ? win.Cache.prototype : Object.prototype);
          Object.assign(obj, {
          match: async (req) => {
            const hit = bucket.get(normKey(req));
            return hit ? hit.clone() : undefined;
          },
          matchAll: async (req) => {
            if (req === undefined) return Array.from(bucket.values(), (r) => r.clone());
            const hit = bucket.get(normKey(req));
            return hit ? [hit.clone()] : [];
          },
          put: async (req, res) => {
            if (res && typeof res.clone === "function") bucket.set(normKey(req), res.clone());
          },
          add: async (req) => {
            const r = await proxiedFetch(req);
            if (r && r.ok) bucket.set(normKey(req), r.clone());
          },
          addAll: async (reqs) => {
            for (const q of (reqs || [])) {
              const r = await proxiedFetch(q);
              if (r && r.ok) bucket.set(normKey(q), r.clone());
            }
          },
          delete: async (req) => bucket.delete(normKey(req)),
          keys: async () => Array.from(bucket.keys(), (u) => new native.Request(u))
        });
          return obj;
        };
        const fakeCaches = Object.assign(Object.create(typeof win.CacheStorage === "function" ? win.CacheStorage.prototype : Object.prototype), {
          open: async (name) => {
            const k = String(name || "default");
            if (!cacheBuckets.has(k)) cacheBuckets.set(k, new Map());
            return makeCacheObj(cacheBuckets.get(k));
          },
          has: async (name) => cacheBuckets.has(String(name || "default")),
          delete: async (name) => cacheBuckets.delete(String(name || "default")),
          keys: async () => Array.from(cacheBuckets.keys()),
          match: async (req) => {
            const k = normKey(req);
            for (const b of cacheBuckets.values()) {
              const hit = b.get(k);
              if (hit) return hit.clone();
            }
            return undefined;
          }
        });
        try { Object.defineProperty(win, "caches", { get: () => fakeCaches, configurable: true }); } catch { }
        try {
          if (typeof Window !== "undefined" && Window.prototype) {
            Object.defineProperty(Window.prototype, "caches", { get: () => fakeCaches, configurable: true });
          }
        } catch { }
      }
    })();

    (() => {
      let needIdbShim = location.origin === "null";
      if (!needIdbShim) {
        try {
          if (!win.indexedDB || typeof win.indexedDB.open !== "function") {
            needIdbShim = true;
          } else {
            const probeReq = win.indexedDB.open("__wisp_idb_probe__", 1);
            if (probeReq && typeof probeReq.abort === "function") try { probeReq.abort(); } catch { }
          }
        } catch {
          needIdbShim = true;
        }
      }
      if (!needIdbShim) return;

      const dbs = new Map();
      const makeIdbInstance = (Ctor, props) => {
        const obj = Ctor && Ctor.prototype ? Object.create(Ctor.prototype) : {};
        for (const k of Reflect.ownKeys(props)) {
          const desc = Object.getOwnPropertyDescriptor(props, k);
          if (desc) Object.defineProperty(obj, k, desc);
        }
        return obj;
      };
      const makeStringList = (getNames) => {
        const list = makeIdbInstance(win.DOMStringList, {
          get length() { return getNames().length; },
          contains: (n) => getNames().includes(n),
          item: (i) => getNames()[i] ?? null,
          [Symbol.iterator]: function* () { yield* getNames(); }
        });
        return new Proxy(list, {
          get(target, prop) {
            if (typeof prop === "string" && /^\d+$/.test(prop)) {
              return getNames()[Number(prop)];
            }
            const val = Reflect.get(target, prop, target);
            return typeof val === "function" ? val.bind(target) : val;
          },
          has(target, prop) {
            if (typeof prop === "string" && /^\d+$/.test(prop)) {
              const idx = Number(prop);
              return idx >= 0 && idx < getNames().length;
            }
            return Reflect.has(target, prop);
          },
          getOwnPropertyDescriptor(target, prop) {
            if (typeof prop === "string" && /^\d+$/.test(prop)) {
              const arr = getNames();
              const idx = Number(prop);
              if (idx >= 0 && idx < arr.length) {
                return { configurable: true, enumerable: true, writable: false, value: arr[idx] };
              }
            }
            return Reflect.getOwnPropertyDescriptor(target, prop);
          },
          ownKeys(target) {
            const arr = getNames();
            const keys = arr.map((_, i) => String(i));
            return keys.concat(Reflect.ownKeys(target).filter((k) => !keys.includes(k)));
          }
        });
      };
      const idbEmit = (target, type, extra) => {
        const ev = new Event(type);
        try { Object.defineProperty(ev, "target", { value: target, configurable: true }); } catch { }
        try { Object.defineProperty(ev, "currentTarget", { value: target, configurable: true }); } catch { }
        if (extra) {
          for (const [k, v] of Object.entries(extra)) {
            if (k === "target" || k === "currentTarget") continue;
            try { Object.defineProperty(ev, k, { value: v, configurable: true }); } catch { }
          }
        }
        const handler = target["on" + type];
        if (typeof handler === "function") {
          try { handler.call(target, ev); } catch { }
        }
        const list = target._listeners && target._listeners.get(type);
        if (list) {
          for (const fn of Array.from(list)) {
            try { fn.call(target, ev); } catch { }
          }
        }
      };
      const makeReq = (source, transaction, isOpen = false) => makeIdbInstance(
        isOpen ? (win.IDBOpenDBRequest || win.IDBRequest) : win.IDBRequest,
        {
          result: undefined,
          error: null,
          source: source || null,
          transaction: transaction || null,
          readyState: "pending",
          onsuccess: null,
          onerror: null,
          onupgradeneeded: null,
          onblocked: null,
          _listeners: new Map(),
          addEventListener(t, fn) {
            if (!this._listeners.has(t)) this._listeners.set(t, new Set());
            this._listeners.get(t).add(fn);
          },
          removeEventListener(t, fn) {
            if (this._listeners.has(t)) this._listeners.get(t).delete(fn);
          },
          dispatchEvent(ev) { idbEmit(this, ev.type, ev); return true; }
        }
      );
      const getByPath = (obj, pathStr) => {
        if (!obj || typeof obj !== "object") return undefined;
        let cur = obj;
        for (const seg of String(pathStr).split(".")) {
          if (cur == null) return undefined;
          cur = cur[seg];
        }
        return cur;
      };
      const extractKey = (val, keyPath) => {
        if (!keyPath) return undefined;
        if (Array.isArray(keyPath)) return keyPath.map((p) => getByPath(val, p));
        return getByPath(val, keyPath);
      };
      const serializeKey = (k) => {
        if (Array.isArray(k)) return "A:" + JSON.stringify(k.map(serializeKey));
        if (k instanceof Date) return "D:" + k.getTime();
        return (typeof k) + ":" + String(k);
      };
      const matchKey = (k, query) => {
        if (query === undefined || query === null) return true;
        if (typeof query === "object" && ("lower" in query || "upper" in query)) {
          if (query.lower !== undefined) {
            if (query.lowerOpen ? !(k > query.lower) : !(k >= query.lower)) return false;
          }
          if (query.upper !== undefined) {
            if (query.upperOpen ? !(k < query.upper) : !(k <= query.upper)) return false;
          }
          return true;
        }
        return serializeKey(k) === serializeKey(query);
      };

      const wrapStore = (stState, tx, scheduleComplete) => {
        const runOp = (fn) => {
          const req = makeReq(storeApi, tx);
          tx._pending++;
          queueMicrotask(() => {
            try {
              req.result = fn();
              req.readyState = "done";
              idbEmit(req, "success", { target: req });
            } catch (err) {
              req.error = err;
              req.readyState = "done";
              idbEmit(req, "error", { target: req });
            } finally {
              tx._pending--;
              scheduleComplete();
            }
          });
          return req;
        };
        const makeIndexWrap = (idxState) => makeIdbInstance(win.IDBIndex, {
          name: idxState.name,
          keyPath: idxState.keyPath,
          multiEntry: Boolean(idxState.multiEntry),
          unique: Boolean(idxState.unique),
          objectStore: null,
          get: (q) => runOp(() => {
            for (const rec of stState.records.values()) {
              const ik = extractKey(rec.value, idxState.keyPath);
              if (ik !== undefined && matchKey(ik, q)) return rec.value;
            }
            return undefined;
          }),
          getKey: (q) => runOp(() => {
            for (const rec of stState.records.values()) {
              const ik = extractKey(rec.value, idxState.keyPath);
              if (ik !== undefined && matchKey(ik, q)) return rec.key;
            }
            return undefined;
          }),
          getAll: (q, cnt) => runOp(() => {
            const out = [];
            for (const rec of stState.records.values()) {
              const ik = extractKey(rec.value, idxState.keyPath);
              if (ik !== undefined && matchKey(ik, q)) {
                out.push(rec.value);
                if (cnt && out.length >= cnt) break;
              }
            }
            return out;
          }),
          getAllKeys: (q, cnt) => runOp(() => {
            const out = [];
            for (const rec of stState.records.values()) {
              const ik = extractKey(rec.value, idxState.keyPath);
              if (ik !== undefined && matchKey(ik, q)) {
                out.push(rec.key);
                if (cnt && out.length >= cnt) break;
              }
            }
            return out;
          }),
          count: (q) => runOp(() => {
            let n = 0;
            for (const rec of stState.records.values()) {
              const ik = extractKey(rec.value, idxState.keyPath);
              if (ik !== undefined && matchKey(ik, q)) n++;
            }
            return n;
          }),
          openCursor: (q, dir) => openCursorImpl(q, dir, idxState.keyPath, false),
          openKeyCursor: (q, dir) => openCursorImpl(q, dir, idxState.keyPath, true)
        });
        const openCursorImpl = (q, dir, keyPathOverride, keyOnly) => {
          const req = makeReq(storeApi, tx);
          tx._pending++;
          let items = [];
          for (const rec of stState.records.values()) {
            const ck = keyPathOverride ? extractKey(rec.value, keyPathOverride) : rec.key;
            if (ck !== undefined && matchKey(ck, q)) items.push({ key: ck, primaryKey: rec.key, value: rec.value });
          }
          if (dir && String(dir).startsWith("prev")) items.reverse();
          let cursorIdx = 0;
          const step = () => {
            queueMicrotask(() => {
              if (cursorIdx >= items.length) {
                req.result = null;
                req.readyState = "done";
                idbEmit(req, "success", { target: req });
                tx._pending--;
                scheduleComplete();
                return;
              }
              const item = items[cursorIdx];
              const cur = makeIdbInstance(win.IDBCursorWithValue || win.IDBCursor, {
                key: item.key,
                primaryKey: item.primaryKey,
                value: keyOnly ? undefined : item.value,
                source: storeApi,
                continue() { cursorIdx++; step(); },
                advance(n) { cursorIdx += Math.max(1, Number(n) || 1); step(); },
                delete() { stState.records.delete(serializeKey(item.primaryKey)); return runOp(() => undefined); },
                update(v) { return storeApi.put(v, stState.keyPath ? undefined : item.primaryKey); }
              });
              req.result = cur;
              req.readyState = "done";
              idbEmit(req, "success", { target: req });
            });
          };
          step();
          return req;
        };
        const storeApi = makeIdbInstance(win.IDBObjectStore, {
          name: stState.name,
          keyPath: stState.keyPath,
          autoIncrement: stState.autoIncrement,
          transaction: tx,
          indexNames: makeStringList(() => Array.from(stState.indexes.keys())),
          put: (val, explicitKey) => runOp(() => {
            let k = explicitKey !== undefined ? explicitKey : extractKey(val, stState.keyPath);
            if (k === undefined) {
              k = ++stState.autoInc;
              if (stState.keyPath && typeof val === "object" && val && typeof stState.keyPath === "string") {
                try { val[stState.keyPath] = k; } catch { }
              }
            }
            stState.records.set(serializeKey(k), { key: k, value: val });
            return k;
          }),
          add: (val, explicitKey) => runOp(() => {
            let k = explicitKey !== undefined ? explicitKey : extractKey(val, stState.keyPath);
            if (k === undefined) k = ++stState.autoInc;
            const sk = serializeKey(k);
            if (stState.records.has(sk)) throw new DOMException("Key already exists", "ConstraintError");
            stState.records.set(sk, { key: k, value: val });
            return k;
          }),
          get: (q) => runOp(() => {
            for (const rec of stState.records.values()) {
              if (matchKey(rec.key, q)) return rec.value;
            }
            return undefined;
          }),
          getKey: (q) => runOp(() => {
            for (const rec of stState.records.values()) {
              if (matchKey(rec.key, q)) return rec.key;
            }
            return undefined;
          }),
          getAll: (q, cnt) => runOp(() => {
            const out = [];
            for (const rec of stState.records.values()) {
              if (matchKey(rec.key, q)) {
                out.push(rec.value);
                if (cnt && out.length >= cnt) break;
              }
            }
            return out;
          }),
          getAllKeys: (q, cnt) => runOp(() => {
            const out = [];
            for (const rec of stState.records.values()) {
              if (matchKey(rec.key, q)) {
                out.push(rec.key);
                if (cnt && out.length >= cnt) break;
              }
            }
            return out;
          }),
          delete: (q) => runOp(() => {
            for (const [sk, rec] of Array.from(stState.records.entries())) {
              if (matchKey(rec.key, q)) stState.records.delete(sk);
            }
            return undefined;
          }),
          clear: () => runOp(() => { stState.records.clear(); return undefined; }),
          count: (q) => runOp(() => {
            if (q === undefined || q === null) return stState.records.size;
            let n = 0;
            for (const rec of stState.records.values()) if (matchKey(rec.key, q)) n++;
            return n;
          }),
          createIndex(name, keyPath, opts = {}) {
            const idx = { name, keyPath, unique: Boolean(opts.unique), multiEntry: Boolean(opts.multiEntry) };
            stState.indexes.set(name, idx);
            const w = makeIndexWrap(idx);
            w.objectStore = storeApi;
            return w;
          },
          deleteIndex(name) { stState.indexes.delete(name); },
          index(name) {
            const idx = stState.indexes.get(name);
            if (!idx) throw new DOMException("Index not found: " + name, "NotFoundError");
            const w = makeIndexWrap(idx);
            w.objectStore = storeApi;
            return w;
          },
          openCursor: (q, dir) => openCursorImpl(q, dir, null, false),
          openKeyCursor: (q, dir) => openCursorImpl(q, dir, null, true)
        });
        return storeApi;
      };

      const wrapDb = (dbState) => {
        const dbApi = makeIdbInstance(win.IDBDatabase, {
          name: dbState.name,
          version: dbState.version,
          objectStoreNames: makeStringList(() => Array.from(dbState.stores.keys())),
          onabort: null,
          onclose: null,
          onerror: null,
          onversionchange: null,
          _listeners: new Map(),
          addEventListener(t, fn) {
            if (!this._listeners.has(t)) this._listeners.set(t, new Set());
            this._listeners.get(t).add(fn);
          },
          removeEventListener(t, fn) {
            if (this._listeners.has(t)) this._listeners.get(t).delete(fn);
          },
          createObjectStore(name, opts = {}) {
            if (dbState.stores.has(name)) throw new DOMException("Store exists", "ConstraintError");
            const st = { name, keyPath: opts.keyPath ?? null, autoIncrement: Boolean(opts.autoIncrement), autoInc: 0, records: new Map(), indexes: new Map() };
            dbState.stores.set(name, st);
            const upTx = dbState._upgradeTx || makeIdbInstance(win.IDBTransaction, { db: dbApi, mode: "versionchange", objectStoreNames: makeStringList(() => Array.from(dbState.stores.keys())), _pending: 0, oncomplete: null, onabort: null, onerror: null, addEventListener() { }, removeEventListener() { } });
            return wrapStore(st, upTx, dbState._upgradeComplete || (() => { }));
          },
          deleteObjectStore(name) { dbState.stores.delete(name); },
          transaction(storeNames, mode = "readonly") {
            const list = mode === "versionchange"
              ? null
              : (Array.isArray(storeNames)
                  ? storeNames
                  : (typeof storeNames !== "string" && storeNames && Symbol.iterator in storeNames ? Array.from(storeNames) : [storeNames]));
            let completed = false;
            const tx = makeIdbInstance(win.IDBTransaction, {
              db: dbApi,
              mode,
              durability: "default",
              objectStoreNames: makeStringList(() => list || Array.from(dbState.stores.keys())),
              error: null,
              oncomplete: null,
              onabort: null,
              onerror: null,
              _pending: 0,
              _listeners: new Map(),
              addEventListener(t, fn) {
                if (!this._listeners.has(t)) this._listeners.set(t, new Set());
                this._listeners.get(t).add(fn);
              },
              removeEventListener(t, fn) {
                if (this._listeners.has(t)) this._listeners.get(t).delete(fn);
              },
              abort() {
                if (!completed) {
                  completed = true;
                  idbEmit(this, "abort", { target: this });
                }
              },
              commit() { scheduleComplete(); },
              objectStore(name) {
                const st = dbState.stores.get(name);
                if (!st) throw new DOMException("Store not found: " + name, "NotFoundError");
                return wrapStore(st, tx, scheduleComplete);
              }
            });
            if (mode === "versionchange") {
              dbState._upgradeTx = tx;
              dbState._upgradeComplete = scheduleComplete;
            }
            function scheduleComplete() {
              queueMicrotask(() => {
                if (!completed && tx._pending <= 0) {
                  completed = true;
                  if (dbState._upgradeTx === tx) {
                    dbState._upgradeTx = null;
                    dbState._upgradeComplete = null;
                  }
                  idbEmit(tx, "complete", { target: tx });
                }
              });
            }
            scheduleComplete();
            return tx;
          },
          close() { }
        });
        return dbApi;
      };

      const fakeIDB = makeIdbInstance(win.IDBFactory, {
        cmp: (a, b) => (a < b ? -1 : (a > b ? 1 : 0)),
        databases: () => Promise.resolve(Array.from(dbs.values()).map((d) => ({ name: d.name, version: d.version }))),
        deleteDatabase(name) {
          dbs.delete(String(name));
          const req = makeReq(fakeIDB, null, true);
          queueMicrotask(() => { req.readyState = "done"; idbEmit(req, "success", { target: req }); });
          return req;
        },
        open(name, version) {
          const req = makeReq(fakeIDB, null, true);
          queueMicrotask(() => {
            const key = String(name);
            let st = dbs.get(key);
            const oldVersion = st ? st.version : 0;
            const targetVer = version !== undefined ? Number(version) : (st ? st.version : 1);
            const needsUpgrade = !st || targetVer > st.version;
            if (!st) {
              st = { name: key, version: targetVer, stores: new Map() };
              dbs.set(key, st);
            } else if (needsUpgrade) {
              st.version = targetVer;
            }
            const dbApi = wrapDb(st);
            req.result = dbApi;
            req.readyState = "done";
            if (needsUpgrade) {
              req.transaction = dbApi.transaction(Array.from(st.stores.keys()), "versionchange");
              idbEmit(req, "upgradeneeded", { target: req, oldVersion, newVersion: st.version });
              req.transaction = null;
            }
            idbEmit(req, "success", { target: req });
          });
          return req;
        }
      });
      fakeIdbInstance = fakeIDB;
      try {
        Object.defineProperty(win, "indexedDB", { get: () => fakeIDB, configurable: true });
      } catch { }
      try {
        const proto = Object.getPrototypeOf(win);
        if (proto) Object.defineProperty(proto, "indexedDB", { get: () => fakeIDB, configurable: true });
      } catch { }
      try {
        if (typeof Window !== "undefined" && Window.prototype) {
          Object.defineProperty(Window.prototype, "indexedDB", { get: () => fakeIDB, configurable: true });
        }
      } catch { }
    })();

    const cookiePropDef = {
      configurable: true,
      get: () => curCookies,
      set: (val) => {
        const parts = String(val).split(";").map((s) => s.trim()).filter(Boolean);
        if (!parts.length) return;
        const first = parts[0];
        const eq = first.indexOf("=");
        if (eq <= 0) return;
        const k = first.slice(0, eq).trim();
        const v = first.slice(eq + 1).trim();
        if (!k) return;

        let hasMaxAge = false;
        let maxAgeSecs = 0;
        let hasExpires = false;
        let expTs = Infinity;
        for (let i = 1; i < parts.length; i++) {
          const attr = parts[i];
          const aEq = attr.indexOf("=");
          const ak = (aEq >= 0 ? attr.slice(0, aEq) : attr).trim().toLowerCase();
          const av = aEq >= 0 ? attr.slice(aEq + 1).trim() : "";
          if (ak === "max-age") {
            const secs = parseInt(av, 10);
            if (!Number.isNaN(secs)) {
              hasMaxAge = true;
              maxAgeSecs = secs;
            }
          } else if (ak === "expires" && av) {
            const t = Date.parse(av);
            if (!Number.isNaN(t)) {
              hasExpires = true;
              expTs = t;
            }
          }
        }

        const isDeletion = (hasMaxAge && maxAgeSecs <= 0) || (!hasMaxAge && hasExpires && expTs <= Date.now());
        if (isDeletion) {
          curCookies = curCookies.split(/;\s*/).filter((c) => c && c.split("=")[0].trim() !== k).join("; ");
          sendToParent({ type: "cookie", value: String(val), url: curUrl });
          return;
        }
        if (k.length + v.length > 4096) return;

        curCookies = curCookies.split(/;\s*/).filter((c) => c && c.split("=")[0].trim() !== k).concat(`${k}=${v}`).join("; ");
        sendToParent({ type: "cookie", value: String(val), url: curUrl });
      }
    };
    try {
      Object.defineProperty(Document.prototype, "cookie", cookiePropDef);
    } catch { }

    const patchedChildWins = new WeakSet();
    function patchChildRealm(targetWin) {
      try {
        if (!targetWin || targetWin === win) return;
        if (targetWin.__wispRealmPatched === true) return;
        try {
          Object.defineProperty(targetWin, "__wispRealmPatched", { value: true, configurable: true, enumerable: false, writable: true });
        } catch {
          if (patchedChildWins.has(targetWin)) return;
          patchedChildWins.add(targetWin);
        }
      } catch {
        return;
      }
      patchHistoryWindow(targetWin);
      try {
        targetWin.$scramjet$wrap = win.$scramjet$wrap;
        targetWin.$scramjet$prop = win.$scramjet$prop;
        targetWin.$scramjet$clean = win.$scramjet$clean;
        targetWin.$scramjet$meta = win.$scramjet$meta;
        targetWin.$scramjet$tryset = win.$scramjet$tryset;
        targetWin.$scramjet$rewrite = win.$scramjet$rewrite;
        targetWin.$scramjet$wrappostmessage = win.$scramjet$wrappostmessage;
        targetWin.$scramjet$pushsourcemap = win.$scramjet$pushsourcemap;
        targetWin.$scramjet$import = win.$scramjet$import;
        if (targetWin.Object && targetWin.Object.prototype) {
          installScramjetGetters(targetWin.Object.prototype, targetWin, targetWin.document);
        }

      } catch { }
      for (const name of ["localStorage", "sessionStorage"]) {
        try {
          let fake = fakeStorages[name];
          if (!fake) {
            try {
              const testKey = "__wisp_st_test__";
              targetWin[name].setItem(testKey, "1");
              targetWin[name].removeItem(testKey);
            } catch {
              fake = fakeStorages[name] = createMemoryStorage();
            }
          }
          if (!fake) continue;
          const desc = { get: () => fake, configurable: true };
          try { Object.defineProperty(targetWin, name, desc); } catch { }
          try {
            const proto = Object.getPrototypeOf(targetWin);
            if (proto) Object.defineProperty(proto, name, desc);
          } catch { }
          try {
            if (targetWin.Window && targetWin.Window.prototype) {
              Object.defineProperty(targetWin.Window.prototype, name, desc);
            }
          } catch { }
        } catch { }
      }
      if (fakeIdbInstance) {
        const idbDesc = { get: () => fakeIdbInstance, configurable: true };
        try { Object.defineProperty(targetWin, "indexedDB", idbDesc); } catch { }
        try {
          const proto = Object.getPrototypeOf(targetWin);
          if (proto) Object.defineProperty(proto, "indexedDB", idbDesc);
        } catch { }
        try {
          if (targetWin.Window && targetWin.Window.prototype) {
            Object.defineProperty(targetWin.Window.prototype, "indexedDB", idbDesc);
          }
        } catch { }
      }
      try {
        if (targetWin.Document && targetWin.Document.prototype) {
          Object.defineProperty(targetWin.Document.prototype, "cookie", cookiePropDef);
        }
      } catch { }
      try {
        if (targetWin.Navigator && targetWin.Navigator.prototype) {
          Object.defineProperty(targetWin.Navigator.prototype, "onLine", { configurable: true, get: () => true });
          applyNavigatorUa(targetWin.Navigator.prototype);
        }
      } catch { }
      try {
        if (targetWin.HTMLIFrameElement && targetWin.HTMLIFrameElement.prototype) {
          for (const pn of ["contentWindow", "contentDocument"]) {
            const d2 = Object.getOwnPropertyDescriptor(targetWin.HTMLIFrameElement.prototype, pn);
            if (d2 && typeof d2.get === "function") {
              Object.defineProperty(targetWin.HTMLIFrameElement.prototype, pn, {
                configurable: true,
                enumerable: d2.enumerable,
                get() {
                  const v = d2.get.call(this);
                  try {
                    const tw = pn === "contentWindow" ? v : (v && v.defaultView);
                    if (tw) patchChildRealm(tw);
                  } catch { }
                  return v;
                }
              });
            }
          }
        }
        if (targetWin.Node && targetWin.Node.prototype) {
          for (const nm of ["appendChild", "insertBefore"]) {
            const orig = targetWin.Node.prototype[nm];
            if (typeof orig === "function") {
              targetWin.Node.prototype[nm] = function (...args) {
                const r = orig.apply(this, args);
                patchAllChildFrames(targetWin, 1);
                return r;
              };
            }
          }
        }
      } catch { }
    }
    function patchAllChildFrames(rootWin = win, depth = 0) {
      if (depth > 3) return;
      let len = 0;
      try { len = rootWin.length || 0; } catch { return; }
      for (let i = 0; i < len; i++) {
        try {
          const cw = rootWin[i];
          if (cw) {
            patchChildRealm(cw);
            patchAllChildFrames(cw, depth + 1);
          }
        } catch { }
      }
    }
    for (const propName of ["contentWindow", "contentDocument"]) {
      try {
        const desc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, propName);
        if (desc && typeof desc.get === "function") {
          Object.defineProperty(HTMLIFrameElement.prototype, propName, {
            configurable: true,
            enumerable: desc.enumerable,
            get() {
              const val = desc.get.call(this);
              try {
                const targetWin = propName === "contentWindow" ? val : (val && val.defaultView);
                if (targetWin) patchChildRealm(targetWin);
              } catch { }
              return val;
            }
          });
        }
      } catch { }
    }
    const EMPTY_CSS_IMG = 'url("data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7")';
    const EMPTY_CSS_DATA = 'url("data:,")';
    const PASSIVE_LINK_REL_RE = /\b(?:preload|prefetch|modulepreload|preconnect|dns-prefetch|icon|shortcut|apple-touch-icon|manifest|canonical|alternate|search)\b/i;
    const isPassiveLinkRel = (rel) => PASSIVE_LINK_REL_RE.test(String(rel || "")) && !/\bstylesheet\b/i.test(String(rel || ""));
    const linkRelDesc = Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, "rel");

    function neutralizePassiveLink(el) {
      if (!el || el.tagName !== "LINK") return false;
      const rawRel = native.getAttribute.call(el, "rel") || "";
      if (!isPassiveLinkRel(rawRel)) return false;
      if (!native.getAttribute.call(el, "data-wisp-rel")) {
        native.setAttribute.call(el, "data-wisp-rel", rawRel);
      }
      native.setAttribute.call(el, "rel", "wisp-preload");
      return true;
    }

    function warmDynamicLinkPreload(el, absUrl) {
      if (!absUrl || !/^https?:/i.test(absUrl)) return;
      const rel = (native.getAttribute.call(el, "data-wisp-rel") || native.getAttribute.call(el, "rel") || "").toLowerCase();
      if (!/\b(?:preload|prefetch|modulepreload)\b/.test(rel)) return;
      if (hydratedEls.has(el)) return;
      hydratedEls.add(el);
      const asAttr = (native.getAttribute.call(el, "as") || "").toLowerCase();
      const isMod = /\bmodulepreload\b/.test(rel);
      const rewriteJs = isMod || asAttr === "script";
      const priority = (rewriteJs || asAttr === "style") ? "high" : "low";
      wispRpcFetch(absUrl, { method: "GET", rewriteJs, isModule: isMod, priority }).then(() => {
        try { el.dispatchEvent(new Event("load")); } catch { }
      }).catch(() => { });
    }

    try {
      if (linkRelDesc && linkRelDesc.set && linkRelDesc.get) {
        Object.defineProperty(HTMLLinkElement.prototype, "rel", {
          configurable: true,
          get() {
            return native.getAttribute.call(this, "data-wisp-rel") || linkRelDesc.get.call(this);
          },
          set(val) {
            const str = String(val ?? "");
            if (isPassiveLinkRel(str)) {
              native.setAttribute.call(this, "data-wisp-rel", str);
              linkRelDesc.set.call(this, "wisp-preload");
              const wh = native.getAttribute.call(this, "data-wisp-href");
              if (wh) warmDynamicLinkPreload(this, wh);
              return;
            }
            native.removeAttribute.call(this, "data-wisp-rel");
            linkRelDesc.set.call(this, val);
          }
        });
      }
    } catch { }

    try {
      const origAppendChild = Node.prototype.appendChild;
      if (typeof origAppendChild === "function") {
        Node.prototype.appendChild = function (node) {
          if (node && node.tagName === "LINK") neutralizePassiveLink(node);
          const res = origAppendChild.call(this, node);
          if (win.length > 0) patchAllChildFrames();
          return res;
        };
      }
      const origInsertBefore = Node.prototype.insertBefore;
      if (typeof origInsertBefore === "function") {
        Node.prototype.insertBefore = function (node, ref) {
          if (node && node.tagName === "LINK") neutralizePassiveLink(node);
          const res = origInsertBefore.call(this, node, ref);
          if (win.length > 0) patchAllChildFrames();
          return res;
        };
      }
      const origReplaceChild = Node.prototype.replaceChild;
      if (typeof origReplaceChild === "function") {
        Node.prototype.replaceChild = function (n, o) {
          if (n && n.tagName === "LINK") neutralizePassiveLink(n);
          const res = origReplaceChild.call(this, n, o);
          if (win.length > 0) patchAllChildFrames();
          return res;
        };
      }
      for (const prop of ["innerHTML", "outerHTML"]) {
        try {
          const hd = Object.getOwnPropertyDescriptor(Element.prototype, prop);
          if (hd && typeof hd.set === "function") {
            Object.defineProperty(Element.prototype, prop, {
              configurable: true,
              enumerable: hd.enumerable,
              get: hd.get,
              set(v) {
                hd.set.call(this, v);
                if (win.length > 0) patchAllChildFrames();
              }
            });
          }
        } catch { }
      }
      for (const m of ["append", "prepend", "after", "before", "replaceWith", "insertAdjacentElement", "insertAdjacentHTML"]) {
        const origElMethod = Element.prototype[m];
        if (typeof origElMethod === "function") {
          Element.prototype[m] = function (...args) {
            const res = origElMethod.apply(this, args);
            if (win.length > 0) patchAllChildFrames();
            return res;
          };
        }
      }
    } catch { }

    const defineDocProp = (prop, getFn, setFn) => {
      try {
        const def = { configurable: true, get: getFn };
        if (setFn) def.set = setFn;
        Object.defineProperty(Document.prototype, prop, def);
      } catch { }
    };
    defineDocProp("URL", function () { return this === doc ? curUrl : (native.urlDesc && native.urlDesc.get ? native.urlDesc.get.call(this) : curUrl); });
    defineDocProp("documentURI", function () { return this === doc ? curUrl : (native.docUriDesc && native.docUriDesc.get ? native.docUriDesc.get.call(this) : curUrl); });
    defineDocProp("domain", function () { return new URL(curUrl).hostname; });
    defineDocProp("referrer", () => init.referrer || "");
    defineDocProp("readyState", function () { return this === doc ? readyStateStr : (native.readyStateDesc && native.readyStateDesc.get ? native.readyStateDesc.get.call(this) : "complete"); });
    defineDocProp("currentScript", function () { return this === doc && activeScriptEl ? activeScriptEl : (native.currentScriptDesc && native.currentScriptDesc.get ? native.currentScriptDesc.get.call(this) : null); });
    defineDocProp("$scramjet__location", () => wispLocation, (v) => { wispLocation.href = v; });

    try { Object.defineProperty(win, "origin", { configurable: true, get: () => new URL(curUrl).origin }); } catch { }
    try { Object.defineProperty(win, "isSecureContext", { configurable: true, get: () => new URL(curUrl).protocol === "https:" }); } catch { }

    function rewriteDynamicJs(code) {
      if (typeof code !== "string" || !code) return code;
      if (!/\b(?:location|top|parent|eval|postMessage)\b/.test(code)) return code;
      let sjRef = (win.$scramjet && typeof win.$scramjet.rewriteJs === "function") ? win.$scramjet : null;
      if (!sjRef) {
        try {
          if (native.parent && native.parent.$scramjet && typeof native.parent.$scramjet.rewriteJs === "function") sjRef = native.parent.$scramjet;
        } catch {}
      }
      if (sjRef) {
        try {
          const sj = sjRef;
          const flags = Object.assign({}, sj.defaultConfig.flags, {
            rewritejs: true,
            sourcemaps: false,
            cleanerrors: false,
            scramitize: false
          });
          const ctx = {
            config: Object.assign({}, sj.defaultConfig, { flags }),
            prefix: new URL("https://wisp.local/scramjet/"),
            interface: {
              codecEncode: (u) => encodeURIComponent(u),
              codecDecode: (u) => decodeURIComponent(u),
              getWorkerInjectScripts: () => ""
            }
          };
          const out = sj.rewriteJs(code, curUrl, ctx, { base: new URL(curBase) }, false);
          return typeof out === "string" ? out : new TextDecoder().decode(out);
        } catch { }
      }
      return code;
    }

    function extractEvalSource(code) {
      if (typeof code === "string") return rewriteDynamicJs(code);
      if (win.TrustedScript && code instanceof win.TrustedScript) return rewriteDynamicJs(String(code));
      return code;
    }

    function wispIndirectEval(code) {
      return (0, native.eval)(extractEvalSource(code));
    }

    win.$scramjet$wrap = (v) => {
      if (v === native.location) return wispLocation;
      if (v === native.top || v === native.parent) return win;
      if (v === native.eval || v === wispIndirectEval) return wispIndirectEval;
      return v;
    };
    win.$scramjet$prop = (p) => (p === "location" || p === "top" || p === "parent" || p === "eval") ? "$scramjet__" + p : p;
    win.$scramjet$clean = (o) => {
      if (o && typeof o === "object") {
        for (const k of Object.keys(o)) {
          if (k.startsWith("$scramjet")) delete o[k];
        }
      }
      return o;
    };
    win.$scramjet$meta = (m, b) => Object.assign({}, m, { url: b || curUrl });
    win.$scramjet$tryset = (lhs, op, rhs) => {
      if (lhs === native.location) {
        wispLocation.href = op === "+=" ? curUrl + String(rhs) : rhs;
        return true;
      }
      return false;
    };
    win.$scramjet$rewrite = (s) => extractEvalSource(s);
    win.$scramjet$wrappostmessage = (t) => t;
    win.$scramjet$pushsourcemap = () => { };
    win.$scramjet$import = async (base, spec) => {
      const abs = resolveVirtualUrl(spec, base);
      const bUrl = await fetchBlobUrl(abs, "text/javascript");
      return (0, native.eval)(`import(${JSON.stringify(bUrl)})`);
    };
    try { Object.defineProperty(win, "eval", { value: wispIndirectEval, configurable: true, writable: true }); } catch { }

    Object.defineProperty(win, "$scramjet__eval", { configurable: true, writable: true, value: wispIndirectEval });
    Object.defineProperty(win, "$scramjet__location", { configurable: true, get: () => wispLocation, set: (v) => { wispLocation.href = v; } });
    Object.defineProperty(win, "$scramjet__top", { configurable: true, get: () => win });
    Object.defineProperty(win, "$scramjet__parent", { configurable: true, get: () => win });
    try { Object.defineProperty(win, "frameElement", { configurable: true, get: () => null }); } catch { }
    try {
      const nativePostMessage = Window.prototype.postMessage;
      const patchPostMessageOn = (targetProto) => {
        if (!targetProto || typeof nativePostMessage !== "function") return;
        const origPm = targetProto.postMessage || nativePostMessage;
        Object.defineProperty(targetProto, "postMessage", {
          configurable: true,
          writable: true,
          value: function(message, targetOrigin, transfer) {
            if (this !== native.parent && this !== native.top) {
              if (targetOrigin && typeof targetOrigin === "object" && !Array.isArray(targetOrigin)) {
                const opts = Object.assign({}, targetOrigin);
                if (typeof opts.targetOrigin === "string" && opts.targetOrigin !== "*" && opts.targetOrigin !== "/") {
                  opts.targetOrigin = "*";
                }
                return origPm.call(this, message, opts);
              }
              if (typeof targetOrigin === "string" && targetOrigin !== "*" && targetOrigin !== "/") {
                return arguments.length > 2 ? origPm.call(this, message, "*", transfer) : origPm.call(this, message, "*");
              }
            }
            return origPm.apply(this, arguments);
          }
        });
      };
      patchPostMessageOn(Window.prototype);
      const nativeMsgOrigin = Object.getOwnPropertyDescriptor(MessageEvent.prototype, "origin");
      if (nativeMsgOrigin && typeof nativeMsgOrigin.get === "function") {
        Object.defineProperty(MessageEvent.prototype, "origin", {
          configurable: true,
          enumerable: nativeMsgOrigin.enumerable,
          get() {
            try {
              if (this.source && this.source !== native.parent && (this.source === win || this.source.parent === win)) {
                return wispLocation.origin;
              }
            } catch { }
            return nativeMsgOrigin.get.call(this);
          }
        });
      }
    } catch { }
    function installScramjetGetters(protoObj, realmWin, realmDoc) {
      if (!protoObj) return;
      try {
        Object.defineProperty(protoObj, "$scramjet__eval", {
          configurable: true,
          enumerable: false,
          get() { return this === realmWin || this === win ? wispIndirectEval : this.eval; },
          set(v) { if (this !== realmWin && this !== win) this.eval = v; }
        });
        Object.defineProperty(protoObj, "$scramjet__location", {
          configurable: true,
          enumerable: false,
          get() { return (this === realmWin || this === win || this === realmDoc || this === doc) ? wispLocation : this.location; },
          set(v) {
            if (this === realmWin || this === win || this === realmDoc || this === doc) { wispLocation.href = v; return; }
            this.location = v;
          }
        });
        Object.defineProperty(protoObj, "$scramjet__top", {
          configurable: true,
          enumerable: false,
          get() { return (this === realmWin || this === win) ? win : this.top; },
          set(v) { if (this !== realmWin && this !== win) this.top = v; }
        });
        Object.defineProperty(protoObj, "$scramjet__parent", {
          configurable: true,
          enumerable: false,
          get() { return (this === realmWin || this === win) ? win : this.parent; },
          set(v) { if (this !== realmWin && this !== win) this.parent = v; }
        });
      } catch { }
    }
    installScramjetGetters(Object.prototype, win, doc);

    try {
      if (win.navigator) {
        const safeCreds = {
          get: () => Promise.reject(new DOMException("Not allowed", "NotAllowedError")),
          create: () => Promise.reject(new DOMException("Not allowed", "NotAllowedError")),
          store: () => Promise.resolve(),
          preventSilentAccess: () => Promise.resolve()
        };
        Object.defineProperty(win.navigator, "credentials", { get: () => safeCreds, configurable: true });
      }
    } catch { }

    class WispXHR extends EventTarget {
      constructor() {
        super();
        this.readyState = 0;
        this.status = 0;
        this.statusText = "";
        this.responseType = "";
        this.responseURL = "";
        this.response = null;
        this.responseText = "";
        this.responseXML = null;
        this.timeout = 0;
        this.withCredentials = false;
        this.onloadstart = null;
        this.onprogress = null;
        this.onabort = null;
        this.onerror = null;
        this.onload = null;
        this.ontimeout = null;
        this.onloadend = null;
        this.onreadystatechange = null;
        this.upload = new EventTarget();
        this._reqHeaders = new native.Headers();
        this._resHeaders = null;
      }
      _fire(type, extra) {
        const ev = type === "progress" ? new ProgressEvent(type, extra) : new Event(type);
        if (typeof this["on" + type] === "function") {
          try { this["on" + type].call(this, ev); } catch { }
        }
        this.dispatchEvent(ev);
      }
      _setState(s) {
        this.readyState = s;
        this._fire("readystatechange");
      }
      open(method, url, async = true) {
        this._method = String(method || "GET").toUpperCase();
        this._url = resolveVirtualUrl(url);
        this._reqHeaders = new native.Headers();
        this._async = async !== false;
        this._setState(1);
      }
      setRequestHeader(k, v) { this._reqHeaders.append(k, v); }
      getResponseHeader(k) { return this._resHeaders ? this._resHeaders.get(k) : null; }
      getAllResponseHeaders() {
        if (!this._resHeaders) return "";
        const lines = [];
        this._resHeaders.forEach((v, k) => lines.push(`${k}: ${v}`));
        return lines.join("\r\n");
      }
      overrideMimeType(m) { this._mime = m; }
      abort() {
        this._aborted = true;
        if (this._ac) this._ac.abort();
        this.readyState = 0;
        this._fire("abort");
        this._fire("loadend");
      }
      async send(body = null) {
        this._aborted = false;
        this._timedOut = false;
        this._ac = new AbortController();
        this._fire("loadstart");
        let timer = null;
        if (this.timeout > 0) {
          timer = native.setTimeout(() => {
            this._timedOut = true;
            this._ac.abort();
          }, this.timeout);
        }
        try {
          const res = await proxiedFetch(this._url, {
            method: this._method,
            headers: this._reqHeaders,
            body,
            signal: this._ac.signal
          });
          this.status = res.status;
          this.statusText = res.statusText;
          this.responseURL = res.url || this._url;
          this._resHeaders = res.headers;
          this._setState(2);
          const buf = await res.arrayBuffer();
          const u8 = new Uint8Array(buf);
          this._setState(3);
          this._fire("progress", { loaded: u8.byteLength, total: u8.byteLength, lengthComputable: true });

          if (this.responseType === "arraybuffer") {
            this.response = buf;
          } else if (this.responseType === "blob") {
            this.response = new Blob([u8], { type: this._mime || res.headers.get("content-type") || "" });
          } else {
            const text = new TextDecoder().decode(u8);
            this.responseText = text;
            if (this.responseType === "json") {
              try { this.response = JSON.parse(text); } catch { this.response = null; }
            } else if (this.responseType === "document") {
              this.responseXML = new DOMParser().parseFromString(text, "text/html");
              this.response = this.responseXML;
            } else {
              this.response = text;
            }
          }
          this._setState(4);
          this._fire("load");
          this._fire("loadend");
        } catch {
          if (!this._aborted) {
            this.status = 0;
            this._setState(4);
            this._fire(this._timedOut ? "timeout" : "error");
            this._fire("loadend");
          }
        } finally {
          if (timer) native.clearTimeout(timer);
        }
      }
    }
    WispXHR.UNSENT = WispXHR.prototype.UNSENT = 0;
    WispXHR.OPENED = WispXHR.prototype.OPENED = 1;
    WispXHR.HEADERS_RECEIVED = WispXHR.prototype.HEADERS_RECEIVED = 2;
    WispXHR.LOADING = WispXHR.prototype.LOADING = 3;
    WispXHR.DONE = WispXHR.prototype.DONE = 4;

    class WispWebSocket extends EventTarget {
      constructor(url, protocols = []) {
        super();
        const wsUrl = resolveVirtualUrl(url).replace(/^http/i, "ws");
        this.url = wsUrl;
        this.protocol = "";
        this.extensions = "";
        this.binaryType = "blob";
        this.readyState = 0;
        this.bufferedAmount = 0;
        this.id = ++reqSeq;
        pendingSockets.set(this.id, this);
        sendToParent({
          type: "websocket",
          id: this.id,
          url: wsUrl,
          referrer: curUrl,
          protocols: typeof protocols === "string" ? [protocols] : Array.from(protocols || [])
        });
      }
      _fire(ev) {
        const fn = this["on" + ev.type];
        if (typeof fn === "function") {
          try { fn.call(this, ev); } catch { }
        }
        this.dispatchEvent(ev);
      }
      send(data) {
        if (this.readyState !== 1) throw new DOMException("WebSocket not open", "InvalidStateError");
        if (data instanceof Blob) {
          data.arrayBuffer().then((ab) => sendToParent({ type: "ws-send", id: this.id, data: new Uint8Array(ab) }));
        } else if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
          const u8 = new Uint8Array(data instanceof ArrayBuffer ? data : data.buffer, data.byteOffset || 0, data.byteLength);
          sendToParent({ type: "ws-send", id: this.id, data: u8.slice() });
        } else {
          sendToParent({ type: "ws-send", id: this.id, data: String(data) });
        }
      }
      close(code = 1000, reason = "") {
        if (this.readyState >= 2) return;
        this.readyState = 2;
        sendToParent({ type: "ws-close", id: this.id, code, reason });
      }
    }
    WispWebSocket.CONNECTING = WispWebSocket.prototype.CONNECTING = 0;
    WispWebSocket.OPEN = WispWebSocket.prototype.OPEN = 1;
    WispWebSocket.CLOSING = WispWebSocket.prototype.CLOSING = 2;
    WispWebSocket.CLOSED = WispWebSocket.prototype.CLOSED = 3;

    try { Object.defineProperty(win, "fetch", { value: proxiedFetch, configurable: true, writable: true }); } catch { }
    try {
      const NativeReq = native.Request;
      if (typeof NativeReq === "function") {
        const ProxiedRequest = function Request(input, init) {
          const u = typeof input === "string" ? resolveVirtualUrl(input) : input;
          return init !== undefined ? new NativeReq(u, init) : new NativeReq(u);
        };
        ProxiedRequest.prototype = NativeReq.prototype;
        Object.setPrototypeOf(ProxiedRequest, NativeReq);
        Object.defineProperty(win, "Request", { value: ProxiedRequest, configurable: true, writable: true });
      }
    } catch { }
    try { Object.defineProperty(win, "XMLHttpRequest", { value: WispXHR, configurable: true, writable: true }); } catch { }
    try { Object.defineProperty(win, "WebSocket", { value: WispWebSocket, configurable: true, writable: true }); } catch { }
    try {
      if (win.WebAssembly) {
        if (typeof win.WebAssembly.instantiateStreaming === "function") {
          const nativeInst = win.WebAssembly.instantiate.bind(win.WebAssembly);
          win.WebAssembly.instantiateStreaming = async function instantiateStreaming(srcPromise, imports) {
            const resp = await srcPromise;
            const buf = await resp.arrayBuffer();
            return nativeInst(buf, imports);
          };
        }
        if (typeof win.WebAssembly.compileStreaming === "function") {
          const nativeComp = win.WebAssembly.compile.bind(win.WebAssembly);
          win.WebAssembly.compileStreaming = async function compileStreaming(srcPromise) {
            const resp = await srcPromise;
            const buf = await resp.arrayBuffer();
            return nativeComp(buf);
          };
        }
      }
    } catch { }
    try {
      const NativeWorker = win.Worker;
      if (typeof NativeWorker === "function") {
        class WispWorker extends EventTarget {
          constructor(scriptURL, options) {
            super();
            const raw = String(scriptURL || "");
            if (/^(?:blob:|data:)/i.test(raw)) {
              return new NativeWorker(scriptURL, options);
            }
            const abs = resolveVirtualUrl(raw);
            this._real = null;
            this._queue = [];
            this._terminated = false;
            this.onmessage = null;
            this.onerror = null;
            wispRpcFetch(abs, { method: "GET", priority: "high" }).then(async (msg) => {
              if (this._terminated || !msg || msg.status >= 400 || !msg.body) return;
              const code = new TextDecoder().decode(new Uint8Array(msg.body));
              const impMap = {};
              const impRe = /importScripts\s*\(([^)]+)\)/g;
              let im;
              const toFetch = new Set();
              while ((im = impRe.exec(code)) !== null) {
                const strRe = /["']([^"']+)["']/g;
                let sm;
                while ((sm = strRe.exec(im[1])) !== null) {
                  if (sm[1] && !/^(?:blob:|data:)/i.test(sm[1])) toFetch.add(sm[1]);
                }
              }
              await Promise.all(Array.from(toFetch).map(async (rawImp) => {
                try {
                  const impAbs = new URL(rawImp, abs).href;
                  const r = await wispRpcFetch(impAbs, { method: "GET", priority: "high" });
                  if (r && r.status >= 200 && r.status < 400 && r.body) {
                    const txt = new TextDecoder().decode(new Uint8Array(r.body));
                    impMap[rawImp] = txt;
                    impMap[impAbs] = txt;
                  }
                } catch { }
              }));
              const shimHdr = `(function(){var __m=${JSON.stringify(impMap)};var __b=${JSON.stringify(abs)};var __o=self.importScripts;self.importScripts=function(){for(var i=0;i<arguments.length;i++){var u=String(arguments[i]||"");var c=__m[u];if(!c){try{c=__m[new URL(u,__b).href]}catch{}}if(typeof c==="string"){(0,eval)(c)}else if(__o){try{__o.call(self,new URL(u,__b).href)}catch{}}}};})();\n`;
              const blob = new Blob([shimHdr + code], { type: "application/javascript" });
              const bUrl = URL.createObjectURL(blob);
              const w = new NativeWorker(bUrl, options);
              this._real = w;
              w.onmessage = (ev) => {
                if (typeof this.onmessage === "function") { try { this.onmessage(ev); } catch { } }
                this.dispatchEvent(new MessageEvent("message", { data: ev.data }));
              };
              w.onerror = (ev) => {
                if (typeof this.onerror === "function") { try { this.onerror(ev); } catch { } }
                this.dispatchEvent(new Event("error"));
              };
              while (this._queue.length) {
                const item = this._queue.shift();
                try { w.postMessage(item[0], item[1]); } catch { }
              }
            }).catch(() => { });
          }
          postMessage(data, transfer) {
            if (this._terminated) return;
            if (this._real) {
              try { this._real.postMessage(data, transfer); } catch { }
            } else {
              this._queue.push([data, transfer]);
            }
          }
          terminate() {
            this._terminated = true;
            this._queue.length = 0;
            if (this._real) {
              try { this._real.terminate(); } catch { }
              this._real = null;
            }
          }
        }
        Object.defineProperty(win, "Worker", { value: WispWorker, configurable: true, writable: true });
      }
    } catch { }
    try {
      if (win.crypto && !win.crypto.subtle && native.parent && native.parent.crypto && native.parent.crypto.subtle) {
        Object.defineProperty(win.crypto, "subtle", { get: () => native.parent.crypto.subtle, configurable: true });
      }
    } catch { }
    try { Object.defineProperty(win, "open", { value: (u) => { if (u) triggerNavigate(u); return null; }, configurable: true, writable: true }); } catch { }
    try {
      if (win.navigator && win.navigator.sendBeacon) {
        Object.defineProperty(win.navigator, "sendBeacon", {
          value: (u, d) => { proxiedFetch(u, { method: "POST", body: d }).catch(() => { }); return true; },
          configurable: true
        });
      }
    } catch { }

    const dataUrlCache = new Map();

    function u8ToBase64(u8) {
      let bin = "";
      const chunk = 0x8000;
      for (let i = 0; i < u8.length; i += chunk) {
        bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
      }
      return btoa(bin);
    }

    function guessFontMime(urlStr) {
      const clean = String(urlStr || "").split(/[?#]/)[0].toLowerCase();
      if (clean.endsWith(".woff2")) return "font/woff2";
      if (clean.endsWith(".woff")) return "font/woff";
      if (clean.endsWith(".ttf")) return "font/ttf";
      if (clean.endsWith(".otf")) return "font/otf";
      if (clean.endsWith(".eot")) return "application/vnd.ms-fontobject";
      return "";
    }

    function fetchBlobUrl(rawUrl, fallbackMime = "", preferDataForFonts = false, priority = "low") {
      const abs = resolveVirtualUrl(rawUrl);
      if (!abs || isSkippableScheme(abs)) return Promise.resolve(abs);
      const isFontUrl = preferDataForFonts && Boolean(guessFontMime(abs));
      const cache = isFontUrl ? dataUrlCache : blobUrlCache;
      if (cache.has(abs)) return cache.get(abs);
      const p = (async () => {
        const res = await wispRpcFetch(abs, { method: "GET", priority });
        if (res.status >= 400 || !res.body) throw new Error("Asset HTTP " + res.status);
        let ctype = fallbackMime || guessFontMime(abs);
        for (const h of res.headers || []) {
          if (String(h[0]).toLowerCase() === "content-type") {
            const ct = String(h[1]).split(";")[0].trim();
            if (ct) ctype = ct;
            break;
          }
        }
        const u8 = new Uint8Array(res.body);
        if (res.status === 204 || !u8.byteLength) {

          return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
        }
        if (preferDataForFonts && (/^font\/|woff|truetype|opentype|fontobject/i.test(ctype) || isFontUrl)) {
          return `data:${ctype || "font/woff2"};base64,${u8ToBase64(u8)}`;
        }
        return URL.createObjectURL(new Blob([u8], { type: ctype || "application/octet-stream" }));
      })();
      p.catch(() => cache.delete(abs));
      if (cache === blobUrlCache && cache.size >= 90) {
        const oldKey = cache.keys().next().value;
        const oldProm = cache.get(oldKey);
        cache.delete(oldKey);
        if (oldProm && typeof oldProm.then === "function") {
          oldProm.then((u) => {
            if (typeof u === "string" && u.startsWith("blob:")) {
              try { URL.revokeObjectURL(u); } catch { }
            }
          }).catch(() => { });
        }
      }
      cache.set(abs, p);
      return p;
    }

    async function hydrateCssUrls(cssText, cssUrl, depth = 0) {
      if (!cssText) return "";
      let workingCss = String(cssText);

      if (depth < 2) {
        const importRe = /@import\s+(?:url\(\s*)?(['"]?)([^'")\s;]+)\1\s*\)?([^;]*);/gi;
        const imports = [];
        let im;
        while ((im = importRe.exec(workingCss)) !== null) {
          if (im[2] && !isSkippableScheme(im[2])) imports.push({ full: im[0], ref: im[2], media: (im[3] || "").trim() });
        }
        if (imports.length) {
          const importMap = new Map();
          await Promise.all(imports.slice(0, 12).map(async (item) => {
            try {
              const abs = new URL(item.ref, cssUrl).href;
              const msg = await wispRpcFetch(abs, { method: "GET" });
              if (msg.status >= 200 && msg.status < 400 && msg.body) {
                const subCss = new TextDecoder().decode(new Uint8Array(msg.body));
                const rewrittenSub = await hydrateCssUrls(subCss, msg.url || abs, depth + 1);
                importMap.set(item.full, item.media ? `@media ${item.media} { ${rewrittenSub} }` : rewrittenSub);
              }
            } catch { }
          }));
          workingCss = workingCss.replace(importRe, (full) => importMap.get(full) || "");
        }
      }

      const hasWoff2 = /\.woff2(?:[?#"' )]|$)/i.test(workingCss);
      const matches = [];
      const re = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
      let m;
      while ((m = re.exec(workingCss)) !== null) {
        const ref = m[2].trim();
        if (!ref || isSkippableScheme(ref) || /\.(?:eot)(?:[?#]|$)|\.svg#/i.test(ref)) continue;
        if (hasWoff2 && /\.(?:woff|ttf|otf)(?:[?#]|$)/i.test(ref)) continue;
        matches.push(ref);
      }
      if (!matches.length) return workingCss;
      const unique = Array.from(new Set(matches)).slice(0, 250);
      const replacements = new Map();
      const maxConc = 20;
      let cursor = 0;
      await Promise.all(Array.from({ length: Math.min(maxConc, unique.length) }, async () => {
        while (cursor < unique.length) {
          const ref = unique[cursor++];
          try {
            const abs = new URL(ref, cssUrl).href;
            const resolvedAsset = await fetchBlobUrl(abs, "", true);
            replacements.set(ref, resolvedAsset);
          } catch { }
        }
      }));
      const replaced = workingCss.replace(re, (full, q, ref) => {
        const trimmed = ref.trim();
        if (hasWoff2 && /\.(?:woff|ttf|otf)(?:[?#]|$)/i.test(trimmed) || /\.(?:eot)(?:[?#]|$)|\.svg#/i.test(trimmed)) {
          return EMPTY_CSS_DATA;
        }
        const repl = replacements.get(trimmed);
        return repl ? `url("${repl}")` : (isSkippableScheme(trimmed) ? full : EMPTY_CSS_DATA);
      });

      return replaced.replace(/@font-face\s*\{[^}]*\}/gi, (blk) => {
        if (blk.includes(EMPTY_CSS_DATA) && !/url\(["']?(?:data:(?!,)|blob:)/i.test(blk)) {
          return "";
        }
        return blk;
      });
    }

    function stripPendingCssUrls(cssText) {
      return String(cssText || "")
        .replace(/@import\s+(?:url\(\s*)?(['"]?)([^'")\s;]+)\1\s*\)?[^;]*;/gi, "")
        .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (full, q, ref) => {
          const t = ref.trim();
          return isSkippableScheme(t) ? full : EMPTY_CSS_IMG;
        });
    }

    function splitFontFaces(cssText) {
      const fontBlocks = [];
      const rest = String(cssText || "").replace(/@font-face\s*\{[^}]*\}/gi, (blk) => {

        if (/\.\d+\.woff2(?:[?#"' )]|$)/i.test(blk)) return "";
        fontBlocks.push(blk);
        return "";
      });
      return { rest, fontCss: fontBlocks.join("\n") };
    }

    function hydrateCssAsyncWithFonts(rawCss, cssUrl, applyTarget) {
      const { rest, fontCss } = splitFontFaces(rawCss);

      const quickRest = stripPendingCssUrls(rest);
      applyTarget(quickRest);
      if (fontCss && doc.head) {
        hydrateCssUrls(fontCss, cssUrl).then((fixedFonts) => {
          if (!fixedFonts.trim()) return;
          const fStyle = doc.createElement("style");
          native.setAttribute.call(fStyle, "data-wisp-for", "fonts");
          fStyle.textContent = fixedFonts;
          doc.head.appendChild(fStyle);
        }).catch(() => { });
      }
      if (rest !== quickRest || /@import/i.test(rest)) {
        hydrateCssUrls(rest, cssUrl).then((fixedRest) => {
          applyTarget(fixedRest);
        }).catch(() => { });
      }
      return Promise.resolve();
    }

    async function hydrateElementAssets(rootEl, mode = "all") {
      if (!rootEl || typeof rootEl.querySelectorAll !== "function") return;
      const runStyles = mode === "all" || mode === "styles";
      const runMedia = mode === "all" || mode === "media";

      const inlineStyleJobs = [];
      const styleJobs = [];

      if (runStyles) {

        const inlineStyles = rootEl.matches && rootEl.matches("style")
          ? [rootEl]
          : Array.from(rootEl.querySelectorAll("style"));
        for (const st of inlineStyles) {
          if (hydratedEls.has(st)) continue;
          const stashedCss = native.getAttribute.call(st, "data-wisp-css");
          if (native.getAttribute.call(st, "data-wisp-for") && !stashedCss) continue;
          const rawCss = stashedCss || st.textContent || "";
          if (!stashedCss && !rawCss.includes("url(") && !/@import/i.test(rawCss)) continue;
          const cssBase = native.getAttribute.call(st, "data-wisp-css-base") || curBase;
          hydratedEls.add(st);
          inlineStyleJobs.push((async () => {
            try {
              await hydrateCssAsyncWithFonts(rawCss, cssBase, (fixed) => {
                if (st.textContent !== fixed) st.textContent = fixed;
              });
            } catch { }
          })());
        }

        const links = rootEl.matches && rootEl.matches("link[data-wisp-href], link[href]")
          ? [rootEl]
          : Array.from(rootEl.querySelectorAll("link[data-wisp-href], link[href]"));
        for (const link of links) {
          if (hydratedEls.has(link)) continue;
          const rel = (native.getAttribute.call(link, "rel") || "").toLowerCase();
          const rawHref = native.getAttribute.call(link, "data-wisp-href") || (native.linkHref ? native.linkHref.get.call(link) : "");
          if (!rawHref || isSkippableScheme(rawHref)) continue;
          if (!/\bstylesheet\b/.test(rel)) continue;
          hydratedEls.add(link);
          if (native.getAttribute.call(link, "data-wisp-inlined") === "1") {
            link.dispatchEvent(new Event("load"));
            continue;
          }
          const abs = resolveVirtualUrl(rawHref);
          const cssPri = styleJobs.length < 16 ? "high" : "low";
          styleJobs.push((async () => {
            try {
              const msg = await wispRpcFetch(abs, { method: "GET", priority: cssPri });
              if (msg.status >= 200 && msg.status < 400 && msg.body) {
                const css = new TextDecoder().decode(new Uint8Array(msg.body));
                const style = doc.createElement("style");
                native.setAttribute.call(style, "data-wisp-for", abs);
                await hydrateCssAsyncWithFonts(css, msg.url || abs, (fixedCss) => {
                  style.textContent = fixedCss;
                });
                if (link.parentNode) link.parentNode.insertBefore(style, link.nextSibling);
                link.dispatchEvent(new Event("load"));
                return;
              }
            } catch { }
            link.dispatchEvent(new Event("error"));
          })());
        }
      }

      if (runMedia) {
        const media = Array.from(rootEl.querySelectorAll("[data-wisp-src],[data-wisp-poster],img,source,video,audio"));
        if (rootEl.matches && rootEl.matches("img,source,video,audio")) media.unshift(rootEl);
        for (const el of media) {
          if (hydratedEls.has(el)) continue;
          if (el.tagName === "SCRIPT") continue;
          const rawSrc = native.getAttribute.call(el, "data-wisp-src") || native.getAttribute.call(el, "src") || "";
          const rawPoster = native.getAttribute.call(el, "data-wisp-poster") || native.getAttribute.call(el, "poster") || "";
          if (!rawSrc && !rawPoster) continue;
          hydratedEls.add(el);
          if (rawSrc && !isSkippableScheme(rawSrc)) {
            fetchBlobUrl(rawSrc, "", false, "low").then((bUrl) => {
              if (el.tagName === "IMG" && native.imgSrc) native.imgSrc.set.call(el, bUrl);
              else if (el.tagName === "SOURCE" && native.sourceSrc) {
                native.sourceSrc.set.call(el, bUrl);
                if (el.parentElement && typeof el.parentElement.load === "function") {
                  try { el.parentElement.load(); } catch { }
                }
              }
              else if (native.mediaSrc) native.mediaSrc.set.call(el, bUrl);
              else native.setAttribute.call(el, "src", bUrl);
            }).catch(() => { });
          }
          if (rawPoster && !isSkippableScheme(rawPoster) && native.videoPoster) {
            fetchBlobUrl(rawPoster, "", false, "low").then((bUrl) => native.videoPoster.set.call(el, bUrl)).catch(() => { });
          }
        }

        const dynScripts = Array.from(rootEl.querySelectorAll("script[src]"));
        if (rootEl.matches && rootEl.matches("script[src]")) dynScripts.unshift(rootEl);
        for (const sc of dynScripts) {
          if (hydratedEls.has(sc)) continue;
          const srcAttr = native.getAttribute.call(sc, "src");
          if (!srcAttr || isSkippableScheme(srcAttr)) continue;
          hydratedEls.add(sc);
          const abs = resolveVirtualUrl(srcAttr);
          native.setAttribute.call(sc, "data-wisp-src", abs);
          native.removeAttribute.call(sc, "src");
          runDynamicExternalScript(sc, abs);
        }
      }

      if (inlineStyleJobs.length || styleJobs.length) {
        await Promise.allSettled([...inlineStyleJobs, ...styleJobs]);
      }
    }

    native.addEventListener.call(win, "error", (ev) => {
      const msg = ev.message || (ev.error && ev.error.message) || "Script error";
      const src = ev.filename ? `${ev.filename}:${ev.lineno}` : "";
      sendToParent({ type: "debug-error", message: `${msg}${src ? " (" + src + ")" : ""}` });
    });

    native.addEventListener.call(win, "keydown", (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && String(ev.key || "").toLowerCase() === "k") {
        ev.preventDefault();
        ev.stopPropagation();
        try { native.parent.postMessage({ type: "halcyon-toggle-apps" }, "*"); } catch { }
      }
    }, true);

    native.addEventListener.call(win, "unhandledrejection", (ev) => {
      const r = ev.reason;
      const msg = r && r.message ? r.message : String(r || "Unhandled rejection");
      const stk = r && r.stack ? " | " + String(r.stack).split("\n").slice(0, 5).map((x) => x.trim()).join(" <- ") : "";
      sendToParent({ type: "debug-error", message: "Unhandled rejection: " + msg + stk });
    });

    function executeJsCode(code, labelUrl, scriptEl, isModule = false) {
      if (!code) return;
      const prevEl = activeScriptEl;
      activeScriptEl = scriptEl || null;
      try {
        const finalCode = code + (labelUrl ? `\n//# sourceURL=${labelUrl}` : "");
        if (isModule) {
          const bUrl = URL.createObjectURL(new Blob([finalCode], { type: "text/javascript" }));
          return (0, native.eval)(`import(${JSON.stringify(bUrl)})`).catch((err) => {
            sendToParent({ type: "debug-error", message: `Module ${labelUrl}: ${err?.message || err}` });
            console.warn("[wisp-guest] module error:", labelUrl, err);
          });
        }
        (0, native.eval)(finalCode);
      } catch (err) {
        sendToParent({ type: "debug-error", message: `Script ${labelUrl || "inline"}: ${err?.message || err}` });
        console.warn("[wisp-guest] script error:", labelUrl || "inline", err);
      } finally {
        activeScriptEl = prevEl;
      }
    }

    async function runDynamicExternalScript(scriptEl, srcUrl) {
      const abs = resolveVirtualUrl(srcUrl);
      native.setAttribute.call(scriptEl, "data-wisp-src", abs);
      if (isWebmssdkUrl(abs)) {
        if (executedScriptUrls.has(abs)) {
          native.setTimeout(() => scriptEl.dispatchEvent(new Event("load")), 0);
          return;
        }
        executedScriptUrls.add(abs);
      }
      const isMod = (native.getAttribute.call(scriptEl, "type") || "").toLowerCase() === "module";
      try {
        const msg = await wispRpcFetch(abs, { method: "GET", rewriteJs: true, isModule: isMod });
        if (msg.status >= 200 && msg.status < 400 && (typeof msg.code === "string" || msg.body)) {
          const code = typeof msg.code === "string" ? msg.code : new TextDecoder().decode(new Uint8Array(msg.body));
          await executeJsCode(code, msg.url || abs, scriptEl, isMod);
          scriptEl.dispatchEvent(new Event("load"));
          return;
        }
        sendToParent({ type: "debug-error", message: `Dynamic script HTTP ${msg.status}: ${abs}` });
      } catch (err) {
        sendToParent({ type: "debug-error", message: `Dynamic script failed: ${abs} (${err?.message || err})` });
      }
      scriptEl.dispatchEvent(new Event("error"));
    }

    function patchSrcSetter(proto, propName, desc) {
      if (!desc || !desc.set || !desc.get) return;
      try {
        Object.defineProperty(proto, propName, {
          configurable: true,
          get() {
            if (this instanceof HTMLScriptElement) {
              return native.getAttribute.call(this, "data-wisp-src") || native.getAttribute.call(this, "data-wisp-pending-src") || desc.get.call(this);
            }
            if (this instanceof HTMLLinkElement && propName === "href") {
              return native.getAttribute.call(this, "data-wisp-href") || desc.get.call(this);
            }
            return desc.get.call(this);
          },
          set(val) {
            const str = resolveChromeExtUrl(val ?? "");
            if (!str || isSkippableScheme(str)) return desc.set.call(this, str || val);
            if (this instanceof HTMLImageElement || this instanceof HTMLSourceElement || this instanceof HTMLMediaElement) {
              fetchBlobUrl(str).then((bUrl) => desc.set.call(this, bUrl)).catch(() => { });
              return;
            }
            if (this instanceof HTMLLinkElement) {
              const abs = resolveVirtualUrl(str);
              const rel = (native.getAttribute.call(this, "data-wisp-rel") || native.getAttribute.call(this, "rel") || "").toLowerCase();
              native.setAttribute.call(this, "data-wisp-href", abs);
              if (rel.includes("stylesheet")) {
                hydrateElementAssets(this);
                return;
              }
              if (isPassiveLinkRel(rel)) {
                neutralizePassiveLink(this);
                warmDynamicLinkPreload(this, abs);
              }
              return;
            }
            if (this instanceof HTMLScriptElement) {
              const abs = resolveVirtualUrl(str);
              native.setAttribute.call(this, "data-wisp-src", abs);
              hydratedEls.add(this);
              if (this.isConnected) runDynamicExternalScript(this, abs);
              else native.setAttribute.call(this, "data-wisp-pending-src", abs);
              return;
            }
            if (this instanceof HTMLIFrameElement) {
              const absIf = resolveVirtualUrl(str);
              if (/^https:\/\/([^/]+\.)?(hcaptcha\.com|recaptcha\.net|google\.com\/recaptcha|gstatic\.com\/recaptcha|challenges\.cloudflare\.com|stripe\.com)\b/i.test(absIf)) {
                desc.set.call(this, absIf);
              }
              return;
            }
            desc.set.call(this, val);
          }
        });
      } catch { }
    }

    patchSrcSetter(HTMLImageElement.prototype, "src", native.imgSrc);
    patchSrcSetter(HTMLSourceElement.prototype, "src", native.sourceSrc);
    patchSrcSetter(HTMLMediaElement.prototype, "src", native.mediaSrc);
    patchSrcSetter(HTMLVideoElement.prototype, "poster", native.videoPoster);
    patchSrcSetter(HTMLLinkElement.prototype, "href", native.linkHref);
    patchSrcSetter(HTMLScriptElement.prototype, "src", native.scriptSrc);
    patchSrcSetter(HTMLIFrameElement.prototype, "src", native.iframeSrc);

    try {
      const nativeMediaPlay = HTMLMediaElement.prototype.play;
      if (typeof nativeMediaPlay === "function") {
        const blockedMedia = new Set();
        let mediaOverlay = null;
        let mediaOverlayTimer = 0;

        const removeMediaOverlay = () => {
          if (mediaOverlayTimer) {
            native.clearInterval(mediaOverlayTimer);
            mediaOverlayTimer = 0;
          }
          if (mediaOverlay) {
            try { mediaOverlay.remove(); } catch { }
            mediaOverlay = null;
          }
        };

        const syncMediaOverlay = () => {
          for (const m of Array.from(blockedMedia)) {
            if (!m || !m.isConnected || (!m.paused && !m.ended)) blockedMedia.delete(m);
          }
          if (!blockedMedia.size) {
            removeMediaOverlay();
            return;
          }
          const host = doc.body || doc.documentElement;
          if (!host) return;
          let targetRect = null;
          let bestArea = 0;
          for (const m of blockedMedia) {
            if (m.tagName === "VIDEO" && typeof m.getBoundingClientRect === "function") {
              const r = m.getBoundingClientRect();
              const area = r.width * r.height;
              if (r.width >= 60 && r.height >= 40 && r.bottom > 0 && r.right > 0 && r.top < win.innerHeight && r.left < win.innerWidth && area > bestArea) {
                bestArea = area;
                targetRect = r;
              }
            }
          }
          if (!mediaOverlay) {
            const btn = doc.createElement("button");
            btn.type = "button";
            btn.setAttribute("data-halcyon-media-overlay", "1");
            btn.textContent = "\u25B6 Click to play";
            btn.style.cssText = "position:fixed;z-index:2147483647;display:flex;align-items:center;gap:8px;padding:10px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.22);background:rgba(15,17,22,.78);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);color:#f3f4f6;font:600 13px/1 system-ui,-apple-system,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.45);cursor:pointer;transform:translate(-50%,-50%);transition:transform .15s ease,background .15s ease;user-select:none;";
            native.addEventListener.call(btn, "click", (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              unlockBlockedMedia();
            });
            host.appendChild(btn);
            mediaOverlay = btn;
            mediaOverlayTimer = native.setInterval(syncMediaOverlay, 250);
          }
          if (targetRect) {
            const cx = Math.max(80, Math.min(win.innerWidth - 80, targetRect.left + targetRect.width / 2));
            const cy = Math.max(36, Math.min(win.innerHeight - 36, targetRect.top + targetRect.height / 2));
            mediaOverlay.style.left = cx + "px";
            mediaOverlay.style.top = cy + "px";
            mediaOverlay.style.bottom = "";
            mediaOverlay.style.transform = "translate(-50%,-50%)";
          } else {
            mediaOverlay.style.left = "50%";
            mediaOverlay.style.top = "";
            mediaOverlay.style.bottom = "20px";
            mediaOverlay.style.transform = "translateX(-50%)";
          }
        };

        const unlockBlockedMedia = () => {
          if (!blockedMedia.size) return;
          const list = Array.from(blockedMedia);
          blockedMedia.clear();
          removeMediaOverlay();
          for (const m of list) {
            if (m && m.isConnected && m.paused) {
              try {
                const res = nativeMediaPlay.call(m);
                if (res && typeof res.catch === "function") res.catch(() => { });
              } catch { }
            }
          }
        };

        native.addEventListener.call(win, "keydown", (ev) => {
          if (blockedMedia.size && (ev.key === " " || ev.key === "Enter")) unlockBlockedMedia();
        }, true);

        HTMLMediaElement.prototype.play = function () {
          const mediaEl = this;
          const p = nativeMediaPlay.call(mediaEl);
          if (p && typeof p.then === "function") {
            return p.catch((err) => {
              try {
                const name = err && err.name ? String(err.name) : "";
                const msg = err && err.message ? String(err.message) : "";
                if (name === "NotAllowedError" || /not allowed|user didn't interact|autoplay/i.test(msg)) {
                  blockedMedia.add(mediaEl);
                  native.addEventListener.call(mediaEl, "playing", () => {
                    blockedMedia.delete(mediaEl);
                    try { syncMediaOverlay(); } catch { }
                  }, { once: true });
                  syncMediaOverlay();
                }
              } catch { }
              throw err;
            });
          }
          return p;
        };
      }
    } catch { }

    try {
      Element.prototype.getAttribute = function (name) {
        const low = String(name).toLowerCase();
        if (low === "src" && this instanceof HTMLScriptElement) {
          const ws = native.getAttribute.call(this, "data-wisp-src") || native.getAttribute.call(this, "data-wisp-pending-src");
          if (ws) return ws;
        }
        if (low === "href" && this instanceof HTMLLinkElement) {
          const wh = native.getAttribute.call(this, "data-wisp-href");
          if (wh) return wh;
        }
        if (low === "rel" && this instanceof HTMLLinkElement) {
          const wr = native.getAttribute.call(this, "data-wisp-rel");
          if (wr) return wr;
        }
        return native.getAttribute.call(this, name);
      };
      Element.prototype.setAttribute = function (name, val) {
        const low = String(name).toLowerCase();
        const str = String(val ?? "");
        if (this instanceof HTMLLinkElement && low === "rel") {
          if (isPassiveLinkRel(str)) {
            native.setAttribute.call(this, "data-wisp-rel", str);
            const r = native.setAttribute.call(this, "rel", "wisp-preload");
            const wh = native.getAttribute.call(this, "data-wisp-href");
            if (wh) warmDynamicLinkPreload(this, wh);
            return r;
          }
          native.removeAttribute.call(this, "data-wisp-rel");
        }
        if ((low === "src" || low === "href" || low === "poster") && !isSkippableScheme(str)) {
          if (this instanceof HTMLImageElement || this instanceof HTMLMediaElement || this instanceof HTMLSourceElement) {
            fetchBlobUrl(str).then((bUrl) => native.setAttribute.call(this, low, bUrl)).catch(() => { });
            return;
          }
          if (this instanceof HTMLLinkElement && low === "href") {
            const abs = resolveVirtualUrl(str);
            native.setAttribute.call(this, "data-wisp-href", abs);
            const rel = (native.getAttribute.call(this, "data-wisp-rel") || native.getAttribute.call(this, "rel") || "").toLowerCase();
            if (rel.includes("stylesheet")) {
              hydrateElementAssets(this);
            } else if (isPassiveLinkRel(rel)) {
              neutralizePassiveLink(this);
              warmDynamicLinkPreload(this, abs);
            }
            return;
          }
          if (this instanceof HTMLScriptElement && low === "src") {
            const abs = resolveVirtualUrl(str);
            native.setAttribute.call(this, "data-wisp-src", abs);
            hydratedEls.add(this);
            if (this.isConnected) runDynamicExternalScript(this, abs);
            else native.setAttribute.call(this, "data-wisp-pending-src", abs);
            return;
          }
          if (this instanceof HTMLIFrameElement && low === "src") {
            const absIf = resolveVirtualUrl(String(val || ""));
            if (/^https:\/\/([^/]+\.)?(hcaptcha\.com|recaptcha\.net|google\.com\/recaptcha|gstatic\.com\/recaptcha|challenges\.cloudflare\.com|stripe\.com)\b/i.test(absIf)) {
              return native.setAttribute.call(this, name, absIf);
            }
            return;
          }
        }
        return native.setAttribute.call(this, name, val);
      };
    } catch { }

    function resolveAnchorTargetUrl(anchor) {
      const rawHref = native.getAttribute.call(anchor, "href");
      if (!rawHref || rawHref.startsWith("#") || /^javascript:/i.test(rawHref)) return "";
      let resolved = resolveVirtualUrl(rawHref);
      try {
        const u = new URL(resolved);
        if (!/^https?:$/i.test(u.protocol)) return "";
        if (u.hostname.endsWith("duckduckgo.com") && u.pathname === "/l/") {
          const uddg = u.searchParams.get("uddg");
          if (uddg && /^https?:/i.test(uddg)) resolved = uddg;
        }
      } catch {
        return "";
      }
      return resolved;
    }

    native.docAddEventListener.call(doc, "click", (ev) => {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      const path = ev.composedPath ? ev.composedPath() : [ev.target];
      for (const node of path) {
        if (node && node.tagName === "A") {
          const rawHref = native.getAttribute.call(node, "href");
          if (!rawHref) return;
          if (rawHref.startsWith("#")) return;
          if (/^javascript:/i.test(rawHref)) {
            ev.preventDefault();
            return;
          }
          ev.preventDefault();
          const resolved = resolveAnchorTargetUrl(node) || resolveVirtualUrl(rawHref);
          triggerNavigate(resolved);
          return;
        }
      }
    }, false);

    let hoverPrefetchTimer = 0;
    let lastHoverUrl = "";
    const prefetchedHrefSet = new Set();
    const triggerPrefetchDoc = (url) => {
      if (!url || url === curUrl || prefetchedHrefSet.has(url)) return;
      prefetchedHrefSet.add(url);
      if (prefetchedHrefSet.size > 60) prefetchedHrefSet.clear();
      sendToParent({ type: "prefetch-doc", url });
    };
    native.docAddEventListener.call(doc, "pointerover", (ev) => {
      const target = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
      if (!target) return;
      const resolved = resolveAnchorTargetUrl(target);
      if (!resolved || resolved === curUrl || prefetchedHrefSet.has(resolved)) return;
      if (hoverPrefetchTimer) native.clearTimeout(hoverPrefetchTimer);
      lastHoverUrl = resolved;
      hoverPrefetchTimer = native.setTimeout(() => {
        hoverPrefetchTimer = 0;
        triggerPrefetchDoc(lastHoverUrl);
      }, 55);
    }, { passive: true });
    native.docAddEventListener.call(doc, "pointerdown", (ev) => {
      if (ev.button !== 0) return;
      const target = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
      if (!target) return;
      triggerPrefetchDoc(resolveAnchorTargetUrl(target));
    }, { passive: true });
    native.docAddEventListener.call(doc, "pointerout", (ev) => {
      if (hoverPrefetchTimer && ev.target && ev.target.closest && ev.target.closest("a[href]")) {
        native.clearTimeout(hoverPrefetchTimer);
        hoverPrefetchTimer = 0;
      }
    }, { passive: true });

    function submitProxiedForm(form, submitter) {
      if (!form || form.tagName !== "FORM") return;
      const actionAttr = native.getAttribute.call(form, "action") || curUrl;
      const actionUrl = resolveVirtualUrl(actionAttr);
      const method = (native.getAttribute.call(form, "method") || "GET").toUpperCase();
      const fd = new FormData(form);
      if (submitter && submitter.name) {
        fd.append(submitter.name, submitter.value || "");
      }
      if (method === "GET") {
        const u = new URL(actionUrl);
        for (const [k, v] of fd.entries()) {
          if (typeof v === "string") u.searchParams.append(k, v);
        }
        triggerNavigate(u.href, { method: "GET" });
      } else {
        const params = new URLSearchParams();
        for (const [k, v] of fd.entries()) {
          if (typeof v === "string") params.append(k, v);
        }
        triggerNavigate(actionUrl, {
          method,
          body: params.toString(),
          contentType: "application/x-www-form-urlencoded"
        });
      }
    }

    native.docAddEventListener.call(doc, "submit", (ev) => {
      if (ev.defaultPrevented) return;
      const form = ev.target;
      if (!form || form.tagName !== "FORM") return;
      ev.preventDefault();
      submitProxiedForm(form, ev.submitter || null);
    }, false);

    try {
      if (win.HTMLFormElement && win.HTMLFormElement.prototype) {
        win.HTMLFormElement.prototype.submit = function submit() {
          submitProxiedForm(this, null);
        };
        win.HTMLFormElement.prototype.requestSubmit = function requestSubmit(submitter) {
          const ev = new Event("submit", { bubbles: true, cancelable: true });
          if (submitter) {
            try { Object.defineProperty(ev, "submitter", { value: submitter }); } catch {}
          }
          if (this.dispatchEvent(ev)) {
            submitProxiedForm(this, submitter || null);
          }
        };
      }
    } catch {}

    async function bootGuestPage() {
      const obs = new MutationObserver((muts) => {
        for (const m of muts) {
          for (const added of m.addedNodes) {
            if (added.nodeType !== 1) continue;
            if (added.tagName === "SCRIPT") {
              const pSrc = native.getAttribute.call(added, "data-wisp-pending-src");
              if (pSrc) {
                native.removeAttribute.call(added, "data-wisp-pending-src");
                runDynamicExternalScript(added, pSrc);
                continue;
              }
            }
            hydrateElementAssets(added).catch(() => { });
          }
        }
      });
      if (doc.documentElement) {
        obs.observe(doc.documentElement, { childList: true, subtree: true });
      }

      const scriptPrefetch = new Map();
      for (const s of init.scripts || []) {
        if (s.src && !s.nomodule) {
          const isMod = String(s.type).toLowerCase() === "module";
          const fetchSc = async () => {
            for (let attempt = 0; attempt < 3; attempt++) {
              try {
                const msg = await wispRpcFetch(s.src, { method: "GET", rewriteJs: true, isModule: isMod, priority: "high" });
                if (msg.status >= 200 && msg.status < 400) {
                  if (typeof msg.code === "string") return msg.code;
                  if (msg.body) return new TextDecoder().decode(new Uint8Array(msg.body));
                }
                if (msg.status >= 400 && msg.status < 500) return null;
              } catch { }
              if (attempt < 2) await new Promise((r) => native.setTimeout(r, 300 * (attempt + 1)));
            }
            return null;
          };
          scriptPrefetch.set(s.id, fetchSc());
        }
      }

      if (Array.isArray(init.extensions) && init.extensions.length) {
        const beforeScripts = new Set(doc.querySelectorAll("script"));
        applyGuestExtensions(init.extensions, "start");
        const addedBlobScripts = Array.from(doc.querySelectorAll("script")).filter((sc) => {
          if (beforeScripts.has(sc)) return false;
          const src = native.getAttribute.call(sc, "src") || sc.src || "";
          return /^blob:/i.test(src);
        });
        if (addedBlobScripts.length) {
          await Promise.race([
            Promise.allSettled(addedBlobScripts.map((sc) => new Promise((res) => {
              sc.addEventListener("load", res, { once: true });
              sc.addEventListener("error", res, { once: true });
            }))),
            new Promise((r) => native.setTimeout(r, 1500))
          ]);
        }
        const crxNames = init.extensions.filter((e) => e && e.id && !e.id.startsWith("__hal_")).map((e) => e.id);
        if (crxNames.length) {
          sendToParent({ type: "debug-log", message: `Extensions (document_start): ${crxNames.join(", ")} (blob scripts: ${addedBlobScripts.length})` });
        }
      }

      sendToParent({ type: "debug-log", message: `Guest DOM ready. Hydrating CSS & ${(init.scripts || []).length} scripts...` });
      await Promise.race([
        hydrateElementAssets(doc, "styles"),
        new Promise((r) => native.setTimeout(r, 45))
      ]);
      hydrateElementAssets(doc, "media").catch(() => { });

      const deferList = [];
      const asyncList = [];
      for (const s of init.scripts || []) {
        if (s.nomodule) continue;
        const placeholderEl = doc.querySelector(`script[data-wisp-script="${s.id}"]`);
        const isMod = String(s.type).toLowerCase() === "module";
        const runItem = async () => {
          if (s.src && isWebmssdkUrl(s.src)) {
            if (executedScriptUrls.has(s.src)) {
              if (placeholderEl) placeholderEl.dispatchEvent(new Event("load"));
              return;
            }
            executedScriptUrls.add(s.src);
          }
          const code = s.src ? await scriptPrefetch.get(s.id) : s.code;
          if (typeof code === "string" && code.length) {
            await executeJsCode(code, s.src || curUrl, placeholderEl, isMod);
            if (s.src && placeholderEl) {
              const hadHandler = typeof placeholderEl.onload === "function";
              placeholderEl.dispatchEvent(new Event("load"));
              if (!hadHandler) {
                const olAttr = native.getAttribute.call(placeholderEl, "onload");
                if (olAttr) {
                  try { (new win.Function("event", olAttr)).call(placeholderEl, new Event("load")); } catch { }
                }
              }
            }
          }
        };
        if (isMod || s.defer) {
          deferList.push(runItem);
        } else if (s.async && s.src) {
          asyncList.push(runItem());
        } else {
          await runItem();
        }
      }
      for (const runDefer of deferList) {
        await runDefer();
      }

      readyStateStr = "interactive";
      native.dispatchEvent.call(doc, new Event("readystatechange"));
      native.dispatchEvent.call(doc, new Event("DOMContentLoaded", { bubbles: true }));
      if (Array.isArray(init.extensions) && init.extensions.length) {
        applyGuestExtensions(init.extensions, "all");
      }
      sendToParent({ type: "interactive", url: curUrl, title: doc.title || "" });
      await Promise.allSettled(asyncList);
      readyStateStr = "complete";
      native.dispatchEvent.call(doc, new Event("readystatechange"));
      native.dispatchEvent.call(win, new Event("load"));

      sendToParent({ type: "ready", url: curUrl, title: doc.title || "" });

      if (init.metaRefresh && init.metaRefresh.url) {
        native.setTimeout(() => triggerNavigate(init.metaRefresh.url), Math.max(50, (init.metaRefresh.delay || 0) * 1000));
      }
    }

    if (doc.readyState === "loading") {
      native.docAddEventListener.call(doc, "DOMContentLoaded", () => { bootGuestPage(); }, { once: true });
    } else {
      bootGuestPage();
    }
  }

  const GUEST_BOOTSTRAP_SOURCE = "(" + wispGuestMain.toString() + ")();";

  function resolveSafeUrl(raw, base) {
    try {
      return new URL(String(raw), base).href;
    } catch {
      return String(raw || "");
    }
  }

  function isJavascriptScriptType(typeStr) {
    const clean = String(typeStr || "").split(";")[0].trim().toLowerCase();
    if (!clean) return true;
    return clean === "module" || /^(?:application|text)\/(?:x-)?(?:javascript|ecmascript)$/.test(clean) || /^text\/javascript1\.[0-5]$/.test(clean);
  }

  async function prepareHtmlForDocument(html, finalUrl, token, referrerUrl) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    let docBaseUrl = finalUrl;
    const baseEl = doc.querySelector("base[href]");
    if (baseEl) {
      docBaseUrl = resolveSafeUrl(baseEl.getAttribute("href"), finalUrl);
    }
    doc.querySelectorAll("base").forEach((b) => b.remove());

    let metaRefresh = null;
    doc.querySelectorAll("meta[http-equiv]").forEach((m) => {
      const equiv = (m.getAttribute("http-equiv") || "").trim().toLowerCase();
      if (equiv === "content-security-policy" || equiv === "content-security-policy-report-only" || equiv === "x-frame-options") {
        m.remove();
      } else if (equiv === "refresh") {
        if (m.closest("noscript")) {
          m.remove();
          return;
        }
        const content = m.getAttribute("content") || "";
        const match = /^\s*(\d+)\s*(?:;\s*url\s*=\s*(.+))?$/i.exec(content);
        if (match && match[2]) {
          let target = match[2].trim();
          if ((target.startsWith('"') && target.endsWith('"')) || (target.startsWith("'") && target.endsWith("'"))) {
            target = target.slice(1, -1);
          }
          metaRefresh = { delay: Number(match[1]) || 0, url: resolveSafeUrl(target, docBaseUrl) };
        }
        m.remove();
      }
    });

    const scripts = [];
    const inlineRewriteJobs = [];
    doc.querySelectorAll("script").forEach((sc) => {
      const t = sc.getAttribute("type") || "";
      if (!isJavascriptScriptType(t)) return;
      const id = String(scripts.length);
      const srcAttr = sc.getAttribute("src");
      const rawCode = srcAttr ? "" : (sc.textContent || "");
      const isMod = String(t).split(";")[0].trim().toLowerCase() === "module";
      const entry = {
        id,
        src: srcAttr ? resolveSafeUrl(srcAttr, docBaseUrl) : null,
        code: rawCode,
        type: t,
        async: sc.hasAttribute("async"),
        defer: sc.hasAttribute("defer"),
        nomodule: sc.hasAttribute("nomodule")
      };
      scripts.push(entry);
      if (!srcAttr && rawCode.trim()) {
        inlineRewriteJobs.push(
          rewriteJsWithScramjet(rawCode, finalUrl, docBaseUrl, isMod).then((rw) => {
            entry.code = rw;
          })
        );
      }
      if (entry.src) {
        sc.setAttribute("data-wisp-src", entry.src);
      }
      sc.removeAttribute("src");
      sc.removeAttribute("integrity");
      sc.removeAttribute("nonce");
      sc.setAttribute("type", "application/x-wisp");
      sc.setAttribute("data-wisp-script", id);
      sc.textContent = "";
    });

    const stripPendingCssForFirstPaint = (cssText) => {
      return String(cssText || "")
        .replace(/@import\s+(?:url\(\s*(['"]?)([^'")]+)\1\s*\)|(['"])([^'"]+)\3)[^;]*;/gi, "")
        .replace(/@font-face\s*\{[^}]*\}/gi, "")
        .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (full, q, ref) => {
          const t = ref.trim();
          return (!t || /^(?:data:|blob:|about:|#)/i.test(t)) ? full : 'url("data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7")';
        });
    };

    const prewarmCssImports = (cssText, cssBaseUrl) => {
      const reImp = /@import\s+(?:url\(\s*(['"]?)([^'")]+)\1\s*\)|(['"])([^'"]+)\3)/gi;
      let m;
      let count = 0;
      while ((m = reImp.exec(cssText)) !== null && count < 6) {
        const raw = (m[2] || m[4] || "").trim();
        if (!raw || /^(?:data:|blob:|about:)/i.test(raw)) continue;
        const abs = resolveSafeUrl(raw, cssBaseUrl);
        if (abs && /^https?:/i.test(abs) && !isBlockedNoiseUrl(abs)) {
          count++;
          fetchSubresource({
            url: abs,
            method: "GET",
            headers: [],
            referrer: cssBaseUrl,
            rewriteJs: false,
            priority: "high",
            token
          }).catch(() => { });
        }
      }
    };

    const stylesheetEntries = [];
    const preloadedUrls = [];
    doc.querySelectorAll("link[href]").forEach((lnk) => {
      const rel = (lnk.getAttribute("rel") || "").toLowerCase();
      if (/\b(preload|prefetch|modulepreload)\b/.test(rel)) {
        const absPre = resolveSafeUrl(lnk.getAttribute("href"), docBaseUrl);
        const asAttr = (lnk.getAttribute("as") || "").toLowerCase();
        if (absPre && /^https?:/i.test(absPre) && !isBlockedNoiseUrl(absPre)) {
          const isModPre = /\bmodulepreload\b/.test(rel);
          if (isModPre || asAttr === "script") {
            preloadedUrls.push({ url: absPre, rewriteJs: true, isModule: isModPre, priority: "high" });
          } else if (asAttr === "style") {
            preloadedUrls.push({ url: absPre, rewriteJs: false, isModule: false, priority: "high" });
          } else if (asAttr === "font" || asAttr === "image") {
            preloadedUrls.push({ url: absPre, rewriteJs: false, isModule: false, priority: "low" });
          }
        }
        lnk.remove();
        return;
      }
      if (/\b(icon|shortcut|apple-touch-icon|manifest|preconnect|dns-prefetch|search|canonical|alternate)\b/.test(rel) && !/\bstylesheet\b/.test(rel)) {
        lnk.remove();
        return;
      }
      if (/\bstylesheet\b/.test(rel)) {
        const absCss = resolveSafeUrl(lnk.getAttribute("href"), docBaseUrl);
        if (absCss && /^https?:/i.test(absCss)) stylesheetEntries.push({ lnk, absCss });
        lnk.setAttribute("data-wisp-href", absCss);
        lnk.removeAttribute("href");
        lnk.removeAttribute("integrity");
        lnk.removeAttribute("nonce");
      }
    });

    const cssInlineJobs = [];
    const cssDecoder = new TextDecoder();
    for (const item of stylesheetEntries.slice(0, 16)) {
      const job = fetchSubresource({
        url: item.absCss,
        method: "GET",
        headers: [],
        referrer: finalUrl,
        rewriteJs: false,
        priority: "high",
        token
      }).then((res) => {
        if (!res || !res.entry || res.entry.status < 200 || res.entry.status >= 400 || !res.entry.bodyBytes) return;
        item.rawCss = cssDecoder.decode(res.entry.bodyBytes);
        item.finalCssUrl = res.entry.url || item.absCss;
        if (/@import/i.test(item.rawCss)) prewarmCssImports(item.rawCss, item.finalCssUrl);
      }).catch(() => { });
      cssInlineJobs.push(job);
    }

    for (const pItem of preloadedUrls.slice(0, 12)) {
      fetchSubresource({
        url: pItem.url,
        method: "GET",
        headers: [],
        referrer: finalUrl,
        rewriteJs: pItem.rewriteJs,
        isModule: pItem.isModule,
        priority: pItem.priority,
        token
      }).catch(() => { });
    }

    for (const s of scripts) {
      if (s.src && !s.nomodule && /^https?:/i.test(s.src)) {
        const isMod = String(s.type).split(";")[0].trim().toLowerCase() === "module";
        fetchSubresource({
          url: s.src,
          method: "GET",
          headers: [],
          referrer: finalUrl,
          rewriteJs: true,
          isModule: isMod,
          priority: "high",
          token
        }).catch(() => { });
      }
    }

    const waitJobs = [];
    if (inlineRewriteJobs.length) waitJobs.push(Promise.all(inlineRewriteJobs));
    if (cssInlineJobs.length) {
      waitJobs.push(Promise.race([
        Promise.allSettled(cssInlineJobs),
        new Promise((r) => setTimeout(r, 400))
      ]));
    }
    if (waitJobs.length) await Promise.all(waitJobs);

    for (const item of stylesheetEntries) {
      if (typeof item.rawCss !== "string" || !item.lnk.parentNode) continue;
      const st = doc.createElement("style");
      st.setAttribute("data-wisp-for", item.absCss);
      const needsHydrate = item.rawCss.includes("url(") || /@import|@font-face/i.test(item.rawCss);
      if (needsHydrate) {
        st.setAttribute("data-wisp-css", item.rawCss);
        st.setAttribute("data-wisp-css-base", item.finalCssUrl || item.absCss);
        st.textContent = stripPendingCssForFirstPaint(item.rawCss);
      } else {
        st.textContent = item.rawCss;
      }
      item.lnk.setAttribute("data-wisp-inlined", "1");
      item.lnk.parentNode.insertBefore(st, item.lnk.nextSibling);
    }

    const earlyImgUrls = [];
    doc.querySelectorAll("img,source,video,audio").forEach((el) => {
      const src = el.getAttribute("src");
      if (src && !/^(?:data:|blob:|about:)/i.test(src)) {
        const absMedia = resolveSafeUrl(src, docBaseUrl);
        el.setAttribute("data-wisp-src", absMedia);
        el.removeAttribute("src");
        if (el.tagName === "IMG" && earlyImgUrls.length < 12 && /^https?:/i.test(absMedia) && !isBlockedNoiseUrl(absMedia)) {
          earlyImgUrls.push(absMedia);
        }
      }
      const srcset = el.getAttribute("srcset");
      if (srcset) {
        const firstSrc = srcset.split(",")[0].trim().split(/\s+/)[0];
        if (firstSrc && !el.hasAttribute("data-wisp-src") && !/^(?:data:|blob:)/i.test(firstSrc)) {
          const absFirst = resolveSafeUrl(firstSrc, docBaseUrl);
          el.setAttribute("data-wisp-src", absFirst);
          if (el.tagName === "IMG" && earlyImgUrls.length < 12 && /^https?:/i.test(absFirst) && !isBlockedNoiseUrl(absFirst)) {
            earlyImgUrls.push(absFirst);
          }
        }
        el.removeAttribute("srcset");
      }
      const poster = el.getAttribute("poster");
      if (poster && !/^(?:data:|blob:)/i.test(poster)) {
        el.setAttribute("data-wisp-poster", resolveSafeUrl(poster, docBaseUrl));
        el.removeAttribute("poster");
      }
    });

    for (const imgUrl of earlyImgUrls) {
      fetchSubresource({
        url: imgUrl,
        method: "GET",
        headers: [],
        referrer: finalUrl,
        rewriteJs: false,
        priority: "low",
        token
      }).catch(() => { });
    }

    doc.querySelectorAll("iframe[src]").forEach((ifr) => {
      ifr.setAttribute("data-wisp-iframe-src", resolveSafeUrl(ifr.getAttribute("src"), docBaseUrl));
      ifr.removeAttribute("src");
    });

    doc.querySelectorAll("style").forEach((st) => {
      if (st.hasAttribute("data-wisp-for")) return;
      const css = st.textContent || "";
      if (css.includes("url(") || /@import|@font-face/i.test(css)) {
        st.setAttribute("data-wisp-css", css);
        st.textContent = stripPendingCssForFirstPaint(css);
      }
    });

    doc.querySelectorAll("a[ping]").forEach((a) => a.removeAttribute("ping"));

    const head = doc.head || doc.insertBefore(doc.createElement("head"), doc.body || doc.documentElement.firstChild);
    const baseTag = doc.createElement("base");
    baseTag.setAttribute("href", docBaseUrl);

    const initScript = doc.createElement("script");
    const initPayload = {
      token,
      url: finalUrl,
      baseUrl: docBaseUrl,
      cookies: cookieJar.getCookieString(new URL(finalUrl), false),
      storage: getOriginStorageSnapshot(finalUrl),
      userAgent: getCleanUserAgent(),
      referrer: /^https?:\/\//i.test(referrerUrl || "") ? referrerUrl : "",
      scripts,
      metaRefresh,
      extensions: typeof window.__HALCYON_GET_ACTIVE_EXTS === "function" ? window.__HALCYON_GET_ACTIVE_EXTS(finalUrl) : []
    };
    initScript.textContent = `window.__WISP_INIT__=${JSON.stringify(initPayload).replace(/<\//g, "<\\/")};`;

    const guestScript = doc.createElement("script");
    guestScript.textContent = GUEST_BOOTSTRAP_SOURCE.replace(/<\/script/gi, "<\\/script");

    head.insertBefore(guestScript, head.firstChild);
    head.insertBefore(initScript, head.firstChild);
    head.insertBefore(baseTag, head.firstChild);

    return "<!doctype html>\n" + doc.documentElement.outerHTML;
  }

  let activeSession = null;
  const sessionsByToken = new Map();
  const sessionsByFrame = new WeakMap();

  function teardownOneSession(sess) {
    if (!sess) return;
    if (sess.reqControllers) {
      for (const ac of sess.reqControllers.values()) {
        try { ac.abort(new Error("Session navigated")); } catch { }
      }
      sess.reqControllers.clear();
    }
    if (sess.sockets) {
      for (const sock of sess.sockets.values()) {
        try { if (sock && typeof sock.close === "function") sock.close(1000, "Navigate"); } catch { }
      }
      sess.sockets.clear();
    }
    if (sess.port) {
      try { sess.port.close(); } catch { }
    }
    sessionsByToken.delete(sess.token);
    if (sess.frameEl && sessionsByFrame.get(sess.frameEl) === sess) {
      sessionsByFrame.delete(sess.frameEl);
      if (sess.frameEl.__halcyonBlobUrl) {
        const b = sess.frameEl.__halcyonBlobUrl;
        sess.frameEl.__halcyonBlobUrl = null;
        setTimeout(() => { try { URL.revokeObjectURL(b); } catch { } }, 1500);
      }
    }
    if (activeSession === sess) activeSession = null;
  }

  function cleanupSession(targetFrame) {
    if (targetFrame) {
      const existing = sessionsByFrame.get(targetFrame);
      if (existing) teardownOneSession(existing);
      return;
    }
    for (const sess of Array.from(sessionsByToken.values())) {
      teardownOneSession(sess);
    }
    sessionsByToken.clear();
    activeSession = null;
  }

  function renderErrorHtml(targetUrl, errMsg) {
    const safeUrl = String(targetUrl).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
    const safeErr = String(errMsg || "Connection failed").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
    return `<!doctype html><html><head><meta charset="utf-8"><style>
      *{box-sizing:border-box;margin:0;padding:0}
      body{min-height:100vh;display:flex;align-items:center;justify-content:center;background:#111215;color:#e5e7eb;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;padding:24px;-webkit-font-smoothing:antialiased}
      .card{width:min(420px,92vw);background:#16181d;border:1px solid #2b2e36;border-radius:8px;padding:22px 24px}
      h2{margin:0 0 6px;font-size:15px;font-weight:600;color:#f3f4f6;letter-spacing:-0.01em}
      p{margin:0 0 12px;color:#8b909a;font-size:12px;line-height:1.5;word-break:break-word}
      code{display:block;background:#0e1014;border:1px solid #23252c;padding:9px 11px;border-radius:6px;color:#d1d5db;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;margin-bottom:16px;white-space:pre-wrap;word-break:break-word}
      button{border:1px solid #2b2e36;border-radius:6px;padding:7px 14px;background:#1a1c21;color:#d1d5db;font-size:12px;font-weight:500;font-family:inherit;cursor:pointer}
      button:hover{background:#23262d;border-color:#3f4451;color:#fff}
</style></head><body><div class="card">
      <h2>Couldn't load page</h2>
      <p>${safeUrl}</p>
      <code>${safeErr}</code>
      <button type="button" onclick="parent.postMessage({type:'halcyon-navigate',url:${JSON.stringify(targetUrl)}},'*')">Try again</button>
    </div></body></html>`;
  }

  const REQUEST_CONCURRENCY = 96;
  const LOW_PRIORITY_CONCURRENCY = 56;
  let activeRequestSlots = 0;
  let activeLowSlots = 0;
  const requestQueues = { high: [], normal: [], low: [] };

  function dequeueNextRequest() {
    const hi = requestQueues.high.shift();
    if (hi) return { resolve: hi, isLow: false };
    const norm = requestQueues.normal.shift();
    if (norm) return { resolve: norm, isLow: false };
    if (activeLowSlots < LOW_PRIORITY_CONCURRENCY) {
      const lo = requestQueues.low.shift();
      if (lo) return { resolve: lo, isLow: true };
    }
    return null;
  }

  function classifyRequestPriority(msg) {
    if (msg.rewriteJs || msg.priority === "high") return "high";
    const u = String(msg.url || "");
    if (/\.css(?:[?#]|$)/i.test(u) || /\/youtubei\/v1\//i.test(u)) return "high";
    if (msg.priority === "low" || /\.googlevideo\.com\/videoplayback\b/i.test(u)) return "low";
    if (/\.(?:woff2?|ttf|otf|eot|ico|png|jpe?g|gif|webp|svg)(?:[?#]|$)/i.test(u) || /:\/\/external-content\.duckduckgo\.com\//i.test(u)) {
      return "low";
    }
    return "normal";
  }

  async function withRequestSlot(fn, priority = "normal") {
    const isLow = priority === "low";
    if (activeRequestSlots >= REQUEST_CONCURRENCY || (isLow && activeLowSlots >= LOW_PRIORITY_CONCURRENCY)) {
      const q = requestQueues[priority] || requestQueues.normal;
      await new Promise((resolve) => q.push(resolve));
    } else {
      activeRequestSlots++;
      if (isLow) activeLowSlots++;
    }
    try {
      return await fn();
    } finally {
      if (isLow) activeLowSlots = Math.max(0, activeLowSlots - 1);
      const next = dequeueNextRequest();
      if (next) {
        if (next.isLow) activeLowSlots++;
        next.resolve();
      } else {
        activeRequestSlots = Math.max(0, activeRequestSlots - 1);
      }
    }
  }

  const MAX_STATIC_CACHE_BYTES = 96 * 1024 * 1024;
  const MAX_STATIC_ENTRY_BYTES = 64 * 1024 * 1024;
  const MAX_IDB_CACHE_BYTES = 512 * 1024 * 1024;
  const IDB_DB_NAME = "hal_proxy_cache_v1";
  const IDB_STORE_NAME = "assets";
  const IDB_META_STORE_NAME = "meta";
  const IDB_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

  const staticAssetCache = new Map();
  let staticAssetCacheBytes = 0;

  let idbPromise = null;
  let idbDb = null;
  const idbKnownMap = new Map();
  let idbApproxBytes = 0;

  function ensureIdbReady() {
    if (idbDb) return Promise.resolve(idbDb);
    if (idbPromise) return idbPromise;
    if (typeof indexedDB === "undefined") return Promise.resolve(null);

    idbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
            db.createObjectStore(IDB_STORE_NAME, { keyPath: "key" });
          }
          if (!db.objectStoreNames.contains(IDB_META_STORE_NAME)) {
            db.createObjectStore(IDB_META_STORE_NAME, { keyPath: "key" });
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          idbDb = db;
          try {
            const tx = db.transaction(IDB_META_STORE_NAME, "readonly");
            const getAllReq = tx.objectStore(IDB_META_STORE_NAME).getAll();
            getAllReq.onsuccess = () => {
              const items = getAllReq.result || [];
              let total = 0;
              for (const item of items) {
                if (item && item.key) {
                  const sz = Number(item.size) || 0;
                  idbKnownMap.set(item.key, { size: sz, ts: Number(item.ts) || 0 });
                  total += sz;
                }
              }
              idbApproxBytes = total;
              resolve(db);
            };
            getAllReq.onerror = () => resolve(db);
          } catch {
            resolve(db);
          }
        };
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return idbPromise;
  }

  function idbDeleteKeys(keys) {
    if (!idbDb || !keys || !keys.length) return Promise.resolve();
    return new Promise((resolve) => {
      try {
        const tx = idbDb.transaction([IDB_STORE_NAME, IDB_META_STORE_NAME], "readwrite");
        const assets = tx.objectStore(IDB_STORE_NAME);
        const metaStore = tx.objectStore(IDB_META_STORE_NAME);
        for (const k of keys) {
          const m = idbKnownMap.get(k);
          if (m) {
            idbApproxBytes = Math.max(0, idbApproxBytes - m.size);
            idbKnownMap.delete(k);
          }
          assets.delete(k);
          metaStore.delete(k);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async function idbGetAsset(key) {
    try {
      await ensureIdbReady();
      if (!idbDb || !idbKnownMap.has(key)) return null;
      const meta = idbKnownMap.get(key);
      if (meta && Date.now() - meta.ts > IDB_MAX_AGE_MS) {
        idbDeleteKeys([key]).catch(() => { });
        return null;
      }
      const rec = await new Promise((resolve) => {
        try {
          const tx = idbDb.transaction(IDB_STORE_NAME, "readonly");
          const req = tx.objectStore(IDB_STORE_NAME).get(key);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      if (!rec || Date.now() - rec.ts > IDB_MAX_AGE_MS) {
        if (rec) idbDeleteKeys([key]).catch(() => { });
        return null;
      }
      const bodyBytes = rec.bodyBytes
        ? (rec.bodyBytes instanceof Uint8Array ? rec.bodyBytes : new Uint8Array(rec.bodyBytes))
        : null;
      const codeStr = typeof rec.codeStr === "string" ? rec.codeStr : null;
      const entry = {
        status: rec.status,
        statusText: rec.statusText || "",
        url: rec.url,
        redirected: Boolean(rec.redirected),
        headers: rec.headers || [],
        bodyBytes,
        codeStr,
        size: Number(rec.size) || (codeStr ? codeStr.length : (bodyBytes ? bodyBytes.byteLength : 0))
      };
      putCachedStaticAsset(key, entry);
      return entry;
    } catch {
      return null;
    }
  }

  async function idbPutAsset(key, entry) {
    try {
      await ensureIdbReady();
      if (!idbDb) return;
      const recSize = entrySizeBytes(entry);
      if (!recSize || recSize > MAX_STATIC_ENTRY_BYTES) return;
      const now = Date.now();
      const prevMeta = idbKnownMap.get(key);
      if (prevMeta) {
        idbApproxBytes = Math.max(0, idbApproxBytes - prevMeta.size);
      }
      if (idbApproxBytes + recSize > MAX_IDB_CACHE_BYTES && idbKnownMap.size > 0) {
        const targetCap = Math.floor(MAX_IDB_CACHE_BYTES * 0.85);
        const entries = Array.from(idbKnownMap.entries()).sort((a, b) => a[1].ts - b[1].ts);
        const evictKeys = [];
        let simBytes = idbApproxBytes;
        for (const [k, m] of entries) {
          if (simBytes + recSize <= targetCap) break;
          if (k === key) continue;
          evictKeys.push(k);
          simBytes = Math.max(0, simBytes - m.size);
        }
        if (evictKeys.length) await idbDeleteKeys(evictKeys);
      }
      const cleanHeaders = Array.from(entry.headers || [], (p) => [String(p[0]), String(p[1])]);
      const rec = {
        key,
        status: entry.status,
        statusText: entry.statusText || "",
        url: entry.url,
        redirected: Boolean(entry.redirected),
        headers: cleanHeaders,
        bodyBytes: typeof entry.codeStr === "string" ? null : entry.bodyBytes,
        codeStr: typeof entry.codeStr === "string" ? entry.codeStr : null,
        size: recSize,
        ts: now
      };
      await new Promise((resolve) => {
        try {
          const tx = idbDb.transaction([IDB_STORE_NAME, IDB_META_STORE_NAME], "readwrite");
          tx.objectStore(IDB_STORE_NAME).put(rec);
          tx.objectStore(IDB_META_STORE_NAME).put({ key, size: recSize, ts: now });
          idbKnownMap.set(key, { size: recSize, ts: now });
          idbApproxBytes += recSize;
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        } catch {
          resolve();
        }
      });
    } catch { }
  }

  const TRANSPARENT_PNG_BYTES = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1,
    0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 11, 73, 68, 65, 84,
    120, 156, 99, 96, 0, 2, 0, 0, 5, 0, 1, 13, 10, 45, 180, 0, 0, 0, 0, 73, 69,
    78, 68, 174, 66, 96, 130
  ]);

  function isFaviconUrl(urlStr) {
    const u = String(urlStr || "");
    return /\.ico(?:[?#]|$)/i.test(u) || /:\/\/external-content\.duckduckgo\.com\/ip3\//i.test(u);
  }

  function isStaticCacheableUrl(urlStr) {
    const u = String(urlStr || "");
    return /\.(?:js|mjs|cjs|css|woff2?|ttf|otf|svg|png|jpe?g|gif|webp|avif|ico|bmp|cur|wasm|json|data|pck|unityweb|mem|bin|bundle|pak|ogg|mp3|wav|m4a|glb|gltf|atlas|fnt|br|gz)(?:[?#]|$)/i.test(u) ||
      /\/(?:s\/desktop|s\/player|s\/_\/ytmainappweb|w\/load\.php|static\/|dist\/|assets\/|chunks?\/|bundles?\/)\b|truffled\.lol\/games\/|fonts\.(?:gstatic|googleapis)\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|github\.githubassets\.com|ttwstatic\.com|tiktokcdn|abs\.twimg\.com|i\.ytimg\.com|yt3\.ggpht\.com|upload\.wikimedia\.org|external-content\.duckduckgo\.com\/(?:iu|ip3|assets)\/|rbxcdn\.com/i.test(u);
  }

  function isStaticCacheableContentType(ct) {
    const c = String(ct || "").toLowerCase();
    return /^(?:application\/wasm|application\/(?:x-)?javascript|text\/javascript|text\/css|image\/|font\/|audio\/)/.test(c);
  }

  function canCacheResponse(headers, size) {
    if (!size || size <= 0 || size > MAX_STATIC_ENTRY_BYTES) return false;
    if (getHeaderValue(headers, "set-cookie")) return false;
    const cc = getHeaderValue(headers, "cache-control").toLowerCase();
    if (!cc) return true;
    if (/\bno-store\b/.test(cc)) return false;
    if (/\bprivate\b/.test(cc) && /\bno-cache\b/.test(cc)) return false;
    if (/\bmax-age=0\b/.test(cc) && /\bno-cache\b/.test(cc)) return false;
    return true;
  }

  function entrySizeBytes(entry) {
    if (!entry) return 0;
    if (typeof entry.codeStr === "string") return entry.codeStr.length * 2;
    return entry.bodyBytes ? entry.bodyBytes.byteLength : 0;
  }

  function getStaticCacheKey(msg) {
    const prefix = msg.rewriteJs ? (msg.isModule ? "mod:" : "js:") : "raw:";
    return prefix + String(msg.url || "");
  }

  function getCachedStaticAsset(key) {
    const entry = staticAssetCache.get(key);
    if (!entry) return null;
    staticAssetCache.delete(key);
    staticAssetCache.set(key, entry);
    return entry;
  }

  function putCachedStaticAsset(key, entry) {
    const len = entrySizeBytes(entry);
    if (!len || len > MAX_STATIC_ENTRY_BYTES) return;
    const prev = staticAssetCache.get(key);
    if (prev) {
      staticAssetCacheBytes -= entrySizeBytes(prev);
      staticAssetCache.delete(key);
    }
    while (staticAssetCacheBytes + len > MAX_STATIC_CACHE_BYTES && staticAssetCache.size > 0) {
      const oldestKey = staticAssetCache.keys().next().value;
      const oldest = staticAssetCache.get(oldestKey);
      staticAssetCache.delete(oldestKey);
      staticAssetCacheBytes -= entrySizeBytes(oldest);
    }
    staticAssetCache.set(key, entry);
    staticAssetCacheBytes += len;
  }

  const RE_GV_BAIT = /^https?:\/\/rr\d+---sn-[a-z0-9-]+\.googlevideo\.com\/videoplayback\b/i;
  const RE_GV_CTIER = /[?&]ctier=L(?:&|$)/;
  const RE_GV_EXPIRE = /[?&]expire=(\d+)/;
  const RE_GV_DUR = /[?&]dur=(\d+)/;
  const RE_NOISE_GEN204 = /\/generate_204(?:[?#]|$)/i;
  const RE_NOISE_YT = /^https?:\/\/(?:www\.|m\.)?youtube\.com\/(?:ptracking|pagead\/|ad_companion\b|api\/stats\/|youtubei\/v1\/log_event(?:[?#]|$))/i;
  const RE_NOISE_GPLAY = /^https?:\/\/play\.google\.com\/log\b/i;
  const RE_NOISE_HOSTS = /^https?:\/\/(?:[\w-]+\.)?(?:doubleclick\.net|googlesyndication\.com|google-analytics\.com|googletagmanager\.com|googleadservices\.com|adservice\.google\.com|scorecardresearch\.com|quantserve\.com|clarity\.ms|hotjar\.com|improving\.duckduckgo\.com|bat\.bing\.com|ads-twitter\.com|mon\.tiktokv\.com|mcs-va\.tiktokv\.com|browser-intake-datadoghq\.com|adnxs\.com|criteo\.(?:com|net)|taboola\.com|outbrain\.com|pubmatic\.com|rubiconproject\.com|openx\.net|amazon-adsystem\.com|adsrvr\.org|fullstory\.com|newrelic\.com|nr-data\.net|bugsnag\.com|rollbar\.com|heapanalytics\.com|posthog\.com)\//i;
  const RE_NOISE_TELEM = /^https?:\/\/(?:[\w-]+\.)?(?:sentry\.io\/api\/|segment\.io\/v1\/|mixpanel\.com\/track|amplitude\.com\/2\/httpapi|connect\.facebook\.net\/signals\/|cloudflareinsights\.com\/cdn-cgi\/rum)/i;

  function isGooglevideoBaitUrl(urlStr) {
    const u = String(urlStr || "");
    if (!u.includes("googlevideo.com") || !RE_GV_BAIT.test(u)) return false;
    if (RE_GV_CTIER.test(u)) return true;
    const expMatch = RE_GV_EXPIRE.exec(u);
    if (expMatch && Number(expMatch[1]) > Math.floor(Date.now() / 1000) + 2592000) return true;
    const durMatch = RE_GV_DUR.exec(u);
    return Boolean(durMatch && Number(durMatch[1]) > 1000000);
  }

  function isBlockedNoiseUrl(urlStr) {
    if (window.__HALCYON_ADBLOCK_ON === false) return false;
    const u = String(urlStr || "");
    if (u.includes("googlevideo.com") && isGooglevideoBaitUrl(u)) return true;
    if (RE_NOISE_GEN204.test(u)) return true;
    if (u.includes("youtube.com") && RE_NOISE_YT.test(u)) return true;
    if (u.includes("play.google.com") && RE_NOISE_GPLAY.test(u)) return true;
    if (RE_NOISE_HOSTS.test(u)) return true;
    if (RE_NOISE_TELEM.test(u)) return true;
    return false;
  }

  const inFlightRequests = new Map();
  const MAX_PREFETCHED_DOCS = 6;
  const prefetchedDocs = new Map();

  function hasRangeHeader(rawHeaders) {
    if (!rawHeaders) return false;
    if (rawHeaders instanceof Headers) return rawHeaders.has("range");
    if (Array.isArray(rawHeaders)) {
      return rawHeaders.some((p) => p && String(p[0]).toLowerCase() === "range");
    }
    if (typeof rawHeaders === "object") {
      return Object.keys(rawHeaders).some((k) => k.toLowerCase() === "range");
    }
    return false;
  }

  async function fetchSubresource(opts) {
    const reqMethod = String(opts.method || "GET").toUpperCase();
    const isIdempotent = reqMethod === "GET" || reqMethod === "HEAD";
    const isRange = hasRangeHeader(opts.headers);
    const cacheKey = reqMethod === "GET" && !isRange ? getStaticCacheKey(opts) : "";
    const urlCacheable = cacheKey ? isStaticCacheableUrl(opts.url) : false;

    if (cacheKey) {
      const ramHit = getCachedStaticAsset(cacheKey);
      if (ramHit) return { entry: ramHit, fromCache: true };

      const idbHit = await idbGetAsset(cacheKey);
      if (idbHit) return { entry: idbHit, fromCache: true };
    }

    const canLookup = isIdempotent && !opts.body && !hasRangeHeader(opts.headers);
    const canStore = canLookup && !opts.signal;
    const inFlightScope = (reqMethod === "GET" && urlCacheable) ? "static" : (opts.token || "global");
    const inFlightKey = canLookup
      ? `${inFlightScope}:${reqMethod}:${opts.rewriteJs ? (opts.isModule ? "mod:" : "js:") : "raw:"}${opts.url}`
      : "";
    if (inFlightKey && inFlightRequests.has(inFlightKey)) {
      const shared = inFlightRequests.get(inFlightKey);
      if (!opts.signal) return shared;
      if (opts.signal.aborted) throw new DOMException("Aborted", "AbortError");
      return await new Promise((resolve, reject) => {
        const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
        opts.signal.addEventListener("abort", onAbort, { once: true });
        shared.then(
          (v) => { opts.signal.removeEventListener("abort", onAbort); resolve(v); },
          (e) => { opts.signal.removeEventListener("abort", onAbort); reject(e); }
        );
      });
    }

    const runWork = (async () => {
      const isVideoPlayback = /\.googlevideo\.com\/videoplayback\b/i.test(String(opts.url || ""));
      const isLargeAsset = isVideoPlayback || /\.(?:data|wasm|pck|love|unityweb|br|gz|pak|bin|obb|zip|rar|7z|mp4|webm|ogg|mp3|wav|m4a|flac|swf|nes|gba|nds|n64|z64|iso|rom|wad|pk3|blob)(?:[?#]|$)/i.test(String(opts.url || ""));
      const priority = isLargeAsset
        ? "low"
        : ((opts.priority && opts.priority !== "normal") ? opts.priority : classifyRequestPriority(opts));
      const lane = (isLargeAsset || priority === "low") ? "bulk" : "fast";
      const timeoutMs = isLargeAsset ? 150000 : (opts.rewriteJs ? 90000 : (isFaviconUrl(opts.url) ? 4500 : 30000));
      const sessToken = opts.token;

      const res = await withRequestSlot(async () => {
        if (opts.signal && opts.signal.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }
        if (sessToken && !sessionsByToken.has(sessToken)) {
          throw new Error("Request cancelled (page navigated)");
        }
        const runOnce = () => wispRequest(opts.url, {
          method: reqMethod,
          headers: opts.headers || [],
          body: opts.body,
          redirect: opts.redirect || "follow",
          referrer: opts.referrer,
          sendOrigin: Boolean(opts.sendOrigin),
          signal: opts.signal,
          timeoutMs,
          lane,
          maxAttempts: isLargeAsset ? 3 : 2
        });
        try {
          const firstRes = await runOnce();
          if (firstRes && firstRes.status === 416 && isRange) {
            const stripRange = (hdrs) => {
              if (!hdrs) return [];
              if (hdrs instanceof Headers) {
                const out = [];
                hdrs.forEach((v, k) => { if (k.toLowerCase() !== "range") out.push([k, v]); });
                return out;
              }
              if (Array.isArray(hdrs)) return hdrs.filter((p) => p && String(p[0]).toLowerCase() !== "range");
              if (typeof hdrs === "object") return Object.entries(hdrs).filter(([k]) => k.toLowerCase() !== "range");
              return [];
            };
            return await wispRequest(opts.url, {
              method: reqMethod,
              headers: stripRange(opts.headers),
              body: opts.body,
              redirect: opts.redirect || "follow",
              referrer: opts.referrer,
              sendOrigin: Boolean(opts.sendOrigin),
              signal: opts.signal,
              timeoutMs,
              lane
            });
          }
          return firstRes;
        } catch (err) {
          if (opts.signal && opts.signal.aborted) throw err;
          const errText = String(err && err.message || err);
          try {
            const u = new URL(opts.url);
            if (isIdempotent && /^rr\d+---sn-[a-z0-9-]+\.googlevideo\.com$/i.test(u.hostname) &&
              /error code (?:6|7|35|51|52|56|60)\b|hyper_util::|Hyper client:|Hyper:|IncompleteMessage|connection closed before message completed|Connect,|tls handshake|UnexpectedEof|resolve|connect|dns/i.test(errText) &&
              (!sessToken || sessionsByToken.has(sessToken))) {
              u.hostname = "redirector.googlevideo.com";
              debugLog(`googlevideo node unreachable (${errText.slice(0, 60)}); retrying via ${u.hostname}`);
              return await wispRequest(u.href, {
                method: reqMethod,
                headers: opts.headers || [],
                redirect: opts.redirect || "follow",
                referrer: opts.referrer,
                sendOrigin: Boolean(opts.sendOrigin),
                signal: opts.signal,
                timeoutMs: 30000,
                lane
              });
            }
          } catch (fallbackErr) {
            if (fallbackErr !== err) debugLog(`googlevideo fallback failed: ${String(fallbackErr && fallbackErr.message || fallbackErr).slice(0, 120)}`);
            throw fallbackErr;
          }
          const isSafeApiPost = reqMethod === "POST" && /\/youtubei\/v1\/(?:browse|next|search|guide|player|reel\/reel_item_watch|reel\/reel_watch_sequence|updated_metadata|get_watch)|\/api\//i.test(String(opts.url || ""));
          const isTransientErr = /timed out|timeout|abort|Reset|SendRequest|ChannelClosed|Wisp|WebSocket|UnexpectedEof|Body read|Hyper:|IncompleteMessage|connection closed before message completed/i.test(errText);
          const canRetryDrop = isIdempotent || (isSafeApiPost && (!isLaneSocketHealthy(lane) || /Reset|SendRequest|ChannelClosed|Wisp|WebSocket|UnexpectedEof|Body read|Hyper:|IncompleteMessage|connection closed before message completed/i.test(errText)));
          if (canRetryDrop && isTransientErr && (!opts.signal || !opts.signal.aborted) && (!sessToken || sessionsByToken.has(sessToken))) {
            debugLog(`Retrying ${reqMethod} ${opts.url} after ${errText.slice(0, 60)}`);
            if (!isLaneSocketHealthy(lane)) await getWispTransport(lane).catch(() => { });
            return await runOnce();
          }
          throw err;
        }
      }, priority);

      let codeStr = null;
      let bodyBytes = res.bodyBytes;
      if (opts.rewriteJs && res.status >= 200 && res.status < 400 && bodyBytes && bodyBytes.byteLength) {
        const rawCode = new TextDecoder().decode(bodyBytes);
        codeStr = await rewriteJsWithScramjet(rawCode, res.finalUrl || opts.url, opts.referrer || res.finalUrl || opts.url, Boolean(opts.isModule));
        bodyBytes = null;
      }

      const entry = {
        status: res.status,
        statusText: res.statusText || "",
        url: res.finalUrl || opts.url,
        redirected: Boolean(res.redirected),
        headers: res.headers,
        bodyBytes,
        codeStr,
        hadSetCookie: Boolean(res.hadSetCookie),
        size: typeof codeStr === "string" ? codeStr.length : (bodyBytes ? bodyBytes.byteLength : 0)
      };

      const rawSize = typeof codeStr === "string" ? codeStr.length * 2 : (bodyBytes ? bodyBytes.byteLength : 0);
      if (cacheKey && res.status === 200 && (urlCacheable || isStaticCacheableContentType(getHeaderValue(res.headers, "content-type"))) && canCacheResponse(res.headers, rawSize)) {
        putCachedStaticAsset(cacheKey, entry);
        idbPutAsset(cacheKey, entry).catch(() => { });
      }

      return { entry, fromCache: false };
    })();

    if (inFlightKey && canStore) {
      inFlightRequests.set(inFlightKey, runWork);
      runWork.finally(() => {
        if (inFlightRequests.get(inFlightKey) === runWork) {
          inFlightRequests.delete(inFlightKey);
        }
      }).catch(() => { });
    }
    return runWork;
  }

  function postAssetResponse(port, reqId, entry) {
    let cookies = null;
    try {
      const docUrl = activeSession && activeSession.currentUrl;
      if (docUrl && (entry.hadSetCookie || getHeaderValue(entry.headers, "set-cookie"))) {
        cookies = cookieJar.getCookieString(new URL(docUrl), false);
      }
    } catch { }
    if (typeof entry.codeStr === "string") {
      port.postMessage({
        type: "response",
        id: reqId,
        status: entry.status,
        statusText: entry.statusText,
        url: entry.url,
        redirected: entry.redirected,
        headers: entry.headers,
        cookies,
        code: entry.codeStr
      });
      return;
    }
    const bytes = entry.bodyBytes || new Uint8Array(0);
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    port.postMessage({
      type: "response",
      id: reqId,
      status: entry.status,
      statusText: entry.statusText,
      url: entry.url,
      redirected: entry.redirected,
      headers: entry.headers,
      cookies,
      body: ab
    }, [ab]);
  }

  function installSessionPortHandler(frameEl, token) {
    const ch = new MessageChannel();
    const hostPort = ch.port1;
    const guestPort = ch.port2;
    const activeReqControllers = new Map();
    const sessionSockets = new Map();

    const sendFaviconFallback = (reqId, reqUrl) => {
      const pngAb = TRANSPARENT_PNG_BYTES.buffer.slice(
        TRANSPARENT_PNG_BYTES.byteOffset,
        TRANSPARENT_PNG_BYTES.byteOffset + TRANSPARENT_PNG_BYTES.byteLength
      );
      hostPort.postMessage({
        type: "response",
        id: reqId,
        status: 200,
        statusText: "OK",
        url: reqUrl,
        redirected: false,
        headers: [["content-type", "image/png"]],
        cookies: null,
        body: pngAb
      }, [pngAb]);
    };

    hostPort.onmessage = async (ev) => {
      const sess = sessionsByToken.get(token);
      if (!sess) return;
      const msg = ev.data;
      if (!msg || typeof msg !== "object") return;

      if (msg.type === "debug-log") {
        debugLog(msg.message);
        return;
      }
      if (msg.type === "debug-error") {
        debugError(msg.message);
        return;
      }
      if (msg.type === "page-info") {
        frameEl.__pageInfo = { title: String(msg.title || "").slice(0, 300), icon: /^(https?:|blob:|data:image\/)/i.test(msg.icon || "") ? String(msg.icon) : "" };
        try { frameEl.ownerDocument.defaultView.dispatchEvent(new CustomEvent("halcyon-page-info", { detail: frameEl })); } catch { }
        return;
      }
      if (msg.type === "interactive") {
        if (typeof window.finishProgress === "function") window.finishProgress(); try { frameEl?.ownerDocument?.defaultView?.finishProgress?.(); } catch {}
        return;
      }
      if (msg.type === "ready") {
        if (typeof window.finishProgress === "function") window.finishProgress(); try { frameEl?.ownerDocument?.defaultView?.finishProgress?.(); } catch {}
        debugStatus(`Loaded ${msg.url || ""} (${msg.title || "untitled"})`);
        return;
      }

      if (msg.type === "prefetch-doc" && typeof msg.url === "string") {
        if (!/^https?:\/\//i.test(msg.url) || isBlockedNoiseUrl(msg.url)) return;
        const now = Date.now();
        const existing = prefetchedDocs.get(msg.url);
        if (existing && now - existing.ts < 30000) return;
        if (prefetchedDocs.size >= MAX_PREFETCHED_DOCS) {
          const oldestKey = prefetchedDocs.keys().next().value;
          if (oldestKey) prefetchedDocs.delete(oldestKey);
        }
        const promise = wispRequest(msg.url, {
          method: "GET",
          headers: [["accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"]],
          referrer: sess.currentUrl || "",
          lane: "bulk",
          timeoutMs: 12000
        }).then((res) => {

          try {
            if (res && res.status >= 200 && res.status < 400 && res.bodyBytes && res.bodyBytes.byteLength < 1024 * 1024) {
              const ct = getHeaderValue(res.headers, "content-type").toLowerCase();
              if (!ct || ct.includes("html")) {
                const snippet = new TextDecoder().decode(res.bodyBytes.subarray(0, Math.min(res.bodyBytes.byteLength, 65536)));
                const baseHref = res.finalUrl || msg.url;
                const reLink = /<link\b[^>]*rel=["']?[^"'>]*stylesheet[^>]*>/gi;
                let lm, warmed = 0;
                while ((lm = reLink.exec(snippet)) !== null && warmed < 6) {
                  const hm = /href=["']([^"']+)["']/i.exec(lm[0]);
                  if (!hm || !hm[1] || /^(?:data:|blob:)/i.test(hm[1])) continue;
                  const cssAbs = resolveSafeUrl(hm[1], baseHref);
                  if (cssAbs && /^https?:/i.test(cssAbs) && !isBlockedNoiseUrl(cssAbs)) {
                    warmed++;
                    fetchSubresource({
                      url: cssAbs,
                      method: "GET",
                      headers: [],
                      referrer: baseHref,
                      rewriteJs: false,
                      priority: "low"
                    }).catch(() => { });
                  }
                }
              }
            }
          } catch { }
          return res;
        }).catch(() => null);
        prefetchedDocs.set(msg.url, { promise, ts: now });
        return;
      }

      if (msg.type === "cancel" && msg.id) {
        const ac = activeReqControllers.get(msg.id);
        if (ac) {
          activeReqControllers.delete(msg.id);
          try { ac.abort(new DOMException("Aborted", "AbortError")); } catch { }
        }
        return;
      }

      if (msg.type === "request") {
        const reqMethod = String(msg.method || "GET").toUpperCase();
        const isIdempotent = reqMethod === "GET" || reqMethod === "HEAD";

        if (isBlockedNoiseUrl(msg.url)) {
          const emptyBuf = new ArrayBuffer(0);
          hostPort.postMessage({
            type: "response",
            id: msg.id,
            status: 204,
            statusText: "No Content",
            url: msg.url,
            redirected: false,
            headers: [],
            cookies: null,
            body: emptyBuf
          }, [emptyBuf]);
          return;
        }

        const reqAc = new AbortController();
        activeReqControllers.set(msg.id, reqAc);
        try {
          const { entry, fromCache } = await fetchSubresource({
            url: msg.url,
            method: reqMethod,
            headers: msg.headers || [],
            body: msg.body,
            redirect: msg.redirect || "follow",
            referrer: msg.referrer,
            sendOrigin: Boolean(msg.sendOrigin),
            rewriteJs: Boolean(msg.rewriteJs),
            isModule: Boolean(msg.isModule),
            priority: msg.priority,
            signal: reqAc.signal,
            token
          });
          if (reqAc.signal.aborted || !sessionsByToken.has(token)) return;

          if (entry.status >= 400) {
            if (isIdempotent && isFaviconUrl(msg.url)) {
              sendFaviconFallback(msg.id, entry.url || msg.url);
              return;
            }
            let errDetail = "";
            if (isDebugMode() && entry.bodyBytes && entry.bodyBytes.byteLength) {
              const ct = getHeaderValue(entry.headers, "content-type").toLowerCase();
              if (!ct || /json|text|xml|html/.test(ct)) {
                errDetail = " -> " + new TextDecoder().decode(entry.bodyBytes.subarray(0, 220)).replace(/\s+/g, " ").trim();
              }
            }
            const isBenignProbe =
              (entry.status === 403 && /^https?:\/\/[^/]*\.tiktokcdn\.com\/?$/i.test(String(msg.url || ""))) ||
              (entry.status === 404 && /\/service\/2\/abtest_config\b/i.test(String(msg.url || "")));
            if (isBenignProbe) {
              debugLog(`${reqMethod} ${msg.url} -> ${entry.status} (ignored probe)`);
            } else {
              debugError(`HTTP ${entry.status} on ${msg.url}${errDetail}`);
            }
          } else if (!fromCache) {
            const byteLen = typeof entry.codeStr === "string" ? entry.codeStr.length : (entry.bodyBytes ? entry.bodyBytes.byteLength : 0);
            debugLog(`${reqMethod} ${msg.url} -> ${entry.status} (${byteLen} B)`);
          }

          postAssetResponse(hostPort, msg.id, entry);
        } catch (err) {
          if (reqAc.signal.aborted || !sessionsByToken.has(token)) return;
          if (isIdempotent && isFaviconUrl(msg.url)) {
            sendFaviconFallback(msg.id, msg.url);
            return;
          }
          debugError(`${reqMethod} ${msg.url}: ${err && err.message ? err.message : String(err)}`);
          hostPort.postMessage({
            type: "request-error",
            id: msg.id,
            error: err && err.message ? err.message : String(err)
          });
        } finally {
          activeReqControllers.delete(msg.id);
        }
      } else if (msg.type === "cookie") {
        try {
          cookieJar.setCookie(msg.value, new URL(msg.url), true);
        } catch { }
      } else if (msg.type === "storage-sync") {
        applyOriginStorageOp(msg.origin, msg.op, msg.key, msg.val);
      } else if (msg.type === "navigate") {
        renderStandaloneProxyPage(frameEl, msg.url, true, {
          method: msg.method || "GET",
          body: msg.body || null,
          contentType: msg.contentType || ""
        });
      } else if (msg.type === "history" && msg.url) {
        sess.currentUrl = msg.url;
        if (!frameEl.hidden && !(frameEl.dataset && frameEl.dataset.halcyonGame)) {
          const addrEl = (frameEl?.ownerDocument || document).getElementById("address");
          if (addrEl) addrEl.value = msg.url;
        }
        try { window.dispatchEvent(new CustomEvent("halcyon-frame-url", { detail: { frameEl, url: msg.url } })); } catch { }
        if (standaloneHistory[standaloneHistIdx] !== msg.url) {
          standaloneHistory.splice(standaloneHistIdx + 1);
          standaloneHistory.push(msg.url);
          standaloneHistIdx = standaloneHistory.length - 1;
        }
      } else if (msg.type === "history-nav") {
        if (msg.dir < 0 && standaloneHistIdx > 0) {
          standaloneHistIdx--;
          renderStandaloneProxyPage(frameEl, standaloneHistory[standaloneHistIdx], false);
        } else if (msg.dir > 0 && standaloneHistIdx < standaloneHistory.length - 1) {
          standaloneHistIdx++;
          renderStandaloneProxyPage(frameEl, standaloneHistory[standaloneHistIdx], false);
        }
      } else if (msg.type === "websocket") {
        try {
          const transport = await getWispTransport();
          const wsUrl = new URL(msg.url);
          const wsReqUrl = new URL(wsUrl.href.replace(/^ws/i, "http"));
          const wsHeaders = normalizeRequestHeaders([], wsReqUrl, msg.referrer || sess.currentUrl || "", "GET", "always");
          const pair = transport.connect(
            wsUrl,
            msg.protocols || [],
            wsHeaders,
            () => hostPort.postMessage({ type: "ws-open", id: msg.id }),
            (data) => {
              if (data instanceof ArrayBuffer) {
                const copy = data.slice(0);
                hostPort.postMessage({ type: "ws-message", id: msg.id, data: copy }, [copy]);
              } else if (ArrayBuffer.isView(data)) {
                const copy = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
                hostPort.postMessage({ type: "ws-message", id: msg.id, data: copy }, [copy]);
              } else {
                hostPort.postMessage({ type: "ws-message", id: msg.id, data });
              }
            },
            (code, reason) => {
              sessionSockets.delete(msg.id);
              hostPort.postMessage({ type: "ws-close", id: msg.id, code, reason });
            },
            () => {
              sessionSockets.delete(msg.id);
              hostPort.postMessage({ type: "ws-error", id: msg.id });
            }
          );
          sessionSockets.set(msg.id, { send: pair[0], close: pair[1] });
        } catch {
          hostPort.postMessage({ type: "ws-error", id: msg.id });
        }
      } else if (msg.type === "ws-send") {
        const sock = sessionSockets.get(msg.id);
        if (sock) sock.send(msg.data);
      } else if (msg.type === "ws-close") {
        const sock = sessionSockets.get(msg.id);
        if (sock) {
          sessionSockets.delete(msg.id);
          sock.close(msg.code || 1000, msg.reason || "");
        }
      }
    };

    return { hostPort, guestPort, reqControllers: activeReqControllers, sockets: sessionSockets };
  }

  const wiredHostWindows = new WeakSet();
  function handleWispReadyMessage(ev) {
    if (!ev.data || ev.data.type !== "wisp-ready" || !ev.data.token) return;
    const sess = sessionsByToken.get(ev.data.token);
    if (!sess) return;
    if (ev.source === sess.frameEl.contentWindow && !sess.portSent) {
      sess.portSent = true;
      ev.source.postMessage({
        type: "wisp-port",
        token: sess.token
      }, "*", [sess.guestPort]);
    }
  }
  function wireHostWindow(frameEl) {
    const hw = frameEl?.ownerDocument?.defaultView || window;
    if (hw && !wiredHostWindows.has(hw)) {
      try {
        hw.addEventListener("message", handleWispReadyMessage);
        wiredHostWindows.add(hw);
      } catch { }
    }
    return hw;
  }
  window.addEventListener("message", handleWispReadyMessage);
  wiredHostWindows.add(window);

  const SITE_BOX = "allow-scripts allow-forms allow-modals allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-downloads allow-presentation allow-orientation-lock";
  async function writeHtmlIntoIframe(frameEl, htmlStr) {
    frameEl.__pageInfo = null;
    frameEl.removeAttribute("srcdoc");
    // websites run in a box: no access to Halcyon's storage, accounts or pages. They talk to the engine through their own message port only.
    frameEl.setAttribute("sandbox", SITE_BOX);
    const hw = wireHostWindow(frameEl);
    const urlApi = (hw && hw.URL && typeof hw.URL.createObjectURL === "function") ? hw.URL : URL;
    const prevBlobUrl = frameEl.__halcyonBlobUrl || null;
    const prevUrlApi = frameEl.__halcyonBlobUrlApi || URL;
    const blob = new Blob([htmlStr], { type: "text/html;charset=utf-8" });
    const nextBlobUrl = urlApi.createObjectURL(blob);
    frameEl.__halcyonBlobUrl = nextBlobUrl;
    frameEl.__halcyonBlobUrlApi = urlApi;
    frameEl.src = nextBlobUrl;
    if (prevBlobUrl) {
      setTimeout(() => {
        try { prevUrlApi.revokeObjectURL(prevBlobUrl); } catch { }
      }, 5000);
    }
  }

  async function renderStandaloneProxyPage(frameEl, targetUrl, pushHist = true, reqOpts = {}) {
    if (!frameEl) return;
    const _hostWin = wireHostWindow(frameEl);
    const cleanTarget = String(targetUrl || "").trim();
    if (!cleanTarget) return;

    if (pushHist) {
      standaloneHistory.splice(standaloneHistIdx + 1);
      standaloneHistory.push(cleanTarget);
      standaloneHistIdx = standaloneHistory.length - 1;
    }

    if (!frameEl.hidden && !(frameEl.dataset && frameEl.dataset.halcyonGame)) {
      const addrEl = (frameEl?.ownerDocument || document).getElementById("address");
      if (addrEl) addrEl.value = cleanTarget;
    }
    try { window.dispatchEvent(new CustomEvent("halcyon-frame-url", { detail: { frameEl, url: cleanTarget } })); } catch { }

    cleanupSession(frameEl);
    const token = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const { hostPort, guestPort, reqControllers, sockets } = installSessionPortHandler(frameEl, token);
    const sess = { token, frameEl, port: hostPort, guestPort, reqControllers, sockets, portSent: false, currentUrl: cleanTarget };
    sessionsByToken.set(token, sess);
    sessionsByFrame.set(frameEl, sess);
    activeSession = sess;

    if (typeof window.startProgress === "function") window.startProgress(); try { frameEl?.ownerDocument?.defaultView?.startProgress?.(); } catch {}
    debugStatus(`Contacting ${cleanTarget} via ${getWispUrl()}...`);

    try {
      const fetchHeaders = [
        ["accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"]
      ];
      if (reqOpts.contentType) fetchHeaders.push(["content-type", reqOpts.contentType]);

      const prevRef = standaloneHistory[standaloneHistIdx - 1] || "";
      const isPlainGet = (!reqOpts.method || String(reqOpts.method).toUpperCase() === "GET") && !reqOpts.body;
      let res = null;
      if (isPlainGet && prefetchedDocs.has(cleanTarget)) {
        const pre = prefetchedDocs.get(cleanTarget);
        prefetchedDocs.delete(cleanTarget);
        if (pre && Date.now() - pre.ts < 30000) {
          const preRes = await pre.promise.catch(() => null);
          if (preRes && preRes.status >= 200 && preRes.status < 400 && !/\bno-store\b/i.test(getHeaderValue(preRes.headers, "cache-control"))) {
            res = preRes;
            debugLog(`Served hover-prefetched HTML for ${cleanTarget}`);
          }
        }
      }
      if (!res) {
        res = await wispRequest(cleanTarget, {
          method: reqOpts.method || "GET",
          headers: fetchHeaders,
          body: reqOpts.body || null,
          referrer: /^https?:\/\//i.test(prevRef) ? prevRef : "",
          timeoutMs: 22000
        });
      }

      if (!sessionsByToken.has(token)) return;
      debugStatus(`${res.status} ${res.statusText || "OK"} - ${res.finalUrl} (${res.bodyBytes.byteLength} B)`);

      if (res.finalUrl && res.finalUrl !== cleanTarget) {
        sess.currentUrl = res.finalUrl;
        if (pushHist && standaloneHistIdx >= 0) standaloneHistory[standaloneHistIdx] = res.finalUrl;
        if (!frameEl.hidden && !(frameEl.dataset && frameEl.dataset.halcyonGame)) {
          const addrEl2 = (frameEl?.ownerDocument || document).getElementById("address");
          if (addrEl2) addrEl2.value = res.finalUrl;
        }
        try { window.dispatchEvent(new CustomEvent("halcyon-frame-url", { detail: { frameEl, url: res.finalUrl } })); } catch { }
      }

      const contentType = getHeaderValue(res.headers, "content-type").toLowerCase();
      if (!contentType || contentType.includes("text/html") || contentType.includes("application/xhtml")) {
        const html = new TextDecoder().decode(res.bodyBytes);
        debugLog("Preparing document + rewriting inline scripts...");
        const prepared = await prepareHtmlForDocument(html, res.finalUrl, token, /^https?:\/\//i.test(prevRef) ? prevRef : "");
        if (!sessionsByToken.has(token)) return;
        debugLog(`Writing ${prepared.length} chars into iframe...`);
        await writeHtmlIntoIframe(frameEl, prepared);
      } else {
        const blob = new Blob([res.bodyBytes], { type: contentType.split(";")[0] || "application/octet-stream" });
        const blobUrl = URL.createObjectURL(blob);
        frameEl.removeAttribute("srcdoc");
        if (/pdf/i.test(contentType)) frameEl.removeAttribute("sandbox"); else frameEl.setAttribute("sandbox", SITE_BOX);
        frameEl.src = blobUrl;
        debugStatus(`Rendered binary asset (${contentType})`);
      }
    } catch (err) {
      if (!sessionsByToken.has(token)) return;
      const errMsg = err && err.message ? err.message : String(err);
      debugError(`Failed loading ${cleanTarget}: ${errMsg}`);
      debugStatus(`Error contacting ${cleanTarget}`);
      await writeHtmlIntoIframe(frameEl, renderErrorHtml(cleanTarget, errMsg)).catch(() => { });
    } finally {
      if (typeof window.finishProgress === "function") window.finishProgress(); try { frameEl?.ownerDocument?.defaultView?.finishProgress?.(); } catch {}
    }
  }

  async function connectWispWebSocket(urlStr, protocols = [], handlers = {}) {
    const transport = await getWispTransport("fast");
    const wsUrl = new URL(urlStr);
    const wsReqUrl = new URL(wsUrl.href.replace(/^ws/i, "http"));
    const wsHeaders = normalizeRequestHeaders([], wsReqUrl, wsReqUrl.origin + "/", "GET", "always");
    const pair = transport.connect(
      wsUrl,
      Array.isArray(protocols) ? protocols : (protocols ? [protocols] : []),
      wsHeaders,
      () => { try { handlers.onopen?.(); } catch { } },
      (data) => {
        let out = data;
        if (ArrayBuffer.isView(data)) {
          out = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
        }
        try { handlers.onmessage?.({ data: out }); } catch { }
      },
      (code, reason) => { try { handlers.onclose?.({ code: code || 1006, reason: reason || "" }); } catch { } },
      (err) => { try { handlers.onerror?.(err); } catch { } }
    );
    return { send: pair[0], close: pair[1] };
  }

  window.__halcyonStandalone = {
    render: renderStandaloneProxyPage,
    wispRequest,
    connectWebSocket: connectWispWebSocket,
    warmup,
    cleanup: cleanupSession,
    getWispUrl,
    getWispPool,
    resolveWispUrl: resolveWorkingWispUrl,
    failoverWisp: markWispFailed,
    setWispUrl: (u) => {
      const norm = normalizeWispUrl(u);
      if (!norm) return false;
      userPinnedWisp = true;
      if (!getWispPool().some((x) => x.toLowerCase() === norm.toLowerCase())) {
        customWispUrl = norm;
      }
      wispFailedUntil.delete(norm.toLowerCase());
      activeWispUrl = norm;
      try { window.__HALCYON_WISP_URL = norm; } catch { }
      invalidateWispTransport("fast");
      invalidateWispTransport("bulk");
      getWispTransport("fast").catch(() => { });
      try { window.dispatchEvent(new CustomEvent("halcyon-wisp-change")); } catch { }
      return true;
    },
    getWispStats: () => ({
      active: activeWispUrl || getWispUrl(),
      pool: getWispPool(),
      latencies: Object.fromEntries(wispLatencies)
    }),
    probeAllWisp: async (autoSwitch = true) => {
      if (probeAllWispPromise) return probeAllWispPromise;
      probeAllWispPromise = (async () => {
        const pool = getWispPool();
        await probeWispPoolAll(pool, 3500, 6);
        if (autoSwitch) {
          userPinnedWisp = false;
          selectLowestAvgWisp(true);
        }
        scheduleWispUiNotify();
        return {
          active: activeWispUrl || getWispUrl(),
          pool,
          latencies: Object.fromEntries(wispLatencies)
        };
      })().finally(() => {
        probeAllWispPromise = null;
      });
      return probeAllWispPromise;
    },
    getLaneState: () => ({
      fast: laneSockets.fast ? laneSockets.fast.readyState : -1,
      bulk: laneSockets.bulk ? laneSockets.bulk.readyState : -1
    }),
    getRewriterPoolState: () => ({
      size: SCRAMJET_POOL_SIZE,
      ready: scramjetPool.readyCount,
      active: scramjetPool.workers.filter((s) => s.busy).length,
      queued: scramjetPool.queue.length,
      completed: scramjetPool.completedJobs,
      disabled: scramjetPool.disabled
    }),
    history: standaloneHistory,
    getHistIdx: () => standaloneHistIdx,
    setHistIdx: (i) => { standaloneHistIdx = i; },
    exportSession: exportFullSession,
    importSession: importFullSession,
    clearSession: clearFullSession,
    getSessionStats
  };

  window.__HALCYON_WISP_LATENCIES = window.__HALCYON_WISP_LATENCIES || new Map();
  function prewarmAllWispsOnBoot() {
    try {
      const pool = (typeof getWispPool === "function" ? getWispPool() : []).slice();
      if (!pool.length) return;
      if (typeof warmup === "function") warmup();
      if (typeof resolveWorkingWispUrl === "function") {
        resolveWorkingWispUrl().then((best) => {
          if (best) {
            try { window.__HALCYON_WISP_URL = best; } catch {}
          }
        }).catch(() => {});
      }

      const probeOne = (u) => new Promise((res) => {
        const t0 = performance.now();
        let done = false, ws = null;
        const fin = (ms) => {
          if (done) return;
          done = true;
          clearTimeout(tm);
          window.__HALCYON_WISP_LATENCIES.set(u, ms);
          try { ws && ws.close(); } catch {}
          res({ u, ms });
        };
        const tm = setTimeout(() => fin(-1), 3200);
        try {
          ws = new WebSocket(u);
          ws.onopen = () => fin(Math.round(performance.now() - t0));
          ws.onerror = () => fin(-1);
        } catch { fin(-1); }
      });

      Promise.all(pool.slice(0, 12).map(probeOne)).then((results) => {
        const alive = results.filter((r) => r.ms > 0).sort((a, b) => a.ms - b.ms);
        if (alive.length && !userPinnedWisp && typeof window.__halcyonStandalone?.setWispUrl === "function") {
          const cur = getWispUrl();
          const curMs = window.__HALCYON_WISP_LATENCIES.get(cur);
          if (!curMs || curMs < 0 || alive[0].ms + 120 < curMs) {
            activeWispUrl = alive[0].u;
            try { window.__HALCYON_WISP_URL = alive[0].u; } catch {}
          }
        }
      }).catch(() => {});
    } catch {}
  }
  // once, when the Browser opens: find the fastest relay
  let woke = false;
  window.__halcyonStandalone.wake = () => { if (woke) return; woke = true; prewarmAllWispsOnBoot(); };
  window.__halcyonStandalone.relays = PUBLIC_WISP;
  // "auto" goes back to picking the fastest
  window.__halcyonStandalone.autoWisp = () => { userPinnedWisp = false; customWispUrl = ""; return window.__halcyonStandalone.probeAllWisp(true); };
})();
