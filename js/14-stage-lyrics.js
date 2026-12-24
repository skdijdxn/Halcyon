// Halcyon Stage, part 2: the words in the middle of the screen. © Itsuki's Chat Hub.
// Every style is the same few elements (a line of words that light up one by one) with its own CSS in css/05-stage.css. Only Rainfall also draws on a canvas.
window.HalcyonLyrics = (() => {
  'use strict';
  const STYLES = [['lens', 'Lens', 'Words bulge towards you'], ['flow', 'Flow', 'A gliding list. Click a line to jump there'], ['neon', 'Neon', 'Signs that flicker on'], ['split', 'Split', 'Colours tear apart and snap back'], ['echo', 'Echo', 'Each word leaves a trail'], ['poster', 'Poster', 'Huge and tight, like a gig poster'], ['typer', 'Typewriter', 'Typed out, with a cursor'], ['film', 'Film', 'Comes into focus like a title'], ['tape', 'Tape', 'An old screen'], ['buoy', 'Buoy', 'Words bob on water'], ['rainfall', 'Rainfall', 'Words land in the rain'], ['glass', 'Glass', 'Light sweeps through the letters']].map(([id, name, sub]) => ({ id, name, sub }));
  const still = () => document.documentElement.dataset.anim === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;

  // where the song is: which line, how many of its words have been sung, and whether it's a break
  function at(lines, t) {
    let i = -1; while (i + 1 < lines.length && lines[i + 1].time <= t + .08) i++;
    const cur = lines[i], next = lines[i + 1], end = next ? next.time : (cur?.time || 0) + 5, words = (cur?.text || '').split(/\s+/).filter(Boolean); let sung = 0, rest = null;
    if (cur?.words?.length) sung = cur.words.filter(w => w.time <= t + .05).length;
    else if (words.length) { const size = words.map(w => w.length + 2), all = size.reduce((a, b) => a + b, 0), len = Math.min((end - cur.time) * .88, .35 + all * .062); let acc = 0; for (const s of size) { if (t - cur.time + .05 >= acc / all * len) sung++; acc += s; } }
    const from = !cur ? 0 : !cur.text ? cur.time : cur.time + 4.5; if (next && next.time - from > (cur?.text ? 4 : 2.500) && t >= from && t < next.time - .15) rest = (t - from) / (next.time - from);
    return { i, words, sung, rest };
  }

  class View {
    constructor(box) { this.box = box; this.key = ''; box.classList.add('sl'); this.size = new ResizeObserver(() => { if (this.style === 'lens') this.bend(); }); this.size.observe(box); }
    reset(key) { this.key = key; this.stop?.(); this.stop = null; this.line = null; this.box.replaceChildren(); }
    destroy() { this.stop?.(); this.size.disconnect(); this.box.classList.remove('sl'); }
    // draws the line for time t. Cheap to call often: it only touches what changed.
    draw(lines, t, style, id, breaks = true) {
      const st = STYLES.some(s => s.id === style) ? style : 'lens', a = at(lines, t); this.style = st;
      if (!this.key.startsWith(st + id)) { this.reset(st + id); this.box.dataset.style = st; this.shown = null; if (st === 'rainfall' && !still()) this.stop = rain(this.box); }
      if (st === 'flow') return this.flow(lines, a);
      if (breaks && a.rest != null) return this.pause(a.rest);
      if (this.shown !== a.i) { this.shown = a.i; this.swap(a.words.length ? a.words : (lines[a.i + 1]?.text || '').split(/\s+/).filter(Boolean), a.i, lines); }
      if (this.line) [...this.line.children].forEach((w, n) => { const on = n < a.sung; if (w.classList.contains('on') !== on) w.classList.toggle('on', on); w.classList.toggle('now', n === a.sung - 1); });
    }
    leave() { this.box.querySelectorAll('.sl-line:not(.out), .sl-rest, .sl-next').forEach(o => { if (still()) return o.remove(); o.classList.add('out'); setTimeout(() => o.remove(), 420); }); }
    swap(words, i, lines) {
      this.leave(); if (!words.length) { this.line = null; return; } const l = document.createElement('div'); l.className = 'sl-line' + (i % 2 ? ' odd' : ''); l.style.setProperty('--len', Math.max(8, words.join(' ').length));
      l.append(...words.flatMap((w, n) => { const s = document.createElement('span'); s.className = 'w'; s.dataset.t = s.textContent = w; s.style.setProperty('--n', n); let h = i * 7 + n * 13; for (const c of w) h = (h * 33 + c.charCodeAt(0)) % 997; if (h % 5 === 0) s.classList.add('alt'); if (h % 3 === 0) s.classList.add('tint'); if (w.length < 4) s.classList.add('small'); return n ? [' ', s] : [s]; })); this.box.append(l); this.line = l;
      if (this.style === 'film' && lines[i + 1]?.text) { const n = document.createElement('div'); n.className = 'sl-next'; n.textContent = lines[i + 1].text; this.box.append(n); }
      if (this.style === 'lens') this.bend();
    }
    // the lens: words near the middle are bigger and closer, words at the sides turn away
    bend() { const l = this.line; if (!l?.isConnected) return; const W = l.offsetWidth / 2 || 1, H = l.offsetHeight / 2 || 1; [...l.children].map(w => [w, (w.offsetLeft + w.offsetWidth / 2 - W) / W, (w.offsetTop + w.offsetHeight / 2 - H) / H]).forEach(([w, x, y]) => { const r = Math.min(1, x * x + y * y * .5); w.style.setProperty('--b', `rotateY(${(-x * 46).toFixed(1)}deg) rotateX(${(y * 14).toFixed(1)}deg) scale(${(1.16 - r * .3).toFixed(3)})`); }); }
    pause(p) { let r = this.box.querySelector('.sl-rest:not(.out)'); if (!r) { this.leave(); this.line = null; this.shown = 'rest'; r = document.createElement('div'); r.className = 'sl-rest'; r.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28"/><circle class="p" cx="32" cy="32" r="28" pathLength="1"/><path d="M27 43.500V22l15-3.500v21"/><ellipse cx="23.500" cy="43.500" rx="4.500" ry="3.700"/><ellipse cx="38.500" cy="39.500" rx="4.500" ry="3.700"/></svg>'; this.box.append(r); } r.querySelector('.p').style.strokeDashoffset = 1 - p; }
    flow(lines, a) {
      let list = this.box.querySelector('.sl-flow'); if (!list) { list = document.createElement('div'); list.className = 'sl-flow'; list.append(...lines.map(x => { const b = document.createElement('button'); b.type = 'button'; b.textContent = x.text || '\u266a'; b.onclick = () => window.HalcyonMusic?.seek(x.time); return b; })); this.box.append(list); this.shown = null; }
      if (this.shown === a.i) return; this.shown = a.i; const k = Math.max(0, a.i), cur = list.children[k]; [...list.children].forEach((b, n) => { b.classList.toggle('on', n === a.i); b.style.setProperty('--f', Math.min(4, Math.abs(n - k))); }); if (cur) list.style.transform = `translate3d(0, ${-(cur.offsetTop + cur.offsetHeight / 2)}px, 0)`;
    }
  }

  // rain behind the words, with small splashes where it lands
  function rain(box) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.className = 'sl-rain'; box.prepend(c); let raf = 0, last = 0; const fit = () => { c.width = Math.max(1, box.clientWidth * .75); c.height = Math.max(1, box.clientHeight * .75); }; fit();
    const drops = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), v: .7 + Math.random() * .9, l: .05 + Math.random() * .08 })), rings = [];
    const step = now => { raf = requestAnimationFrame(step); if (document.hidden || !box.clientWidth || now - last < 30 || document.documentElement.classList.contains('wm-dragging')) return; const dt = Math.min(.06, (now - last) / 1000); last = now; if (Math.abs(c.width - box.clientWidth * .75) > 4) fit(); const W = c.width, H = c.height; g.clearRect(0, 0, W, H); g.lineWidth = 1.2; g.strokeStyle = 'rgba(220,232,255,.34)'; g.beginPath();
      for (const d of drops) { d.y += d.v * dt; if (d.y > 1) { if (rings.length < 26) rings.push({ x: d.x * W, y: H * (.9 + Math.random() * .08), r: 1, a: .5 }); d.y = -d.l; d.x = Math.random(); } g.moveTo(d.x * W, d.y * H); g.lineTo(d.x * W - 1.500, (d.y + d.l) * H); } g.stroke();
      for (let i = rings.length; i--;) { const r = rings[i]; r.r += 30 * dt; r.a -= 1.1 * dt; if (r.a <= 0) { rings.splice(i, 1); continue; } g.strokeStyle = `rgba(220,232,255,${r.a.toFixed(2)})`; g.beginPath(); g.ellipse(r.x, r.y, r.r, r.r * .3, 0, 0, 7); g.stroke(); } };
    raf = requestAnimationFrame(step); return () => { cancelAnimationFrame(raf); c.remove(); };
  }
  return { STYLES, at, View };
})();
