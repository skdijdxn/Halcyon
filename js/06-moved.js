// Halcyon's storage used other names before version 9.9. This moves what people saved to the new names, once, before anything reads it.
(() => {
  'use strict';
  const ls = localStorage;
  try {
    for (const [from, to] of [['wavedos.sodiumide.v1', 'wavedos.halcyonide.v1'], ['sodium.wingeo.v1', 'halcyon.wingeo.v1']]) { const v = ls.getItem(from); if (v == null) continue; if (ls.getItem(to) == null) { ls.removeItem(from); try { ls.setItem(to, v); } catch (e) { ls.setItem(from, v); throw e; } } else ls.removeItem(from); }
    const s = JSON.parse(ls.getItem('wavedos.state.v5') || 'null'); if (s?.themeId === 'sodium') { s.themeId = 'amber'; ls.setItem('wavedos.state.v5', JSON.stringify(s)); }
  } catch { }
  const ask = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  // copies a database (uploaded songs, your own wallpaper) and removes the old one only after everything arrived
  async function move(from, to, store) {
    const old = await new Promise((ok, no) => { const q = indexedDB.open(from); let made = false; q.onupgradeneeded = () => { made = true; q.transaction.abort(); }; q.onsuccess = () => ok(q.result); q.onerror = () => made ? ok(null) : no(q.error); });   // never makes the old one if it isn't there
    if (!old) return;
    const stores = [...old.objectStoreNames], rows = {};
    for (const n of stores) { const o = old.transaction(n).objectStore(n), [keys, vals] = await Promise.all([ask(o.getAllKeys()), ask(o.getAll())]); rows[n] = { inline: o.keyPath != null, keys, vals }; }
    const q = indexedDB.open(to, 1); q.onupgradeneeded = () => store(q.result); const db = await ask(q), use = stores.filter(n => db.objectStoreNames.contains(n));
    if (use.length) await new Promise((ok, no) => { const t = db.transaction(use, 'readwrite'); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); for (const n of use) { const o = t.objectStore(n); rows[n].keys.forEach((k, i) => { const h = o.getKey(k); h.onsuccess = () => { if (h.result === undefined) rows[n].inline ? o.put(rows[n].vals[i]) : o.put(rows[n].vals[i], k); }; }); } });
    db.close(); old.close(); indexedDB.deleteDatabase(from);
  }
  const DBS = { 'halcyon-music': ['sodium-music', d => d.createObjectStore('files', { keyPath: 'id' })], 'halcyon-wallpaper': ['sodium-wallpaper', d => d.createObjectStore('f')] };
  const FLAG = 'halcyon.moved', jobs = {}; let ok = true;
  // js/07 and js/23 wait for this before they open theirs
  window.HalcyonMoved = to => jobs[to] ||= ls.getItem(FLAG) ? Promise.resolve() : move(DBS[to][0], to, DBS[to][1]).catch(e => { ok = false; console.warn('[moved]', to, e); });
  if (!ls.getItem(FLAG)) Promise.all(Object.keys(DBS).map(window.HalcyonMoved)).then(() => { if (ok) try { ls.setItem(FLAG, '1'); } catch { } });
})();
