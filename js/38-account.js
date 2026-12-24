// Halcyon accounts. Email (or username) and password, saved to Firebase, everything encrypted on this device first.
//
// Your password never leaves the device. PBKDF2 (600,000 rounds) turns it into two unrelated keys: one signs in to Firebase, the other opens a random
// data key that encrypts everything else (AES-256-GCM). Firebase stores only encrypted boxes. A recovery code opens the data key too, for after an email reset.
// On this device the data key is kept as a key the browser won't export. Database rules: firebase/halcyon-rules.json.
(() => {
  'use strict';
  // The web config of the Firebase project. It says which project to talk to and isn't a secret: the rules do the protecting.
  const CONFIG = { apiKey: 'AIzaSyBKcj05bTTDsByvaEtbXEYt-TGXRMf6tYY', authDomain: 'halcyon-e7a2e.firebaseapp.com', databaseURL: 'https://halcyon-e7a2e-default-rtdb.firebaseio.com', projectId: 'halcyon-e7a2e', storageBucket: 'halcyon-e7a2e.firebasestorage.app', messagingSenderId: '494280091919', appId: '1:494280091919:web:893ce760533eaffed2f67a' };
  const ROUNDS = 600000, NAME_AT = '@halcyon.local', HINT = 'halcyon.acct.v1', NAMES = ['profile', 'settings', 'notes', 'tasks', 'files', 'code', 'music', 'games', 'chat', 'links'];
  const MAX_SONGS = 10, PIECE = 524000, MAX_SONG = PIECE * 20, MAX_LINKS = 6;
  const enc = new TextEncoder(), dec = new TextDecoder(), C = globalThis.crypto, ls = localStorage;
  const b64 = u => { u = new Uint8Array(u); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const ST = () => window.HalcyonState, emit = () => ST()?.emit?.('acct:change', info());
  class AcctError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

  /* ---------- this device's store ---------- */
  let dbP; const db = () => dbP || (dbP = new Promise((res, rej) => { const r = indexedDB.open('halcyon-account', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const kv = (mode, f) => db().then(d => new Promise((res, rej) => { const t = d.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error); }));
  const K = window.HalcyonKeys, tidy = v => v?.map ? { ...v, map: K.toNow(v.map) } : v;   // saved by an earlier version: today's names
  const kget = k => kv('readonly', s => s.get(k)).then(v => k.startsWith('base:') ? tidy(v) : k === 'guest' && v ? Object.fromEntries(Object.entries(v).map(([n, m]) => [n, K.toNow(m)])) : v), kput = (k, v) => kv('readwrite', s => s.put(v, k)), kclear = () => kv('readwrite', s => s.clear());

  /* ---------- encryption ---------- */
  const rnd = n => C.getRandomValues(new Uint8Array(n));
  async function seal(key, bytes, about) { const iv = rnd(12); return { iv: b64(iv), ct: b64(await C.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(about) }, key, bytes)) }; }
  const unseal = async (key, box, about) => new Uint8Array(await C.subtle.decrypt({ name: 'AES-GCM', iv: un64(box.iv), additionalData: enc.encode(about) }, key, un64(box.ct)));
  const aes = (raw, uses = ['encrypt', 'decrypt']) => C.subtle.importKey('raw', raw, 'AES-GCM', false, uses);
  async function split(secret, label) { const hk = await C.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']); return C.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('halcyon.v1.' + label) }, hk, 256); }
  async function derive(email, password) {
    const salt = await C.subtle.digest('SHA-256', enc.encode('halcyon.v1|' + email)), base = await C.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    const master = await C.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, base, 256);
    return { login: b64(await split(master, 'login')).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' }[c])), wrap: await aes(await split(master, 'wrap')) };
  }
  const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';   // 32 letters, none that look alike
  const newCode = () => Array.from(rnd(24), n => ABC[n & 31]).join('').replace(/(.{4})(?=.)/g, '$1-');
  const codeKey = async code => aes(await split(enc.encode(code.toUpperCase().replace(/[^A-Z0-9]/g, '')), 'recovery'));
  async function pack(text) { const z = window.CompressionStream ? await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer() : enc.encode(text); return new Uint8Array(z); }
  async function unpack(u8) { return u8[0] === 31 && u8[1] === 139 ? new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : dec.decode(u8); }

  /* ---------- who ---------- */
  let hint = (() => { try { const h = JSON.parse(ls.getItem(HINT)); return h && typeof h.uid === 'string' ? h : null; } catch { return null; } })();
  let F = null, dek = null, sync = hint ? 'connecting' : 'off', tooBig = new Set();
  const setHint = h => { hint = h; if (h) ls.setItem(HINT, JSON.stringify(h)); else ls.removeItem(HINT); };
  const profile = () => { try { const p = JSON.parse(ls.getItem('halcyon.profile') || '{}'); return p && typeof p === 'object' ? p : {}; } catch { return {}; } };
  const shown = email => String(email || '').endsWith(NAME_AT) ? email.slice(0, -NAME_AT.length) : String(email || '');
  function info() { if (!hint) return { signedIn: false, name: 'Guest', login: '', avatar: '', bio: '', color: '#2f7fd6', sync: 'off' }; const p = profile(); return { signedIn: true, uid: hint.uid, login: shown(hint.email), hasEmail: !hint.email.endsWith(NAME_AT), name: String(p.name || shown(hint.email).split('@')[0]).slice(0, 32), avatar: /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.avatar || '') ? p.avatar : '', bio: String(p.bio || '').slice(0, 190), color: /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '#2f7fd6', sync, tooBig: [...tooBig] }; }
  function toEmail(id) {
    id = String(id || '').trim().toLowerCase();
    if (id.includes('@')) { if (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(id) || id.length > 200 || id.endsWith(NAME_AT)) throw new AcctError('id', 'That email address doesn\u2019t look right.'); return id; }
    if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(id) || id.includes('..')) throw new AcctError('id', 'Usernames are 3 to 20 letters, numbers, dots, dashes or underscores.');
    return id + NAME_AT;
  }
  const COMMON = /^(password|passw0rd|qwerty|letmein|iloveyou|admin|welcome|halcyon|chathub|abc123|123456|111111|000000)/i;
  function checkPassword(pw, id = '') {
    if (pw.length < 10) return 'Use at least 10 characters.'; if (pw.length > 200) return 'That\u2019s too long. Use 200 characters or fewer.';
    if (new Set(pw).size < 5 || (COMMON.test(pw) && pw.length < 16)) return 'That password is easy to guess. Try a few random words.';
    const n = String(id).split('@')[0].toLowerCase(); if (n.length > 3 && pw.toLowerCase().includes(n) && pw.length < n.length + 8) return 'Don\u2019t put your username in your password.';
    return '';
  }
  function nice(e) {
    if (e instanceof AcctError) return e; const c = String(e?.code || e?.message || e);
    if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return new AcctError('wrong', 'That login or password is wrong.');
    if (/email-already-in-use/.test(c)) return new AcctError('taken', 'That name is already used. Log in instead, or pick another.');
    if (/too-many-requests/.test(c)) return new AcctError('slow', 'Too many tries. Wait a few minutes, then try again.');
    if (/network|offline|timeout|Failed to fetch/i.test(c)) return new AcctError('net', 'Couldn\u2019t reach the account server. Check your connection. A network filter may be blocking Google\u2019s servers.');
    if (/operation-not-allowed|configuration-not-found|admin-restricted/.test(c)) return new AcctError('setup', 'Accounts aren\u2019t switched on yet. The owner has to turn on Email/Password in Firebase.');
    if (/PERMISSION_DENIED|permission.denied/i.test(c)) return new AcctError('rules', 'The account server refused that. The owner has to publish the Halcyon rules in Firebase.');
    if (/user-disabled/.test(c)) return new AcctError('disabled', 'This account was turned off by the owner.');
    if (/user-token-expired|requires-recent-login/.test(c)) return new AcctError('again', 'Log in again to do that.');
    console.warn('[account]', c); return new AcctError('other', 'Something went wrong. Try again.');
  }

  /* ---------- connection: the SDK is only loaded once an account is used, so a guest never contacts Firebase ---------- */
  let startP = null;
  // Opened from the launcher, this file is a copy that belongs to the launcher's tab. If that tab closes or reloads in the first seconds the copy is gone,
  // so the file is then taken straight from where Halcyon is hosted. The same second try helps a website after a dropped connection.
  async function loadSDK() {
    const FILE = 'js/vendor-firebase.js', add = f => { const s = document.createElement('script'); f(s); document.head.appendChild(s); };
    if (await new Promise(r => add(s => { s.onload = () => r(!!window.HalcyonFB); s.onerror = () => r(false); s.src = FILE; }))) return;
    const home = window.HalcyonUpdate?.online || String(document.baseURI).replace('/refs/heads/', '/');
    for (let i = 0; i < 3 && !window.HalcyonFB; i++) {
      if (i) await new Promise(r => setTimeout(r, 800 * i));
      try { const r = await late(fetch(new URL(FILE, home).href + (i ? '?t=' + Date.now() : '')), 20000); if (r.ok) { const code = await late(r.text(), 20000); add(s => { s.textContent = code; }); } } catch (e) { console.warn('[account]', e); }
    }
    if (!window.HalcyonFB) throw new AcctError('net', 'Couldn\u2019t download the account system. Check your connection, then try again.');
  }
  const start = () => startP || (startP = (async () => {
    if (!C?.subtle) throw new AcctError('secure', 'Accounts need a secure (https) page.');
    if (!window.HalcyonFB) await loadSDK();
    F = window.HalcyonFB.start(CONFIG); await F.ready(); return F;
  })().catch(e => { startP = null; throw e; }));
  const at = p => `v1/${hint.uid}/${p}`;
  const late = (p, ms, what = 'timeout') => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error(what)), ms))]);

  /* ---------- what is saved, and in which box ---------- */
  const SKIP = /^hal\.(games\.(cache|realcovers)|accounts|active_account|profile|ichlink)/, WEB = /^hal_(theme|icon_pack|sidebar|sidebar_cfg|shortcuts|search_engine|tab_cloak|appearance|glass|anim|font|fav_games|recent_games|adblock|hold_tabs|catch_popups|popups_newtab|panic_key|launch_mode|blank_redirect|autoblank|exp_flags|holiday|games_source|preloaded_wisp)_v\d$|^hal_(adblock_on|search_engine)$/;
  function boxOf(k) {
    if (k === 'halcyon.profile') return 'profile'; if (k === 'halcyon.links') return 'links';
    if (/^hal_gsave_|^hal_(fav|recent)_games/.test(k)) return 'games'; if (WEB.test(k)) return 'settings';
    if (!k.startsWith('hal.') || SKIP.test(k)) return '';
    const n = k.slice(4); return /^(notes|sticky)/.test(n) ? 'notes' : /^(tasks|timers|alarms)/.test(n) ? 'tasks' : /^fs/.test(n) ? 'files' : /^halcyonide/.test(n) ? 'code' : /^music/.test(n) ? 'music' : /^(games|gsave)/.test(n) ? 'games' : /^chat/.test(n) ? 'chat' : 'settings';
  }
  function collect() { const out = Object.fromEntries(NAMES.map(n => [n, {}])); for (let i = 0; i < ls.length; i++) { const k = ls.key(i), n = boxOf(k); if (n) out[n][k] = ls.getItem(k); } return out; }
  const str = m => JSON.stringify(Object.keys(m).sort().map(k => [k, m[k]]));
  function put(name, map) { const cur = collect()[name]; for (const k of Object.keys(cur)) if (!(k in map)) ls.removeItem(k); for (const [k, v] of Object.entries(map)) if (typeof v === 'string' && boxOf(k) === name && cur[k] !== v) ls.setItem(k, v); }
  // both sides changed the same thing: lists of things with ids are joined, anything else keeps this device's version
  function join(b, l, r) {
    if (l === r || r === b) return l; if (l === b) return r; if (l == null) return r; if (r == null) return l;
    try {
      const B = JSON.parse(b || 'null'), L = JSON.parse(l), R = JSON.parse(r);
      if (Array.isArray(L) && Array.isArray(R) && [...L, ...R].every(x => x && typeof x === 'object' && x.id != null)) {
        const had = new Map((Array.isArray(B) ? B : []).map(x => [x.id, JSON.stringify(x)])), mine = new Map(L.map(x => [x.id, x])), out = [];
        for (const x of L) { const o = R.find(y => y.id === x.id), js = JSON.stringify(x); if (!o && had.get(x.id) === js) continue; out.push(o && had.get(x.id) === js ? o : x); }
        for (const x of R) if (!mine.has(x.id) && had.get(x.id) !== JSON.stringify(x)) out.push(x);
        return JSON.stringify(out);
      }
    } catch { }
    return l;
  }

  /* ---------- saving and loading ---------- */
  const base = {};            // what the server and this device last agreed on: { rev, map }
  const held = new Set();     // newer on the server, waiting for a reload before it can be used here
  let unlisten = null, timer = 0, busy = null, revs = {}, bornAt = Date.now(), stopped = false;
  async function lockBox(name, map, rev) { const b = await seal(dek, await pack(JSON.stringify(K.toBefore(map))), `${hint.uid}|doc|${name}`); return { ...b, rev, at: F.now }; }
  async function openBox(name, d) { const m = JSON.parse(await unpack(await unseal(dek, d, `${hint.uid}|doc|${name}`))); if (!m || typeof m !== 'object') throw new Error('bad box'); return K.toNow(m); }
  async function push(name, map) {
    const rev = (base[name]?.rev || 0) + 1, box = await lockBox(name, map, rev);
    if (box.ct.length > 3000000) { tooBig.add(name); return; } tooBig.delete(name);
    await F.write({ [at('doc/' + name)]: box, [at('rev/' + name)]: rev });
    base[name] = { rev, map }; await kput('base:' + name, base[name]);
  }
  // compare with the server's copy; true when something changed here and the page has to reload to use it
  async function pull(name) {
    const d = await late(F.read(at('doc/' + name)), 25000); if (!d) return false;
    const R = await openBox(name, d), L = collect()[name], B = base[name]?.map || {}, M = {};
    for (const k of new Set([...Object.keys(L), ...Object.keys(R)])) { const v = join(B[k], L[k], R[k]); if (v != null && !(k in B && ((!(k in L) && R[k] === B[k]) || (!(k in R) && L[k] === B[k])))) M[k] = v; }
    const change = str(M) !== str(L);
    if (change && (held.size || !quiet())) { held.add(name); return true; }
    if (change) put(name, M);
    held.delete(name); base[name] = { rev: d.rev, map: R }; await kput('base:' + name, base[name]); return change;
  }
  // only right after opening, with nothing open, may newer data be put in place (the page then reloads by itself, once)
  const quiet = () => Date.now() - bornAt < 15000 && !sessionStorage.getItem('halcyon.reloaded') && !(window.HalcyonWM?.getWindows?.() || []).length;
  function reload() { stopped = true; clearTimeout(timer); return window.HalcyonUpdate.reopen(); }   // also works where the page has no address to reload (the launcher)
  let asked = 0;
  function offer() { if (Date.now() - asked < 60000) return; asked = Date.now(); ST()?.toast?.('Your account changed on another device.', { title: 'Halcyon', action: { label: 'Reload', run: reload }, ms: 20000 }); }
  function tick(now) { clearTimeout(timer); if (!stopped) timer = setTimeout(() => step().catch(e => { sync = nice(e).code === 'net' ? 'offline' : 'error'; emit(); }).finally(() => tick()), now ? 400 : 5000); }
  function step() { return busy || (busy = (async () => {
    if (!F || !dek || !hint || stopped) return;
    const news = NAMES.filter(n => (revs[n] || 0) > (base[n]?.rev || 0) && !held.has(n)); let change = false;
    for (const n of news) if (await pull(n)) change = true;
    if (change) { if (held.size) offer(); else { sessionStorage.setItem('halcyon.reloaded', '1'); return reload(); } }
    const all = collect(); let did = false;
    for (const n of NAMES) {
      if (held.has(n) || stopped || str(all[n]) === str(base[n]?.map || {})) continue;
      if (!did) { did = true; sync = 'saving'; emit(); }
      try { await push(n, all[n]); } catch (e) { if (nice(e).code !== 'rules') throw e; const r = await F.read(at('rev/' + n)); if ((r || 0) <= (base[n]?.rev || 0)) throw e; revs[n] = r; await pull(n); }
    }
    const s = held.size ? 'reload' : tooBig.size ? 'full' : 'saved'; if (s !== sync) { sync = s; emit(); }
  })().finally(() => { busy = null; })); }
  async function run() {
    for (const n of NAMES) base[n] = (await kget('base:' + n)) || null;
    unlisten?.(); unlisten = F.listen(at('rev'), v => { revs = v || {}; tick(true); }, () => { });
    tick(true); setTimeout(() => sessionStorage.removeItem('halcyon.reloaded'), 20000);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && dek && !stopped) step().catch(() => { }); });

  /* ---------- accounts ---------- */
  async function newVault(keys, uid, raw) { const code = newCode(); return { code, box: { v: 1, w: await seal(keys.wrap, raw, uid + '|w'), r: await seal(await codeKey(code), raw, uid + '|r'), at: F.now } }; }
  async function signUp(id, password) {
    const email = toEmail(id), bad = checkPassword(password, id); if (bad) throw new AcctError('password', bad);
    try {
      await start(); const keys = await derive(email, password), user = await F.signUp(email, keys.login), raw = rnd(32);
      let v; try { v = await newVault(keys, user.uid, raw); await F.write({ [`v1/${user.uid}/vault`]: v.box }); } catch (e) { await F.deleteUser().catch(() => { }); throw e; }
      await kclear(); dek = await aes(raw); raw.fill(0); await kput('dek', dek); await kput('uid', user.uid); await kput('who', { uid: user.uid, email });
      const g = await window.__halcyonGuestLink?.take?.().catch(() => null);   // the Chat Hub account linked on this device comes along
      setHint({ uid: user.uid, email }); if (g) await saveLinks({ list: [g], active: g.email });
      await window.HalcyonMusic?.uploads?.claim?.().catch(() => { }); sync = 'saving'; await run(); emit(); return { code: v.code };
    } catch (e) { throw nice(e); }
  }
  // done in two steps: check() proves the password, and may say the recovery code is needed (after an email reset)
  let half = null;
  async function signIn(id, password) {
    const email = toEmail(id);
    try {
      await start(); const keys = await derive(email, password); let user, reset = false;
      try { user = await F.signIn(email, keys.login); }
      catch (e) { if (nice(e).code !== 'wrong' || email.endsWith(NAME_AT)) throw e; user = await F.signIn(email, password); reset = true; }   // the password was set on Firebase's reset page
      const vault = await late(F.read(`v1/${user.uid}/vault`), 20000); let raw = null;
      if (vault && !reset) for (const k of ['w', 'w2']) if (vault[k] && !raw) raw = await unseal(keys.wrap, vault[k], user.uid + '|w').catch(() => null);
      if (!raw) { half = { user, email, keys, vault, reset }; return { need: vault ? 'code' : 'fresh' }; }
      await enter(user, email, raw); return { ok: true };
    } catch (e) { if (!half) await F?.signOut?.().catch(() => { }); throw nice(e); }
  }
  async function useCode(code) {
    if (!half) throw new AcctError('again', 'Log in again.'); const { user, email, keys, vault, reset } = half;
    const raw = await unseal(await codeKey(code), vault.r, user.uid + '|r').catch(() => null); if (!raw) throw new AcctError('code', 'That recovery code is wrong.');
    try { if (reset) await F.setPassword(keys.login); const v = await newVault(keys, user.uid, raw); await F.write({ [`v1/${user.uid}/vault`]: v.box }); half = null; await enter(user, email, raw); return { code: v.code }; } catch (e) { throw nice(e); }
  }
  // no code: the old data can't be opened by anyone, so it's removed and the account starts empty
  async function startOver() {
    if (!half) throw new AcctError('again', 'Log in again.'); const { user, email, keys, reset } = half;
    try { if (reset) await F.setPassword(keys.login); const raw = rnd(32), v = await newVault(keys, user.uid, raw); await F.write({ [`v1/${user.uid}`]: null }); await F.write({ [`v1/${user.uid}/vault`]: v.box }); half = null; await enter(user, email, raw); return { code: v.code }; } catch (e) { throw nice(e); }
  }
  const cancel = async () => { half = null; await F?.signOut?.().catch(() => { }); };
  async function enter(user, email, raw) {
    const key = await aes(raw), old = collect(), have = await late(F.read(`v1/${user.uid}/rev`), 20000) || {}; raw.fill(0);
    dek = key; const h = hint; hint = { uid: user.uid, email }; const got = {};
    try { for (const n of NAMES) if (have[n]) { const d = await late(F.read(at('doc/' + n)), 30000); if (d) got[n] = { rev: d.rev, map: await openBox(n, d) }; } } catch (e) { hint = h; dek = null; throw e; }
    stopped = true; clearTimeout(timer); await kclear();
    await kput('guest', old); await kput('dek', key); await kput('uid', user.uid);   // what was here is put away for Guest and comes back after signing out
    for (const n of NAMES) if (Object.keys(have).length) { put(n, got[n]?.map || {}); if (got[n]) await kput('base:' + n, got[n]); }
    await kput('who', hint); setHint(hint); sessionStorage.removeItem('halcyon.reloaded'); sync = 'saved'; emit();
  }
  async function leave() {   // everything of this account goes off the device
    stopped = true; clearTimeout(timer); unlisten?.(); const wp = ST()?.get('wallpaper'), uid = hint?.uid, guest = await kget('guest').catch(() => null);
    await window.HalcyonMusic?.uploads?.forget?.(uid).catch(() => { }); try { window.__halcyonStandalone?.clearSession?.(); } catch { }
    if (!/"wallpaper":"custom"/.test(guest?.settings?.['hal.state.v5'] || '')) indexedDB.deleteDatabase('halcyon-wallpaper');
    for (const n of NAMES) put(n, guest?.[n] || {});
    if (!ls.getItem('hal.state.v5')) ls.setItem('hal.state.v5', JSON.stringify({ pickedWallpaper: true, themeId: 'auto', ...(wp && wp !== 'custom' ? { wallpaper: wp } : {}), _uiV2: true, _uiV3: true, _uiV55: true, _uiV8: true, _uiV9: true, _uiV10: true }));   // an account made on this device has no guest look to go back to: start clean, but not on the first-visit screen
    await kclear().catch(() => { }); dek = null; setHint(null); ls.setItem('halcyon.ich.fresh', '1'); sessionStorage.removeItem('halcyon.reloaded'); sync = 'off'; emit();
  }
  async function signOut() { try { await late(step(), 9000); } catch { } const unsaved = !['saved', 'full'].includes(sync); if (unsaved) throw new AcctError('unsaved', 'Your latest changes aren\u2019t saved yet.'); await forceOut(); }
  async function forceOut() { await leave(); try { await F?.signOut?.(); } catch { } }   // in this order: other tabs see the account is already gone and only reload
  async function changePassword(oldPw, newPw) {
    const bad = checkPassword(newPw, shown(hint.email)); if (bad) throw new AcctError('password', bad);
    try {
      await start(); const a = await derive(hint.email, oldPw), b = await derive(hint.email, newPw); await F.reauth(a.login);
      const v = await F.read(at('vault')); let raw = null; for (const k of ['w', 'w2']) if (v?.[k] && !raw) raw = await unseal(a.wrap, v[k], hint.uid + '|w').catch(() => null); if (!raw) throw new AcctError('other', 'Couldn\u2019t open your data key. Log out and in, then try again.');
      const w = await seal(b.wrap, raw, hint.uid + '|w'), keep = { v: 1, w: v.w, r: v.r, at: F.now }; raw.fill(0);
      await F.write({ [at('vault')]: { ...keep, w2: w } }); await F.setPassword(b.login); await F.write({ [at('vault')]: { ...keep, w } });   // both work until the switch is done, so a lost connection can't lock you out
    } catch (e) { const n = nice(e); throw n.code === 'wrong' ? new AcctError('wrong', 'Your current password is wrong.') : n; }
  }
  async function newRecovery(pw) {
    try { await start(); const k = await derive(hint.email, pw); await F.reauth(k.login); const v = await F.read(at('vault')); let raw = null; for (const x of ['w', 'w2']) if (v?.[x] && !raw) raw = await unseal(k.wrap, v[x], hint.uid + '|w').catch(() => null); if (!raw) throw new AcctError('other', 'Couldn\u2019t open your data key.'); const n = await newVault(k, hint.uid, raw); raw.fill(0); await F.write({ [at('vault')]: n.box }); return n.code; }
    catch (e) { const n = nice(e); throw n.code === 'wrong' ? new AcctError('wrong', 'That password is wrong.') : n; }
  }
  async function deleteAccount(pw) { try { await start(); const k = await derive(hint.email, pw); await F.reauth(k.login); stopped = true; clearTimeout(timer); unlisten?.(); await F.write({ [`v1/${hint.uid}`]: null }); await F.deleteUser(); await leave(); } catch (e) { stopped = false; const n = nice(e); throw n.code === 'wrong' ? new AcctError('wrong', 'That password is wrong.') : n; } }
  async function forgot(id) { const email = toEmail(id); if (email.endsWith(NAME_AT)) throw new AcctError('id', 'Username accounts have no email, so there\u2019s nowhere to send a reset link.'); try { await start(); await F.resetEmail(email); } catch (e) { if (nice(e).code !== 'wrong') throw nice(e); } }   // says the same whether or not the account exists
  function setProfile(p) { const n = { ...profile(), ...p }; ls.setItem('halcyon.profile', JSON.stringify({ name: String(n.name || '').trim().slice(0, 32), bio: String(n.bio || '').slice(0, 190), color: n.color || '', avatar: n.avatar || '' })); emit(); tick(true); }

  /* ---------- Chat Hub accounts kept in this account (encrypted here too, not only on the server) ---------- */
  async function links() { const s = ls.getItem('halcyon.links'); if (!s || !dek || !hint) return { list: [], active: '' }; try { const v = JSON.parse(dec.decode(await unseal(dek, JSON.parse(s), hint.uid + '|links'))); return { list: Array.isArray(v.list) ? v.list : [], active: v.active || '' }; } catch { return { list: [], active: '' }; } }
  async function saveLinks(v) { ls.setItem('halcyon.links', JSON.stringify(await seal(dek, enc.encode(JSON.stringify({ list: v.list.slice(0, MAX_LINKS), active: v.active || '' })), hint.uid + '|links'))); tick(true); ST()?.emit?.('chathub:link'); }

  /* ---------- your own songs: cut into pieces, each piece encrypted ---------- */
  const songs = {
    MAX_SONGS, MAX_SONG, on: () => !!(hint && dek && F),
    async list() { if (!this.on()) return []; const all = await late(F.read(at('song')), 15000) || {}, out = []; for (const [s, m] of Object.entries(all)) { if (!m?.ok) continue; try { out.push({ slot: s, f: m.f, n: m.n, ...JSON.parse(dec.decode(await unseal(dek, m, `${hint.uid}|song|${m.f}`))) }); } catch { } } return out; },
    async upload(file, about, progress) {
      if (!this.on()) throw new AcctError('off', 'Log in to save songs to your account.'); if (file.size > MAX_SONG) throw new AcctError('big', `Songs can be ${Math.round(MAX_SONG / 1048576)} MB at most.`);
      try {
        const all = await F.read(at('song')) || {}, slot = [...Array(MAX_SONGS).keys()].map(String).find(s => !all[s]?.ok); if (slot == null) throw new AcctError('full', `Your account holds ${MAX_SONGS} songs. Remove one first.`);
        const f = b64(rnd(12)).replace(/\+/g, '-').replace(/\//g, '_'), n = Math.max(1, Math.ceil(file.size / PIECE)), meta = { f, n, ...(await seal(dek, enc.encode(JSON.stringify(about)), `${hint.uid}|song|${f}`)) };
        await F.write({ [at('songc/' + slot)]: null }); await F.write({ [at('song/' + slot)]: { ...meta, ok: false, at: F.now } });
        for (let i = 0; i < n; i++) { const iv = rnd(12), ct = new Uint8Array(await C.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(`${hint.uid}|song|${f}|${i}|${n}`) }, dek, await file.slice(i * PIECE, (i + 1) * PIECE).arrayBuffer())), one = new Uint8Array(12 + ct.length); one.set(iv); one.set(ct, 12); await late(F.write({ [at(`songc/${slot}/${i}`)]: b64(one) }), 120000); progress?.((i + 1) / n); }
        await F.write({ [at('song/' + slot)]: { ...meta, ok: true, at: F.now } }); return { slot, f };
      } catch (e) { throw nice(e); }
    },
    async download(slot, f, n, type, progress) { const out = []; for (let i = 0; i < n; i++) { const s = await late(F.read(at(`songc/${slot}/${i}`)), 60000); if (!s) throw new AcctError('gone', 'That song isn\u2019t in your account any more.'); const u = un64(s); out.push(await C.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12), additionalData: enc.encode(`${hint.uid}|song|${f}|${i}|${n}`) }, dek, u.subarray(12))); progress?.((i + 1) / n); } return new Blob(out, { type: /^audio\/[\w.+-]+$/.test(type) ? type : 'audio/mpeg' }); },
    async remove(slot) { if (this.on()) await F.write({ [at('song/' + slot)]: null, [at('songc/' + slot)]: null }); }
  };

  // the browser lost its small settings store but still has the account's own store: put things back instead of greeting a stranger
  async function rescue() {
    try {
      const who = await kget('who'), uid = await kget('uid'); if (!who?.uid || who.uid !== uid || !(await kget('dek')) || hint || ls.getItem(HINT)) return;
      const maps = []; for (const n of NAMES) maps.push([n, (await kget('base:' + n))?.map]); if (!maps.some(m => m[1])) return;
      stopped = true; for (const [n, m] of maps) if (m) put(n, m); window.HalcyonLegal?.accept(); setHint(who); reload();
    } catch { }
  }
  async function init() {
    if (!hint) return rescue();
    try {
      if ((await kget('uid')) !== hint.uid || !(dek = await kget('dek'))) throw new AcctError('again', '');
      await start(); const u = F.user();
      if (!u || u.uid !== hint.uid) throw new AcctError('again', '');
      F.onUser(x => { if (!x && !stopped) kicked(); });
      if (!(await kget('who'))) await kput('who', hint);
      await run();
    } catch (e) { const n = nice(e); if (n.code === 'again') return kicked(); sync = n.code === 'net' ? 'offline' : 'error'; emit(); setTimeout(() => { if (!F && !stopped) init(); }, 30000); }
  }
  // signed out from somewhere else (password changed, account removed): this device forgets the account too
  async function kicked() { if (stopped) return; if (!ls.getItem(HINT)) { return reload(); } await leave();
    sessionStorage.setItem('halcyon.kicked', '1'); reload(); }

  window.HalcyonAccount = Object.freeze({ info, checkPassword, signUp, signIn, useCode, startOver, cancel, signOut, forceOut, changePassword, newRecovery, deleteAccount, forgot, setProfile, saveNow: () => step(), reload });
  window.__halcyonAcct = Object.freeze({ links, saveLinks, songs, on: () => !!hint, ready: () => !!(hint && dek), MAX_LINKS });
  init();
})();
