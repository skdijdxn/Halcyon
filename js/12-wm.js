
window.WavedWM = (() => {
  'use strict';

  const apps = new Map();
  const windows = new Map();
  let zCounter = 20;
  let activeId = null;
  let cascadeOffset = 0;
  const navHistory = [];

  // ---- window geometry helpers: free placement, smooth dragging, snapping, edge resizing ----
  const MIN_W = 360, MIN_H = 260, KEEP_X = 110, DOCK_GUARD = 72;
  const GEO_KEY = 'halcyon.wingeo.v1';
  const reduceMotion = () => document.documentElement.dataset.anim === 'off' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const loadGeo = () => { try { return JSON.parse(localStorage.getItem(GEO_KEY) || '{}') || {}; } catch { return {}; } };
  function saveGeo(rec) {
    if (!rec || rec.maximized || rec.snapped) return;
    const all = loadGeo();
    all[rec.app.id] = { l: rec.el.offsetLeft, t: rec.el.offsetTop, w: rec.el.offsetWidth, h: rec.el.offsetHeight };
    try { localStorage.setItem(GEO_KEY, JSON.stringify(all)); } catch { }
  }
  const layerEl = () => document.getElementById('window-layer');
  function bounds() {
    const L = layerEl();
    return { w: L?.clientWidth || window.innerWidth, h: L?.clientHeight || window.innerHeight };
  }
  // keep at least the title bar grabbable; everything else may go off screen
  const topGap = () => layerEl()?.offsetTop || 0;
  // windows go in front of the top bar while one is moved or reaches over it. Opening one of the bar's menus brings the bar back in front (css).
  function stackTop(moving) { document.documentElement.classList.toggle('wm-over', !!moving || [...windows.values()].some(w => !w.minimized && !w.maximized && w.el.isConnected && w.el.offsetTop < -6)); }
  function clampPos(l, t, w) {
    const b = bounds();
    return {
      l: Math.max(-(w - KEEP_X), Math.min(b.w - KEEP_X, l)),
      t: Math.max(-topGap(), Math.min(b.h - 44, t))   // all the way up, over the top bar
    };
  }
  let shieldEl = null;
  function shield(on, cursor) {
    if (!shieldEl) {
      shieldEl = document.createElement('div');
      shieldEl.id = 'wm-drag-shield';
      document.body.appendChild(shieldEl);
    }
    shieldEl.style.cursor = cursor || 'default';
    shieldEl.classList.toggle('on', !!on);
    document.documentElement.classList.toggle('wm-dragging', !!on);
  }
  let snapEl = null;
  function snapPreview(rect) {
    if (!snapEl) {
      snapEl = document.createElement('div');
      snapEl.id = 'wm-snap-preview';
      layerEl()?.appendChild(snapEl);
    }
    if (!rect) { snapEl.classList.remove('on'); return; }
    Object.assign(snapEl.style, { left: rect.l + 'px', top: rect.t + 'px', width: rect.w + 'px', height: rect.h + 'px' });
    snapEl.classList.add('on');
  }
  function snapRect(zone) {
    const b = bounds(), pad = 8, h = b.h - DOCK_GUARD - pad;
    if (zone === 'top') return { l: pad, t: pad, w: b.w - pad * 2, h: h - pad };
    if (zone === 'left') return { l: pad, t: pad, w: Math.round(b.w / 2) - pad * 1.5, h: h - pad };
    if (zone === 'right') return { l: Math.round(b.w / 2) + pad / 2, t: pad, w: Math.round(b.w / 2) - pad * 1.5, h: h - pad };
    const m = /^(t|b)(l|r)$/.exec(zone);
    if (m) {
      const half = snapRect(m[2] === 'l' ? 'left' : 'right'), hh = Math.round((half.h - pad) / 2);
      return { ...half, t: m[1] === 't' ? half.t : half.t + hh + pad, h: hh };
    }
    return null;
  }
  function applyRect(rec, r, animate) {
    const el = rec.el;
    if (animate && !reduceMotion()) {
      el.classList.add('wm-glide');
      clearTimeout(rec._glideT);
      rec._glideT = setTimeout(() => el.classList.remove('wm-glide'), 430);
    }
    el.style.left = Math.round(r.l) + 'px';
    el.style.top = Math.round(r.t) + 'px';
    el.style.width = Math.round(r.w) + 'px';
    el.style.height = Math.round(r.h) + 'px';
  }
  function snapTo(id, zone) {
    const rec = windows.get(id);
    if (!rec) return;
    if (rec.maximized) setMaximized(id, false);
    if (!rec.snapped) rec.preSnap = { l: rec.el.offsetLeft, t: rec.el.offsetTop, w: rec.el.offsetWidth, h: rec.el.offsetHeight };
    rec.snapped = zone;
    applyRect(rec, snapRect(zone), true);
    focus(id, { skipHistory: true });
  }
  // open animation: runs after the app has built its window (a CSS animation would finish during that work, unseen)
  const SPRING = window.CSS?.supports?.('transition-timing-function', 'linear(0, 1)') ? 'linear(0, 0.012, 0.047 2.6%, 0.185 5.6%, 0.63 14.2%, 0.807 18.6%, 0.931 23.1%, 0.996 27.4%, 1.022 32%, 1.027 37.6%, 1.008 52%, 1.001 66%, 1)' : 'cubic-bezier(0.22, 1, 0.36, 1)';
  // how far a window is from its icon in the dock: it grows out of it, and goes back when minimized
  function toDock(el, appId, pull, scale) {
    const b = document.querySelector(`#dock [data-app-id="${CSS.escape(appId)}"]`), r = el.getBoundingClientRect();
    const d = b?.getBoundingClientRect();
    if (!d || !d.width || !r.width) return `translateY(26px) scale(${scale})`;
    return `translate(${((d.left + d.width / 2) - (r.left + r.width / 2)) * pull}px, ${((d.top + d.height / 2) - (r.top + r.height / 2)) * pull}px) scale(${scale})`;
  }
  function animateIn(el) {
    if (reduceMotion() || !el.animate) { el.style.opacity = ''; return; }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.opacity = '';
      el.animate([{ transform: toDock(el, el.dataset.appId, 0.22, 0.8) }, { transform: 'none' }], { duration: 620, easing: SPRING });
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' });
    }));
  }
  function centerWindow(id) {
    const rec = windows.get(id);
    if (!rec) return;
    const b = bounds();
    applyRect(rec, { l: (b.w - rec.el.offsetWidth) / 2, t: Math.max(8, (b.h - DOCK_GUARD - rec.el.offsetHeight) / 2), w: rec.el.offsetWidth, h: rec.el.offsetHeight }, true);
    saveGeo(rec);
  }

  function startDrag(rec, e) {
    if (e.button !== 0 || e.target.closest('.wos-traffic, button, input, select, textarea, a')) return;
    const el = rec.el, id = rec.id;
    focus(id);
    const sx = e.clientX, sy = e.clientY;
    const layerRect = layerEl().getBoundingClientRect();
    let started = false, raf = 0, zone = null;
    let baseL = el.offsetLeft, baseT = el.offsetTop, grabX = sx - el.getBoundingClientRect().left, grabY = sy - el.getBoundingClientRect().top;
    let tx = baseL, ty = baseT, cx = baseL, cy = baseT, lastT = performance.now(); const area = bounds(); let elW = el.offsetWidth;
    el.classList.add('grabbed');   // gets its own layer now, before it has to move
    let from = null, t0 = 0;   // where a window pulled out of fullscreen or a snap shrinks from
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { }

    const begin = ev => {
      started = true;
      if (rec.maximized || rec.snapped) {
        const old = el.getBoundingClientRect(), oldY = grabY;
        el.classList.add('dragging');   // turns size transitions off, so the new size can be measured at once
        // pull the window out of fullscreen / a snap, keeping the cursor at the same spot along the title bar
        const ratio = grabX / Math.max(1, el.offsetWidth);
        const restore = rec.preSnap;
        if (rec.maximized) setMaximized(id, false);
        if (restore) { el.style.width = restore.w + 'px'; el.style.height = restore.h + 'px'; }
        rec.snapped = null; rec.preSnap = null;
        clearTimeout(rec._glideT); el.classList.remove('wm-glide');
        grabX = Math.round(ratio * el.offsetWidth); grabY = Math.min(grabY, 18);
        if (!reduceMotion()) { from = { x: old.width / el.offsetWidth, y: old.height / el.offsetHeight, dy: grabY - oldY }; t0 = performance.now(); }
        baseL = cx = ev.clientX - layerRect.left - grabX; baseT = cy = ev.clientY - layerRect.top - grabY;
      } else { cx = baseL; cy = baseT; }   // start from where the window is and catch up with the pointer
      tx = ev.clientX - layerRect.left - grabX; ty = ev.clientY - layerRect.top - grabY;
      el.style.transformOrigin = `${grabX}px ${grabY}px`;
      el.style.left = baseL + 'px'; el.style.top = baseT + 'px';
      el.classList.add('dragging');
      shield(true, 'grabbing'); stackTop(true);
      elW = el.offsetWidth; frame(performance.now());   // right away, so the new size never shows for a moment
    };
    const frame = now => {
      // the window glides after the pointer, the same at any frame rate: about two frames behind, so mouse steps never show
      const dt = Math.min(40, Math.max(1, now - lastT)); lastT = now;
      const k = reduceMotion() ? 1 : 1 - Math.exp(-dt / 26); cx += (tx - cx) * k; cy += (ty - cy) * k;
      let kx = 1, ky = 1, dy = 0;   // no zoom while it moves: any change of size makes the browser draw the whole window again
      if (from) { const k = Math.min(1, (now - t0) / 380), left = Math.pow(1 - k, 3.2); kx *= 1 + (from.x - 1) * left; ky *= 1 + (from.y - 1) * left; dy = -from.dy * left; if (k === 1) from = null; }
      el.style.transform = `translate3d(${(cx - baseL).toFixed(2)}px, ${(cy - baseT + dy).toFixed(2)}px, 0)${kx === 1 && ky === 1 ? '' : ` scale(${kx.toFixed(4)}, ${ky.toFixed(4)})`}`;
      raf = requestAnimationFrame(frame);
    };
    const onMove = ev => {
      if (!started) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
        begin(ev);
      }
      const now = performance.now();
      const p = clampPos(ev.clientX - layerRect.left - grabX, ev.clientY - layerRect.top - grabY, elW);
      tx = p.l; ty = p.t;
      const x = ev.clientX - layerRect.left, y = ev.clientY - layerRect.top, b = area;
      const side = x <= 6 ? 'l' : x >= b.w - 6 ? 'r' : '';
      const cy0 = Math.min(150, b.h * 0.24), floor = b.h - DOCK_GUARD;
      if (side) zone = y < cy0 ? 't' + side : y > floor - cy0 ? 'b' + side : side === 'l' ? 'left' : 'right';
      else zone = ev.clientY <= 3 ? (x < b.w * 0.12 ? 'tl' : x > b.w * 0.88 ? 'tr' : 'top') : null;
      if (zone !== shown) { shown = zone; snapPreview(zone ? snapRect(zone) : null); }
    };
    let shown = null;
    const onUp = () => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      if (!started) { el.classList.remove('grabbed'); return; }
      setTimeout(() => el.classList.remove('grabbed'), 500);
      cancelAnimationFrame(raf);
      shield(false);
      snapPreview(null);
      el.classList.remove('dragging');
      const kept = el.style.transform;
      el.style.transform = '';
      if (zone) {
        el.style.left = Math.round(cx) + 'px'; el.style.top = Math.round(cy) + 'px'; void el.offsetWidth;
        snapTo(id, zone); el.style.transformOrigin = ''; setTimeout(stackTop, 460);
        return;
      }
      el.style.left = Math.round(tx) + 'px';
      el.style.top = Math.round(ty) + 'px';
      {
        // small settle so the drop doesn't feel abrupt
        if (!reduceMotion() && el.animate) { const a = el.animate([{ transform: `translate(${baseL - Math.round(tx)}px, ${baseT - Math.round(ty)}px) ${kept}` }, { transform: 'translate(0px, 0px) translate3d(0px, 0px, 0px)' }], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' }); a.onfinish = a.oncancel = () => { el.style.transformOrigin = ''; }; } else el.style.transformOrigin = '';
        saveGeo(rec); stackTop();
      }
    };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
  }

  const RZ_CURSOR = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize' };
  function startResize(rec, dir, e) {
    if (e.button !== 0 || rec.maximized) return;
    e.preventDefault(); e.stopPropagation();
    const el = rec.el;
    focus(rec.id);
    rec.snapped = null; rec.preSnap = null;
    const sx = e.clientX, sy = e.clientY;
    const o = { l: el.offsetLeft, t: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
    let next = { ...o }, raf = 0;
    el.classList.add('resizing');
    shield(true, RZ_CURSOR[dir]);
    const apply = () => { raf = 0; applyRect(rec, next, false); };
    const onMove = ev => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy, b = bounds();
      let { l, t, w, h } = o;
      if (dir.includes('e')) w = Math.max(MIN_W, Math.min(b.w - l + 400, o.w + dx));
      if (dir.includes('s')) h = Math.max(MIN_H, Math.min(b.h - t, o.h + dy));
      if (dir.includes('w')) { w = Math.max(MIN_W, o.w - dx); l = o.l + (o.w - w); }
      if (dir.includes('n')) { const nt = Math.max(-topGap(), o.t + dy); h = Math.max(MIN_H, o.h - (nt - o.t)); t = o.t + (o.h - h); }
      next = { l, t, w, h };
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      if (raf) { cancelAnimationFrame(raf); apply(); }
      el.classList.remove('resizing');
      shield(false);
      saveGeo(rec); stackTop();
    };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
  }

  function registerApp(def) { apps.set(def.id, def); }
  function unregisterApp(id) { apps.delete(id); }
  function getApps() { return Array.from(apps.values()); }
  function getApp(id) { return apps.get(id); }
  function getWindows() { return Array.from(windows.values()); }
  function getActive() { return activeId ? windows.get(activeId) : null; }

  function pushHistory(winId) {
    if (navHistory[navHistory.length - 1] !== winId) {
      navHistory.push(winId);
      if (navHistory.length > 30) navHistory.shift();
    }
    syncTopbar();
  }

  function goBack() {
    if (navHistory.length && navHistory[navHistory.length - 1] === activeId) navHistory.pop();
    while (navHistory.length) {
      const prevId = navHistory.pop();
      const rec = windows.get(prevId);
      if (rec) {
        if (rec.minimized) restore(prevId);
        else focus(prevId, { skipHistory: true });
        return;
      }
    }
    if (activeId) minimize(activeId);
    syncTopbar();
  }

  function syncTopbar() {
    const activeAppEl = document.getElementById('tb-active-app');
    const backBtn = document.getElementById('btn-app-back');
    const backLbl = document.getElementById('tb-back-label');

    const cur = getActive();
    if (activeAppEl) activeAppEl.textContent = cur ? cur.app.name : 'Desktop';

    if (backBtn && backLbl) {
      let prevWin = null;
      for (let i = navHistory.length - 1; i >= 0; i--) {
        const candidate = navHistory[i];
        if (candidate !== activeId && windows.has(candidate)) {
          prevWin = windows.get(candidate);
          break;
        }
      }
      if (prevWin) {
        backBtn.disabled = false;
        backLbl.textContent = prevWin.app.short || prevWin.app.name;
      } else if (cur) {
        backBtn.disabled = false;
        backLbl.textContent = 'Desktop';
      } else {
        backBtn.disabled = true;
        backLbl.textContent = 'Back';
      }
    }

    window.WavedState.emit('wm:change', { activeId, count: windows.size });
  }

  const escT = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const titleIcon = app => app.isWebApp ? '' : app.id === 'webapps' ? window.WavedIcons.app('webapps') : window.WavedIcons.app(app.id);
  const isPhone = () => window.innerWidth <= 760;

  function open(appId, opts = {}) {
    const app = apps.get(appId);
    if (!app) return null;

    if (!app.multiInstance) {
      for (const rec of windows.values()) {
        if (rec.app.id === appId) {
          if (rec.minimized) restore(rec.id);
          else focus(rec.id);
          if (opts && rec.onParams) rec.onParams(opts);
          return rec;
        }
      }
    }

    const layer = document.getElementById('window-layer');
    if (!layer) return null;

    const id = appId + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const deskW = layer.clientWidth || window.innerWidth;
    const deskH = (layer.clientHeight || window.innerHeight - 28) - 76;

    const w = Math.min(opts.width || app.width || 760, Math.max(360, deskW - 28));
    const h = Math.min(opts.height || app.height || 520, Math.max(280, deskH - 20));
    const step = (cascadeOffset++ % 6) * 26;
    let left = Math.max(12, Math.min(deskW - w - 12, Math.round((deskW - w) / 2) + step - 40));
    let top = Math.max(12, Math.min(deskH - h - 12, Math.round((deskH - h) / 2) + step - 30));
    let width = w, height = h;
    const remembered = !opts.width && !opts.height && !app.multiInstance && loadGeo()[appId];
    if (remembered && remembered.w >= MIN_W && remembered.h >= MIN_H) {
      width = Math.min(remembered.w, Math.max(MIN_W, deskW - 16));
      height = Math.min(remembered.h, Math.max(MIN_H, deskH + 56));
      const p = clampPos(remembered.l, remembered.t, width);
      left = p.l; top = p.t;
    }

    const el = document.createElement('section');
    el.className = 'wos-window';
    el.dataset.winId = id;
    el.dataset.appId = appId;
    el.style.width = width + 'px';
    el.style.height = height + 'px';
    el.style.left = left + 'px';
    el.style.top = top + 'px';

    el.innerHTML = `
      <div class="wos-fs-hover"><i class="wos-fs-tab"></i>
        <div class="wos-fs-bar"><span class="na-mini" data-app-id="${escT(appId)}">${titleIcon(app)}</span><b>${escT(app.name)}</b><button type="button" class="wos-fs-min">Minimize</button><button type="button" class="wos-fs-exit">${window.WavedIcons.ui('exitFullscreen')}<span>Exit full screen</span></button></div>
      </div>
      <div class="wos-glass" aria-hidden="true"></div>
      <header class="wos-titlebar">
        <div class="wos-traffic">
          <button type="button" class="tl-btn tl-close" title="Close" aria-label="Close"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2.8 2.8l4.4 4.4M7.2 2.8L2.8 7.2"/></svg></button>
          <button type="button" class="tl-btn tl-min" title="Minimize" aria-label="Minimize"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2.4 5h5.2"/></svg></button>
          <button type="button" class="tl-btn tl-max" title="Fullscreen" aria-label="Fullscreen"><svg class="tl-ico-full" viewBox="0 0 10 10" aria-hidden="true"><path class="tl-fill" d="M2.6 7.4V4.1l3.3 3.3zM7.4 2.6v3.3L4.1 2.6z"/></svg></button>
        </div>
        <div class="wos-title-center">
          <span class="wos-title-ico" data-app-id="${escT(appId)}">${titleIcon(app)}</span><span class="wos-title-text">${escT(app.title || app.name)}</span>
        </div>
        <div></div>
      </header>
      <div class="wos-body"></div>
      ${['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map(d => `<div class="wos-rz wos-rz-${d}" data-rz="${d}" aria-hidden="true"></div>`).join('')}
    `;

    const rec = {
      id,
      app,
      el,
      body: el.querySelector('.wos-body'),
      titleEl: el.querySelector('.wos-title-text'),
      minimized: false,
      maximized: false,
      cleanup: null,
      onParams: null,
      setTitle(text) { rec.titleEl.textContent = text; const m = el.querySelector('.wos-body > .app-split > .app-main'); if (m) m.dataset.title = text; }
    };

    const fsZone = el.querySelector('.wos-fs-hover');
    const fsExitBtn = el.querySelector('.wos-fs-exit');
    let fsHideTimer = 0;
    const showFsBtn = () => {
      clearTimeout(fsHideTimer);
      fsZone?.classList.add('visible');
    };
    const scheduleFsHide = () => {
      clearTimeout(fsHideTimer);
      fsHideTimer = setTimeout(() => fsZone?.classList.remove('visible'), 360);
    };
    fsZone?.addEventListener('pointerenter', showFsBtn);
    fsZone?.addEventListener('pointerleave', scheduleFsHide);
    // shown for a moment when you go full screen, so you know where the way out is
    rec.fsHint = () => { showFsBtn(); clearTimeout(fsHideTimer); fsHideTimer = setTimeout(() => { if (!fsZone.matches(':hover')) fsZone.classList.remove('visible'); }, 3200); };
    el.querySelector('.wos-fs-min').addEventListener('click', e => { e.stopPropagation(); fsZone.classList.remove('visible'); minimize(id); });
    fsExitBtn?.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); });
    fsExitBtn?.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); });
    fsExitBtn?.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      clearTimeout(fsHideTimer);
      fsZone?.classList.remove('visible');
      toggleMaximize(id);
    });

    el.querySelectorAll('.tl-close').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); close(id); }));
    el.querySelectorAll('.tl-min').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); minimize(id); }));
    el.querySelectorAll('.tl-max').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); toggleMaximize(id); }));
    el.addEventListener('pointerdown', () => focus(id), true);

    const titlebar = el.querySelector('.wos-titlebar');
    titlebar.addEventListener('dblclick', e => {
      if (!e.target.closest('.wos-traffic')) toggleMaximize(id);
    });
    titlebar.addEventListener('pointerdown', e => startDrag(rec, e));
    el.querySelectorAll('.wos-rz').forEach(h => h.addEventListener('pointerdown', e => startResize(rec, h.dataset.rz, e)));

    windows.set(id, rec);
    el.style.opacity = '0';   // shown by animateIn once the app is ready
    layer.appendChild(el);
    focus(id);

    if (typeof app.mount === 'function') {
      try {
        const api = app.mount(rec.body, rec, opts);
        if (api && typeof api.cleanup === 'function') rec.cleanup = api.cleanup;
        if (api && typeof api.onParams === 'function') rec.onParams = api.onParams;
      } catch (err) {
        console.warn('[wm] mount error:', appId, err);
        rec.body.innerHTML = `<div class="na-crash"><b>${escT(app.name)} couldn\u2019t open</b><span>${escT(err?.message || err)}</span><button type="button" class="wos-btn">Close</button></div>`;
        rec.body.querySelector('button').addEventListener('click', () => close(id));
      }
    }

    rec.setTitle(rec.titleEl.textContent);
    if (isPhone()) el.classList.add('wm-phone');
    animateIn(el);
    return rec;
  }

  function focus(id, opts = {}) {
    const rec = windows.get(id);
    if (!rec || rec.minimized) return;
    windows.forEach(w => w.el.classList.remove('focused'));
    rec.el.style.zIndex = String(++zCounter);
    rec.el.classList.add('focused');
    activeId = id;
    if (!opts.skipHistory) pushHistory(id);
    else syncTopbar();
  }

  function focusNextVisible() {
    let topRec = null, topZ = -1;
    windows.forEach(w => {
      if (!w.minimized) {
        const z = parseInt(w.el.style.zIndex || '0', 10);
        if (z > topZ) { topZ = z; topRec = w; }
      }
    });
    if (topRec) focus(topRec.id, { skipHistory: true });
    else { activeId = null; syncTopbar(); }
  }

  function syncFullscreenBody() {
    requestAnimationFrame(() => stackTop());
    const anyFs = Array.from(windows.values()).some(w => !w.minimized && w.maximized);
    document.body.classList.toggle('has-fullscreen-win', anyFs);
  }

  function minimize(id) {
    const rec = windows.get(id);
    if (!rec) return;
    clearTimeout(rec._minTimer);
    rec.minimized = true;
    const fly = !reduceMotion() && rec.el.animate && !rec.maximized;
    if (fly) {
      rec.el.style.pointerEvents = 'none';
      rec.el.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.55 }, { transform: toDock(rec.el, rec.app.id, 1, 0.06), opacity: 0 }], { duration: 330, easing: 'cubic-bezier(0.5, 0, 0.75, 0.3)', fill: 'forwards' }).id = 'min';
    } else rec.el.classList.add('minimized');
    rec.el.classList.remove('focused');
    rec.el.setAttribute('aria-hidden', 'true');
    rec._minTimer = setTimeout(() => {
      if (!rec.minimized) return;
      rec.el.classList.add('minimized', 'min-hidden');
      rec.el.getAnimations().forEach(a => a.id === 'min' && a.cancel());
    }, fly ? 330 : 170);
    syncFullscreenBody();
    if (activeId === id) { activeId = null; focusNextVisible(); }
    else syncTopbar();
  }

  function restore(id) {
    const rec = windows.get(id);
    if (!rec) return;
    clearTimeout(rec._minTimer);
    rec.minimized = false;
    rec.el.classList.remove('min-hidden');
    rec.el.removeAttribute('aria-hidden');
    rec.el.getAnimations?.().forEach(a => a.id === 'min' && a.cancel());
    rec.el.style.pointerEvents = '';
    void rec.el.offsetWidth;
    rec.el.classList.remove('minimized');
    if (!reduceMotion() && rec.el.animate && !rec.maximized) {
      rec.el.animate([{ transform: toDock(rec.el, rec.app.id, 0.9, 0.1) }, { transform: 'none' }], { duration: 560, easing: SPRING });
      rec.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
    }
    syncFullscreenBody();
    focus(id);
  }

  function setMaximized(id, on) {
    const rec = windows.get(id);
    if (!rec) return;
    rec.maximized = !!on;
    rec.el.classList.toggle('maximized', rec.maximized); if (rec.maximized) rec.fsHint?.();
    syncFullscreenBody();
    focus(id, { skipHistory: true });
    rec.el.querySelectorAll('iframe').forEach(f => {
      try { f.contentWindow?.postMessage({ type: 'halcyon:fullscreen-change', fullscreen: rec.maximized }, '*'); } catch { }
    });
  }

  function toggleMaximize(id) {
    const rec = windows.get(id);
    if (!rec) return;
    setMaximized(id, !rec.maximized);
  }

  function close(id) {
    const rec = windows.get(id);
    if (!rec) return;
    if (rec.cleanup) { try { rec.cleanup(); } catch { } }
    windows.delete(id);
    if (reduceMotion() || rec.minimized) rec.el.remove();
    else {
      rec.el.classList.add('closing');
      rec.el.style.pointerEvents = 'none';
      setTimeout(() => rec.el.remove(), 200);
    }
    syncFullscreenBody();
    if (activeId === id) { activeId = null; focusNextVisible(); }
    else syncTopbar();
  }

  // move focus through the open windows, most recently used first
  function cycle(dir = 1) {
    const vis = Array.from(windows.values()).filter(w => !w.minimized).sort((a, b) => (+b.el.style.zIndex || 0) - (+a.el.style.zIndex || 0));
    if (vis.length < 2) { if (vis[0]) focus(vis[0].id); return vis[0] || null; }
    const next = dir > 0 ? vis[vis.length - 1] : vis[1];
    focus(next.id);
    return next;
  }

  function closeByApp(appId) {
    const ids = [];
    windows.forEach(w => { if (w.app.id === appId) ids.push(w.id); });
    ids.forEach(close);
  }

  function minimizeAll() {
    windows.forEach(w => {
      clearTimeout(w._minTimer);
      w.minimized = true;
      w.el.classList.add('minimized');
      w.el.classList.remove('focused');
      w.el.setAttribute('aria-hidden', 'true');
      w._minTimer = setTimeout(() => { if (w.minimized) w.el.classList.add('min-hidden'); }, 170);
    });
    activeId = null;
    syncFullscreenBody();
    syncTopbar();
  }

  function closeAll() { Array.from(windows.keys()).forEach(close); }

  function tileWindows() {
    windows.forEach(w => { w.preSnap = null; });
    const layer = document.getElementById('window-layer');
    if (!layer) return;
    const vis = Array.from(windows.values()).filter(w => !w.minimized);
    if (!vis.length) return;
    const cols = vis.length === 1 ? 1 : vis.length <= 4 ? 2 : 3;
    const rows = Math.ceil(vis.length / cols);
    const pad = 12;
    const cellW = Math.floor((layer.clientWidth - pad * (cols + 1)) / cols);
    const cellH = Math.floor((layer.clientHeight - 76 - pad * (rows + 1)) / rows);

    vis.forEach((rec, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      rec.maximized = false; rec.snapped = null;
      rec.el.classList.remove('maximized');
      rec.el.style.left = (pad + c * (cellW + pad)) + 'px';
      rec.el.style.top = (pad + r * (cellH + pad)) + 'px';
      rec.el.style.width = Math.max(360, cellW) + 'px';
      rec.el.style.height = Math.max(260, cellH) + 'px';
    });
    syncFullscreenBody();
  }

  function cascadeWindows() {
    const vis = Array.from(windows.values()).filter(w => !w.minimized);
    vis.forEach((rec, i) => {
      rec.maximized = false; rec.snapped = null;
      rec.el.classList.remove('maximized');
      rec.el.style.left = (36 + i * 28) + 'px';
      rec.el.style.top = (28 + i * 28) + 'px';
      focus(rec.id, { skipHistory: true });
    });
    syncFullscreenBody();
  }

  function isAppRunning(appId) {
    for (const w of windows.values()) if (w.app.id === appId) return true;
    return false;
  }

  function isAppFocused(appId) {
    const cur = getActive();
    return !!(cur && cur.app.id === appId);
  }

  window.addEventListener('resize', () => {
    const layer = document.getElementById('window-layer');
    if (!layer) return;
    windows.forEach(rec => {
      rec.el.classList.toggle('wm-phone', isPhone());
      if (rec.maximized || rec.minimized) return;
      if (rec.snapped) { applyRect(rec, snapRect(rec.snapped), false); return; }
      const p = clampPos(rec.el.offsetLeft, rec.el.offsetTop, rec.el.offsetWidth);
      rec.el.style.left = p.l + 'px';
      rec.el.style.top = p.t + 'px';
    });
  });

  return {
    registerApp, unregisterApp, getApps, getApp, getWindows, getActive,
    open, focus, minimize, restore, setMaximized, toggleMaximize, close,
    closeByApp, minimizeAll, closeAll, tileWindows, cascadeWindows,
    cycle, goBack, isAppRunning, isAppFocused, syncTopbar, snapTo, centerWindow
  };
})();

