
(() => {
  'use strict';

  const DEFAULT_DOCK = ['chat', 'terminal', 'files', 'wavecode', 'browser', 'games', 'music', 'stage', 'ich', 'exe', '|', 'notes', 'settings'];
  // the saved order (drag dock icons to rearrange them); apps added in later versions are appended
  function dockOrder() {
    const st = window.WavedState.get();
    const hidden = new Set(st.dockHidden || []);
    const base = DEFAULT_DOCK.filter(x => !hidden.has(x));
    (st.dockExtra || []).forEach(x => { if (!base.includes(x) && window.WavedWM.getApp(x)) base.splice(base.indexOf('|'), 0, x); });
    const saved = st.dockOrder;
    if (!Array.isArray(saved) || !saved.length) return base;
    const known = new Set(base);
    const out = saved.filter(x => known.has(x));
    base.forEach(x => { if (x !== '|' && !out.includes(x)) out.splice(Math.max(0, out.indexOf('|')), 0, x); });
    if (!out.includes('|')) out.push('|');
    return out;
  }
  let isLocked = true;

  function formatTimeParts(date, use24) {
    let h = date.getHours();
    const m = String(date.getMinutes()).padStart(2, '0');
    let suffix = '';
    if (!use24) {
      suffix = h >= 12 ? ' PM' : ' AM';
      h = h % 12 || 12;
    }
    const hh = String(h).padStart(2, '0');
    return {
      ascii: `${hh}:${m}`,
      topbar: `${hh}:${m}${suffix}`,
      dateLong: date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }),
      dateShort: date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
    };
  }

  // Modern clock: tall numbers; a digit that changes slides in
  let battPct = null;
  window.WavedState.on('battery:update', b => { battPct = b; });
  const weekOf = d => { const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = x.getUTCDay() || 7; x.setUTCDate(x.getUTCDate() + 4 - day); return Math.ceil(((x - Date.UTC(x.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7); };
  const escH = s => String(s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  function renderModern(prefix, now, use24) {
    const timeEl = document.getElementById(prefix + '-nc-time');
    if (!timeEl) return;
    let h = now.getHours();
    const ampm = h >= 12 ? 'PM' : 'AM';
    if (!use24) h = h % 12 || 12;
    const str = (use24 ? String(h).padStart(2, '0') : String(h)) + ':' + String(now.getMinutes()).padStart(2, '0');
    const prev = timeEl.dataset.v || '';
    if (prev !== str) {
      const same = prev.length === str.length;
      timeEl.innerHTML = str.split('').map((ch, i) => ch === ':'
        ? '<span class="nc-colon" aria-hidden="true"><i></i><i></i></span>'
        : `<span class="nc-d${same && prev[i] !== ch ? ' nc-in' : ''}">${ch}</span>`).join('');
      timeEl.dataset.v = str;
      timeEl.setAttribute('aria-label', str + (use24 ? '' : ' ' + ampm));
    }
    const dateEl = document.getElementById(prefix + '-nc-date');
    if (dateEl) dateEl.textContent = now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    const infoEl = document.getElementById(prefix + '-nc-info');
    if (infoEl) {
      const parts = [];
      if (!use24) parts.push(`<b>${ampm}</b>`);
      parts.push(escH(now.toLocaleDateString(undefined, { weekday: 'long' })));
      parts.push('Week ' + weekOf(now));
      if (battPct) parts.push(`${battPct.pct}%${battPct.charging ? ' ⚡' : ''}`);
      const html = parts.join('<i class="nc-dot"></i>');
      if (infoEl.dataset.v !== html) { infoEl.innerHTML = html; infoEl.dataset.v = html; }
    }
  }

  function updateClocks() {
    const st = window.WavedState.get();
    const now = new Date();
    const t = formatTimeParts(now, st.clock24h);
    const modern = st.clockStyle !== 'ascii';
    document.documentElement.dataset.clock = modern ? 'modern' : 'ascii';
    document.documentElement.dataset.clockFace = st.clockStyle || 'modern';
    document.documentElement.dataset.clockColor = st.clockColor || 'auto';
    if (modern) { renderModern('desktop', now, st.clock24h); renderModern('lock', now, st.clock24h); }
    const asciiArt = modern ? '' : window.WavedASCII.renderClock(t.ascii, st.clockFont);

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('lock-ascii-clock', asciiArt);
    setTxt('lock-date-line', t.dateLong);
    setTxt('lock-mini-date', `${t.dateShort}  ${t.topbar}`);
    setTxt('desktop-ascii-clock', asciiArt);
    setTxt('desktop-date-str', t.dateLong);
    setTxt('tb-clock-text', `${t.dateShort}  ${t.topbar}`);
  }

  function initBattery() {
    const pctEl = document.getElementById('tb-batt-pct');
    const icoEl = document.getElementById('tb-batt-ico');
    const lockBatt = document.getElementById('lock-batt-text');
    const I = window.WavedIcons;

    const renderBatt = (pct, charging) => {
      const rounded = Math.round(pct);
      const label = `${rounded}%`;
      if (pctEl) pctEl.textContent = label;
      if (icoEl) icoEl.innerHTML = I.batterySvg(rounded, charging);
      if (lockBatt) lockBatt.textContent = charging ? `${label} ⚡` : label;
      window.WavedState.emit('battery:update', { pct: rounded, charging });
    };

    // no battery API (Firefox, Safari) or no battery: show nothing rather than a made-up 100%
    const tbBatt = document.getElementById('tb-battery');
    if (tbBatt) tbBatt.hidden = true;
    if (typeof navigator.getBattery === 'function') {
      navigator.getBattery().then(batt => {
        const sync = () => {
          if (batt.level === 1 && batt.charging && batt.chargingTime === 0 && batt.dischargingTime === Infinity) { if (tbBatt) tbBatt.hidden = true; if (lockBatt) lockBatt.textContent = ''; window.WavedState.emit('battery:update', null); return; }
          if (tbBatt) tbBatt.hidden = false;
          renderBatt(batt.level * 100, batt.charging);
        };
        sync();
        batt.addEventListener('levelchange', sync);
        batt.addEventListener('chargingchange', sync);
      }).catch(() => { });
    }
  }

  function mountStaticIcons() {
    const I = window.WavedIcons;
    const set = (id, name) => { const el = document.getElementById(id); if (el) el.innerHTML = I.ui(name); };
    set('lock-wifi-ico', 'wifi');
    set('lock-user-ico', 'user');
    set('lock-arrow-ico', 'arrowRight');
    set('lock-wp-ico', 'image');
    set('tb-back-ico', 'back');
    set('tb-search-ico', 'search');
    set('tb-wifi-ico', 'wifi');
    set('tb-batt-ico', 'battery');
    set('tb-user-ico', 'user');
    set('spot-search-ico', 'search');
    const ibIco = document.getElementById('tb-ib-ico');
    if (ibIco) ibIco.innerHTML = I.app('stage');
  }

  function unlockGuest() {
    if (!isLocked) return;
    if (window.HalcyonGate?.needed()) return window.HalcyonGate.ask();   // hasn't seen the agreement yet

    const autoCloak = window.WavedState.get('autoCloakMode') || 'off';
    if ((autoCloak === 'blank' || autoCloak === 'blob') && !window.WavedState.isAlreadyCloaked() && location.hash !== '#cloaked') {
      const launched = autoCloak === 'blob' ? window.WavedState.openInBlob() : window.WavedState.openInAboutBlank();
      if (launched) return;
    }
    isLocked = false;
    window.HalcyonMotion?.unlock();
    document.getElementById('lock-screen')?.classList.add('unlocked');
    const shell = document.getElementById('desktop-shell');
    shell?.classList.remove('locked');
    shell?.setAttribute('aria-hidden', 'false');
    document.getElementById('desktop')?.focus();
  }

  function lockScreen() {
    closeAllMenus();
    closeSpotlight();
    window.HalcyonShell?.closeAll?.();
    isLocked = true;
    document.getElementById('lock-screen')?.classList.remove('unlocked');
    const shell = document.getElementById('desktop-shell');
    shell?.classList.add('locked');
    shell?.setAttribute('aria-hidden', 'true');
  }

  function buildDock() {
    const dock = document.getElementById('dock');
    if (!dock) return;
    dock.innerHTML = '';

    const launch = document.createElement('button');
    launch.type = 'button';
    launch.className = 'dock-item dock-launch';
    launch.setAttribute('aria-label', 'All apps');
    launch.innerHTML = `<span class="dock-tooltip">All apps</span>${window.WavedIcons.app('launcher')}`;
    launch.addEventListener('click', e => { e.stopPropagation(); window.HalcyonShell?.toggleLauncher(); });
    dock.appendChild(launch);

    const appendAppBtn = (app, customIconHtml = '') => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dock-item' + (app.isWebApp ? ' dock-webapp' : '');
      btn.dataset.appId = app.id;
      btn.setAttribute('aria-label', app.name);
      btn.innerHTML = `<span class="dock-tooltip">${escH(app.name)}</span>${customIconHtml || window.WavedIcons.app(app.id)}<span class="dock-dot"></span>`;
      btn.addEventListener('click', () => {
        const running = window.WavedWM.getWindows().filter(w => w.app.id === app.id);
        if (running.length && !app.multiInstance) {
          const w = running[0];
          if (w.minimized) window.WavedWM.restore(w.id);
          else if (window.WavedWM.getActive()?.id === w.id) window.WavedWM.minimize(w.id);
          else window.WavedWM.focus(w.id);
        } else {
          window.WavedWM.open(app.id);
        }
      });
      // right-click is handled by Halcyon's own context menu (js/32-ui.js)
      dock.appendChild(btn);
    };

    dockOrder().forEach(entry => {
      if (entry === '|') {
        const sep = document.createElement('div');
        sep.className = 'dock-sep';
        dock.appendChild(sep);
        return;
      }
      const app = window.WavedWM.getApp(entry);
      if (app) appendAppBtn(app);
    });

    const pinnedWebApps = (window.WavedWebApps?.getApps?.() || []).filter(a => a.pinned !== false);
    const sepWa = document.createElement('div');
    sepWa.className = 'dock-sep';
    dock.appendChild(sepWa);

    pinnedWebApps.forEach(wa => {
      const app = window.WavedWM.getApp(wa.id);
      if (app) appendAppBtn(app, window.WavedWebApps.renderAppIconHtml(wa));
    });

    // anything open that isn't pinned still needs a place in the dock, or a minimized window could never be reached again
    const shown = new Set([...dock.querySelectorAll('[data-app-id]')].map(b => b.dataset.appId));
    tempKey = '';
    [...new Set(window.WavedWM.getWindows().map(w => w.app.id))].forEach(id => {
      if (shown.has(id) || id === 'webapps') return;
      const app = window.WavedWM.getApp(id);
      if (app) { appendAppBtn(app, app.isWebApp ? window.WavedWebApps.renderAppIconHtml(app.webAppMeta) : ''); tempKey += id + ' '; }
    });

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'dock-item dock-add-webapp';
    addBtn.dataset.appId = 'webapps';
    addBtn.setAttribute('aria-label', 'Pin Web App');
    addBtn.innerHTML = `<span class="dock-tooltip">Pin Web App</span>${window.WavedIcons.ui('plus')}<span class="dock-dot"></span>`;
    addBtn.addEventListener('click', () => window.WavedWM.open('webapps'));
    dock.appendChild(addBtn);

    syncDock();
  }

  let tempKey = '';
  function syncDock() {
    const pinned = new Set([...dockOrder(), ...(window.WavedWebApps?.getApps?.() || []).filter(a => a.pinned !== false).map(a => a.id), 'webapps']);
    const want = [...new Set(window.WavedWM.getWindows().map(w => w.app.id))].filter(id => !pinned.has(id) && window.WavedWM.getApp(id)).map(id => id + ' ').join('');
    if (want !== tempKey) { buildDock(); return; }
    document.querySelectorAll('#dock .dock-item').forEach(btn => {
      const id = btn.dataset.appId;
      btn.classList.toggle('running', window.WavedWM.isAppRunning(id));
      btn.classList.toggle('active', window.WavedWM.isAppFocused(id));
    });
  }

  function closeAllMenus() {
    document.querySelectorAll('.tb-dropdown').forEach(el => { el.hidden = true; });
    document.querySelectorAll('[aria-expanded="true"]').forEach(el => el.setAttribute('aria-expanded', 'false'));
    const ctx = document.getElementById('context-menu');
    if (ctx) ctx.hidden = true;
    window.WavedControlCenter?.close?.();
    window.HalcyonShell?.closePopovers?.();
  }

  function runAction(action) {
    closeAllMenus();
    const cur = window.WavedWM.getActive();
    switch (action) {
      case 'open-settings':
      case 'open-settings-theme': window.WavedWM.open('settings', { tab: 'theme' }); break;
      case 'open-settings-proxy': window.WavedWM.open('settings', { tab: 'proxy' }); break;
      case 'cycle-wallpaper': window.WavedState.cycleWallpaper(); break;
      case 'cycle-clock-font': window.WavedState.cycleClockFont(); updateClocks(); break;
      case 'toggle-clock':
        window.WavedState.set({ showDesktopClock: !window.WavedState.get('showDesktopClock') });
        break;
      case 'pick-wallpaper': window.HalcyonVideo?.openPicker(); break;
      case 'about': window.WavedWM.open('settings', { tab: 'about' }); break;
      case 'launcher': window.HalcyonShell?.toggleLauncher(true); break;
      case 'shortcuts': window.WavedWM.open('settings', { tab: 'keys' }); break;
      case 'open-settings-desktop': window.WavedWM.open('settings', { tab: 'desktop' }); break;
      case 'app-hide': if (cur) window.WavedWM.getWindows().filter(w => w.app.id === cur.app.id).forEach(w => window.WavedWM.minimize(w.id)); break;
      case 'hide-others': if (cur) window.WavedWM.getWindows().filter(w => w.app.id !== cur.app.id).forEach(w => window.WavedWM.minimize(w.id)); break;
      case 'app-quit': if (cur) window.WavedWM.closeByApp(cur.app.id); break;
      case 'new-window': window.WavedWM.open(cur ? cur.app.id : 'files'); break;
      case 'snap-left': if (cur) window.WavedWM.snapTo(cur.id, 'left'); break;
      case 'snap-right': if (cur) window.WavedWM.snapTo(cur.id, 'right'); break;
      case 'win-center': if (cur) window.WavedWM.centerWindow(cur.id); break;
      case 'overview': window.HalcyonShell?.toggleOverview(true); break;
      case 'tile-windows': window.WavedWM.tileWindows(); break;
      case 'cascade-windows': window.WavedWM.cascadeWindows(); break;
      case 'minimize-all': window.WavedWM.minimizeAll(); break;
      case 'close-all': window.WavedWM.closeAll(); break;
      case 'win-minimize': if (cur) window.WavedWM.minimize(cur.id); break;
      case 'win-maximize': if (cur) window.WavedWM.toggleMaximize(cur.id); break;
      case 'win-close': if (cur) window.WavedWM.close(cur.id); break;
      case 'lock': lockScreen(); break;
    }
  }

  let spotIdx = 0;
  let spotItems = [];

  function openSpotlight() {
    if (isLocked) return;
    closeAllMenus();
    const bd = document.getElementById('spotlight-backdrop');
    const inp = document.getElementById('spotlight-input');
    if (!bd || !inp) return;
    bd.hidden = false;
    inp.value = '';
    spotIdx = 0;
    renderSpotlight('');
    setTimeout(() => inp.focus(), 20);
  }

  function closeSpotlight() {
    const bd = document.getElementById('spotlight-backdrop');
    if (bd) bd.hidden = true;
  }

  function buildPaletteItems() {
    const items = [];

    window.WavedWM.getApps().forEach(a => {
      items.push({
        group: a.isWebApp ? 'Web Apps' : 'System Apps',
        icon: a.isWebApp && window.WavedWebApps
          ? window.WavedWebApps.renderAppIconHtml(a.webAppMeta)
          : (a.id === 'webapps' ? window.WavedIcons.app('webapps') : window.WavedIcons.app(a.id)),
        title: a.name,
        appId: a.isWebApp ? '' : a.id,
        keys: `app ${a.isWebApp ? 'webapp ' + (a.webAppMeta?.url || '') : 'system'} ${a.id} ${a.name}`.toLowerCase(),
        run: () => window.WavedWM.open(a.id)
      });
    });

    items.push(
      { group: 'Actions', icon: window.WavedIcons.ui('sliders'), title: 'Theme, Clock & Background', keys: 'theme glass clock 4max background wallpaper', run: () => window.WavedWM.open('settings', { tab: 'theme' }) },
      { group: 'Actions', icon: window.WavedIcons.app('stage'), title: 'Stage: Lights, Lyrics & Desktop Player', keys: 'stage edge light aura lyrics covers background', run: () => window.WavedWM.open('stage') },
      { group: 'Actions', icon: window.WavedIcons.ui('bolt'), title: 'Show or Hide the Desktop Player', keys: 'stage toggle music player desktop', run: () => { const c = window.HalcyonStage.getConfig(); window.HalcyonStage.setConfig({ player: !c.player }); window.WavedState.toast(c.player ? 'Desktop player hidden' : 'Desktop player shown'); } },
      { group: 'Actions', icon: window.WavedIcons.ui('globe'), title: 'Proxy & Wisp Settings', keys: 'proxy wisp server adblock ua', run: () => window.WavedWM.open('settings', { tab: 'proxy' }) },
      { group: 'Actions', icon: window.WavedIcons.ui('eyeOff'), title: 'Tab Cloaking & Panic Key', keys: 'cloak blank panic hide', run: () => window.WavedWM.open('settings', { tab: 'cloaking' }) },
      { group: 'Actions', icon: window.WavedIcons.ui('lock'), title: 'Lock Screen', keys: 'lock guest', run: () => lockScreen() }
    );
    window.WavedState.WALLPAPERS.forEach(w => {
      items.push({
        group: 'Backgrounds',
        icon: window.WavedIcons.ui('image'),
        title: w.name,
        keys: `background wallpaper ${w.id} ${w.name}`.toLowerCase(),
        run: () => { window.WavedState.set({ wallpaper: w.id }); window.WavedState.toast(w.name); }
      });
    });
    return items;
  }

  function renderSpotlight(query) {
    const resEl = document.getElementById('spotlight-results');
    if (!resEl) return;
    const q = query.trim().toLowerCase();
    spotItems = window.HalcyonShell?.searchItems ? window.HalcyonShell.searchItems(query, buildPaletteItems()) : buildPaletteItems().filter(it => !q || it.title.toLowerCase().includes(q) || it.keys.includes(q));
    spotIdx = Math.max(0, Math.min(spotIdx, Math.max(0, spotItems.length - 1)));
    resEl.innerHTML = '';

    if (!spotItems.length) {
      resEl.innerHTML = `<div class="dim" style="padding:12px 10px;font-size:12px;">No matches</div>`;
      return;
    }

    let lastGroup = '';
    spotItems.forEach((it, i) => {
      if (it.group !== lastGroup) {
        lastGroup = it.group;
        const lbl = document.createElement('div');
        lbl.className = 'spot-section-lbl';
        lbl.textContent = it.group;
        resEl.appendChild(lbl);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'spot-item' + (i === spotIdx ? ' selected' : '');
      btn.innerHTML = `<span class="spot-left"><span class="spot-app-ico"${it.appId ? ` data-app-id="${escH(it.appId)}"` : ''}>${it.icon}</span><span class="spot-t">${escH(it.title)}</span></span>${it.sub ? `<span class="spot-sub">${escH(it.sub)}</span>` : ''}`;
      btn.addEventListener('pointermove', () => { if (spotIdx === i) return; spotIdx = i; resEl.querySelectorAll('.spot-item').forEach((b, j) => b.classList.toggle('selected', j === i)); });
      btn.addEventListener('click', () => { closeSpotlight(); it.run(); });
      resEl.appendChild(btn);
    });
    resEl.querySelector('.spot-item.selected')?.scrollIntoView({ block: 'nearest' });
  }

  function init() {
    mountStaticIcons();
    window.WavedState.applyVisuals();
    window.WavedWebApps?.init?.();
    buildDock();
    updateClocks();
    initBattery();
    window.WavedControlCenter?.init?.();
    setInterval(updateClocks, 1000);

    document.getElementById('btn-unlock-guest')?.addEventListener('click', unlockGuest);
    document.getElementById('btn-unlock-avatar')?.addEventListener('click', unlockGuest);
    document.getElementById('lock-cycle-wp')?.addEventListener('click', () => window.WavedState.cycleWallpaper());

    const toggleDrop = (btn, panel) => {
      const willOpen = panel.hidden;
      closeAllMenus();
      if (!willOpen) return;
      const cur = window.WavedWM.getActive();
      panel.querySelectorAll('[data-action]').forEach(b => { if (/^(app-|hide-others|win-|snap-|new-window)/.test(b.dataset.action)) b.disabled = !cur || (b.dataset.action === 'new-window' && !cur.app.multiInstance); if (b.dataset.action === 'app-hide') b.firstElementChild.textContent = 'Hide ' + (cur?.app.name || ''); if (b.dataset.action === 'app-quit') b.firstElementChild.textContent = 'Quit ' + (cur?.app.name || ''); });
      panel.hidden = false; btn.setAttribute('aria-expanded', 'true');
    };

    const wosBtn = document.getElementById('btn-wos-menu');
    const wosPanel = document.getElementById('wos-menu-dropdown');
    wosBtn?.addEventListener('click', e => { e.stopPropagation(); toggleDrop(wosBtn, wosPanel); });

    document.querySelectorAll('.tb-menu-trigger').forEach(btn => {
      const panel = document.querySelector(`[data-menu-panel="${btn.dataset.menu}"]`);
      if (!panel) return;
      btn.addEventListener('click', e => { e.stopPropagation(); toggleDrop(btn, panel); });
      // with one menu open, moving along the bar opens the others
      btn.addEventListener('pointerenter', () => { if (panel.hidden && document.querySelector('[data-menu-panel]:not([hidden])')) toggleDrop(btn, panel); });
      const step = d => { const all = [...document.querySelectorAll('.tb-menu-trigger')], n = all[(all.indexOf(btn) + d + all.length) % all.length]; n.click(); n.focus(); };
      btn.parentElement.addEventListener('keydown', e => {
        const rows = [...panel.querySelectorAll('button:not(:disabled)')], i = rows.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); if (panel.hidden) toggleDrop(btn, panel); rows[(i + 1) % rows.length]?.focus(); }
        else if (e.key === 'ArrowUp' && !panel.hidden) { e.preventDefault(); rows[(i - 1 + rows.length) % rows.length]?.focus(); }
        else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !panel.hidden) { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
        else if (e.key === 'Escape' && !panel.hidden) { e.stopPropagation(); closeAllMenus(); btn.focus(); }
      });
    });

    document.getElementById('btn-app-back')?.addEventListener('click', () => window.WavedWM.goBack());

    const toggle24 = () => {
      window.WavedState.set({ clock24h: !window.WavedState.get('clock24h') });
      updateClocks();
    };
    document.getElementById('tb-clock-btn')?.addEventListener('click', e => { e.stopPropagation(); const was = window.HalcyonShell?.calendarOpen; closeAllMenus(); if (!was) window.HalcyonShell?.toggleCalendar(); });
    document.getElementById('desktop-ascii-clock')?.addEventListener('click', toggle24);
    document.getElementById('desktop-nc-time')?.addEventListener('click', toggle24);
    document.getElementById('tb-music-pill')?.addEventListener('click', () => {
      if (window.HalcyonStage) {
        const c = window.HalcyonStage.getConfig();
        window.HalcyonStage.setConfig({ player: !c.player });
      } else {
        window.WavedWM.open('music');
      }
    });
    const syncIbBtn = () => {
      const btn = document.getElementById('btn-stage-quick');
      if (btn && window.HalcyonStage) btn.classList.toggle('active', !!window.HalcyonStage.getConfig().player);
    };
    document.getElementById('btn-stage-quick')?.addEventListener('click', () => {
      if (!window.HalcyonStage) return window.WavedWM.open('stage');
      const c = window.HalcyonStage.getConfig();
      window.HalcyonStage.setConfig({ player: !c.player });
      syncIbBtn();
    });
    window.WavedState.on('stage:change', syncIbBtn);
    syncIbBtn();
    document.getElementById('btn-spotlight')?.addEventListener('click', openSpotlight);

    document.addEventListener('click', e => {
      const openBtn = e.target.closest('[data-open]');
      if (openBtn) { closeAllMenus(); window.WavedWM.open(openBtn.dataset.open); return; }
      const actBtn = e.target.closest('[data-action]');
      if (actBtn) { runAction(actBtn.dataset.action); return; }
      if (!e.target.closest('.menu-wrap') && !e.target.closest('#context-menu')) closeAllMenus();
    });

    const desk = document.getElementById('desktop');
    const ctx = document.getElementById('context-menu');
    desk?.addEventListener('contextmenu', e => {
      if (e.target.closest('.wos-window, .desk-widget, #stage')) return;
      e.preventDefault();
      closeAllMenus();
      if (!ctx) return;
      ctx.hidden = false;
      ctx.style.left = Math.max(8, Math.min(window.innerWidth - ctx.offsetWidth - 10, e.clientX)) + 'px';
      ctx.style.top = Math.max(46, Math.min(window.innerHeight - ctx.offsetHeight - 10, e.clientY)) + 'px';
    });

    const spotBd = document.getElementById('spotlight-backdrop');
    const spotIn = document.getElementById('spotlight-input');
    spotBd?.addEventListener('click', e => { if (e.target === spotBd) closeSpotlight(); });
    spotIn?.addEventListener('input', () => { spotIdx = 0; renderSpotlight(spotIn.value); });
    spotIn?.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeSpotlight(); return; }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        spotIdx = (spotIdx + 1) % Math.max(1, spotItems.length);
        renderSpotlight(spotIn.value);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        spotIdx = (spotIdx - 1 + Math.max(1, spotItems.length)) % Math.max(1, spotItems.length);
        renderSpotlight(spotIn.value);
      } else if (e.key === 'Enter' && spotItems[spotIdx]) {
        e.preventDefault();
        const item = spotItems[spotIdx];
        closeSpotlight();
        item.run();
      }
    });

    window.addEventListener('keydown', e => {

      const pk = window.WavedState.get('panicKey');
      if (pk && e.key === pk && !e.target.closest?.('input,textarea,[contenteditable]')) {
        const redir = window.WavedState.get('panicRedirect') || 'https://www.google.com';
        location.replace(/^https?:\/\//i.test(redir) ? redir : 'https://' + redir);
        return;
      }

      if (isLocked) {
        if (window.HalcyonGate?.open) return;
        if (e.target.closest('input,textarea,button,form')) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); unlockGuest(); }
        return;
      }
      if (window.HalcyonShell?.onKey?.(e)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const bd = document.getElementById('spotlight-backdrop');
        if (bd && !bd.hidden) closeSpotlight();
        else openSpotlight();
      } else if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        window.WavedWM.open('settings');
      } else if (e.ctrlKey && e.key.toLowerCase() === 'l' && !e.target.closest('input,textarea')) {
        e.preventDefault();
        lockScreen();
      } else if (e.key === 'Escape') {
        closeAllMenus();
        closeSpotlight();
      }
    });

    window.WavedState.on('wm:change', syncDock);
    window.WavedState.on('dock:refresh', buildDock);
    window.WavedState.on('webapps:change', buildDock);
    window.WavedState.on('change', updateClocks);
    window.WavedState.on('os:lock', lockScreen);

    if (window.__HALCYON_SKIP_LOCK || window.WavedState.isAlreadyCloaked() || location.hash === '#cloaked') {
      unlockGuest();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

