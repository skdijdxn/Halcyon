// Moves what people saved in earlier versions to the names used now, before anything reads it.
// OLD is the prefix those versions saved under. It has to stay here (and only here): without it, everyone's notes, files and playlists would be left behind.
window.HalcyonKeys = (() => {
  'use strict';
  const OLD = 'waved', ls = localStorage;
  const now = k => k.startsWith(OLD + 'os.') ? 'hal.' + k.slice(OLD.length + 3).replace(/^[a-z]+ide\.v1$/, 'halcyonide.v1') : k.startsWith(OLD + '_') ? 'hal_' + k.slice(OLD.length + 1) : k;
  const before = k => k.startsWith('hal.') ? OLD + 'os.' + k.slice(4) : k.startsWith('hal_') ? OLD + '_' + k.slice(4) : k;
  const each = f => m => m && typeof m === 'object' ? Object.fromEntries(Object.entries(m).map(([k, v]) => [f(k), v])) : m;
  try {
    const keys = []; for (let i = 0; i < ls.length; i++) keys.push(ls.key(i));
    for (const k of keys) {
      const to = now(k); if (to === k) continue; const v = ls.getItem(k);
      if (ls.getItem(to) != null) { ls.removeItem(k); continue; }
      ls.removeItem(k); try { ls.setItem(to, v); } catch (e) { ls.setItem(k, v); throw e; }   // taken out first: a nearly full store has no room for both
    }
  } catch (e) { console.warn('[moved]', e); }
  // accounts keep the older names on the server, so a device that hasn't updated yet still understands them
  return Object.freeze({ now, before, toNow: each(now), toBefore: each(before) });
})();
// Uploaded songs and your own wallpaper: the same databases under an earlier name. They're found by how their name ends.
(() => {
  'use strict';
  const ls = localStorage, FLAG = 'halcyon.moved', MAKE = { 'halcyon-music': d => d.createObjectStore('files', { keyPath: 'id' }), 'halcyon-wallpaper': d => d.createObjectStore('f') };
  const ask = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  // copies a database and removes the old one only after everything arrived
  async function move(to) {
    const tail = to.slice(to.indexOf('-')), from = ((await indexedDB.databases?.()) || []).map(d => d.name).find(n => n !== to && /^[a-z]+-(music|wallpaper)$/.test(n) && n.endsWith(tail)); if (!from) return;
    const old = await ask(indexedDB.open(from)), stores = [...old.objectStoreNames], rows = {};
    for (const n of stores) { const o = old.transaction(n).objectStore(n), [keys, vals] = await Promise.all([ask(o.getAllKeys()), ask(o.getAll())]); rows[n] = { inline: o.keyPath != null, keys, vals }; }
    const q = indexedDB.open(to, 1); q.onupgradeneeded = () => MAKE[to](q.result); const db = await ask(q), use = stores.filter(n => db.objectStoreNames.contains(n));
    if (use.length) await new Promise((ok, no) => { const t = db.transaction(use, 'readwrite'); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); for (const n of use) { const o = t.objectStore(n); rows[n].keys.forEach((k, i) => { const h = o.getKey(k); h.onsuccess = () => { if (h.result === undefined) rows[n].inline ? o.put(rows[n].vals[i]) : o.put(rows[n].vals[i], k); }; }); } });
    db.close(); old.close(); indexedDB.deleteDatabase(from);
  }
  const jobs = {}; let ok = true;
  // js/07 and js/23 wait for this before they open theirs
  window.HalcyonMoved = to => jobs[to] ||= ls.getItem(FLAG) ? Promise.resolve() : move(to).catch(e => { ok = false; console.warn('[moved]', to, e); });
  if (!ls.getItem(FLAG)) Promise.all(Object.keys(MAKE).map(window.HalcyonMoved)).then(() => { if (ok) try { ls.setItem(FLAG, '1'); } catch { } });
})();
