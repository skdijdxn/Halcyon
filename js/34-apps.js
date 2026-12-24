// Calculator, Tasks, Clock, Paint, Weather, Activity, and the Terminal's built-in shell.
(() => {
  'use strict';
  const S = window.HalcyonShell, { Tasks, Timers, store, uid, dayKey, mmss, calc, fmtNum, fmtBytes, lsBytes, esc } = S;
  const ST = window.HalcyonState, WM = window.HalcyonWM, ui = n => window.HalcyonIcons.ui(n);
  const reg = d => WM.registerApp({ short: d.name, title: d.name, ...d });
  const download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); };

  /* ============================== Calculator ============================== */
  reg({
    id: 'calculator', name: 'Calculator', width: 372, height: 560,
    mount(box, win) {
      const KEYS = [['sin(', 'sin'], ['cos(', 'cos'], ['tan(', 'tan'], ['deg', 'Deg'], ['back', '\u232b'],
        ['√(', '√'], ['^', 'xʸ'], ['(', '('], [')', ')'], ['C', 'C', 'op'],
        ['log(', 'log'], ['7', '7', 'n'], ['8', '8', 'n'], ['9', '9', 'n'], ['÷', '÷', 'op'],
        ['ln(', 'ln'], ['4', '4', 'n'], ['5', '5', 'n'], ['6', '6', 'n'], ['×', '×', 'op'],
        ['π', 'π'], ['1', '1', 'n'], ['2', '2', 'n'], ['3', '3', 'n'], ['-', '−', 'op'],
        ['!', 'n!'], ['0', '0', 'n'], ['.', '.', 'n'], ['%', '%', 'n'], ['+', '+', 'op']];
      box.innerHTML = `<div class="ca"><div class="ca-log" aria-label="History"></div><input class="ca-in" type="text" inputmode="none" autocomplete="off" spellcheck="false" aria-label="Expression" placeholder="0"><output class="ca-out"></output><div class="ca-keys">${KEYS.map(([v, l, c]) => `<button type="button" data-k="${v}" class="${c || 'fn'}">${l}</button>`).join('')}<button type="button" data-k="=" class="eq">=</button></div></div>`;
      const inp = box.querySelector('.ca-in'), out = box.querySelector('.ca-out'), log = box.querySelector('.ca-log');
      let deg = store.get('hal.calc.deg', true), hist = store.get('hal.calc.v1', []), fresh = false;
      const degB = box.querySelector('[data-k="deg"]');
      const sync = () => { degB.textContent = deg ? 'Deg' : 'Rad'; out.classList.remove('err'); try { out.textContent = inp.value && !/^[\d.,]+$/.test(inp.value) ? '= ' + fmtNum(calc(inp.value, { deg })) : ''; } catch { out.textContent = ''; } };
      const drawLog = () => { log.innerHTML = hist.map((h, i) => `<button type="button" data-h="${i}" title="Use this answer"><span>${esc(h[0])}</span><b>${esc(h[1])}</b></button>`).join(''); log.scrollTop = log.scrollHeight; };
      const put = t => {
        if (fresh && /^[\d.π(√]|^[a-z]/.test(t)) inp.value = '';
        fresh = false;
        const a = inp.selectionStart ?? inp.value.length; inp.setRangeText(t, a, inp.selectionEnd ?? a, 'end'); sync();
      };
      const equals = () => {
        if (!inp.value.trim()) return;
        try { const v = fmtNum(calc(inp.value, { deg })); hist = [...hist, [inp.value, v]].slice(-40); store.set('hal.calc.v1', hist); inp.value = v.replace(/,/g, ''); fresh = true; drawLog(); sync(); }
        catch (e) { out.textContent = e.message; out.classList.add('err'); }
      };
      const press = k => {
        if (k === '=') equals();
        else if (k === 'C') { if (!inp.value) { hist = []; store.set('hal.calc.v1', hist); drawLog(); } inp.value = ''; fresh = false; sync(); }
        else if (k === 'back') { const a = inp.selectionStart, b = inp.selectionEnd; if (a !== b) inp.setRangeText('', a, b, 'end'); else if (a > 0) { const m = /(?:[a-z]+\(|√\(|.)$/.exec(inp.value.slice(0, a)); inp.setRangeText('', a - m[0].length, a, 'end'); } fresh = false; sync(); }
        else if (k === 'deg') { deg = !deg; store.set('hal.calc.deg', deg); sync(); }
        else put(k);
        inp.focus();
      };
      box.querySelector('.ca-keys').addEventListener('pointerdown', e => e.preventDefault());   // keep the caret where it is
      box.querySelector('.ca-keys').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
      log.addEventListener('click', e => { const b = e.target.closest('[data-h]'); if (b) { put(hist[b.dataset.h][1].replace(/,/g, '')); inp.focus(); } });
      inp.addEventListener('keydown', e => {
        const map = { '*': '×', '/': '÷', Enter: '=', '=': '=' };
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (map[e.key]) { e.preventDefault(); press(map[e.key]); }
        else if (e.key === 'Escape') { e.preventDefault(); press('C'); }
        else if (e.key.length === 1) { e.preventDefault(); put(e.key); }
        else fresh = false;
      });
      inp.addEventListener('input', sync);
      drawLog(); sync(); setTimeout(() => inp.focus(), 60);
    }
  });

  /* ============================== Tasks ============================== */
  reg({
    id: 'tasks', name: 'Tasks', width: 620, height: 540,
    mount(box) {
      let view = 'open';
      box.innerHTML = `<div class="tk"><form class="tk-add"><input type="text" class="wos-input" placeholder="What needs doing?" maxlength="400" aria-label="New task"><input type="date" class="wos-input" aria-label="Due date"><button type="submit" class="wos-btn wos-btn-primary">Add</button></form>
        <div class="tk-tabs set-seg">${[['open', 'To do'], ['today', 'Today'], ['star', 'Starred'], ['done', 'Done']].map(([v, l]) => `<button type="button" data-v="${v}">${l}</button>`).join('')}</div><div class="tk-list"></div><div class="tk-foot"><span></span><button type="button" class="wos-btn">Clear done</button></div></div>`;
      const list = box.querySelector('.tk-list'), form = box.querySelector('form'), [text, date] = form.querySelectorAll('input');
      const rel = due => { const [y, m, d] = due.split('-').map(Number), diff = Math.round((new Date(y, m - 1, d) - new Date(new Date().toDateString())) / 864e5); return [diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: diff > 0 && diff < 7 ? 'long' : undefined, ...(diff > 0 && diff < 7 ? {} : { month: 'short', day: 'numeric' }) }), diff < 0]; };
      function draw() {
        const all = Tasks.all(), today = dayKey(new Date());
        const show = all.filter(t => view === 'done' ? t.done : !t.done && (view === 'open' || (view === 'star' ? t.star : t.due && t.due <= today)))
          .sort((a, b) => (b.star ? 1 : 0) - (a.star ? 1 : 0) || (a.due || '9').localeCompare(b.due || '9') || b.at - a.at);
        box.querySelectorAll('.tk-tabs button').forEach(b => b.classList.toggle('active', b.dataset.v === view));
        list.innerHTML = show.map(t => { const [w, late] = t.due ? rel(t.due) : ['']; return `<div class="tk-row${t.done ? ' done' : ''}" data-task="${esc(t.id)}"><button type="button" class="tk-check" role="checkbox" aria-checked="${!!t.done}" aria-label="Done">${ui('check')}</button><span class="tk-text" title="Double-click to edit">${esc(t.text)}</span>${w ? `<span class="tk-due${late && !t.done ? ' late' : ''}">${esc(w)}</span>` : ''}<button type="button" class="tk-star${t.star ? ' on' : ''}" aria-label="Star" aria-pressed="${!!t.star}">${ui(t.star ? 'starFill' : 'star')}</button><button type="button" class="tk-del" aria-label="Delete">${ui('trash')}</button></div>`; }).join('')
          || `<div class="tk-none">${{ open: all.length ? 'Everything is done.' : 'No tasks yet. Add your first one above.', today: 'Nothing due today.', star: 'Star a task to keep it here.', done: 'Finished tasks land here.' }[view]}</div>`;
        const done = all.filter(t => t.done).length;
        box.querySelector('.tk-foot span').textContent = all.length ? `${done} of ${all.length} done` : '';
        box.querySelector('.tk-foot button').hidden = !done;
      }
      form.addEventListener('submit', e => { e.preventDefault(); if (Tasks.add(text.value, { due: date.value })) { text.value = ''; date.value = ''; if (view === 'done') { view = 'open'; draw(); } text.focus(); } });
      box.querySelector('.tk-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { view = b.dataset.v; draw(); } });
      box.querySelector('.tk-foot button').addEventListener('click', () => { const before = Tasks.all(); Tasks.save(before.filter(t => !t.done)); ST.toast('Cleared finished tasks', { duration: 5000, action: { label: 'Undo', run: () => Tasks.save([...Tasks.all(), ...before.filter(t => t.done)]) } }); });
      list.addEventListener('click', e => { const r = e.target.closest('[data-task]'); if (!r) return; const id = r.dataset.task, t = Tasks.all().find(x => x.id === id); if (!t) return; if (e.target.closest('.tk-check')) Tasks.patch(id, { done: !t.done }); else if (e.target.closest('.tk-star')) Tasks.patch(id, { star: !t.star }); else if (e.target.closest('.tk-del')) Tasks.remove(id); });
      list.addEventListener('dblclick', async e => { const r = e.target.closest('.tk-text')?.closest('[data-task]'); if (!r) return; const t = Tasks.all().find(x => x.id === r.dataset.task), v = await window.HalcyonDialog.prompt({ title: 'Edit task', value: t.text, okText: 'Save' }); if (v?.trim()) Tasks.patch(t.id, { text: v.trim().slice(0, 400) }); });
      const off = ST.on('tasks:change', draw);
      draw(); setTimeout(() => text.focus(), 60);
      return { cleanup: off };
    }
  });

  /* ============================== Clock ============================== */
  const CITIES = [['Los Angeles', 'America/Los_Angeles'], ['Denver', 'America/Denver'], ['Chicago', 'America/Chicago'], ['New York', 'America/New_York'], ['S\u00e3o Paulo', 'America/Sao_Paulo'], ['London', 'Europe/London'], ['Paris', 'Europe/Paris'], ['Cairo', 'Africa/Cairo'], ['Lagos', 'Africa/Lagos'], ['Dubai', 'Asia/Dubai'], ['Mumbai', 'Asia/Kolkata'], ['Bangkok', 'Asia/Bangkok'], ['Singapore', 'Asia/Singapore'], ['Manila', 'Asia/Manila'], ['Seoul', 'Asia/Seoul'], ['Tokyo', 'Asia/Tokyo'], ['Sydney', 'Australia/Sydney'], ['Auckland', 'Pacific/Auckland']];
  let sw = { base: 0, at: 0, laps: [] };   // keeps running when the window is closed
  reg({
    id: 'clock', name: 'Clock', width: 560, height: 520,
    mount(box) {
      let tab = Timers.all().length ? 'timer' : 'world';
      box.innerHTML = `<div class="ck"><div class="set-seg ck-tabs">${[['world', 'World'], ['alarm', 'Alarms'], ['stop', 'Stopwatch'], ['timer', 'Timers']].map(([v, l]) => `<button type="button" data-v="${v}">${l}</button>`).join('')}</div><div class="ck-body"></div></div>`;
      const body = box.querySelector('.ck-body');
      const el = () => sw.base + (sw.at ? performance.now() - sw.at : 0);
      const fmt = ms => { const c = Math.floor(ms / 10), h = Math.floor(c / 360000); return (h ? h + ':' : '') + `${String(Math.floor(c / 6000) % 60).padStart(2, '0')}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}<i>.${String(c % 100).padStart(2, '0')}</i>`; };
      const cities = () => store.get('hal.cities.v1', ['America/Los_Angeles', 'America/New_York', 'Europe/London', 'Asia/Tokyo']);
      function draw() {
        box.querySelectorAll('.ck-tabs button').forEach(b => b.classList.toggle('active', b.dataset.v === tab));
        if (tab === 'world') {
          const have = cities();
          body.innerHTML = `<div class="ck-now"><span></span><small></small></div><div class="ck-list">${have.map(z => { const c = CITIES.find(x => x[1] === z); return c ? `<div class="ck-row" data-z="${z}"><div><b>${c[0]}</b><small></small></div><span class="ck-t"></span><button type="button" class="tk-del" aria-label="Remove ${c[0]}">${ui('close')}</button></div>` : ''; }).join('')}</div><select class="chat-select ck-add" aria-label="Add a city"><option value="">Add a city</option>${CITIES.filter(c => !have.includes(c[1])).map(c => `<option value="${c[1]}">${c[0]}</option>`).join('')}</select>`;
          body.querySelector('.ck-add').addEventListener('change', e => { if (e.target.value) { store.set('hal.cities.v1', [...have, e.target.value]); draw(); } });
        } else if (tab === 'alarm') {
          const D = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' }));
          body.innerHTML = `<form class="ck-form"><input type="time" class="wos-input" required aria-label="Time"><input type="text" class="wos-input" placeholder="Label" maxlength="60" aria-label="Label"><button type="submit" class="wos-btn wos-btn-primary">Add</button></form><div class="ck-list">${Timers.alarms().map(a => `<div class="ck-row set-row" data-a="${esc(a.id)}"><div><b class="ck-at">${esc(a.time)}</b><small>${esc(a.label || 'Alarm')}</small><span class="ck-days">${D.map((d, i) => `<button type="button" data-d="${i}" class="${a.days?.includes(i) ? 'on' : ''}">${d}</button>`).join('')}</span></div><button type="button" class="wos-btn ck-on">${a.on ? 'On' : 'Off'}</button><button type="button" class="tk-del" aria-label="Delete alarm">${ui('trash')}</button></div>`).join('') || '<div class="tk-none">No alarms.</div>'}</div><p class="set-sub">Alarms and timers ring while Halcyon is open in a tab. Pick days to repeat one.</p>`;
          body.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const [t, l] = e.target.querySelectorAll('input'); Timers.saveAlarms([...Timers.alarms(), { id: uid(), time: t.value, label: l.value.trim(), on: true, days: [] }]); });
        } else if (tab === 'stop') {
          body.innerHTML = `<div class="ck-big"></div><div class="ck-btns"><button type="button" class="wos-btn" data-s="lap">${sw.at ? 'Lap' : 'Reset'}</button><button type="button" class="wos-btn wos-btn-primary" data-s="go">${sw.at ? 'Stop' : 'Start'}</button></div><div class="ck-list">${sw.laps.map((l, i) => `<div class="ck-row"><div>Lap ${i + 1}</div><span class="ck-t">${fmt(l - (sw.laps[i - 1] || 0))}</span></div>`).reverse().join('')}</div>`;
        } else {
          body.innerHTML = `<div class="ck-btns ck-pre">${[1, 5, 10, 15, 30, 60].map(m => `<button type="button" class="wos-btn" data-m="${m}">${m < 60 ? m + ' min' : '1 hour'}</button>`).join('')}</div><form class="ck-form"><input type="number" class="wos-input" min="1" max="1440" placeholder="Minutes" required aria-label="Minutes"><input type="text" class="wos-input" placeholder="Label" maxlength="60" aria-label="Label"><button type="submit" class="wos-btn wos-btn-primary">Start</button></form><div class="ck-list">${Timers.all().map(t => `<div class="ck-row" data-t="${esc(t.id)}"><div><b class="ck-at"></b><small>${esc(t.label || mmss(t.total) + ' timer')}</small></div><button type="button" class="wos-btn ck-p">${t.left ? 'Resume' : 'Pause'}</button><button type="button" class="tk-del" aria-label="Cancel timer">${ui('close')}</button></div>`).join('') || '<div class="tk-none">No timers running.</div>'}</div>`;
          body.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const [n, l] = e.target.querySelectorAll('input'); Timers.start(n.value * 60, l.value.trim()); });
        }
        tick();
      }
      function tick() {
        const now = new Date(), h12 = !ST.get('clock24h');
        if (tab === 'world') {
          const n = body.querySelector('.ck-now'); if (!n) return;
          n.firstChild.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: h12 });
          n.lastChild.textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
          body.querySelectorAll('[data-z]').forEach(r => {
            const z = r.dataset.z, there = new Date(now.toLocaleString('en-US', { timeZone: z })), here = new Date(now.toLocaleString('en-US')), diff = Math.round((there - here) / 9e5) / 4;
            const day = there.toDateString() === here.toDateString() ? 'Today' : there > here ? 'Tomorrow' : 'Yesterday';
            r.querySelector('.ck-t').textContent = now.toLocaleTimeString([], { timeZone: z, hour: '2-digit', minute: '2-digit', hour12: h12 });
            r.querySelector('small').textContent = `${day}, ${diff === 0 ? 'same time as you' : `${Math.abs(diff)} ${Math.abs(diff) === 1 ? 'hour' : 'hours'} ${diff > 0 ? 'ahead' : 'behind'}`}`;
          });
        } else if (tab === 'timer') Timers.all().forEach(t => { const r = body.querySelector(`[data-t="${CSS.escape(t.id)}"] .ck-at`); if (r) r.textContent = mmss(Timers.left(t)); });
      }
      let raf = 0, last = 0;
      const loop = t => { raf = requestAnimationFrame(loop); if (tab === 'stop') { const b = body.querySelector('.ck-big'); if (b) b.innerHTML = fmt(el()); } else if (t - last > 250) { last = t; tick(); } };
      raf = requestAnimationFrame(loop);
      box.querySelector('.ck-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { tab = b.dataset.v; draw(); } });
      body.addEventListener('click', e => {
        const z = e.target.closest('[data-z]'), a = e.target.closest('[data-a]'), t = e.target.closest('[data-t]'), s = e.target.closest('[data-s]'), m = e.target.closest('[data-m]'), del = e.target.closest('.tk-del');
        if (m) Timers.start(m.dataset.m * 60);
        else if (z && del) { store.set('hal.cities.v1', cities().filter(x => x !== z.dataset.z)); draw(); }
        else if (a) { const id = a.dataset.a, d = e.target.closest('[data-d]'), all = Timers.alarms(); if (del) Timers.saveAlarms(all.filter(x => x.id !== id)); else if (e.target.closest('.ck-on')) Timers.saveAlarms(all.map(x => x.id === id ? { ...x, on: !x.on, last: '' } : x)); else if (d) { const i = +d.dataset.d; Timers.saveAlarms(all.map(x => x.id === id ? { ...x, days: x.days?.includes(i) ? x.days.filter(y => y !== i) : [...(x.days || []), i] } : x)); } }
        else if (t) { if (del) Timers.remove(t.dataset.t); else if (e.target.closest('.ck-p')) Timers.toggle(t.dataset.t); }
        else if (s) {
          if (s.dataset.s === 'go') sw = sw.at ? { ...sw, base: el(), at: 0 } : { ...sw, at: performance.now() };
          else if (sw.at) sw.laps.push(el()); else sw = { base: 0, at: 0, laps: [] };
          draw();
        }
      });
      const off = ST.on('timers:change', draw);
      draw();
      return { cleanup() { off(); cancelAnimationFrame(raf); } };
    }
  });

  /* ============================== Paint ============================== */
  reg({
    id: 'paint', name: 'Paint', width: 940, height: 620,
    mount(box, win) {
      const W = 1280, H = 800, COLORS = ['#14110f', '#ffffff', '#8b8f98', '#e5484d', '#ff9a3d', '#ffd84d', '#46a758', '#3ba7c9', '#3e63dd', '#8e4ec6', '#e5609e', '#8a5a3b'];
      const TOOLS = [['pen', 'Pen'], ['marker', 'Marker'], ['eraser', 'Eraser'], ['line', 'Line'], ['rect', 'Box'], ['oval', 'Oval'], ['fill', 'Fill']];
      box.innerHTML = `<div class="pt"><div class="pt-bar"><div class="set-seg pt-tools">${TOOLS.map(([v, l]) => `<button type="button" data-v="${v}">${l}</button>`).join('')}</div><label class="pt-size"><input type="range" min="1" max="60" value="6" aria-label="Brush size"><span>6</span></label><span class="pt-gap"></span><button type="button" class="wos-btn" data-a="undo" title="Undo (Ctrl+Z)">Undo</button><button type="button" class="wos-btn" data-a="redo" title="Redo (Ctrl+Y)">Redo</button><button type="button" class="wos-btn" data-a="clear">Clear</button><button type="button" class="wos-btn wos-btn-primary" data-a="save">Save</button></div>
        <div class="pt-stage"><canvas class="pt-canvas" width="${W}" height="${H}" tabindex="0" aria-label="Drawing"></canvas></div>
        <div class="pt-colors">${COLORS.map(c => `<button type="button" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}<input type="color" value="#ff9a3d" aria-label="Custom colour"></div></div>`;
      const cv = box.querySelector('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
      const wipe = () => { g.globalAlpha = 1; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); };
      wipe();
      let tool = 'pen', color = COLORS[0], size = 6, undo = [], redo = [], dirty = false;
      const snap = () => g.getImageData(0, 0, W, H);
      const push = s => { undo.push(s); if (undo.length > 20) undo.shift(); redo = []; dirty = true; sync(); };
      const sync = () => {
        box.querySelectorAll('.pt-tools button').forEach(b => b.classList.toggle('active', b.dataset.v === tool));
        box.querySelectorAll('[data-c]').forEach(b => b.classList.toggle('active', b.dataset.c === color));
        box.querySelector('[data-a=undo]').disabled = !undo.length; box.querySelector('[data-a=redo]').disabled = !redo.length;
      };
      const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
      function flood(x, y) {
        x = Math.floor(x); y = Math.floor(y);
        const im = snap(), d = new Uint32Array(im.data.buffer), n = parseInt(color.slice(1), 16), to = (255 << 24 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16) >>> 0, from = d[y * W + x];
        if (from === to) return;
        const fr = from & 255, fg = from >> 8 & 255, fb = from >> 16 & 255;
        const like = v => v !== to && Math.abs((v & 255) - fr) + Math.abs((v >> 8 & 255) - fg) + Math.abs((v >> 16 & 255) - fb) < 90;   // soft edges get filled too
        const st = [x, y];
        while (st.length) {
          const cy = st.pop(); let cx = st.pop();
          while (cx > 0 && like(d[cy * W + cx - 1])) cx--;
          let up = false, dn = false;
          for (; cx < W && like(d[cy * W + cx]); cx++) {
            d[cy * W + cx] = to;
            const u = cy > 0 && like(d[(cy - 1) * W + cx]), o = cy < H - 1 && like(d[(cy + 1) * W + cx]);
            if (u && !up) st.push(cx, cy - 1); if (o && !dn) st.push(cx, cy + 1);
            up = u; dn = o;
          }
        }
        g.putImageData(im, 0, 0);
      }
      let stop = null;
      cv.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault(); cv.focus({ preventScroll: true });
        const before = snap(), p0 = pt(e);
        if (tool === 'fill') { push(before); flood(...p0); return; }
        try { cv.setPointerCapture(e.pointerId); } catch { }
        push(before);
        const pts = [p0];
        const shape = tool === 'line' || tool === 'rect' || tool === 'oval';
        const paint = (p, shift) => {
          g.lineCap = g.lineJoin = 'round'; g.lineWidth = tool === 'marker' ? size * 2.4 : tool === 'eraser' ? size * 2 : size;
          g.strokeStyle = tool === 'eraser' ? '#fff' : color; g.globalAlpha = tool === 'marker' ? 0.38 : 1;
          if (shape || tool === 'marker') g.putImageData(before, 0, 0);
          g.beginPath();
          if (shape) {
            let [x, y] = p; const [a, b] = p0;
            if (shift && tool !== 'line') { const m = Math.max(Math.abs(x - a), Math.abs(y - b)); x = a + Math.sign(x - a || 1) * m; y = b + Math.sign(y - b || 1) * m; }
            else if (shift) { const an = Math.round(Math.atan2(y - b, x - a) / (Math.PI / 12)) * Math.PI / 12, l = Math.hypot(x - a, y - b); x = a + Math.cos(an) * l; y = b + Math.sin(an) * l; }
            if (tool === 'line') { g.moveTo(a, b); g.lineTo(x, y); } else if (tool === 'rect') g.rect(a, b, x - a, y - b); else g.ellipse((a + x) / 2, (b + y) / 2, Math.abs(x - a) / 2, Math.abs(y - b) / 2, 0, 0, 7);
          } else {
            // smooth through midpoints; the marker redraws its whole stroke so overlaps don't darken
            const s = tool === 'marker' ? pts : pts.slice(-3), mid = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2];
            const f = s.length > 2 && tool !== 'marker' ? mid(s[0], s[1]) : s[0];
            g.moveTo(...f);
            if (s.length < 2) g.lineTo(f[0] + 0.01, f[1]);
            for (let i = 1; i < s.length - 1; i++) g.quadraticCurveTo(...s[i], ...mid(s[i], s[i + 1]));
            if (s.length === 2) g.lineTo(...mid(s[0], s[1]));
          }
          g.stroke(); g.globalAlpha = 1;
        };
        const mv = ev => { (ev.getCoalescedEvents?.().length ? ev.getCoalescedEvents() : [ev]).forEach(c => { pts.push(pt(c)); if (!shape && tool !== 'marker') paint(); }); if (shape || tool === 'marker') paint(pt(ev), ev.shiftKey); };
        stop = () => { cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', stop); cv.removeEventListener('pointercancel', stop); stop = null; };
        cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', stop); cv.addEventListener('pointercancel', stop);
        if (!shape) paint(p0);
      });
      const back = (a, b) => { if (!a.length || stop) return; b.push(snap()); g.putImageData(a.pop(), 0, 0); sync(); };
      const save = () => window.HalcyonMenu.open([
        { label: 'Download PNG', icon: ui('download'), action: () => cv.toBlob(b => { download(b, 'drawing.png'); dirty = false; }) },
        { label: 'Save to Files', icon: ui('folder'), action: () => {
          const fs = window.HalcyonFS.load(); let n = 1; while (fs[`/Home/Media/Drawing ${n}.png`]) n++;
          const data = cv.toDataURL('image/png'); fs[`/Home/Media/Drawing ${n}.png`] = { type: 'file', mime: 'image/png', dataUrl: data, size: Math.round(data.length * 0.75), mtime: Date.now() };
          if (store.set('hal.fs.v1', fs)) { dirty = false; ST.emit('fs:change'); ST.toast(`Saved as Drawing ${n}.png`, { action: { label: 'Show', run: () => WM.open('files', { path: '/Home/Media' }) } }); }
        } },
        { label: 'Use as background', icon: ui('image'), action: () => cv.toBlob(async b => { ST.set({ wallpaper: 'custom', customWallpaper: await window.HalcyonWallpaper.storeUpload(b) }); }) }
      ], 0, 0, { anchor: box.querySelector('[data-a=save]').getBoundingClientRect() });
      box.querySelector('.pt').addEventListener('click', async e => {
        const t = e.target.closest('.pt-tools [data-v]'), c = e.target.closest('[data-c]'), a = e.target.closest('[data-a]')?.dataset.a;
        if (t) tool = t.dataset.v; if (c) { color = c.dataset.c; if (tool === 'eraser') tool = 'pen'; }
        if (a === 'undo') back(undo, redo); if (a === 'redo') back(redo, undo); if (a === 'clear') { push(snap()); wipe(); } if (a === 'save') save();
        sync();
      });
      box.querySelector('input[type=color]').addEventListener('input', e => { color = e.target.value; if (tool === 'eraser') tool = 'pen'; sync(); });
      box.querySelector('input[type=range]').addEventListener('input', e => { size = +e.target.value; e.target.nextElementSibling.textContent = size; });
      box.addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey)) return; const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); back(undo, redo); } else if (k === 'y' || k === 'z') { e.preventDefault(); back(redo, undo); } else if (k === 's') { e.preventDefault(); save(); } });
      sync();
      // closing with unsaved work: offer it back
      return { cleanup() { if (!dirty) return; let png; try { png = cv.toDataURL('image/png'); } catch { return; } ST.toast('Paint closed without saving', { duration: 7000, action: { label: 'Download it', run: () => { const a = document.createElement('a'); a.href = png; a.download = 'drawing.png'; a.click(); } } }); } };
    }
  });

  /* ============================== Weather (Open-Meteo: free, no key) ============================== */
  const WMO = c => c === 0 ? ['Clear', 'sun'] : c <= 2 ? ['Partly cloudy', 'part'] : c === 3 ? ['Cloudy', 'cloud'] : c <= 48 ? ['Fog', 'fog'] : c <= 57 ? ['Drizzle', 'rain'] : c <= 67 ? ['Rain', 'rain'] : c <= 77 ? ['Snow', 'snow'] : c <= 82 ? ['Showers', 'rain'] : c <= 86 ? ['Snow showers', 'snow'] : ['Thunderstorm', 'storm'];
  const wIcon = (k, night) => {
    const cl = '<path d="M7.500 18h9.200a3.700 3.700 0 0 0 .5-7.370 5.400 5.400 0 0 0-10.300-1.030A4.250 4.250 0 0 0 7.500 18Z" fill="#dfe6ee"/>', up = `<g transform="translate(0 -3)">${cl}</g>`;
    const sun = (x, y, r) => night ? `<path d="M${x + r * 0.9} ${y + r * 0.500}A${r} ${r} 0 1 1 ${x - r * 0.100} ${y - r}a${r * 0.800} ${r * 0.800} 0 0 0 ${r} ${r * 1.500}Z" fill="#cfd8ff"/>` : `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffc24a"/>`;
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${{ sun: sun(12, 12, 6), part: sun(16, 8, 4.200) + cl, cloud: cl, fog: up + '<path d="M5 18h14M7.500 21h9" stroke="#dfe6ee" stroke-width="1.600" stroke-linecap="round"/>', rain: up + '<path d="m9 17.500-1 3.200m4.700-3.200-1 3.200m4.700-3.200-1 3.200" stroke="#6cb8ff" stroke-width="1.700" stroke-linecap="round"/>', snow: up + '<path d="M8.500 18.500h.01M12 20.500h.01M15.500 18.500h.01" stroke="#fff" stroke-width="2.400" stroke-linecap="round"/>', storm: up + '<path d="m12.700 15-2.700 4h3l-1.700 3.700" stroke="#ffc24a" stroke-width="1.700" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' }[k]}</svg>`;
  };
  reg({
    id: 'weather', name: 'Weather', width: 520, height: 600,
    mount(box) {
      let place = store.get('hal.weather.v1', null), seq = 0;
      const f = () => store.get('hal.weather.f', /^en-US/i.test(navigator.language));
      box.innerHTML = `<div class="wx"><form class="wx-top"><input type="text" class="wos-input" placeholder="Search for a city" autocomplete="off" aria-label="City"><button type="submit" class="wos-btn">Search</button><button type="button" class="wos-btn wx-u"></button></form><div class="wx-body"></div></div>`;
      const body = box.querySelector('.wx-body'), inp = box.querySelector('input'), ub = box.querySelector('.wx-u');
      const say = (t, retry) => { body.innerHTML = `<div class="tk-none">${esc(t)}${retry ? '<br><button type="button" class="wos-btn wx-re">Try again</button>' : ''}</div>`; };
      const get = async u => { const r = await fetch(u, { signal: AbortSignal.timeout?.(12000) }); if (!r.ok) throw new Error(r.status); return r.json(); };
      async function load() {
        const my = ++seq; ub.textContent = f() ? '\u00b0F' : '\u00b0C'; ub.title = 'Switch units';
        if (!place) { say('Search for a city to see its forecast.'); return; }
        say('Loading the forecast\u2026');
        try {
          const d = await get(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day&hourly=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7${f() ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : ''}`);
          if (my !== seq || !box.isConnected) return;
          const c = d.current, day = d.daily, t = x => Math.round(x) + '\u00b0', [name, ic] = WMO(c.weather_code);
          const from = Math.max(0, d.hourly.time.findIndex(x => x.slice(0, 13) >= c.time.slice(0, 13))), lo = Math.min(...day.temperature_2m_min), hi = Math.max(...day.temperature_2m_max), sp = Math.max(1, hi - lo);
          const hour = s => { const h = +s.slice(11, 13); return ST.get('clock24h') ? `${String(h).padStart(2, '0')}:00` : `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`; };
          body.innerHTML = `<div class="wx-now">${wIcon(ic, !c.is_day)}<div><b>${t(c.temperature_2m)}</b><span>${name} in ${esc(place.name)}</span></div><dl><dt>Feels like</dt><dd>${t(c.apparent_temperature)}</dd><dt>Humidity</dt><dd>${Math.round(c.relative_humidity_2m)}%</dd><dt>Wind</dt><dd>${Math.round(c.wind_speed_10m)} ${f() ? 'mph' : 'km/h'}</dd></dl></div>
            <div class="wx-hours">${Array.from({ length: 24 }, (_, i) => from + i).filter(i => d.hourly.time[i]).map((i, n) => `<div><small>${n ? hour(d.hourly.time[i]) : 'Now'}</small>${wIcon(WMO(d.hourly.weather_code[i])[1], !d.hourly.is_day[i])}<b>${t(d.hourly.temperature_2m[i])}</b></div>`).join('')}</div>
            <div class="wx-days">${day.time.map((x, i) => { const [y, m, dd] = x.split('-').map(Number), r = day.precipitation_probability_max[i]; return `<div><b>${i ? new Date(y, m - 1, dd).toLocaleDateString(undefined, { weekday: 'long' }) : 'Today'}</b>${wIcon(WMO(day.weather_code[i])[1])}<small>${r >= 10 ? r + '%' : ''}</small><span>${t(day.temperature_2m_min[i])}</span><i><em style="left:${(day.temperature_2m_min[i] - lo) / sp * 100}%;right:${(hi - day.temperature_2m_max[i]) / sp * 100}%"></em></i><span>${t(day.temperature_2m_max[i])}</span></div>`; }).join('')}</div><p class="set-sub">Forecast from Open-Meteo.com</p>`;
        } catch { if (my === seq) say(navigator.onLine ? 'The forecast didn\u2019t load. The weather service may be blocked on this network.' : 'You\u2019re offline, so there\u2019s no forecast.', true); }
      }
      box.querySelector('form').addEventListener('submit', async e => {
        e.preventDefault(); const q = inp.value.trim(); if (!q) return;
        const my = ++seq; say('Searching\u2026');
        try {
          const d = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6`);
          if (my !== seq) return;
          if (!d.results?.length) { say(`No city found for \u201c${q}\u201d. Check the spelling, or leave out the country.`); return; }
          body.innerHTML = `<div class="ck-list">${d.results.map((r, i) => `<button type="button" class="ck-row" data-i="${i}"><div><b>${esc(r.name)}</b><small>${esc([r.admin1, r.country].filter(Boolean).join(', '))}</small></div></button>`).join('')}</div>`;
          body.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => { const r = d.results[b.dataset.i]; place = { name: r.name, lat: r.latitude, lon: r.longitude }; store.set('hal.weather.v1', place); inp.value = ''; load(); }));
        } catch { if (my === seq) say('Search didn\u2019t work. Check your connection and try again.'); }
      });
      body.addEventListener('click', e => { if (e.target.closest('.wx-re')) load(); });
      ub.addEventListener('click', () => { store.set('hal.weather.f', !f()); load(); });
      load();
      if (!place) setTimeout(() => inp.focus(), 60);
      return { cleanup() { seq++; } };
    }
  });

  /* ============================== Activity ============================== */
  reg({
    id: 'activity', name: 'Activity', width: 600, height: 520,
    mount(box, win) {
      box.innerHTML = `<div class="av"><div class="av-top"><div class="av-fps"><b>\u2013</b><span>frames per second</span></div><canvas width="640" height="120" aria-label="Frame rate over the last minute"></canvas></div><div class="av-head"><b>Open windows</b><button type="button" class="wos-btn av-all">Close all others</button></div><div class="av-list"></div><dl class="av-info"></dl></div>`;
      const $ = s => box.querySelector(s), g = $('canvas').getContext('2d'), hist = [];
      let raf = 0, n = 0, t0 = performance.now(), prev = '';
      const loop = t => {
        raf = requestAnimationFrame(loop); n++;
        if (t - t0 < 1000) return;
        const fps = Math.round(n * 1000 / (t - t0)); n = 0; t0 = t;
        hist.push(fps); if (hist.length > 60) hist.shift();
        $('.av-fps b').textContent = fps;
        const top = Math.max(60, ...hist), acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
        g.clearRect(0, 0, 640, 120); g.beginPath();
        hist.forEach((v, i) => { const x = 640 - (hist.length - 1 - i) * 640 / 59, y = 114 - v / top * 104; i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.strokeStyle = acc; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
        if (hist.length > 1) { g.lineTo(640, 120); g.lineTo(640 - (hist.length - 1) * 640 / 59, 120); g.globalAlpha = 0.14; g.fillStyle = acc; g.fill(); g.globalAlpha = 1; }
        info();
      };
      raf = requestAnimationFrame(loop);
      const info = () => {
        const m = performance.memory;
        $('.av-info').innerHTML = [['Up for', ST.uptimeString()], ['Saved data', fmtBytes(lsBytes())], ['Script memory', m ? fmtBytes(m.usedJSHeapSize) : 'Not reported by this browser'], ['Network', navigator.onLine ? 'Online' : 'Offline']].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
      };
      const draw = () => {
        const ws = WM.getWindows(), key = ws.map(w => w.id + w.minimized + w.titleEl.textContent).join();
        if (key === prev) return; prev = key;
        $('.av-list').innerHTML = ws.map(w => `<div class="ck-row" data-w="${esc(w.id)}"><span class="na-mini" data-app-id="${esc(w.app.id)}">${window.HalcyonIcons.app(w.app.id)}</span><div><b>${esc(w.titleEl.textContent)}</b><small>${w.minimized ? 'Minimized' : w.maximized ? 'Fullscreen' : `${w.el.offsetWidth} \u00d7 ${w.el.offsetHeight}`}</small></div>${w.id === win.id ? '' : '<button type="button" class="wos-btn" data-a="show">Show</button><button type="button" class="wos-btn wos-btn-danger" data-a="end">Close</button>'}</div>`).join('');
        $('.av-all').disabled = ws.length < 2;
      };
      $('.av-list').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; const id = b.closest('[data-w]').dataset.w, w = WM.getWindows().find(x => x.id === id); if (!w) return; if (b.dataset.a === 'end') WM.close(id); else w.minimized ? WM.restore(id) : WM.focus(id); });
      $('.av-all').addEventListener('click', () => WM.getWindows().forEach(w => { if (w.id !== win.id) WM.close(w.id); }));
      const off = ST.on('wm:change', () => setTimeout(draw, 0));
      draw(); info();
      return { cleanup() { off(); cancelAnimationFrame(raf); } };
    }
  });

  /* ============================== Terminal: the built-in shell (used when no remote server is connected) ============================== */
  const CMD = [['Files', [['ls', 'list a folder'], ['cd folder', 'go into a folder'], ['cat file', 'show a file'], ['tree', 'everything inside'], ['mkdir name', 'make a folder'], ['touch name', 'make a file'], ['cp a b', 'copy'], ['mv a b', 'move or rename'], ['rm name', 'delete'], ['echo text > file', 'write to a file']]],
    ['Halcyon', [['open app', 'open an app'], ['apps', 'list the apps'], ['theme name', 'change the colour'], ['wallpaper name', 'change the background'], ['clock style', 'change the clock'], ['lock', 'lock the screen'], ['neofetch', 'about this device']]],
    ['Handy', [['task text', 'add a task'], ['timer 10 tea', 'start a timer'], ['calc 12*7', 'do a sum'], ['date', 'date and time'], ['history', 'what you typed'], ['clear', 'empty the screen'], ['exit', 'close']]]];
  const help = () => CMD.map(([t, l]) => `\x1b[1m\x1b[97m${t}\x1b[0m\n` + l.map(([c, d]) => { const [a, ...b] = c.split(' '); return `  \x1b[96m${a}\x1b[0m \x1b[90m${b.join(' ')}\x1b[0m${' '.repeat(Math.max(1, 20 - c.length - (b.length ? 0 : 1)))}${d}`; }).join('\n')).join('\n\n') + '\n';
  const sh = {
    help,
    run(cmd, args, raw, io) {
      const FS = window.HalcyonFS, st = io.st, p = t => io.print(t, 'out'), bad = t => { io.print(`${cmd}: ${t}`, 'err'); return true; };
      st.history.push(raw);
      const abs = x => { const s = !x || x === '~' ? '/Home' : x.startsWith('~/') ? '/Home/' + x.slice(2) : x.startsWith('/') ? x : st.cwd + '/' + x, o = []; s.split('/').forEach(k => { if (k === '..') o.pop(); else if (k && k !== '.') o.push(k); }); return '/' + o.join('/'); };
      const fs = FS.load(), name = x => x.split('/').pop(), isDir = x => x === '/' || fs[x]?.type === 'dir', kids = d => Object.keys(fs).filter(k => k.startsWith(d === '/' ? '/' : d + '/') && !k.slice(d === '/' ? 1 : d.length + 1).includes('/')).sort();
      const inside = d => Object.keys(fs).filter(k => k === d || k.startsWith(d + '/'));
      const save = () => { const ok = store.set('hal.fs.v1', fs); ST.emit('fs:change'); return ok; };
      const parentOk = f => isDir(f.replace(/\/[^/]+$/, '') || '/');
      const prompt = () => io.setPrompt(`${io.me || 'guest'}@halcyon:${st.cwd === '/Home' ? '~' : st.cwd.replace(/^\/Home/, '~')}$`);
      const PROTECT = ['/Home', '/Trash', '/Home/Desktop', '/Home/Documents', '/Home/Downloads', '/Home/Media'];
      const flags = args.filter(a => /^-/.test(a)).join(''), a = args.filter(x => !/^-/.test(x));
      switch (cmd) {
        case 'pwd': p(st.cwd); return true;
        case 'cd': { const d = abs(a[0]); if (!isDir(d)) return bad(fs[d] ? `${a[0]} is a file` : `no folder called ${a[0]}`); st.cwd = d; prompt(); return true; }
        case 'ls': { const d = abs(a[0] || '.'); if (!isDir(d)) return fs[d] ? (p(name(d)), true) : bad(`nothing called ${a[0]}`); const k = kids(d); const hue = x => isDir(x) ? `\x1b[1m\x1b[94m${name(x)}\x1b[0m` : /\.(html?|css|m?js|ts|json|py|sh)$/i.test(x) ? `\x1b[92m${name(x)}\x1b[0m` : fs[x].dataUrl ? `\x1b[95m${name(x)}\x1b[0m` : name(x); if (k.length && io.color) { const w = Math.min(28, Math.max(...k.map(x => name(x).length)) + 3), per = Math.max(1, Math.floor(88 / w)); io.color(/l/.test(flags) ? k.map(x => `\x1b[90m${(isDir(x) ? 'folder' : fmtBytes(fs[x].size || (fs[x].content || '').length)).padStart(9)}  ${new Date(fs[x].mtime || 0).toLocaleDateString(undefined, { month: 'short', day: '2-digit' })}\x1b[0m  ${hue(x)}`).join('\n') + '\n' : k.map((x, i) => hue(x) + ((i + 1) % per && i < k.length - 1 ? ' '.repeat(Math.max(2, w - name(x).length)) : '\n')).join('')); return true; } if (k.length) p(k.map(x => /l/.test(flags) ? `${isDir(x) ? 'folder' : fmtBytes(fs[x].size || (fs[x].content || '').length)}`.padStart(9) + '  ' + name(x) : name(x) + (isDir(x) ? '/' : '')).join(/l/.test(flags) ? '\n' : '   ')); return true; }
        case 'tree': { const walk = (d, pre) => { const k = kids(d); return k.flatMap((x, i) => [pre + (i === k.length - 1 ? '\u2514 ' : '\u251c ') + name(x) + (isDir(x) ? '/' : ''), ...(isDir(x) ? walk(x, pre + (i === k.length - 1 ? '  ' : '\u2502 ')) : [])]); }; const d = abs(a[0] || '.'); if (!isDir(d)) return bad('not a folder'); p([d, ...walk(d, '')].join('\n')); return true; }
        case 'cat': { if (!a.length) return bad('which file?'); for (const x of a) { const f = fs[abs(x)]; if (!f) return bad(`nothing called ${x}`); if (f.type === 'dir') return bad(`${x} is a folder`); if (f.dataUrl) return bad(`${x} isn\u2019t text. Open it in Files`); p(f.content || ''); } return true; }
        case 'mkdir': case 'touch': { if (!a.length) return bad('give it a name'); for (const x of a) { const f = abs(x); if (!parentOk(f)) return bad('that folder doesn\u2019t exist'); if (fs[f]) { if (cmd === 'mkdir') return bad(`${x} already exists`); fs[f].mtime = Date.now(); continue; } fs[f] = cmd === 'mkdir' ? { type: 'dir', mtime: Date.now() } : { type: 'file', mime: FS.mime(f), content: '', mtime: Date.now() }; } save(); return true; }
        case 'rm': { if (!a.length) return bad('which file?'); for (const x of a) { const f = abs(x); if (!fs[f]) return bad(`nothing called ${x}`); if (PROTECT.includes(f)) return bad(`${x} is part of the system`); if (isDir(f) && !/r/.test(flags)) return bad(`${x} is a folder. Use rm -r`); inside(f).forEach(k => delete fs[k]); } save(); return true; }
        case 'mv': case 'cp': { if (a.length !== 2) return bad(`use ${cmd} <from> <to>`); const from = abs(a[0]); let to = abs(a[1]); if (!fs[from]) return bad(`nothing called ${a[0]}`); if (cmd === 'mv' && PROTECT.includes(from)) return bad(`${a[0]} is part of the system`); if (isDir(to)) to = (to === '/' ? '' : to) + '/' + name(from); if (!parentOk(to)) return bad('that folder doesn\u2019t exist'); if (to === from) return bad('those are the same place'); if (to.startsWith(from + '/')) return bad('can\u2019t put a folder inside itself'); if (fs[to]) return bad(`${name(to)} already exists there`); inside(from).forEach(k => { fs[to + k.slice(from.length)] = { ...fs[k] }; if (cmd === 'mv') delete fs[k]; }); save(); return true; }
        case 'echo': { const m = /^\s*echo\s?([\s\S]*?)\s*(>>?)\s*(\S+)\s*$/.exec(raw); if (!m) { p(args.join(' ')); return true; } const f = abs(m[3]), txt = m[1].replace(/^(["'])([\s\S]*)\1$/, '$2') + '\n'; if (isDir(f)) return bad(`${m[3]} is a folder`); if (!parentOk(f)) return bad('that folder doesn\u2019t exist'); if (fs[f]?.dataUrl) return bad(`${m[3]} isn\u2019t a text file`); fs[f] = { type: 'file', mime: FS.mime(f), content: (m[2] === '>>' ? fs[f]?.content || '' : '') + txt, mtime: Date.now() }; save(); return true; }
        case 'apps': p(WM.getApps().map(x => x.id).join('  ')); return true;
        case 'theme': { const T = ST.THEMES, t = T.find(x => [x.id, x.name.toLowerCase()].includes((a[0] || '').toLowerCase())); if (t) { ST.set({ themeId: t.id }); p(`Colour set to ${t.name}`); } else p('Pick one: ' + T.map(x => x.id).join('  ')); return true; }
        case 'wallpaper': { const W = ST.WALLPAPERS, w = W.find(x => x.id === (a[0] || '').toLowerCase()); if (w) { ST.set({ wallpaper: w.id }); p(`Background set to ${w.name}`); } else p('Pick one: ' + W.map(x => x.id).join('  ')); return true; }
        case 'clock': if (['4max', 'slant', 'small'].includes(a[0])) ST.set({ clockStyle: 'ascii', clockFont: a[0] }); else if (a[0] === 'modern') ST.set({ clockStyle: 'modern' }); else p('Pick one: modern  4max  slant  small'); return true;
        case 'task': if (Tasks.add(args.join(' '))) p('Added'); else return bad('what\u2019s the task?'); return true;
        case 'timer': { const m = parseFloat(a[0]); if (!(m > 0 && m <= 1440)) return bad('how many minutes? For example: timer 10 tea'); Timers.start(m * 60, a.slice(1).join(' ')); p(`Timer set for ${mmss(m * 60)}`); return true; }
        case 'history': p(st.history.map((h, i) => String(i + 1).padStart(4) + '  ' + h).join('\n')); return true;
        case 'sudo': io.print('Nice try.', 'dim'); return true;
      }
      return false;
    }
  };
  window.HalcyonSh = sh;
})();
