// The shell: app launcher, window overview, calendar, desktop widgets, search ranking, dock behaviour,
// and the Desktop / Shortcuts / About pages in Settings. Everything it adds to the page carries data-na-dyn.
(() => {
  'use strict';

  const VERSION = '10.1.1';
  const ST = () => window.HalcyonState;
  const WM = () => window.HalcyonWM;
  const ui = n => window.HalcyonIcons.ui(n);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const $ = (s, r = document) => r.querySelector(s);
  const calm = () => document.documentElement.dataset.anim === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const editable = el => !!el?.closest?.('input, textarea, select, [contenteditable]');
  const store = {
    get(k, fb) { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { ST().toast('Browser storage is full, so that wasn\u2019t saved.', { title: 'Storage full' }); return false; } }
  };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); const n = t.content.firstElementChild; return n; }
  function dyn(html) { const n = el(html); n.dataset.naDyn = ''; return n; }

  /* ============================== Maths (search bar + Calculator), no eval ============================== */
  function calc(src, { deg = true } = {}) {
    const s = String(src).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/,/g, '').toLowerCase();
    const tok = s.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z]+|\*\*|[-+*/^%!()]/g) || [];
    if (tok.join('') !== s.replace(/\s+/g, '')) throw new Error('Unexpected character');
    let i = 0;
    const rad = x => deg ? x * Math.PI / 180 : x, un = x => deg ? x * 180 / Math.PI : x;
    const tidy = x => Math.abs(x) < 1e-15 ? 0 : x;
    const F = {
      sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, ln: Math.log, log: Math.log10, exp: Math.exp, round: Math.round, floor: Math.floor, ceil: Math.ceil,
      sin: x => tidy(Math.sin(rad(x))), cos: x => tidy(Math.cos(rad(x))),
      tan: x => { if (Math.abs(Math.cos(rad(x))) < 1e-15) throw new Error('Undefined'); return tidy(Math.tan(rad(x))); },
      asin: x => un(Math.asin(x)), acos: x => un(Math.acos(x)), atan: x => un(Math.atan(x))
    };
    const C = { pi: Math.PI, e: Math.E };
    const expr = () => { let v = term(); while (tok[i] === '+' || tok[i] === '-') v = tok[i++] === '+' ? v + pct(term(), v) : v - pct(term(), v); return +v; };
    // "200 + 10%" means 10% of 200, like a desk calculator
    const pct = (t, base) => t instanceof Pct ? base * t.v / 100 : t;
    class Pct { constructor(v) { this.v = v; } valueOf() { return this.v / 100; } }
    const term = () => {
      let v = unary();
      for (;;) {
        const t = tok[i];
        if (t === '*' ) { i++; v = +v * +unary(); }
        else if (t === '/') { i++; const d = +unary(); if (d === 0) throw new Error('Can\u2019t divide by zero'); v = +v / d; }
        else if (t === 'mod') { i++; v = +v % +unary(); }
        else if (t === '(' || (/^[a-z]/.test(t || ''))) v = +v * +unary();   // 2pi, 3(4+1)
        else return v;
      }
    };
    const unary = () => { if (tok[i] === '-') { i++; return -unary(); } if (tok[i] === '+') { i++; return unary(); } return power(); };
    const power = () => { const b = post(); if (tok[i] === '^' || tok[i] === '**') { i++; return Math.pow(+b, +unary()); } return b; };
    const post = () => {
      let v = atom();
      for (;;) {
        if (tok[i] === '!') { i++; if (v < 0 || v % 1 || v > 170) throw new Error('Factorial needs a whole number up to 170'); let f = 1; for (let k = 2; k <= v; k++) f *= k; v = f; }
        else if (tok[i] === '%') { i++; v = new Pct(+v); }
        else return v;
      }
    };
    const atom = () => {
      const t = tok[i++];
      if (t === '(') { const v = expr(); if (tok[i] === ')') i++; else if (i < tok.length) throw new Error('Missing )'); return v; }
      if (Object.hasOwn(C, t)) return C[t];
      if (Object.hasOwn(F, t)) { const v = tok[i] === '(' ? atom() : unary(); return F[t](+v); }
      if (t !== undefined && /^[\d.]/.test(t)) return parseFloat(t);
      throw new Error(t ? `Unknown: ${t}` : 'Unfinished');
    };
    const v = expr();
    if (i < tok.length) throw new Error('Unfinished');
    if (!Number.isFinite(v)) throw new Error(Number.isNaN(v) ? 'Undefined' : 'Too large');
    return v;
  }
  const fmtNum = v => {
    const r = Number(v.toPrecision(12)), a = Math.abs(r);
    return a !== 0 && (a >= 1e15 || a < 1e-9) ? r.toExponential().replace('e+', 'e') : r.toLocaleString('en-US', { maximumFractionDigits: 10 });
  };

  /* ============================== Tasks + timers: shared by the apps, the widgets and the calendar ============================== */
  const TASKS = 'hal.tasks.v1';
  const Tasks = {
    all: () => { const a = store.get(TASKS, []); return Array.isArray(a) ? a : []; },
    save(a) { store.set(TASKS, a); ST().emit('tasks:change', a); },
    add(text, extra = {}) { const t = String(text || '').trim(); if (!t) return null; const it = { id: uid(), text: t.slice(0, 400), done: false, due: '', star: false, at: Date.now(), ...extra }; this.save([it, ...this.all()]); return it; },
    patch(id, p) { this.save(this.all().map(t => t.id === id ? { ...t, ...p } : t)); },
    remove(id) {
      const a = this.all(), i = a.findIndex(t => t.id === id);
      if (i < 0) return;
      const [gone] = a.splice(i, 1);
      this.save(a);
      ST().toast(`Deleted \u201c${gone.text.slice(0, 40)}\u201d`, { duration: 5000, action: { label: 'Undo', run: () => { const b = this.all(); b.splice(i, 0, gone); this.save(b); } } });
    }
  };

  let actx = null;
  function chime(times = 3) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      actx.resume?.();
      for (let k = 0; k < times; k++) [880, 1174.7].forEach((f, j) => {
        const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + k * 0.62 + j * 0.14;
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.45);
      });
    } catch { }
  }
  const TIMERS = 'hal.timers.v1', ALARMS = 'hal.alarms.v1';
  const Timers = {
    all: () => { const a = store.get(TIMERS, []); return Array.isArray(a) ? a : []; },
    save(a) { store.set(TIMERS, a); ST().emit('timers:change'); },
    start(sec, label = '') { sec = Math.round(sec); if (!(sec > 0)) return; this.save([...this.all(), { id: uid(), label, total: sec, end: Date.now() + sec * 1000, left: 0 }].slice(-12)); },
    left: t => t.left || Math.max(0, (t.end - Date.now()) / 1000),
    toggle(id) { this.save(this.all().map(t => t.id !== id ? t : t.left ? { ...t, end: Date.now() + t.left * 1000, left: 0 } : { ...t, left: Math.max(1, (t.end - Date.now()) / 1000) })); },
    remove(id) { this.save(this.all().filter(t => t.id !== id)); },
    alarms: () => { const a = store.get(ALARMS, []); return Array.isArray(a) ? a : []; },
    saveAlarms(a) { store.set(ALARMS, a); ST().emit('timers:change'); }
  };
  const mmss = s => { s = Math.ceil(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${String(m).padStart(2, '0')}:${x}`; };
  setInterval(() => {
    const all = Timers.all(), due = all.filter(t => !t.left && t.end <= Date.now());
    if (due.length) {
      Timers.save(all.filter(t => !due.includes(t)));
      due.forEach(t => ST().toast(t.label || `${mmss(t.total)} is up`, { title: 'Timer finished', duration: 12000, force: true, action: { label: 'Again', run: () => Timers.start(t.total, t.label) } }));
      chime();
    }
    const now = new Date(), hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, stamp = dayKey(now) + hm;
    const al = Timers.alarms(), ring = al.filter(a => a.on && a.time === hm && a.last !== stamp && (!a.days?.length || a.days.includes(now.getDay())));
    if (ring.length) {
      Timers.saveAlarms(al.map(a => ring.includes(a) ? { ...a, last: stamp, on: !!a.days?.length } : a));
      ring.forEach(a => ST().toast(a.label || a.time, { title: 'Alarm', duration: 20000, force: true, action: { label: 'Snooze 5 min', run: () => Timers.start(300, a.label || 'Alarm') } }));
      chime(6);
    }
  }, 500);

  /* ============================== Launcher ============================== */
  // three cards of four, then a full row: the counts are chosen so no card has a half-empty line
  const GROUPS = [
    ['Online', ['browser', 'ich', 'chat']],
    ['Play and create', ['games', 'music', 'stage', 'paint']],
    ['Work', ['notes', 'tasks', 'calculator', 'wavecode']],
    ['Tools', ['files', 'settings', 'clock', 'weather', 'terminal', 'activity']]
  ];
  let launcher = null, launchPrev = null;
  const appIcon = a => window.HalcyonIcons.app(a.id);
  function renderLauncher(q = '') {
    const body = $('.la-body', launcher);
    const needle = q.trim().toLowerCase();
    const apps = WM().getApps();
    const byId = new Map(apps.map(a => [a.id, a]));
    const listed = new Set(GROUPS.flatMap(g => g[1])), running = new Set((WM().getWindows() || []).map(w => w.app.id));
    const all = [...GROUPS, ['More', apps.filter(a => !listed.has(a.id)).map(a => a.id)]];
    // while searching: one list, best match first (that's the one Enter opens)
    const rate = id => { const a = byId.get(id); return a ? score(needle, a.name.toLowerCase() + ' ' + id) : 0; };
    const groups = needle ? [['Results', all.flatMap(g => g[1]).filter(id => rate(id) > 0).sort((x, y) => rate(y) - rate(x))]] : all;
    const html = groups.map(([name, ids], i) => {
      const tiles = ids.map(id => {
        const a = byId.get(id); if (!a) return '';
        return `<button type="button" class="la-tile${running.has(id) ? ' open' : ''}" data-app-id="${esc(id)}"><span class="la-el">${appIcon(a)}</span><span class="la-name">${esc(a.name)}</span></button>`;
      }).join('');
      return tiles ? `<section class="${!needle && i < 3 ? 'la-card' : 'la-card wide'}"><h3>${name}</h3><div class="la-grid">${tiles}</div></section>` : '';
    }).join('');
    if (needle && !launcher.classList.contains('finding')) body.style.minHeight = body.offsetHeight + 'px';   // the search box stays where it is
    launcher.classList.toggle('finding', !!needle); if (!needle) body.style.minHeight = '';
    body.innerHTML = html || `<div class="la-none">No app called \u201c${esc(q)}\u201d. Press Enter to search the web for it.</div>`;
  }
  function toggleLauncher(force) {
    const on = force ?? !launcher;
    if (on === !!launcher) return;
    if (!on) {
      const l = launcher; launcher = null;
      l.classList.remove('on');
      setTimeout(() => l.remove(), calm() ? 0 : 200);
      document.documentElement.classList.remove('na-launch-on');
      if (launchPrev?.isConnected) launchPrev.focus({ preventScroll: true });
      return;
    }
    toggleOverview(false); closePopovers();
    launchPrev = document.activeElement;
    launcher = dyn(`<div id="na-launcher" role="dialog" aria-modal="true" aria-label="All apps"><div class="la-top"><label class="la-search">${ui('search')}<input type="text" placeholder="Find an app" autocomplete="off" spellcheck="false" aria-label="Find an app"></label></div><div class="la-body"></div></div>`);
    document.body.appendChild(launcher);
    document.documentElement.classList.add('na-launch-on');
    renderLauncher();
    const inp = $('input', launcher);
    const go = id => { toggleLauncher(false); WM().open(id); };
    inp.addEventListener('input', () => renderLauncher(inp.value));
    launcher.addEventListener('click', e => { const t = e.target.closest('[data-app-id]'); if (t) go(t.dataset.appId); else if (!e.target.closest('.la-search, .la-card')) toggleLauncher(false); });
    launcher.addEventListener('keydown', e => {
      const tiles = [...launcher.querySelectorAll('.la-tile')], i = tiles.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); toggleLauncher(false); }
      else if (e.key === 'Enter' && e.target === inp) {
        e.preventDefault();
        if (tiles[0]) go(tiles[0].dataset.appId);
        else if (inp.value.trim()) { const q = inp.value; toggleLauncher(false); webSearch(q); }
      }
      else if (/^Arrow/.test(e.key) && (e.target !== inp || e.key === 'ArrowDown')) {
        e.preventDefault();
        if (i < 0) { tiles[0]?.focus(); return; }
        if (e.key === 'ArrowRight') tiles[i + 1]?.focus();
        else if (e.key === 'ArrowLeft') tiles[i - 1]?.focus();
        else {
          // nearest tile in the next row up or down
          const r = tiles[i].getBoundingClientRect(), dir = e.key === 'ArrowDown' ? 1 : -1;
          const rows = tiles.map(t => ({ t, b: t.getBoundingClientRect() })).filter(x => (x.b.top - r.top) * dir > 8);
          const near = Math.min(...rows.map(x => Math.abs(x.b.top - r.top)));
          const pick = rows.filter(x => Math.abs(Math.abs(x.b.top - r.top) - near) < 8).sort((a, b) => Math.abs(a.b.left - r.left) - Math.abs(b.b.left - r.left))[0];
          if (pick) pick.t.focus(); else if (dir < 0) inp.focus();
        }
      } else if (e.target !== inp && e.key.length === 1 && !e.ctrlKey && !e.metaKey && e.key !== ' ') inp.focus();
    });
    requestAnimationFrame(() => { launcher?.classList.add('on'); inp.focus(); });
  }

  /* ============================== Overview ============================== */
  let over = null;
  function toggleOverview(force) {
    const on = force ?? !over;
    if (on === !!over) return;
    const wm = WM();
    if (!on) {
      const o = over; over = null;
      o.wins.forEach(w => { w.el.style.transform = ''; setTimeout(() => { if (!over) w.el.classList.remove('na-ov'); }, calm() ? 0 : 280); });
      o.layer.classList.remove('on'); o.dim.classList.remove('on');
      setTimeout(() => { o.layer.remove(); o.dim.remove(); }, calm() ? 0 : 260);
      return;
    }
    const all = wm.getWindows();
    if (!all.length) { ST().toast('No windows are open'); return; }
    toggleLauncher(false); closePopovers();
    const wins = all.filter(w => !w.minimized), mins = all.filter(w => w.minimized);
    const layer = dyn('<div id="na-overview" role="dialog" aria-label="Open windows"></div>');
    const dim = dyn('<div class="na-ov-dim"></div>');
    $('#window-layer').appendChild(dim);
    document.body.appendChild(layer);
    over = { layer, dim, wins };
    const W = innerWidth, top = 78, H = innerHeight - top - (mins.length ? 172 : 110), gap = 34;
    // the column count that lets windows stay largest
    let best = { s: 0, cols: 1 };
    const rects = wins.map(w => { const r = w.el.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; });
    for (let cols = 1; cols <= Math.max(1, wins.length); cols++) {
      const rows = Math.ceil(wins.length / cols), cw = (W - gap * (cols + 1)) / cols, ch = (H - gap * (rows - 1)) / rows - 26;
      const s = Math.min(0.86, ...rects.map(r => Math.min(cw / r.w, ch / r.h)));
      if (s > best.s) best = { s, cols, rows, cw, ch };
    }
    wins.forEach((w, i) => {
      const { cols, rows, cw, ch } = best, c = i % cols, row = Math.floor(i / cols);
      const inRow = row === rows - 1 ? wins.length - row * cols : cols, x0 = (W - inRow * cw - (inRow - 1) * gap) / 2;
      const r = rects[i], s = Math.min(0.86, cw / r.w, ch / r.h);
      const x = x0 + c * (cw + gap) + (cw - r.w * s) / 2, y = top + row * (ch + 26 + gap) + (ch - r.h * s) / 2;
      w.el.classList.add('na-ov');
      void w.el.offsetWidth;
      w.el.style.transform = `translate(${x - r.l}px, ${y - r.t}px) scale(${s})`;
      const card = el(`<div class="ov-card" style="left:${x}px;top:${y}px;width:${r.w * s}px;height:${r.h * s}px"><button type="button" class="ov-hit" aria-label="Show ${esc(w.titleEl.textContent)}"></button><button type="button" class="ov-x" aria-label="Close ${esc(w.titleEl.textContent)}">${ui('close')}</button><span class="ov-name">${esc(w.titleEl.textContent)}</span></div>`);
      $('.ov-hit', card).addEventListener('click', e => { e.stopPropagation(); toggleOverview(false); wm.focus(w.id); });
      $('.ov-x', card).addEventListener('click', e => { e.stopPropagation(); toggleOverview(false); wm.close(w.id); if (wm.getWindows().length) setTimeout(() => toggleOverview(true), calm() ? 0 : 290); });
      layer.appendChild(card);
    });
    if (mins.length) {
      const bar = el('<div class="ov-mins"><span>Minimized</span></div>');
      mins.forEach(w => { const b = el(`<button type="button"><span class="na-mini" data-app-id="${esc(w.app.id)}">${appIcon(w.app)}</span>${esc(w.titleEl.textContent)}</button>`); b.addEventListener('click', e => { e.stopPropagation(); toggleOverview(false); wm.restore(w.id); }); bar.appendChild(b); });
      layer.appendChild(bar);
    }
    layer.addEventListener('click', () => toggleOverview(false));
    requestAnimationFrame(() => { layer.classList.add('on'); dim.classList.add('on'); ($('.ov-hit', layer) || $('.ov-mins button', layer))?.focus({ preventScroll: true }); });
  }

  /* ============================== Calendar (topbar clock + widget) ============================== */
  const weekStart = (() => { try { const l = new Intl.Locale(navigator.language); return ((l.getWeekInfo?.() || l.weekInfo)?.firstDay || 7) % 7; } catch { return 0; } })();
  function monthHtml(y, m, sel) {
    const first = new Date(y, m, 1), lead = (first.getDay() - weekStart + 7) % 7, days = new Date(y, m + 1, 0).getDate(), today = dayKey(new Date());
    const due = new Set(Tasks.all().filter(t => t.due && !t.done).map(t => t.due));
    const names = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + weekStart + i).toLocaleDateString(undefined, { weekday: 'narrow' }));
    let cells = '';
    for (let i = 0; i < Math.ceil((lead + days) / 7) * 7; i++) {
      const d = new Date(y, m, i - lead + 1), k = dayKey(d);
      cells += `<button type="button" data-day="${k}" class="${d.getMonth() !== m ? 'out ' : ''}${k === today ? 'today ' : ''}${k === sel ? 'sel ' : ''}${due.has(k) ? 'due' : ''}" aria-label="${esc(d.toLocaleDateString(undefined, { dateStyle: 'full' }))}">${d.getDate()}</button>`;
    }
    return `<div class="cal-head"><b>${esc(first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))}</b><span><button type="button" data-cal="-1" aria-label="Previous month">${ui('back')}</button><button type="button" data-cal="0" class="cal-now">Today</button><button type="button" data-cal="1" aria-label="Next month">${ui('fwd')}</button></span></div><div class="cal-grid"><div class="cal-dows">${names.map(n => `<i>${n}</i>`).join('')}</div>${cells}</div>`;
  }
  function calendarInto(host, { onPick } = {}) {
    let d = new Date(), sel = dayKey(d), y = d.getFullYear(), m = d.getMonth();
    const draw = () => { host.innerHTML = monthHtml(y, m, onPick ? sel : ''); };
    host.addEventListener('click', e => {
      const nav = e.target.closest('[data-cal]'), day = e.target.closest('[data-day]');
      if (nav) { e.stopPropagation(); const v = +nav.dataset.cal; if (!v) { d = new Date(); y = d.getFullYear(); m = d.getMonth(); sel = dayKey(d); onPick?.(sel); } else { const n = new Date(y, m + v, 1); y = n.getFullYear(); m = n.getMonth(); } draw(); }
      else if (day) { e.stopPropagation(); if (onPick) { sel = day.dataset.day; const p = sel.split('-').map(Number); y = p[0]; m = p[1] - 1; draw(); onPick(sel); } else toggleCalendar(true, day.dataset.day); }
    });
    draw();
    return { draw };
  }
  let cal = null;
  function toggleCalendar(force, day) {
    const on = force ?? !cal;
    if (cal) { cal.off(); const p = cal.pop; cal = null; p.classList.remove('on'); setTimeout(() => p.remove(), calm() ? 0 : 160); }
    $('#tb-clock-btn')?.setAttribute('aria-expanded', on);
    if (!on) return;
    let sel = day || dayKey(new Date());
    const pop = dyn(`<div id="na-calendar" class="glass-menu" role="dialog" aria-label="Calendar"><div class="cal-host"></div><div class="cal-day"></div><div class="cal-foot"><button type="button" class="cal-24"></button><button type="button" data-open="clock">Timers and alarms</button></div></div>`);
    document.body.appendChild(pop);
    const dayEl = $('.cal-day', pop);
    const drawDay = () => {
      const p = sel.split('-').map(Number), items = Tasks.all().filter(t => t.due === sel);
      dayEl.innerHTML = `<b>${esc(new Date(p[0], p[1] - 1, p[2]).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}</b>${items.map(taskRow).join('')}<form><input type="text" class="wos-input" placeholder="Add a task for this day" maxlength="400" aria-label="Add a task for this day"></form>`;
      $('form', dayEl).addEventListener('submit', e => { e.preventDefault(); const v = $('input', dayEl).value; if (Tasks.add(v, { due: sel })) setTimeout(() => $('input', dayEl)?.focus(), 0); });
    };
    bindTaskRows(dayEl);
    const view = calendarInto($('.cal-host', pop), { onPick: k => { sel = k; drawDay(); } });
    if (day) $(`[data-day="${day}"]:not(.out)`, pop)?.click();
    const b24 = $('.cal-24', pop), sync24 = () => { b24.textContent = ST().get('clock24h') ? 'Use 12-hour time' : 'Use 24-hour time'; };
    b24.addEventListener('click', () => { ST().set({ clock24h: !ST().get('clock24h') }); sync24(); });
    sync24(); drawDay();
    pop.addEventListener('click', e => { if (!e.target.closest('[data-open]')) e.stopPropagation(); });
    cal = { pop, off: ST().on('tasks:change', () => { view.draw(); drawDay(); }) };
    requestAnimationFrame(() => pop.classList.add('on'));
  }
  const taskRow = t => `<div class="tk-mini${t.done ? ' done' : ''}" data-task="${esc(t.id)}"><button type="button" class="tk-check" role="checkbox" aria-checked="${!!t.done}" aria-label="${esc(t.text)}">${ui('check')}</button><span>${esc(t.text)}</span></div>`;
  const bindTaskRows = host => host.addEventListener('click', e => { const c = e.target.closest('.tk-check'); if (!c) return; const id = c.closest('[data-task]').dataset.task, t = Tasks.all().find(x => x.id === id); if (t) Tasks.patch(id, { done: !t.done }); });

  function closePopovers() { if (cal) toggleCalendar(false); }
  function closeAll() { closePopovers(); toggleLauncher(false); toggleOverview(false); }

  /* ============================== Widgets ============================== */
  const WIDGETS = [
    { id: 'calendar', name: 'Calendar', mount: b => { const v = calendarInto(b); const off = ST().on('tasks:change', v.draw); let day = dayKey(new Date()); const t = setInterval(() => { const k = dayKey(new Date()); if (k !== day) { day = k; v.draw(); } }, 30000); return () => { off(); clearInterval(t); }; } },
    {
      id: 'tasks', name: 'Tasks', mount(b) {
        b.innerHTML = `<div class="dw-head"><b>Tasks</b><button type="button" data-open="tasks">Open</button></div><div class="dw-list"></div><form><input type="text" placeholder="Add a task" maxlength="400" aria-label="Add a task"></form>`;
        const draw = () => { const a = Tasks.all(), open = a.filter(t => !t.done); $('.dw-list', b).innerHTML = open.slice(0, 5).map(taskRow).join('') + (open.length > 5 ? `<div class="dw-more">${open.length - 5} more</div>` : '') || `<div class="dw-more">${a.length ? 'All done.' : 'Nothing to do yet.'}</div>`; };
        bindTaskRows(b);
        $('form', b).addEventListener('submit', e => { e.preventDefault(); Tasks.add($('input', b).value); $('input', b).value = ''; });
        draw();
        return ST().on('tasks:change', draw);
      }
    },
    {
      id: 'note', name: 'Sticky Note', mount(b) {
        b.innerHTML = '<textarea placeholder="Jot something down" aria-label="Sticky note" spellcheck="false"></textarea>';
        const t = $('textarea', b); t.value = store.get('hal.sticky.v1', '');
        t.addEventListener('input', () => store.set('hal.sticky.v1', t.value));
      }
    },
    {
      id: 'timer', name: 'Timer', mount(b) {
        const draw = () => {
          const t = Timers.all().sort((x, y) => Timers.left(x) - Timers.left(y))[0];
          const mode = t ? t.id + !!t.left : 'idle';
          if (b.dataset.mode !== mode) {
            b.dataset.mode = mode;
            b.innerHTML = t ? `<div class="dw-head"><b>${esc(t.label || 'Timer')}</b><button type="button" data-open="clock">Open</button></div><div class="dw-time"></div><div class="dw-bar"><i></i></div><div class="dw-btns"><button type="button" data-t="p">${t.left ? 'Resume' : 'Pause'}</button><button type="button" data-t="x">Cancel</button></div>`
              : `<div class="dw-head"><b>Timer</b><button type="button" data-open="clock">Open</button></div><div class="dw-btns">${[[5, '5 min'], [15, '15 min'], [25, 'Focus 25']].map(([m, l]) => `<button type="button" data-min="${m}">${l}</button>`).join('')}</div>`;
          }
          if (t) { const l = Timers.left(t); $('.dw-time', b).textContent = mmss(l); $('.dw-bar i', b).style.width = (100 * l / t.total) + '%'; }
        };
        b.addEventListener('click', e => {
          const q = e.target.closest('[data-min]'), a = e.target.closest('[data-t]');
          if (q) Timers.start(q.dataset.min * 60, q.dataset.min === '25' ? 'Focus' : '');
          const t = Timers.all().sort((x, y) => Timers.left(x) - Timers.left(y))[0];
          if (a && t) a.dataset.t === 'p' ? Timers.toggle(t.id) : Timers.remove(t.id);
        });
        draw(); const off = ST().on('timers:change', draw), iv = setInterval(draw, 500);
        return () => { off(); clearInterval(iv); };
      }
    },
    {
      id: 'system', name: 'System', mount(b) {
        b.innerHTML = `<div class="dw-head"><b>System</b><button type="button" data-open="activity">Open</button></div><dl></dl>`;
        const draw = () => { $('dl', b).innerHTML = `<dt>Up for</dt><dd>${ST().uptimeString()}</dd><dt>Windows</dt><dd>${WM().getWindows().length}</dd><dt>Network</dt><dd>${navigator.onLine ? 'Online' : 'Offline'}</dd><dt>Storage</dt><dd>${fmtBytes(lsBytes())}</dd>`; };
        draw(); const iv = setInterval(draw, 1000); return () => clearInterval(iv);
      }
    }
  ];
  const live = new Map();
  let wLayer = null;
  function syncWidgets() {
    const on = ST().get('widgets') || {};
    if (!wLayer) { wLayer = dyn('<div id="na-widgets"></div>'); $('#window-layer').before(wLayer); }
    WIDGETS.forEach(w => {
      const have = live.get(w.id);
      if (!on[w.id]) { if (have) { have.off?.(); have.node.remove(); live.delete(w.id); } return; }
      if (have) return;
      const node = el(`<section class="desk-widget dw-${w.id}" data-widget="${w.id}" aria-label="${w.name}"></section>`);
      wLayer.appendChild(node);
      live.set(w.id, { node, off: w.mount(node) });
      dragWidget(node, w.id);
    });
    placeWidgets();
  }
  function placeWidgets() {
    if (!wLayer) return;
    const pos = ST().get('widgetPos') || {}, W = wLayer.clientWidth, H = wLayer.clientHeight - 80;
    let y = 22, x = 22;   // unplaced widgets stack down the right edge, then start another column
    WIDGETS.forEach(({ id }) => {
      const n = live.get(id)?.node; if (!n) return;
      const w = n.offsetWidth, h = n.offsetHeight, p = pos[id];
      if (p) { n.style.left = Math.max(6, Math.min(W - w - 6, p.x * W)) + 'px'; n.style.top = Math.max(6, Math.min(H - h, p.y * H)) + 'px'; return; }
      if (y > 22 && y + h > H) { y = 22; x += 268; }
      n.style.left = Math.max(6, W - w - x) + 'px'; n.style.top = y + 'px';
      y += h + 14;
    });
  }
  function dragWidget(n, id) {
    n.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('button, input, textarea')) return;
      const sx = e.clientX, sy = e.clientY, l = n.offsetLeft, t = n.offsetTop, maxX = wLayer.clientWidth - n.offsetWidth - 6, maxY = wLayer.clientHeight - n.offsetHeight - 80; let moved = false, raf = 0, last = 0, dx = 0, dy = 0, x = 0, y = 0;
      const step = now => { const k = 1 - Math.exp(-Math.min(40, now - last) / 26); last = now; x += (dx - x) * k; y += (dy - y) * k; n.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`; raf = requestAnimationFrame(step); };
      const mv = ev => { if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return; dx = Math.max(6, Math.min(maxX, l + ev.clientX - sx)) - l; dy = Math.max(6, Math.min(maxY, t + ev.clientY - sy)) - t; if (!moved) { moved = true; n.classList.add('drag'); last = performance.now(); raf = requestAnimationFrame(step); } };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); cancelAnimationFrame(raf); n.classList.remove('drag'); if (!moved) return; n.style.transform = ''; n.style.left = l + dx + 'px'; n.style.top = t + dy + 'px'; n.animate?.([{ transform: `translate3d(${x - dx}px, ${y - dy}px, 0)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' }); ST().set({ widgetPos: { ...(ST().get('widgetPos') || {}), [id]: { x: (l + dx) / wLayer.clientWidth, y: (t + dy) / (wLayer.clientHeight - 80) } } }); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });
  }
  function toggleWidget(id) { const w = ST().get('widgets') || {}; ST().set({ widgets: { ...w, [id]: !w[id] } }); }
  function resetWidgets() { ST().set({ widgetPos: {} }); placeWidgets(); }

  /* ============================== Search ============================== */
  // 0 = no match. Whole-word starts beat middles, and letters in order ("trm") still find things
  function score(q, text) {
    if (!q) return 1;
    const i = text.indexOf(q);
    if (i === 0) return 100 - Math.min(20, text.length / 10);
    if (i > 0) return (/[\s\-_./]/.test(text[i - 1]) ? 80 : 50) - Math.min(20, i / 10);
    const words = q.split(/\s+/);
    if (words.length > 1 && words.every(w => text.includes(w))) return 45;
    if (q.length < 3) return 0;
    let k = 0, last = -1, gaps = 0;
    for (const ch of q) { k = text.indexOf(ch, last + 1); if (k < 0) return 0; if (last >= 0) gaps += k - last - 1; last = k; }
    return gaps <= q.length ? 20 - gaps : 0;
  }
  function webSearch(q) {
    const eng = ST().SEARCH_ENGINES[ST().get('searchEngine')] || ST().SEARCH_ENGINES.duckduckgo;
    WM().open('browser', { url: eng.url.replace('%s', encodeURIComponent(q.trim())) });
  }
  function searchItems(query, base) {
    const raw = query.trim(), q = raw.toLowerCase();
    const extra = [
      { group: 'Actions', icon: ui('grid'), title: 'All Apps', sub: 'F4', keys: 'launcher apps all grid', run: () => toggleLauncher(true) },
      { group: 'Actions', icon: ui('expand'), title: 'Window Overview', sub: 'F3', keys: 'overview windows expose mission', run: () => toggleOverview(true) },
      { group: 'Actions', icon: ui('sliders'), title: 'Dock & Widgets', keys: 'dock widgets size hide desktop icons', run: () => WM().open('settings', { tab: 'desktop' }) },
      { group: 'Actions', icon: ui('bolt'), title: 'Keyboard Shortcuts', keys: 'keyboard shortcuts keys help hotkeys', run: () => WM().open('settings', { tab: 'keys' }) },
      ...ST().THEMES.map(t => ({ group: 'Colours', icon: `<i class="na-sw" style="background:${t.acc}"></i>`, title: `${t.name} colour`, keys: `theme colour color accent ${t.name}`.toLowerCase(), run: () => ST().set({ themeId: t.id }) }))
    ];
    const all = [...base.filter(i => i.group !== 'Actions'), ...base.filter(i => i.group === 'Actions'), ...extra];
    if (!q) return all.filter(i => i.group === 'System Apps' || i.group === 'Web Apps' || i.group === 'Actions').sort((a, b) => rank(a) - rank(b));
    const hits = [];
    if (/\d/.test(raw) && /[-+*/^%!×÷(]|[a-z]\(/i.test(raw) || /^(sqrt|sin|cos|tan|log|ln)\b/i.test(raw)) {
      try { const v = fmtNum(calc(raw)); hits.push({ group: 'Answer', icon: window.HalcyonIcons.app('calculator'), appId: 'calculator', title: `= ${v}`, sub: 'Enter to copy', s: 999, run: () => { navigator.clipboard?.writeText(v.replace(/,/g, '')).then(() => ST().toast('Copied ' + v), () => ST().toast(v)); } }); } catch { }
    }
    all.forEach(it => { const s = Math.max(score(q, it.title.toLowerCase()) * 1.2, score(q, it.keys || '') * 0.7); if (s > 0) hits.push({ ...it, s: s + (it.group === 'System Apps' ? 12 : 0) }); });
    const deep = (list, group, icon, appId, title, text, run) => list.map(x => ({ x, s: Math.max(score(q, title(x).toLowerCase()), text(x).toLowerCase().includes(q) ? 25 : 0) })).filter(h => h.s >= 25).sort((a, b) => b.s - a.s).slice(0, 4)
      .forEach(h => hits.push({ group, icon, appId, title: title(h.x), s: h.s * 0.8, run: () => run(h.x) }));
    deep(store.get('hal.notes.v1', []) || [], 'Notes', window.HalcyonIcons.app('notes'), 'notes', n => n.title || 'Untitled', n => n.body || '', n => WM().open('notes', { id: n.id }));
    deep(Tasks.all().filter(t => !t.done), 'Tasks', window.HalcyonIcons.app('tasks'), 'tasks', t => t.text, () => '', () => WM().open('tasks'));
    deep(Object.entries(window.HalcyonFS?.load?.() || {}).filter(([k]) => /^\/Home\/.+/.test(k)), 'Files', window.HalcyonIcons.app('files'), 'files', ([k]) => k.split('/').pop(), () => '', ([k, v]) => WM().open('files', { path: v.type === 'dir' ? k : k.replace(/\/[^/]+$/, '') }));
    // keep groups together, best group first
    const top = new Map(); hits.forEach(h => top.set(h.group, Math.max(top.get(h.group) || 0, h.s)));
    hits.sort((a, b) => top.get(b.group) - top.get(a.group) || (a.group < b.group ? -1 : a.group > b.group ? 1 : 0) || b.s - a.s);
    const out = hits.slice(0, 24);
    if (/^(https?:\/\/|[\w-]+(\.[\w-]+)+(\/|$))/i.test(raw)) out.unshift({ group: 'Web', icon: ui('globe'), title: `Go to ${raw}`, run: () => WM().open('browser', { url: /^https?:/i.test(raw) ? raw : 'https://' + raw }) });
    else out.push({ group: 'Web', icon: ui('search'), title: `Search the web for \u201c${raw}\u201d`, run: () => webSearch(raw) });
    if (raw.length > 2) out.push({ group: 'Add', icon: window.HalcyonIcons.app('tasks'), appId: 'tasks', title: `Add task \u201c${raw}\u201d`, run: () => { Tasks.add(raw); ST().toast('Task added'); } });
    return out;
  }
  const rank = i => ({ 'System Apps': 0, 'Web Apps': 1, Actions: 2 }[i.group] ?? 3);

  /* ============================== Dock ============================== */
  function pinToDock(id, on) {
    const st = ST().get(), extra = new Set(st.dockExtra || []), hidden = new Set(st.dockHidden || []);
    if (on) { hidden.delete(id); extra.add(id); } else { extra.delete(id); hidden.add(id); }
    ST().set({ dockExtra: [...extra], dockHidden: [...hidden] });
    ST().emit('dock:refresh');
  }
  let magRaf = 0;
  const clearMag = () => { cancelAnimationFrame(magRaf); document.querySelectorAll('#dock .dock-item').forEach(b => b.style.removeProperty('--m')); };
  function initDock() {
    const wrap = $('#dock-wrap'), dock = $('#dock'), root = document.documentElement;
    dock.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' || calm() || !ST().get('dockMagnify') || root.classList.contains('ws-dock-dragging')) return;
      cancelAnimationFrame(magRaf);
      magRaf = requestAnimationFrame(() => {
        const items = [...dock.querySelectorAll('.dock-item')], mid = items.map(b => { const r = b.getBoundingClientRect(); return r.left + r.width / 2; });
        items.forEach((b, i) => { const d = Math.abs(e.clientX - mid[i]) / 104; b.style.setProperty('--m', d >= 1 ? 0 : (Math.cos(d * Math.PI) * 0.5 + 0.5).toFixed(3)); });
      });
    });
    dock.addEventListener('pointerleave', clearMag);
    dock.addEventListener('pointerdown', clearMag);
    // hidden dock: slides back when the pointer reaches the bottom edge, and stays while nothing is open
    addEventListener('pointermove', e => { if (!root.classList.contains('dock-autohide')) return; if (e.clientY > innerHeight - 6) root.classList.add('dock-peek'); else if (e.clientY < innerHeight - 96) root.classList.remove('dock-peek'); }, { passive: true });
    const idle = () => root.classList.toggle('dock-idle', !WM().getWindows().some(w => !w.minimized));
    ST().on('wm:change', idle); idle();
    wrap.addEventListener('focusin', () => root.classList.add('dock-peek'));
    wrap.addEventListener('focusout', () => root.classList.remove('dock-peek'));
  }

  /* ============================== Keyboard ============================== */
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), CTRL = mac ? '\u2318' : 'Ctrl';
  const KEYS = [
    ['Search', [[`${CTRL} K`, 'Search apps, notes, files, or type a sum'], [`${CTRL} ,`, 'Settings'], ['F4', 'All apps'], ['Ctrl /', 'This list']]],
    ['Windows', [['F3', 'See every open window'], ['Alt `', 'Next window'], ['Alt \u2190 / \u2192', 'Left or right half'], ['Alt \u2191', 'Fill the desktop'], ['Alt \u2193', 'Minimize'], ['Alt Shift \u2190 \u2191 \u2192 \u2193', 'Corners'], ['Drag to a corner', 'Quarter of the screen'], ['Double-click the title', 'Fullscreen']]],
    ['Desktop', [['Ctrl L', 'Lock the screen'], ['Alt D', 'Hide every window'], ['Right-click', 'More options, almost anywhere']]]
  ];
  let corner = null;
  function onKey(e) {
    if (window.HalcyonDialog?.open) return false;
    const wm = WM(), k = e.key, cur = wm.getActive(), typing = editable(e.target);
    const eat = () => { e.preventDefault(); return true; };
    if (k === 'F4' && !e.altKey) { toggleLauncher(); return eat(); }
    if (k === 'F3') { toggleOverview(); return eat(); }
    if (k === 'Escape') { if (over) { toggleOverview(false); return eat(); } if (cal) { toggleCalendar(false); return eat(); } }
    if (over || launcher) return false;
    if (e.ctrlKey && k === '/' && !typing) { wm.open('settings', { tab: 'keys' }); return eat(); }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      if (e.code === 'Backquote') { wm.cycle(e.shiftKey ? -1 : 1); return eat(); }
      if (e.code === 'KeyD' && !typing) { wm.minimizeAll(); return eat(); }
      if (/^Arrow/.test(k) && cur && !(typing && mac)) {
        if (e.shiftKey) {
          const was = /^(t|b)(l|r)$/.test(cur.snapped || '') ? cur.snapped : corner && cur.snapped ? corner : 'tl';
          const z = k === 'ArrowUp' ? 't' + was[1] : k === 'ArrowDown' ? 'b' + was[1] : was[0] + (k === 'ArrowLeft' ? 'l' : 'r');
          corner = z; wm.snapTo(cur.id, z);
        }
        else if (k === 'ArrowDown') { if (cur.maximized) wm.toggleMaximize(cur.id); else if (cur.snapped === 'top') wm.centerWindow(cur.id); else wm.minimize(cur.id); }
        else wm.snapTo(cur.id, k === 'ArrowLeft' ? 'left' : k === 'ArrowRight' ? 'right' : 'top');
        return eat();
      }
    }
    return false;
  }

  /* ============================== Settings pages ============================== */
  const fmtBytes = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(1) + ' GB';
  function lsBytes(prefix = '') { let n = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(prefix)) n += (k.length + localStorage.getItem(k).length) * 2; } } catch { } return n; }
  const CREDITS = [
    ['Itsuki\u2019s Chat Hub', 'Halcyon, Chat Hub and Surge'],
    ['Mercury Workshop', 'Scramjet, Epoxy and Wisp, which the Browser is built on, and two public relays', 'https://github.com/MercuryWorkshop'],
    ['FreeWisp', 'Public relay for the Browser'],
    ['Groq', 'Runs the AI models behind Surge', 'https://groq.com'],
    ['OpenAI and Qwen', 'The open AI models: gpt-oss and Qwen'],
    ['GN-Math, Truffled and UGS', 'The game lists'],
    ['Ruffle', 'Plays Flash games', 'https://ruffle.rs'],
    ['Audius', 'Trending music, shared by the artists', 'https://audius.co'],
    ['Apple', 'Top songs list and 30-second previews'],
    ['Monochrome, Piped and Invidious', 'Music search'],
    ['LRCLIB', 'Song lyrics', 'https://lrclib.net'],
    ['Open-Meteo', 'Weather', 'https://open-meteo.com'],
    ['Google Firebase', 'Accounts', 'https://firebase.google.com'],
    ['Inter, JetBrains Mono, Montserrat, Silkscreen and Big Shoulders', 'Fonts, under the Open Font License']
  ];
  function settingsPane(tab, pane, redraw) {
    const st = ST().get();
    const row = (label, sub, ctl) => `<div class="set-row"><div><div class="set-label">${label}</div>${sub ? `<div class="set-sub">${sub}</div>` : ''}</div>${ctl}</div>`;
    const seg = (field, opts) => `<div class="set-seg" data-f="${field}">${opts.map(([v, n]) => `<button type="button" data-v="${v}" class="${st[field] === v ? 'active' : ''}">${n}</button>`).join('')}</div>`;
    const sw = (attr, on) => `<button type="button" class="wos-btn" ${attr}>${on ? 'On' : 'Off'}</button>`;
    if (tab === 'desktop') {
      pane.innerHTML = `
        <div class="set-title">Dock</div>
        <div class="set-group">
          ${row('Size', '', seg('dockSize', [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]))}
          ${row('Icons', 'Clear, or on coloured tiles', seg('iconStyle', [['clear', 'Clear'], ['tiles', 'Tiles']]))}
          ${row('Grow icons near the pointer', '', sw('data-b="dockMagnify"', st.dockMagnify))}
          ${row('Hide the dock while windows are open', 'Move the pointer to the bottom edge to bring it back', sw('data-b="dockAutoHide"', st.dockAutoHide))}
          ${row('Dock layout', 'Right-click any app to add it to the dock or take it out', '<button type="button" class="wos-btn" data-x="dock">Reset</button>')}
        </div>
        <div class="set-title">Widgets</div>
        <div class="set-group">
          ${WIDGETS.map(w => row(w.name, '', sw(`data-w="${w.id}"`, st.widgets?.[w.id]))).join('')}
          ${row('Positions', 'Drag widgets anywhere on the desktop', '<button type="button" class="wos-btn" data-x="widgets">Reset</button>')}
        </div>`;
      pane.querySelectorAll('[data-f] button').forEach(b => b.addEventListener('click', () => { ST().set({ [b.parentElement.dataset.f]: b.dataset.v }); redraw(); }));
      pane.querySelectorAll('[data-b]').forEach(b => b.addEventListener('click', () => { ST().set({ [b.dataset.b]: !ST().get(b.dataset.b) }); redraw(); }));
      pane.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => { toggleWidget(b.dataset.w); redraw(); }));
      pane.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', () => { if (b.dataset.x === 'widgets') resetWidgets(); else { ST().set({ dockOrder: null, dockExtra: [], dockHidden: [] }); ST().emit('dock:refresh'); } ST().toast('Reset'); }));
    } else if (tab === 'keys') {
      pane.innerHTML = KEYS.map(([t, rows]) => `<div class="set-title">${t}</div><div class="set-group">${rows.map(([k, d]) => `<div class="set-row"><div class="set-label">${d}</div><span class="na-keys">${/^(Drag|Double|Right)/.test(k) ? `<span class="dim">${k}</span>` : k.split(' ').map(x => x === '/' && k !== 'Ctrl /' ? '<span class="dim">or</span>' : `<kbd>${esc(x)}</kbd>`).join('')}</span></div>`).join('')}</div>`).join('')
        + '<div class="set-sub">Shortcuts go to the page instead while you\u2019re clicked into a site, a game or Chat Hub.</div>';
    } else {
      pane.innerHTML = `
        <div class="na-about"><span class="na-about-el"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M2.500 8.400 10.100 6.700C11.200 4.700 13.200 3.500 15.500 3.500c3.300 0 5.900 2.600 5.900 5.900 0 5.500-4.700 8.700-9.600 11.300.6-2.600.4-4.600-.6-6.300-.9-1.600-1.400-3-1.200-4.400L2.500 8.400ZM15.600 6.700a1.150 1.150 0 1 0 0 2.300 1.150 1.150 0 0 0 0-2.300Z"/></svg></span><div><h2>Halcyon</h2><p>Version ${VERSION}</p><p class="cr">${window.HalcyonLegal.mark()}</p></div></div>
        <div class="set-title">Storage in this browser</div>
        <div class="set-group">${[['Files', 'hal.fs'], ['Notes', 'hal.notes'], ['AI chats', 'hal.chat'], ['Game saves and lists', 'hal.g'], ['Everything else', '']].map(([n, p], i, a) => { const b = p ? lsBytes(p) : lsBytes() - a.slice(0, -1).reduce((s, x) => s + lsBytes(x[1]), 0); return row(n, '', `<span class="mono dim">${fmtBytes(b)}</span>`); }).join('')}
          ${row('Total, with uploads', 'Uploaded songs and backgrounds are kept separately and have much more room', '<span class="mono dim na-est">\u2026</span>')}</div>
        <div class="set-title">Device</div>
        <div class="set-group">${row('Screen', '', `<span class="mono dim">${screen.width} \u00d7 ${screen.height}</span>`)}${row('Processor threads', '', `<span class="mono dim">${navigator.hardwareConcurrency || 'Unknown'}</span>`)}${row('Up for', '', `<span class="mono dim">${ST().uptimeString()}</span>`)}</div>
        <div class="set-title">Credits</div>
        <div class="set-group na-cred">${CREDITS.map(([n, what, url]) => url ? `<a href="${url}" target="_blank" rel="noopener noreferrer"><b>${esc(n)}</b><span>${esc(what)}</span></a>` : `<div><b>${esc(n)}</b><span>${esc(what)}</span></div>`).join('')}</div>
        <div class="set-sub">Wallpapers, music, games and brands belong to the people who made them. Being listed here doesn\u2019t mean they made or approved Halcyon.</div>`;
      navigator.storage?.estimate?.().then(e => { const n = $('.na-est', pane); if (n) n.textContent = fmtBytes((e.usage || 0)); }).catch(() => { });
    }
  }

  /* ============================== Small things ============================== */
  // On / Off buttons become real switches, in every app
  function switches(root) {
    root.querySelectorAll('.set-row > .wos-btn:not(.na-switch)').forEach(b => {
      const t = b.textContent.trim(), m = /^(On|Shown|Off|Hidden)$/.exec(t);
      if (!m) return;
      const on = t === 'On' || t === 'Shown';
      b.classList.add('na-switch');
      b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', on);
      const l = b.parentElement.querySelector('.set-label'); if (l) b.setAttribute('aria-label', l.textContent.trim());
    });
  }
  function initSwitches() {
    let raf = 0; const layer = $('#window-layer');
    new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; switches(layer); layer.querySelectorAll('.na-switch').forEach(b => b.setAttribute('aria-checked', /^(On|Shown)$/.test(b.textContent.trim()))); }); }).observe(layer, { childList: true, subtree: true });
  }
  function initNetwork() {
    const sync = first => { document.documentElement.classList.toggle('na-offline', !navigator.onLine); if (first !== true) ST().toast(navigator.onLine ? 'Back online' : 'You\u2019re offline. Notes, files and other local apps still work.', { title: 'Network' }); };
    addEventListener('online', sync); addEventListener('offline', sync); sync(true);
  }

  function init() {
    initDock(); initSwitches(); initNetwork(); syncWidgets();
    ST().on('change', syncWidgets);
    let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { placeWidgets(); if (over) toggleOverview(false); }, 80); });
    // the clock font and the calendar rows settle a moment later
    setTimeout(placeWidgets, 400);
    document.addEventListener('click', e => { if (cal && !e.target.closest('#na-calendar, #tb-clock-btn, .desk-widget')) toggleCalendar(false); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  window.HalcyonShell = {
    VERSION, WIDGETS, KEYS, Tasks, Timers, store, uid, dayKey, mmss, chime, calc, fmtNum, fmtBytes, lsBytes, esc, score,
    toggleLauncher, toggleOverview, toggleCalendar, closePopovers, closeAll, searchItems, onKey, settingsPane,
    pinToDock, toggleWidget, resetWidgets,
    get calendarOpen() { return !!cal; }
  };
})();
