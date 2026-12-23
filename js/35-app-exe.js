// Windows Programs: keeps .exe files in a library (IndexedDB) and runs them in exe/player.html.
(() => {
  'use strict';
  const S = window.SodiumShell, { esc, uid, fmtBytes } = S, ST = window.WavedState, WM = window.WavedWM, ui = n => window.WavedIcons.ui(n);

  /* ---------- library ---------- */
  let dbp;
  const db = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('halcyon-exe', 1); r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => { dbp = null; rej(r.error); }; }));
  const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('p', mode), q = fn(t.objectStore('p')); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error); }); };

  /* ---------- what kind of program is it? ---------- */
  function inspect(name, u8) {
    const ext = name.toLowerCase().split('.').pop();
    if (ext === 'msi') return { mode: 'win', kind: 'Windows installer' };
    if (ext === 'com' || ext === 'bat') return { mode: 'dos', kind: ext === 'bat' ? 'DOS batch file' : 'DOS program' };
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (u8.length < 28 || v.getUint16(0) !== 0x4d5a) return { bad: `${name} isn\u2019t a program. The file may be damaged or renamed.` };
    const at = u8.length >= 64 ? v.getUint32(0x3c, true) : 0;
    if (at && at + 26 < u8.length) {
      if (v.getUint32(at) === 0x50450000) {
        const cpu = v.getUint16(at + 4, true);
        if (cpu === 0x8664 || cpu === 0xaa64) return { bad: `${name} is a 64-bit program, and only 32-bit ones can run in a browser. Look for a \u201c32-bit\u201d, \u201cx86\u201d or \u201cportable 32\u201d download of it.` };
        if (cpu !== 0x14c) return { bad: `${name} was made for a different kind of processor.` };
        const opt = at + 24, clr = opt + 96 + 14 * 8;
        if (v.getUint32(opt + 92, true) > 14 && clr + 8 <= u8.length && v.getUint32(clr, true)) return { bad: `${name} needs Microsoft .NET, which isn\u2019t available here.` };
        return { mode: 'win', kind: v.getUint16(opt + 68, true) === 3 ? 'Windows command-line program' : 'Windows program', console: v.getUint16(opt + 68, true) === 3 };
      }
      if (v.getUint16(at) === 0x4e45) return { mode: 'win', kind: 'Windows 3.1 program' };
    }
    return { mode: 'dos', kind: 'DOS program' };
  }

  /* ---------- zip files ---------- */
  async function unzip(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let e = u8.length - 22;
    while (e >= 0 && e > u8.length - 65600 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw new Error('That zip file is damaged.');
    let p = v.getUint32(e + 16, true), total = 0; const n = v.getUint16(e + 10, true), out = [];
    for (let i = 0; i < n; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error('That zip file is damaged.');
      const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), us = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
      const path = clean(new TextDecoder(flags & 0x800 ? 'utf-8' : 'windows-1252').decode(u8.subarray(p + 46, p + 46 + nl)));
      const dir = u8[p + 46 + nl - 1] === 47;
      p += 46 + nl + xl + cl;
      if (dir || !path || path.startsWith('__MACOSX/')) continue;
      if (flags & 1) throw new Error('That zip has a password. Unpack it first and add the folder.');
      if ((total += us) > 600 * 1048576) throw new Error('That zip is too big to run here (over 600 MB unpacked).');
      const s = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = u8.subarray(s, s + cs);
      let bytes;
      if (method === 0) bytes = raw.slice();
      else if (method === 8) bytes = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      else throw new Error('That zip uses a kind of compression that isn\u2019t supported. Unpack it first and add the folder.');
      out.push({ path, bytes });
    }
    return out;
  }
  const clean = p => String(p).replace(/\\/g, '/').split('/').filter(x => x && x !== '.' && x !== '..').map(x => x.replace(/[<>:"|?*\x00-\x1f]/g, '_')).join('/');
  const isProg = p => /\.(exe|msi|com|bat)$/i.test(p);

  /* ---------- adding ---------- */
  async function add(files) {   // [{ path, bytes }]
    if (files.length === 1 && /\.zip$/i.test(files[0].path)) { const base = files[0].path.replace(/\.zip$/i, ''); files = (await unzip(files[0].bytes)).map(f => f); files.base = base; }
    const progs = files.filter(f => isProg(f.path)).map(f => ({ f, info: inspect(f.path.split('/').pop(), f.bytes) }));
    if (!progs.length) throw new Error('There\u2019s no .exe in there.');
    const good = progs.filter(x => !x.info.bad);
    if (!good.length) throw new Error(progs[0].info.bad);
    // likely main program: near the top of the folder, not an uninstaller or helper, biggest first
    const rank = x => x.f.path.split('/').length * 10 + (/unins|setup|install|config|crash|update|redist|dxweb/i.test(x.f.path) ? 6 : 0) + (/\.(com|bat)$/i.test(x.f.path) ? 3 : 0) - Math.min(4, x.f.bytes.length / 1e6);
    good.sort((a, b) => rank(a) - rank(b));
    let pick = good[0];
    if (good.length > 1) pick = await choose(good); if (!pick) return null;
    const file = pick.f.path.split('/').pop();
    const p = { id: uid(), name: (files.base && good.length === 1 ? files.base : file.replace(/\.\w+$/, '')).slice(0, 60), main: pick.f.path, mode: pick.info.mode, kind: pick.info.kind, console: !!pick.info.console, size: files.reduce((s, f) => s + f.bytes.length, 0), added: Date.now(), files: files.map(f => ({ path: f.path, bytes: f.bytes })) };
    try { await tx('readwrite', s => s.put(p)); } catch { ST.toast('There wasn\u2019t room to keep this program, so it will only run this once.', { title: 'Windows Programs' }); }
    return p;
  }
  function choose(list) {
    return new Promise(res => {
      const d = document.createElement('div'); d.className = 'ws-dlg-backdrop on'; d.dataset.naDyn = '';
      d.innerHTML = `<div class="ws-dlg" role="dialog" aria-modal="true" aria-label="Choose a program"><div class="ws-dlg-title">Which one should open?</div><div class="ex-pick">${list.slice(0, 60).map((x, i) => `<button type="button" data-i="${i}"><b>${esc(x.f.path.split('/').pop())}</b><small>${esc(x.info.kind)}, ${fmtBytes(x.f.bytes.length)}</small></button>`).join('')}</div><div class="ws-dlg-btns"><button type="button" class="ws-dlg-btn">Cancel</button></div></div>`;
      const end = v => { d.remove(); res(v); };
      d.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) end(list[b.dataset.i]); else if (e.target.closest('.ws-dlg-btn')) end(null); });
      d.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); end(null); } });
      document.body.appendChild(d); d.querySelector('button').focus();
    });
  }
  async function fromInput(list) { const out = []; for (const f of list) out.push({ path: clean(f.webkitRelativePath || f._path || f.name), bytes: new Uint8Array(await f.arrayBuffer()) }); return out; }
  async function fromDrop(dt) {
    const entries = [...dt.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
    if (!entries.length) return fromInput(dt.files);
    const out = [];
    const walk = async (e, pre) => {
      if (e.isFile) { const f = await new Promise((a, b) => e.file(a, b)); f._path = pre + f.name; out.push(f); }
      else { const r = e.createReader(); for (;;) { const b = await new Promise((x, y) => r.readEntries(x, y)); if (!b.length) break; for (const c of b) await walk(c, pre + e.name + '/'); } }
    };
    for (const e of entries) await walk(e, '');
    return fromInput(out);
  }

  /* ---------- the app ---------- */
  const BUILT = [['Minesweeper', ['winemine']], ['Notepad', ['notepad']], ['WordPad', ['wordpad']], ['File Manager', ['winefile']], ['Clock', ['clock']], ['Task Manager', ['taskmgr']], ['Registry Editor', ['regedit']], ['Command Prompt', ['wineconsole', 'cmd']]];
  const HUES = [212, 262, 330, 12, 34, 150, 186];
  const face = name => `<span class="ex-face" style="--h:${HUES[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % HUES.length]}">${esc(name.trim()[0]?.toUpperCase() || '?')}</span>`;
  const okBrowser = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 10, 8, 1, 6, 0, 31, 64, 0, 11, 11])); } catch { return false; } };   // try_table: needed by the Windows engine

  WM.registerApp({
    id: 'exe', name: 'Windows Programs', short: 'Programs', title: 'Windows Programs', width: 900, height: 720,
    mount(box, win, opts = {}) {
      let frame = null, running = null, gone = false;
      box.innerHTML = `<div class="ex"><div class="ex-lib"></div><div class="ex-run" hidden><div class="ex-bar"><b></b><span class="ex-gap"></span><button type="button" class="wos-btn" data-a="full">${ui('fullscreen')}<span>Full screen</span></button><button type="button" class="wos-btn" data-a="stop">Quit program</button></div><div class="ex-stage"><div class="ex-wait"><div class="ex-prog"><i></i></div><p></p></div></div></div></div>
        <input type="file" class="ex-file" accept=".exe,.msi,.com,.bat,.zip" multiple hidden><input type="file" class="ex-dir" webkitdirectory hidden>`;
      const $ = s => box.querySelector(s), lib = $('.ex-lib'), stage = $('.ex-stage'), wait = $('.ex-wait');

      async function draw(msg = '') {
        const list = (await tx('readonly', s => s.getAll()).catch(() => [])).sort((a, b) => b.added - a.added);
        if (gone) return;
        lib.innerHTML = `<div class="ex-drop"><div>${window.WavedIcons.app('exe')}</div><h2>Run a Windows or DOS program</h2><p>Drop an .exe, a .zip or a folder here. Most programs need the other files that came with them, so a zip or folder is best.</p><div><button type="button" class="wos-btn wos-btn-primary" data-a="file">Choose File</button><button type="button" class="wos-btn" data-a="dir">Choose Folder</button></div>${msg ? `<p class="ex-err" role="alert">${esc(msg)}</p>` : ''}</div>
          ${list.length ? `<h3>Your programs</h3><div class="ex-grid">${list.map(p => `<div class="ex-item"><button type="button" data-run="${esc(p.id)}" title="${esc(p.kind)}, ${fmtBytes(p.size)}">${face(p.name)}<span>${esc(p.name)}</span></button><button type="button" class="ex-del" data-del="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">${ui('close')}</button></div>`).join('')}</div>` : ''}
          <h3>Included</h3><div class="ex-grid">${BUILT.map(([n], i) => `<div class="ex-item"><button type="button" data-built="${i}">${face(n)}<span>${n}</span></button></div>`).join('')}</div>
          <p class="ex-note">Older and smaller 32-bit programs work best. 64-bit programs, .NET programs and games with heavy 3D won\u2019t run, and Windows programs have no sound. Programs run inside this page and can\u2019t touch your real computer.</p>`;
      }
      const err = e => draw(e?.message || String(e));
      async function take(getFiles) { try { const f = await getFiles(); if (!f.length) return; const p = await add(f); if (p) run(p); else draw(); } catch (e) { console.warn('[exe]', e); err(e); } }

      function run(p) {
        if (p.mode === 'win' && !okBrowser()) return err('This browser is too old to run Windows programs. It needs Chrome or Edge 137, Firefox 131 or Safari 18.4, or newer.');
        if (location.protocol === 'file:') return err('Programs can\u2019t run when the site is opened as a file. They work once it\u2019s on a web address.');
        window.__programRunning = true;   // the wallpaper holds still so the program gets the processor
        running = p; lib.hidden = true; $('.ex-run').hidden = false; wait.hidden = false; $('.ex-bar b').textContent = p.name; win.setTitle(p.name);
        $('.ex-wait p').textContent = 'Starting'; $('.ex-prog i').style.width = '3%';
        frame = document.createElement('iframe'); frame.className = 'ex-frame'; frame.setAttribute('aria-label', p.name); frame.allow = 'autoplay; fullscreen; gamepad'; frame.src = 'exe/player.html';
        stage.prepend(frame);
      }
      function start() {
        const p = running, W = (p.main || '').replace(/\//g, '\\');
        const path = 'C:\\files\\' + W, folder = p.main && p.main.includes('/') ? '/' + p.main.slice(0, p.main.lastIndexOf('/')) : '';
        const cmd = p.cmd || (/\.msi$/i.test(W) ? ['msiexec', '/i', path] : p.console ? ['wineconsole', 'cmd', '/k', path] : [path]);
        // keep: installed programs, saves and settings stay on the C: drive between runs
        frame.contentWindow.postMessage({ type: 'exe:run', mode: p.mode, main: p.main, files: p.files || [], cmd, dir: p.files ? '/home/username/.wine/drive_c/files' + folder : '', width: 1024, height: 768, keep: true }, location.origin);
      }
      let stopping = false;
      async function stop(msg) {
        if (!frame || stopping) return; stopping = true;
        const f = frame;
        if (!msg) await new Promise(res => { const t = setTimeout(res, 4000); const on = e => { if (e.source === f.contentWindow && e.data?.type === 'exe:stopped') { clearTimeout(t); removeEventListener('message', on); res(); } }; addEventListener('message', on); f.contentWindow?.postMessage({ type: 'exe:stop' }, location.origin); });
        f.remove(); frame = null; running = null; stopping = false; window.__programRunning = false;
        if (gone) return;
        lib.hidden = false; $('.ex-run').hidden = true; win.setTitle('Windows Programs'); draw(msg || '');
      }
      const onMsg = e => {
        if (!frame || e.source !== frame.contentWindow) return;
        const d = e.data || {};
        if (d.type === 'exe:hello') start();
        else if (d.type === 'exe:status') { $('.ex-wait p').textContent = d.text; if (d.pct != null) $('.ex-prog i').style.width = Math.round(d.pct * 100) + '%'; }
        else if (d.type === 'exe:ready') { wait.hidden = true; frame.focus(); }
        else if (d.type === 'exe:exit') stop();
        else if (d.type === 'exe:error') stop(d.message);
      };
      addEventListener('message', onMsg);
      box.addEventListener('click', async e => {
        const a = e.target.closest('[data-a]')?.dataset.a, r = e.target.closest('[data-run]'), b = e.target.closest('[data-built]'), x = e.target.closest('[data-del]');
        if (a === 'file') $('.ex-file').click(); else if (a === 'dir') $('.ex-dir').click();
        else if (a === 'stop') stop(); else if (a === 'full') { stage.requestFullscreen?.().then(() => frame?.focus()).catch(() => { }); }
        else if (r) { const p = await tx('readonly', s => s.get(r.dataset.run)).catch(() => null); if (p) run(p); }
        else if (b) { const [n, cmd] = BUILT[b.dataset.built]; run({ name: n, mode: 'win', cmd }); }
        else if (x) { const id = x.dataset.del, p = await tx('readonly', s => s.get(id)); await tx('readwrite', s => s.delete(id)); draw(); ST.toast(`Removed ${p.name}`, { duration: 6000, action: { label: 'Undo', run: async () => { await tx('readwrite', s => s.put(p)); if (!gone && !frame) draw(); } } }); }
      });
      for (const s of ['.ex-file', '.ex-dir']) $(s).addEventListener('change', e => { const l = [...e.target.files]; e.target.value = ''; take(() => fromInput(l)); });
      box.addEventListener('dragover', e => { e.preventDefault(); $('.ex-drop')?.classList.add('over'); });
      box.addEventListener('dragleave', e => { if (!box.contains(e.relatedTarget)) $('.ex-drop')?.classList.remove('over'); });
      box.addEventListener('drop', e => { e.preventDefault(); if (!frame) { const g = fromDrop(e.dataTransfer); take(() => g); } });
      const params = p => { if (p?.files && !frame) take(async () => p.files); };
      draw().then(() => params(opts));
      return { onParams: params, cleanup() { gone = true; window.__programRunning = false; if (frame) { const f = frame; f.contentWindow?.postMessage({ type: 'exe:stop' }, location.origin); f.remove(); frame = null; } removeEventListener('message', onMsg); } };
    }
  });
  window.HalcyonExe = { inspect, unzip, isProg };
})();
