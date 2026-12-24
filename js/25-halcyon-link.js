// Chat Hub sign-ins, so Chat Hub logs in by itself. Logged in to Halcyon: they're kept in your account, encrypted, and follow you to every device.
// As a guest: one is kept on this device, encrypted with a key the browser won't export.
// js/26-chathub.js takes this object and gives it to the Chat Hub frame only, as window.HalcyonICHLink. Don't rename that.
(() => {
  'use strict';
  const KEY = 'halcyon.chathub.v1', FRESH = 'halcyon.ich.fresh', enc = new TextEncoder(), dec = new TextDecoder(), A = () => window.__halcyonAcct;
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
  const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  let db;
  const open = () => db || (db = new Promise((res, rej) => { const r = indexedDB.open('halcyon-link', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked')); }));
  const kv = (mode, f) => open().then(d => new Promise((res, rej) => { const t = d.transaction('k', mode), q = f(t.objectStore('k')); t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error); }));
  async function key(make) {
    const have = await kv('readonly', s => s.get('key')); if (have || !make) return have || null;
    const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await kv('readwrite', s => s.put(k, 'key')); return k;
  }
  const clean = r => ({ email: String(r.email).slice(0, 200), secret: String(r.secret).slice(0, 300), username: String(r.username || '').slice(0, 40), id: String(r.id || '').slice(0, 20), pwSet: r.pwSet !== false, pending: !!r.pending, at: Number(r.at) || Date.now() });
  const guest = {
    async save(rec) { if (!window.crypto?.subtle) throw new Error('Linking needs an https page'); const iv = crypto.getRandomValues(new Uint8Array(12)), { secret, ...rest } = rec; localStorage.setItem(KEY, JSON.stringify({ ...rest, iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(true), enc.encode(secret))) })); },
    async get() { const r = read(); if (!r?.ct) return null; try { const k = await key(false); if (!k) return null; const secret = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(r.iv) }, k, un64(r.ct))); const { iv, ct, ...rest } = r; return { ...rest, secret }; } catch { return null; } },
    async forget() { localStorage.removeItem(KEY); },
    async take() { const r = await this.get(); if (r) localStorage.removeItem(KEY); return r; }
  };
  const mine = () => !!A()?.on(), wait = async () => { for (let i = 0; i < 40 && mine() && !A().ready(); i++) await new Promise(r => setTimeout(r, 100)); };
  const said = () => window.HalcyonState?.emit?.('chathub:link');
  const api = {
    os: 'Halcyon',
    async get() {
      await wait(); const fresh = localStorage.getItem(FRESH) ? { fresh: true } : null; if (fresh) setTimeout(() => localStorage.removeItem(FRESH), 30000);   // fresh: someone else used this device, so Chat Hub starts signed out
      if (!mine()) return (await guest.get()) || fresh;
      const v = await A().links(); return v.list.find(x => x.email === v.active) || fresh;
    },
    async save(rec) {
      if (!rec?.email || !rec.secret) throw new Error('Nothing to save'); rec = clean(rec); await wait();
      if (!mine()) await guest.save(rec); else { const v = await A().links(), rest = v.list.filter(x => x.email !== rec.email); if (rest.length >= A().MAX_LINKS) throw new Error(`Your Halcyon account can hold ${A().MAX_LINKS} Chat Hub accounts`); await A().saveLinks({ list: [...rest, rec], active: rec.email }); }
      localStorage.removeItem(FRESH); said(); return true;
    },
    async forget() { await wait(); if (!mine()) await guest.forget(); else { const v = await A().links(); await A().saveLinks({ list: v.list.filter(x => x.email !== v.active), active: '' }); } said(); return true; },
    async profile() { const i = window.HalcyonAccount?.info?.(); return i?.signedIn ? { signedIn: true, username: i.login.split('@')[0], displayName: i.name, bio: i.bio, bannerColor: i.color } : { signedIn: false, username: 'guest', displayName: 'Guest' }; },
    identity: () => { const i = window.HalcyonAccount?.info?.(); return i?.signedIn ? 'u:' + i.uid : 'guest'; }
  };
  window.__halcyonLink = Object.freeze(api);
  window.__halcyonGuestLink = guest;
  // for Halcyon's own screens: names only, never a password
  window.HalcyonLinks = Object.freeze({
    async list() { await wait(); if (mine()) { const v = await A().links(); return v.list.map(x => ({ email: x.email, username: x.username || x.email.split('@')[0], pwSet: x.pwSet, active: x.email === v.active })); } const r = read(); return r ? [{ email: r.email, username: r.username || r.email.split('@')[0], pwSet: r.pwSet, active: true }] : []; },
    async choose(email) { const v = await A().links(); if (v.list.some(x => x.email === email)) await A().saveLinks({ ...v, active: email }); localStorage.removeItem(FRESH); },
    async another() { const v = await A().links(); localStorage.setItem(FRESH, '1'); await A().saveLinks({ ...v, active: '' }); },
    async remove(email) { if (!mine()) await guest.forget(); else { const v = await A().links(); await A().saveLinks({ list: v.list.filter(x => x.email !== email), active: v.active === email ? '' : v.active }); } said(); }
  });
})();
