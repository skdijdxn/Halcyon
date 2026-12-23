// Runs one Windows or DOS program. The EXE Runner app (js/35-app-exe.js) opens this page in a frame and sends { type: 'exe:run' }.
// Windows: Boxedwine (an emulated 32-bit PC with Wine). DOS: DOSBox. Every file comes from this folder; nothing is downloaded from anywhere else.
(() => {
  'use strict';
  const up = (type, data = {}) => parent.postMessage({ type: 'exe:' + type, ...data }, location.origin === 'null' ? '*' : location.origin);
  const status = (text, pct = null) => up('status', { text, pct });
  const fail = msg => up('error', { message: String(msg?.message || msg) });
  const canvas = document.getElementById('canvas'), top2d = document.getElementById('boxedwine-webgl-canvas-0'), frame = document.getElementById('frame');
  document.addEventListener('contextmenu', e => e.preventDefault());
  const size = (w, h) => { frame.style.setProperty('--boxedwine-canvas-width', w); frame.style.setProperty('--boxedwine-canvas-height', h); };
  const C_DRIVE = '/root/home/username/.wine/drive_c';
  let started = false, stopSync = null;

  /* ---------- the Windows system: a 92 MB file in five parts, kept by the browser after the first time ---------- */
  async function systemZip() {
    const info = await (await fetch('wine/system.json')).json().catch(() => null);
    if (!info) throw new Error('The Windows files are missing. Upload the whole exe/wine folder with the site.');
    const name = 'halcyon-exe-' + info.sha256.slice(0, 12);
    const cache = await caches.open(name).catch(() => null);
    if (cache) for (const k of await caches.keys()) if (k.startsWith('halcyon-exe-') && k !== name) caches.delete(k);
    const out = new Uint8Array(info.bytes);
    let got = 0;
    const part = async i => {
      const url = new URL(`wine/system-${i}.bin`, document.baseURI).href, at = i * info.part, len = Math.min(info.part, info.bytes - at);
      let r = await cache?.match(url), saved = !!r;
      if (!r) r = await fetch(url);
      if (!r.ok) throw new Error(`Part ${i + 1} of the Windows files is missing (system-${i}.bin).`);
      const rd = r.body.getReader(); let p = at;
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        if (p + value.length > at + len) throw new Error(`system-${i}.bin is damaged. Upload it again.`);
        out.set(value, p); p += value.length; got += value.length;
        status(saved ? 'Loading Windows files' : `Getting Windows files, ${Math.round(got / 1048576)} of ${Math.round(info.bytes / 1048576)} MB`, got / info.bytes * 0.5);
      }
      if (p !== at + len) throw new Error(`system-${i}.bin is incomplete. Upload it again.`);
      if (!saved && cache) cache.put(url, new Response(out.slice(at, at + len))).catch(() => { });
    };
    await Promise.all(Array.from({ length: info.parts }, (_, i) => part(i)));
    return out;
  }

  async function runWindows({ files, cmd, dir, width = 1024, height = 768, keep }) {
    const zip = await systemZip();
    status('Starting Windows', 0.52);
    const t0 = performance.now(); let shown = false, ctx = null, syncing = false;
    // Wine takes about 10 to 30 seconds to start and doesn't report progress, so ease towards the end of the bar
    const ease = setInterval(() => { if (!shown) status('Starting Windows', 0.52 + 0.45 * (1 - Math.exp(-(performance.now() - t0) / 14000))); }, 400);
    size(width, height);
    const sync = () => new Promise(res => { if (!keep || syncing) return res(); syncing = true; Module.FS.syncfs(false, () => { syncing = false; res(); }); });
    const log = [];
    window.Module = {
      canvas,
      locateFile: p => 'wine/' + p,
      print: t => { log.push(t); if (log.length > 200) log.shift(); up('log', { text: t }); },
      printErr: t => { log.push(t); up('log', { text: t }); },
      arguments: ['-root', '/root', '-zip', '/zips/system.zip', '-nosound', '-resolution', `${width}x${height}`,
        // no Mono or Gecko: Wine would otherwise ask to download them at the first start
        '-env', 'WINEDLLOVERRIDES=mscoree,mshtml=', '-w', dir || '/home/username/.wine/drive_c', '/bin/wine', ...cmd],
      boxedwinePresentSoftwareFrame(w, h, buffer) {
        if (!buffer || !w || !h) return;
        if (top2d.width !== w || top2d.height !== h) { top2d.width = w; top2d.height = h; size(w, h); }
        ctx = ctx || top2d.getContext('2d');
        ctx.putImageData(new ImageData(new Uint8ClampedArray(buffer), w, h), 0, 0);
        if (!shown) { shown = true; clearInterval(ease); up('ready'); canvas.focus(); }
      },
      onExit: code => { clearInterval(ease); sync().then(() => up('exit', { code })); },
      onAbort: why => { clearInterval(ease); fail(why || 'The program stopped unexpectedly.'); },
      setWindowTitle: () => { },
      preRun: [() => {
        const FS = Module.FS;
        FS.mkdir('/zips'); FS.writeFile('/zips/system.zip', zip, { canOwn: true });
        FS.mkdirTree('/root');
        const put = () => files.forEach(f => {
          const p = `${C_DRIVE}/files/${f.path}`;
          FS.mkdirTree(p.slice(0, p.lastIndexOf('/')));
          if (!FS.analyzePath(p).exists || !keep) FS.writeFile(p, f.bytes);   // keep files a program has changed, like saves and settings
        });
        if (!keep) { FS.mkdirTree(C_DRIVE + '/files'); put(); return; }
        FS.mount(FS.filesystems.IDBFS, {}, '/root');
        Module.addRunDependency('c-drive');
        FS.syncfs(true, err => { if (err) console.warn('[exe] could not read the saved C: drive', err); FS.mkdirTree(C_DRIVE + '/files'); put(); Module.removeRunDependency('c-drive'); });
      }]
    };
    if (keep) { const iv = setInterval(() => shown && sync(), 15000); addEventListener('pagehide', sync); stopSync = () => { clearInterval(iv); return sync(); }; }
    addEventListener('error', e => { if (!shown) { clearInterval(ease); fail(e.message); } });
    const s = document.createElement('script'); s.src = 'wine/boxedwine.js'; s.onerror = () => fail('boxedwine.js is missing from exe/wine.'); document.body.append(s);
  }

  /* ---------- DOS ---------- */
  const DOS_KEYS = { Escape: 256, Enter: 257, NumpadEnter: 257, Tab: 258, Backspace: 259, Insert: 260, Delete: 261, ArrowRight: 262, ArrowLeft: 263, ArrowDown: 264, ArrowUp: 265, PageUp: 266, PageDown: 267, Home: 268, End: 269, CapsLock: 280, Space: 32, Quote: 39, Comma: 44, Minus: 45, Period: 46, Slash: 47, Semicolon: 59, Equal: 61, BracketLeft: 91, Backslash: 92, BracketRight: 93, Backquote: 96, ShiftLeft: 340, ControlLeft: 341, AltLeft: 342, ShiftRight: 344, ControlRight: 345, AltRight: 346, NumpadDecimal: 330, NumpadDivide: 331, NumpadMultiply: 332, NumpadSubtract: 333, NumpadAdd: 334 };
  for (let i = 1; i <= 12; i++) DOS_KEYS['F' + i] = 289 + i;
  for (let i = 0; i < 26; i++) DOS_KEYS['Key' + String.fromCharCode(65 + i)] = 65 + i;
  for (let i = 0; i < 10; i++) { DOS_KEYS['Digit' + i] = 48 + i; DOS_KEYS['Numpad' + i] = 320 + i; }

  async function runDos({ files, main, args = '' }) {
    status('Starting DOS', 0.3);
    document.body.className = 'dos'; top2d.remove(); size(640, 480);
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'dos/emulators.js'; s.onload = res; s.onerror = () => rej(new Error('emulators.js is missing from exe/dos.')); document.head.append(s); });
    const em = window.emulators; em.pathPrefix = new URL('dos/', document.baseURI).href;
    // DOS only knows 8.3 names; the shell expands the short form of long ones by itself, but the folder has to be entered first
    const slash = main.lastIndexOf('/'), dir = slash < 0 ? '' : main.slice(0, slash).replace(/\//g, '\\'), exe = main.slice(slash + 1);
    const conf = `[sdl]\nautolock=false\n[dosbox]\nmachine=svga_s3\nmemsize=16\n[cpu]\ncore=auto\ncputype=auto\ncycles=auto\n[mixer]\nrate=44100\n[sblaster]\nsbtype=sb16\n[autoexec]\n@echo off\nmount c . > nul\nc:\ncls\n${dir ? `cd "${dir}"\n` : ''}${exe} ${args}\n`;
    const init = [{ dosboxConf: conf, jsdosConf: { version: '8' } }, ...files.map(f => ({ path: f.path, contents: f.bytes }))];
    const ci = await em.dosboxWorker(init);
    const g = canvas.getContext('2d'); let img = null, w = 0, h = 0, first = true;
    const resize = (a, b) => { w = a; h = b; canvas.width = a; canvas.height = b; img = g.createImageData(a, b); size(4, 3); };   // DOS screens were 4:3 whatever their pixel count
    resize(ci.width() || 640, ci.height() || 400);
    const ev = ci.events();
    ev.onFrameSize(resize);
    ev.onFrame((rgb, rgba) => {
      if (rgba) { if (rgba.length !== w * h * 4) return; img.data.set(rgba); for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255; }
      else if (rgb) { if (rgb.length !== w * h * 3) return; const d = img.data; for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) { d[j] = rgb[i]; d[j + 1] = rgb[i + 1]; d[j + 2] = rgb[i + 2]; d[j + 3] = 255; } }
      else return;
      g.putImageData(img, 0, 0);
      if (first) { first = false; up('ready'); canvas.focus(); }
    });
    ev.onExit(() => up('exit', { code: 0 }));
    // sound: queue DOSBox's samples one after another
    let ac = null, next = 0;
    ev.onSoundPush(s => {
      if (!ac || ac.state !== 'running' || !s.length) return;
      const b = ac.createBuffer(1, s.length, ci.soundFrequency()); b.copyToChannel(s, 0);
      const n = ac.createBufferSource(); n.buffer = b; n.connect(ac.destination);
      next = Math.max(next, ac.currentTime + 0.06); if (next > ac.currentTime + 0.4) return; n.start(next); next += b.duration;
    });
    const wake = () => { try { ac = ac || new AudioContext(); ac.resume(); } catch { } };
    addEventListener('pointerdown', wake); addEventListener('keydown', wake); wake();
    const key = (e, d) => { const k = DOS_KEYS[e.code]; if (k === undefined) return; e.preventDefault(); ci.sendKeyEvent(k, d); };
    addEventListener('keydown', e => { if (!e.repeat) key(e, true); else e.preventDefault(); }); addEventListener('keyup', e => key(e, false));
    const pos = e => { const r = canvas.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
    canvas.addEventListener('pointermove', e => ci.sendMouseMotion(...pos(e)));
    const btn = d => e => { canvas.focus(); ci.sendMouseMotion(...pos(e)); ci.sendMouseButton(e.button === 2 ? 1 : 0, d); };
    canvas.addEventListener('pointerdown', btn(true)); canvas.addEventListener('pointerup', btn(false));
    stopSync = () => ci.exit().catch(() => { });
  }

  addEventListener('message', async e => {
    if (e.source !== parent) return;
    const d = e.data || {};
    if (d.type === 'exe:stop') { await stopSync?.(); up('stopped'); }
    if (d.type !== 'exe:run' || started) return;
    started = true;
    try { await (d.mode === 'dos' ? runDos(d) : runWindows(d)); } catch (err) { console.error(err); fail(err); }
  });
  addEventListener('pointerdown', () => canvas.focus());
  up('hello');
})();
