// The top bar's moving parts: the island in the middle (clock, music, timers, messages) and the unlock animation.
(() => {
  'use strict';
  const ST = window.WavedState, S = window.HalcyonShell, WM = window.WavedWM, $ = id => document.getElementById(id);
  const calm = () => document.documentElement.dataset.anim === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clock() {
    const d = new Date(), h24 = ST.get('clock24h');
    const t = `${h24 ? String(d.getHours()).padStart(2, '0') : d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}${h24 ? '' : d.getHours() < 12 ? ' AM' : ' PM'}`;
    if ($('isl-time').textContent !== t) $('isl-time').textContent = t;
    const day = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    if ($('isl-date').textContent !== day) $('isl-date').textContent = day;
    const list = S.Timers.all().filter(x => !x.left), n = list.length ? Math.min(...list.map(S.Timers.left)) : 0, b = $('isl-timer');
    b.hidden = !list.length; if (list.length) b.textContent = S.mmss(n);
  }
  // the island follows its contents with a spring instead of jumping
  function fit() {
    const box = $('tb-island'), inner = box.firstElementChild;
    const set = () => { box.style.width = Math.ceil(inner.scrollWidth) + 'px'; };
    new ResizeObserver(set).observe(inner); document.fonts?.ready.then(set); set();
    // a new message lands: the island gives a small bounce
    new MutationObserver(m => { if (m.some(x => x.addedNodes.length) && !calm()) box.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.09, .9)' }, { transform: 'scale(.98, 1.05)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' }); }).observe($('toast-stack'), { childList: true });
  }
  let shown = '';
  function here() {
    const a = WM.getActive()?.app, id = a?.id || '';
    if (id === shown) return; shown = id;
    const i = $('tb-app-ico'), wrap = i.parentElement;
    i.hidden = !a; if (a) i.dataset.appId = id; else delete i.dataset.appId;
    i.innerHTML = !a ? '' : a.isWebApp ? window.WavedWebApps.renderAppIconHtml(a.webAppMeta) : id === 'webapps' ? window.WavedIcons.app('webapps') : window.WavedIcons.app(id);
    if (!calm()) wrap.animate([{ opacity: 0, transform: 'translateX(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
  /* ---------- entering the desktop: the blur opens like an iris from your picture, the clock flies to its place, your picture to the top bar ---------- */
  const EASE = 'cubic-bezier(.7,0,.15,1)', OUT = 'cubic-bezier(.22,1,.36,1)', root = document.documentElement, box = n => n.getBoundingClientRect(), wait = ms => new Promise(r => setTimeout(r, ms));
  let hello = null;   // the welcome screen, while it's up
  function layer(html = '') { const n = document.createElement('div'); n.id = 'na-enter'; n.dataset.naDyn = ''; n.setAttribute('aria-hidden', 'true'); n.innerHTML = `<i class="ne-blur"></i>${html}`; document.body.append(n); return n; }
  function fly(node, from, to, opts) { Object.assign(node.style, { position: 'absolute', left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px', margin: 0, transformOrigin: '0 0' }); return node.animate([{ transform: 'none' }, { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width}, ${to.height / from.height})` }], { fill: 'forwards', ...opts }); }
  function unlock() {
    if (calm()) { hello?.remove(); hello = null; return; }
    const lock = $('lock-screen'), n = hello || layer(), face = hello ? n.querySelector('.ne-face') : $('btn-unlock-avatar'), a = box(face), cx = a.left + a.width / 2, cy = a.top + a.height / 2, blur = n.querySelector('.ne-blur'), jobs = [], far = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 260;
    // picture -> top bar
    const button = $('btn-account'), b = button && box(button), pic = hello ? face : face.cloneNode(true); if (!hello) { pic.removeAttribute('id'); pic.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); n.append(pic); }
    if (b?.width) { const s = 24, to = { left: b.left + b.width / 2 - s / 2, top: b.top + b.height / 2 - s / 2, width: s, height: s }; button.style.opacity = 0; jobs.push(fly(pic, a, to, { duration: 900, easing: EASE }).finished.then(() => { pic.remove(); button.style.opacity = ''; button.animate([{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 520, easing: OUT }); })); } else pic.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
    // the clock: an exact copy of the desktop's own clock, date and all, starts as big as the one here and shrinks into place. At the end both are the same pixels, so nothing jumps.
    const big = lock.querySelector('.nc-lock .nc-time'), home = $('desktop-clock-widget'), real = home?.querySelector('.nc-desk'), small = real?.querySelector('.nc-time'); let clock = false;
    if (!hello && big && small && box(big).height && box(small).height && !home.hidden && getComputedStyle(home).display !== 'none' && !root.classList.contains('queue-left')) {
      clock = true; real.querySelectorAll('.nc-in').forEach(x => x.classList.remove('nc-in')); const r = box(real), f = box(big), t = box(small), k = f.height / t.height, w = document.createElement('div'), c = real.cloneNode(true); c.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); w.append(c);
      Object.assign(w.style, { position: 'absolute', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', transformOrigin: '0 0', willChange: 'transform', textAlign: getComputedStyle(real).textAlign }); c.style.width = '100%'; c.style.margin = 0; n.append(w);
      const beat = real.getAnimations({ subtree: true }); c.getAnimations({ subtree: true }).forEach((a, q) => { if (beat[q]) a.currentTime = beat[q].currentTime; });   // the dots blink in step
      home.style.transition = 'none'; home.style.opacity = 0; const x = f.left + f.width / 2 - r.left - (t.left + t.width / 2 - r.left) * k, y = f.top + f.height / 2 - r.top - (t.top + t.height / 2 - r.top) * k;
      jobs.push(w.animate([{ transform: `translate(${x}px, ${y}px) scale(${k})` }, { transform: 'none' }], { duration: 1100, easing: EASE, fill: 'forwards' }).finished.then(() => { home.style.opacity = 1; void home.offsetWidth; const now = c.getAnimations({ subtree: true }); real.getAnimations({ subtree: true }).forEach((a, q) => { if (now[q]) a.currentTime = now[q].currentTime; }); requestAnimationFrame(() => { w.remove(); home.style.opacity = ''; requestAnimationFrame(() => { home.style.transition = ''; }); }); }));
    }
    // the words and the button on the lock screen slip away
    if (hello) n.querySelectorAll('.ne-text').forEach(x => x.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(14px)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' }));
    else for (const x of lock.querySelectorAll('.lock-user-name, .lock-actions-row, .lock-login, .lock-topbar' + (clock ? '' : ', .nc-lock'))) { const r = box(x); if (!r.width) continue; const c = x.cloneNode(true), cs = getComputedStyle(x); c.removeAttribute('id'); c.querySelectorAll('[id]').forEach(y => y.removeAttribute('id')); const w = document.createElement('div'); w.className = 'ne-copy'; Object.assign(w.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', color: cs.color, font: cs.font, textAlign: cs.textAlign }); c.style.margin = 0; w.append(c); n.append(w); const up = r.top < innerHeight / 2 ? -18 : 18; w.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${up}px)` }], { duration: 280, easing: 'ease-in', fill: 'forwards' }); }
    // the iris
    blur.style.setProperty('--x', cx + 'px'); blur.style.setProperty('--y', cy + 'px'); jobs.push(blur.animate([{ '--r': '-260px' }, { '--r': far + 'px' }], { duration: 1150, delay: 90, easing: 'cubic-bezier(.55,.05,.3,1)', fill: 'forwards' }).finished);
    const ring = document.createElement('i'); ring.className = 'ne-ring'; ring.style.left = cx + 'px'; ring.style.top = cy + 'px'; n.append(ring); ring.animate([{ transform: 'scale(.2)', opacity: 0 }, { opacity: .9, offset: .12 }, { transform: `scale(${far / 100})`, opacity: 0 }], { duration: 1100, delay: 90, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'both' });
    $('wallpaper-layer').animate([{ transform: 'scale(1.16)' }, { transform: 'none' }], { duration: 1700, easing: OUT });
    root.classList.remove('na-unlock', 'sl-enter'); void root.offsetWidth; root.classList.add('na-unlock'); const mine = n; hello = null; Promise.allSettled(jobs).then(() => wait(120)).then(() => mine.remove()); setTimeout(() => { mine.remove(); button && (button.style.opacity = ''); home && (home.style.opacity = home.style.transition = ''); }, 2600); setTimeout(() => root.classList.remove('na-unlock'), 2000);
  }
  // after logging in or making an account: your picture and name first, then the desktop
  async function welcome(who, face, go) {
    for (let i = 0; i < 200 && $('halcyon-loader') && !$('halcyon-loader').classList.contains('sl-out'); i++) await wait(50);   // not while the loading screen is still up
    if (calm()) return go(); hello?.remove(); hello = layer(`<div class="ne-hi"><span class="ne-face">${face}<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="48.500" pathLength="1"/></svg></span><b class="ne-text"></b><p class="ne-text">Getting your things ready</p></div>`); hello.querySelector('b.ne-text').textContent = `Welcome, ${who}`; await wait(1750); go(); setTimeout(() => { hello?.remove(); hello = null; }, 200);
  }
  window.HalcyonMotion = { unlock, welcome };
  function init() { clock(); setInterval(clock, 500); ST.on('change', clock); ST.on('timers:change', clock); fit(); ST.on('wm:change', here); shown = 'x'; here(); document.querySelectorAll('#dock .dock-item').forEach((b, i) => b.style.setProperty('--i', i)); ST.on('dock:refresh', () => setTimeout(() => document.querySelectorAll('#dock .dock-item').forEach((b, i) => b.style.setProperty('--i', i)), 0)); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init, 0)); else init();
})();
