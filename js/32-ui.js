// Halcyon UI layer: custom dialogs, right-click menus, dropdowns, tooltips, dock rearranging and small desktop effects.
// Everything here runs in Halcyon's own page (apps inside iframes keep their own behaviour).
(() => {
  'use strict';

  const I = () => window.WavedIcons;
  const ic = name => { try { return I()?.ui?.(name) || ''; } catch { return ''; } };
  const appIc = id => { try { return I()?.app?.(id) || ''; } catch { return ''; } };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const reduce = () => document.documentElement.dataset.anim === 'off' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const MOD = isMac ? '⌘' : 'Ctrl+';

  /* ============================== Dialogs ============================== */
  let dialogOpen = 0;
  function dialog({ title = '', message = '', input = false, value = '', placeholder = '', multiline = false, mono = false, selectStem = false,
    okText = 'OK', cancelText = 'Cancel', danger = false, noCancel = false } = {}) {
    return new Promise(resolve => {
      const prevFocus = document.activeElement;
      const bd = document.createElement('div');
      bd.className = 'ws-dlg-backdrop';
      bd.innerHTML = `
        <div class="ws-dlg" role="dialog" aria-modal="true" aria-label="${esc(title || 'Halcyon')}">
          ${title ? `<div class="ws-dlg-title">${esc(title)}</div>` : ''}
          ${message ? `<div class="ws-dlg-msg">${esc(message)}</div>` : ''}
          ${input ? (multiline
            ? `<textarea class="ws-dlg-in${mono ? ' mono' : ''}" rows="5" spellcheck="false" placeholder="${esc(placeholder)}"></textarea>`
            : `<input class="ws-dlg-in${mono ? ' mono' : ''}" type="text" spellcheck="false" autocomplete="off" placeholder="${esc(placeholder)}" />`) : ''}
          <div class="ws-dlg-btns">
            ${noCancel ? '' : `<button type="button" class="ws-dlg-btn ws-dlg-cancel">${esc(cancelText)}</button>`}
            <button type="button" class="ws-dlg-btn ws-dlg-ok${danger ? ' danger' : ''}">${esc(okText)}</button>
          </div>
        </div>`;
      document.body.appendChild(bd);
      dialogOpen++;
      const box = bd.querySelector('.ws-dlg');
      const inp = bd.querySelector('.ws-dlg-in');
      if (inp) inp.value = value || '';
      requestAnimationFrame(() => bd.classList.add('on'));
      const finish = val => {
        if (bd._done) return;
        bd._done = true;
        dialogOpen--;
        bd.classList.remove('on');
        bd.classList.add('off');
        setTimeout(() => bd.remove(), reduce() ? 0 : 160);
        try { prevFocus?.focus?.({ preventScroll: true }); } catch { }
        resolve(val);
      };
      const ok = () => finish(input ? inp.value : true);
      const cancel = () => finish(input ? null : false);
      bd.querySelector('.ws-dlg-ok').addEventListener('click', ok);
      bd.querySelector('.ws-dlg-cancel')?.addEventListener('click', cancel);
      bd.addEventListener('pointerdown', e => { if (e.target === bd) { box.classList.remove('ws-nudge'); void box.offsetWidth; box.classList.add('ws-nudge'); } });
      bd.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); noCancel ? ok() : cancel(); }
        else if (e.key === 'Enter' && !(multiline && !e.ctrlKey && !e.metaKey)) { e.preventDefault(); e.stopPropagation(); ok(); }
        else if (e.key === 'Tab') {
          const f = [...box.querySelectorAll('input,textarea,button')];
          const i = f.indexOf(document.activeElement);
          e.preventDefault();
          f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
        }
      });
      setTimeout(() => {
        if (inp) {
          inp.focus();
          const dot = selectStem ? inp.value.lastIndexOf('.') : -1;
          if (dot > 0) inp.setSelectionRange(0, dot); else inp.select();
        } else bd.querySelector(danger ? '.ws-dlg-cancel' : '.ws-dlg-ok')?.focus() || bd.querySelector('.ws-dlg-ok').focus();
      }, 30);
    });
  }
  const norm = (a, b) => typeof a === 'string' ? { message: a, ...(typeof b === 'string' ? { value: b } : b || {}) } : (a || {});
  window.WavedDialog = {
    confirm: (a, b) => dialog({ okText: 'OK', ...norm(a, b) }),
    prompt: (a, b) => dialog({ input: true, okText: 'OK', ...norm(a, b) }),
    alert: (a, b) => dialog({ noCancel: true, okText: 'OK', ...norm(a, b) }).then(() => undefined),
    get open() { return dialogOpen > 0; }
  };

  /* ============================== Menus (right-click + dropdowns) ============================== */
  // also: { row: [items] } = a line of big icon buttons, { grid: [{ label, thumb (css background), checked, action }] } = pictures
  // item: { label, icon (svg html), hint, action(), danger, disabled, checked, submenu: [items] } | 'sep' | { header }
  let menuStack = [];
  function closeMenus(fromLevel = 0) {
    while (menuStack.length > fromLevel) {
      const m = menuStack.pop();
      m.el.classList.add('off');
      const el = m.el;
      setTimeout(() => el.remove(), reduce() ? 0 : 120);
      m.onClose?.();
    }
  }
  function placeMenu(el, x, y, opts = {}) {
    const r = { width: el.offsetWidth, height: el.offsetHeight };   // its real size: it's still small from the opening animation
    const vw = window.innerWidth, vh = window.innerHeight, pad = 6;
    let left = x, top = y;
    if (opts.anchor) {
      const a = opts.anchor;
      left = opts.sub ? a.right - 4 : a.left;
      top = opts.sub ? a.top - 6 : a.bottom + 4;
      if (left + r.width > vw - pad) left = opts.sub ? a.left - r.width + 4 : vw - r.width - pad;
      if (top + r.height > vh - pad) top = opts.sub ? vh - r.height - pad : Math.max(pad, a.top - r.height - 4);
    } else {
      if (left + r.width > vw - pad) left = Math.max(pad, x - r.width);
      if (top + r.height > vh - pad) top = Math.max(pad, y - r.height);
    }
    left = Math.max(pad, Math.min(vw - r.width - pad, left));
    top = Math.max(pad, Math.min(vh - r.height - pad, top));
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(top) + 'px';
    el.style.transformOrigin = `${x <= left + 2 ? 'left' : 'right'} ${y <= top + 2 ? 'top' : 'bottom'}`;
  }
  function openMenu(items, x, y, opts = {}) {
    const level = opts.level || 0;
    closeMenus(level);
    const el = document.createElement('div');
    el.className = 'ws-menu' + (opts.cls ? ' ' + opts.cls : '');
    el.setAttribute('role', 'menu');
    if (opts.minWidth) el.style.minWidth = opts.minWidth + 'px';
    const list = items.filter(Boolean);
    el.innerHTML = list.map((it, i) => {
      if (it === 'sep') return '<div class="ws-menu-sep" role="separator"></div>';
      if (it.row) return `<div class="ws-row">${it.row.map((q, j) => `<button type="button" class="ws-mi ws-q" role="menuitem" data-i="${i}" data-j="${j}"><span class="ws-mi-ic">${q.icon || ''}</span><span>${esc(q.label)}</span></button>`).join('')}</div>`;
      if (it.grid) return `<div class="ws-grid">${it.grid.map((q, j) => `<button type="button" class="ws-mi ws-t${q.checked ? ' checked' : ''}" role="menuitemradio" aria-checked="${!!q.checked}" data-i="${i}" data-j="${j}"><i style="background:${esc(q.thumb)}"></i><span>${esc(q.label)}</span></button>`).join('')}</div>`;
      if (it.header) return `<div class="ws-menu-head">${it.icon ? `<span class="ws-mi-ic">${it.icon}</span>` : ''}<span>${esc(it.header)}</span></div>`;
      const check = it.checked != null;
      return `<button type="button" class="ws-mi${it.danger ? ' danger' : ''}${it.checked ? ' checked' : ''}" role="${check ? 'menuitemradio' : 'menuitem'}" data-i="${i}" ${it.disabled ? 'disabled' : ''}>
        <span class="ws-mi-ic">${check ? (it.checked ? ic('check') : '') : (it.icon || '')}</span>
        <span class="ws-mi-l">${esc(it.label)}</span>
        ${it.submenu ? `<span class="ws-mi-sub">${ic('arrowRight')}</span>` : (it.hint ? `<span class="ws-mi-hint">${esc(it.hint)}</span>` : '')}
      </button>`;
    }).join('');
    // one highlight that glides between the rows
    const hl = document.createElement('i'); hl.className = 'ws-hl'; el.prepend(hl);
    const glide = btn => { const first = !hl.classList.contains('on'); if (first) hl.style.transition = 'none'; Object.assign(hl.style, { width: btn.offsetWidth + 'px', height: btn.offsetHeight + 'px', transform: `translate(${btn.offsetLeft}px, ${btn.offsetTop}px)` }); hl.classList.toggle('danger', btn.classList.contains('danger')); if (first) { void hl.offsetWidth; hl.style.transition = ''; } hl.classList.add('on'); };
    el.addEventListener('focusin', e => { const b = e.target.closest('.ws-mi'); if (b) glide(b); });
    el.addEventListener('pointerleave', () => { if (!el.querySelector('.sub-open')) { hl.classList.remove('on'); if (el.contains(document.activeElement)) document.activeElement.blur(); } });
    [...el.children].slice(1).forEach((c, i) => c.style.setProperty('--i', Math.min(i, 12)));
    document.body.appendChild(el);
    placeMenu(el, x, y, opts);
    requestAnimationFrame(() => el.classList.add('on'));
    const entry = { el, items: list, onClose: opts.onClose };
    menuStack.push(entry);
    let subT = 0;
    const openSub = btn => {
      const it = btn.dataset.j ? null : list[+btn.dataset.i];
      if (!it?.submenu) { closeMenus(level + 1); return; }
      if (menuStack[level + 1]?.from === btn) return;
      openMenu(it.submenu, 0, 0, { level: level + 1, sub: true, anchor: btn.getBoundingClientRect(), minWidth: 180 });
      menuStack[level + 1].from = btn;
      el.querySelectorAll('.ws-mi.sub-open').forEach(b => b.classList.remove('sub-open'));
      btn.classList.add('sub-open');
    };
    el.addEventListener('pointerover', e => {
      const btn = e.target.closest('.ws-mi');
      if (!btn || btn.disabled) return;
      btn.focus({ preventScroll: true });
      clearTimeout(subT);
      subT = setTimeout(() => openSub(btn), list[+btn.dataset.i]?.submenu ? 90 : 160);
    });
    el.addEventListener('click', e => {
      const btn = e.target.closest('.ws-mi');
      if (!btn || btn.disabled) return;
      let it = list[+btn.dataset.i];
      if (btn.dataset.j) it = (it.row || it.grid)[+btn.dataset.j];
      if (it.submenu) { openSub(btn); menuStack[level + 1]?.el.querySelector('.ws-mi:not([disabled])')?.focus(); return; }
      closeMenus(0);
      try { it.action?.(); } catch (err) { console.warn('[menu]', err); }
    });
    el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); });
    el.addEventListener('keydown', e => {
      const btns = [...el.querySelectorAll('.ws-mi:not([disabled])')];
      const i = btns.indexOf(document.activeElement);
      const cur = btns[i], tile = cur?.dataset.j != null, step = d => btns[(i + d + btns.length) % btns.length]?.focus();
      if (tile && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); const d = e.key === 'ArrowDown' ? 1 : -1; let k = i + d;
        if (tile) while (btns[k] && (btns[k].offsetTop === cur.offsetTop || Math.abs(btns[k].offsetLeft - cur.offsetLeft) > 4) && btns[k].dataset.j != null) k += d;   // straight up or down in rows of tiles
        btns[(k + btns.length) % btns.length]?.focus();
      }
      else if (e.key === 'ArrowRight' && i >= 0 && list[+btns[i].dataset.i]?.submenu) { e.preventDefault(); openSub(btns[i]); menuStack[level + 1]?.el.querySelector('.ws-mi:not([disabled])')?.focus(); }
      else if (e.key === 'ArrowLeft' && level > 0) { e.preventDefault(); const from = menuStack[level]?.from; closeMenus(level); from?.focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenus(0); }
      else if (e.key === 'Home') { e.preventDefault(); btns[0]?.focus(); }
      else if (e.key === 'End') { e.preventDefault(); btns[btns.length - 1]?.focus(); }
    });
    if (!opts.noFocus && level === 0 && !opts.keyboard) { el.tabIndex = -1; el.focus({ preventScroll: true }); }   // so the arrow keys and Escape work after a right-click
    if (!opts.noFocus && level === 0 && opts.keyboard) setTimeout(() => el.querySelector('.ws-mi:not([disabled])')?.focus(), 20);
    return entry;
  }
  document.addEventListener('pointerdown', e => { if (menuStack.length && !e.target.closest('.ws-menu')) closeMenus(0); }, true);
  window.addEventListener('blur', () => closeMenus(0));
  window.addEventListener('resize', () => closeMenus(0));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && menuStack.length) closeMenus(0); });
  window.WavedMenu = { open: openMenu, close: () => closeMenus(0) };

  /* ---------- what each right-click shows ---------- */
  const WM = () => window.WavedWM;
  const ST = () => window.WavedState;
  const toast = t => ST()?.toast?.(t);
  const editable = el => el && (el.isContentEditable || (el.tagName === 'TEXTAREA') ||
    (el.tagName === 'INPUT' && /^(text|search|url|email|password|tel|number|)$/i.test(el.type || '')));

  async function pasteInto(el) {
    let text = '';
    try { text = await navigator.clipboard.readText(); }
    catch { toast(`Press ${MOD}V to paste (clipboard access is blocked)`); return; }
    el.focus();
    if (el.isContentEditable) { document.execCommand('insertText', false, text); return; }
    const s = el.selectionStart ?? el.value.length, en = el.selectionEnd ?? el.value.length;
    el.setRangeText(text, s, en, 'end');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const copyText = t => navigator.clipboard?.writeText(t).then(() => toast('Copied'), () => { document.execCommand('copy'); });

  function textMenu(el) {
    const ro = el.readOnly || el.disabled;
    const hasSel = el.isContentEditable ? !!String(getSelection()).length : (el.selectionStart !== el.selectionEnd);
    const isPw = el.type === 'password';
    return [
      { label: 'Undo', icon: ic('back'), hint: MOD + 'Z', disabled: ro, action: () => { el.focus(); document.execCommand('undo'); } },
      'sep',
      { label: 'Cut', icon: ic('edit'), hint: MOD + 'X', disabled: ro || !hasSel || isPw, action: () => { el.focus(); document.execCommand('cut'); } },
      { label: 'Copy', icon: ic('copy'), hint: MOD + 'C', disabled: !hasSel || isPw, action: () => { el.focus(); document.execCommand('copy'); } },
      { label: 'Paste', icon: ic('file'), hint: MOD + 'V', disabled: ro, action: () => pasteInto(el) },
      'sep',
      { label: 'Select All', icon: ic('grid'), hint: MOD + 'A', action: () => { el.focus(); el.select ? el.select() : document.execCommand('selectAll'); } }
    ];
  }

  function windowItems(rec) {
    const wm = WM();
    return [
      { header: rec.app.name, icon: appIc(rec.app.id) },
      { label: 'Minimize', icon: ic('mini'), action: () => wm.minimize(rec.id) },
      { label: rec.maximized ? 'Exit Fullscreen' : 'Fullscreen', icon: ic(rec.maximized ? 'exitFullscreen' : 'fullscreen'), action: () => wm.toggleMaximize(rec.id) },
      {
        label: 'Move & Resize', icon: ic('split'), submenu: [
          { label: 'Fill Desktop', icon: ic('expand'), action: () => wm.snapTo(rec.id, 'top') },
          { label: 'Left Half', icon: ic('sidebar'), action: () => wm.snapTo(rec.id, 'left') },
          { label: 'Right Half', icon: ic('sidebar'), action: () => wm.snapTo(rec.id, 'right') },
          'sep',
          ...[['tl', 'Top Left'], ['tr', 'Top Right'], ['bl', 'Bottom Left'], ['br', 'Bottom Right']].map(([z, n]) => ({ label: n, icon: ic('grid'), action: () => wm.snapTo(rec.id, z) })),
          'sep',
          { label: 'Center', icon: ic('grid'), action: () => wm.centerWindow(rec.id) }
        ]
      },
      'sep',
      { label: 'Close Window', icon: ic('close'), danger: true, hint: '', action: () => wm.close(rec.id) }
    ];
  }

  function desktopItems() {
    const st = ST().get();
    const wm = WM();
    const apps = wm.getApps().filter(a => !a.isWebApp && a.id !== 'webapps').sort((a, b) => a.name.localeCompare(b.name));
    const wins = wm.getWindows();
    const presets = window.WavedWallpaper?.PRESETS || [];
    return [
      { row: [
        { label: 'Apps', icon: ic('grid'), action: () => window.HalcyonShell?.toggleLauncher(true) },
        { label: 'Files', icon: appIc('files'), action: () => wm.open('files') },
        { label: 'Terminal', icon: appIc('terminal'), action: () => wm.open('terminal') },
        { label: 'Settings', icon: appIc('settings'), action: () => wm.open('settings') }
      ] },
      'sep',
      { label: 'Open App', icon: ic('grid'), submenu: apps.map(a => ({ label: a.name, icon: appIc(a.id), action: () => wm.open(a.id) })) },
      {
        label: 'Wallpaper', icon: ic('image'), submenu: [
          { grid: presets.map(p => ({ label: p.name, thumb: p.preview, checked: st.wallpaper === p.id, action: () => ST().set({ wallpaper: p.id }) })) },
          'sep',
          { label: 'Browse Full Screen\u2026', icon: ic('image'), action: () => window.HalcyonVideo?.openPicker() },
          { label: 'Customize…', icon: ic('sliders'), action: () => wm.open('settings', { tab: 'theme' }) }
        ]
      },
      {
        label: 'Clock', icon: ic('clock'), submenu: [
          { label: 'Classic', checked: st.clockStyle === 'classic', action: () => ST().set({ clockStyle: 'classic' }) },
          { label: 'Tall', checked: st.clockStyle === 'modern', action: () => ST().set({ clockStyle: 'modern' }) },
          { label: 'ASCII', checked: st.clockStyle === 'ascii', action: () => ST().set({ clockStyle: 'ascii' }) },
          'sep',
          ...[['auto', 'Match'], ['copper', 'Copper'], ['white', 'White'], ['ice', 'Ice'], ['rose', 'Rose'], ['mint', 'Mint']].map(([v, n]) => ({ label: n, checked: (st.clockColor || 'auto') === v, disabled: st.clockStyle === 'ascii', action: () => ST().set({ clockColor: v }) })),
          'sep',
          { label: st.clock24h ? 'Use 12-hour Time' : 'Use 24-hour Time', icon: ic('clock'), action: () => ST().set({ clock24h: !st.clock24h }) },
          { label: st.showDesktopClock ? 'Hide Clock' : 'Show Clock', icon: ic(st.showDesktopClock ? 'eyeOff' : 'clock'), action: () => document.querySelector('[data-action="toggle-clock"]')?.click() }
        ]
      },
      {
        label: 'Widgets', icon: appIc('widgets'), submenu: (window.HalcyonShell?.WIDGETS || []).map(w => ({ label: w.name, checked: !!st.widgets?.[w.id], action: () => window.HalcyonShell.toggleWidget(w.id) }))
      },
      {
        label: 'Windows', icon: ic('split'), disabled: !wins.length, submenu: [
          { label: 'Overview', icon: ic('expand'), hint: 'F3', action: () => window.HalcyonShell?.toggleOverview(true) },
          { label: 'Tile Windows', icon: ic('grid'), action: () => wm.tileWindows() },
          { label: 'Cascade Windows', icon: ic('list'), action: () => wm.cascadeWindows() },
          { label: 'Minimize All', icon: ic('mini'), action: () => wm.minimizeAll() },
          'sep',
          { label: 'Close All', icon: ic('close'), danger: true, action: () => wm.closeAll() }
        ]
      },
      'sep',
      { label: 'Pin Web App…', icon: ic('pin'), action: () => wm.open('webapps') },
      { label: 'Lock Screen', icon: ic('lock'), hint: 'Ctrl+L', action: () => ST().emit('os:lock') }
    ];
  }

  function dockItems(btn) {
    const wm = WM();
    const id = btn.dataset.appId;
    const app = wm.getApp(id);
    if (!app) return null;
    const wins = wm.getWindows().filter(w => w.app.id === id);
    const builtIn = !app.isWebApp && id !== 'webapps';
    const items = [{ header: app.name, icon: btn.querySelector('svg, .wa-dock-ico') ? '' : appIc(id) }];
    if (wins.length) {
      wins.forEach((w, i) => items.push({ label: wins.length > 1 ? `${w.titleEl?.textContent || app.name} (${i + 1})` : 'Show Window', icon: ic('expand'), action: () => w.minimized ? wm.restore(w.id) : wm.focus(w.id) }));
      if (app.multiInstance) items.push({ label: 'New Window', icon: ic('plus'), action: () => wm.open(id) });
      items.push({ label: 'Minimize', icon: ic('mini'), action: () => wins.forEach(w => wm.minimize(w.id)) });
    } else items.push({ label: 'Open', icon: ic('play'), action: () => wm.open(id) });
    if (builtIn) {
      items.push('sep',
        { label: 'Move Left', icon: ic('back'), action: () => moveDock(id, -1) },
        { label: 'Move Right', icon: ic('fwd'), action: () => moveDock(id, 1) },
        { label: 'Reset Dock', icon: ic('reload'), action: () => { ST().set({ dockOrder: null, dockExtra: [], dockHidden: [] }); ST().emit('dock:refresh'); } });
      const kept = dockRegion().some(x => x.dataset?.appId === id);
      items.push({ label: kept ? 'Remove from Dock' : 'Keep in Dock', icon: ic(kept ? 'close' : 'pin'), action: () => window.HalcyonShell.pinToDock(id, !kept) });
    }
    if (app.isWebApp) {
      const meta = app.webAppMeta || {};
      items.push('sep',
        { label: 'Open in Browser', icon: ic('globe'), disabled: !meta.url, action: () => wm.open('browser', { url: meta.url }) },
        {
          label: 'Remove from Dock', icon: ic('trash'), danger: true, action: async () => {
            if (await window.WavedDialog.confirm({ title: 'Remove from Dock', message: `Remove "${app.name}" from the Dock and your Web Apps?`, okText: 'Remove', danger: true })) window.WavedWebApps?.removeApp?.(id);
          }
        });
    }
    if (wins.length) items.push('sep', { label: wins.length > 1 ? 'Close All Windows' : 'Close', icon: ic('close'), danger: true, action: () => wm.closeByApp(id) });
    return items;
  }

  function linkItems(a) {
    const href = a.href;
    return [
      { label: 'Open Link in Browser', icon: ic('globe'), action: () => WM().open('browser', { url: href }) },
      { label: 'Copy Link', icon: ic('copy'), action: () => copyText(href) },
      'sep'
    ];
  }

  document.addEventListener('contextmenu', e => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t.closest('.ws-menu, .ws-dlg-backdrop')) { e.preventDefault(); return; }
    const kb = e.button !== 2 && e.clientX === 0 && e.clientY === 0;
    let x = e.clientX, y = e.clientY;
    if (kb) { const r = t.getBoundingClientRect(); x = r.left + 12; y = r.top + Math.min(r.height, 24); }
    const show = items => { e.preventDefault(); e.stopPropagation(); closeMenus(0); openMenu(items, x, y, { keyboard: kb }); };

    if (document.getElementById('desktop-shell')?.classList.contains('locked') && t.closest('#lock-screen')) {
      if (editable(t)) return show(textMenu(t));
      e.preventDefault();
      return;
    }
    if (editable(t)) return show(textMenu(t));
    if (t.closest('.pt-canvas')) { e.preventDefault(); return; }
    if (t.closest('#na-launcher')) { const tile = t.closest('[data-app-id]'); if (tile) { const it = dockItems(tile); if (it) return show(it); } e.preventDefault(); return; }
    const wdg = t.closest('.desk-widget');
    if (wdg) return show([{ label: 'Remove Widget', icon: ic('close'), action: () => window.HalcyonShell.toggleWidget(wdg.dataset.widget) }, { label: 'Reset Positions', icon: ic('reload'), action: () => window.HalcyonShell.resetWidgets() }, 'sep', { label: 'Widget Settings\u2026', icon: ic('sliders'), action: () => WM().open('settings', { tab: 'desktop' }) }]);

    const dockBtn = t.closest('#dock .dock-item[data-app-id]');
    if (dockBtn) { const it = dockItems(dockBtn); if (it) return show(it); e.preventDefault(); return; }
    if (t.closest('#dock-wrap')) {
      return show([{ label: 'Reset Dock', icon: ic('reload'), action: () => { ST().set({ dockOrder: null, dockExtra: [], dockHidden: [] }); ST().emit('dock:refresh'); } }, { label: 'Dock Settings\u2026', icon: ic('sliders'), action: () => WM().open('settings', { tab: 'desktop' }) }, { label: 'Pin Web App…', icon: ic('pin'), action: () => WM().open('webapps') }]);
    }

    const winEl = t.closest('.wos-window');
    if (winEl) {
      const rec = WM().getWindows().find(w => w.el === winEl);
      if (!rec) return;
      const sel = String(getSelection() || '').trim();
      const pre = [];
      const a = t.closest('a[href^="http"]');
      if (a) pre.push(...linkItems(a));
      if (sel) pre.push({ label: 'Copy', icon: ic('copy'), hint: MOD + 'C', action: () => copyText(sel) },
        { label: `Search the Web for “${sel.length > 24 ? sel.slice(0, 24) + '…' : sel}”`, icon: ic('search'), action: () => WM().open('browser', { url: 'https://duckduckgo.com/?q=' + encodeURIComponent(sel) }) }, 'sep');
      // inside an app's own content, keep any app-specific menu it may add
      if (!pre.length && !t.closest('.wos-titlebar') && e.defaultPrevented) return;
      return show([...pre, ...windowItems(rec)]);
    }
    if (t.closest('#topbar')) return show(desktopItems());
    if (t.closest('#desktop, #wallpaper-layer, #desktop-shell')) return show(desktopItems());
  }, true);

  /* ============================== Dock: drag icons to rearrange ============================== */
  function dockRegion() {
    const dock = document.getElementById('dock');
    if (!dock) return [];
    const kids = [...dock.children];
    const seps = kids.filter(k => k.classList.contains('dock-sep'));
    const end = seps.length >= 2 ? kids.indexOf(seps[seps.length - 1]) : kids.length;
    return kids.slice(0, end).filter(k => !k.classList.contains('dock-launch'));
  }
  function saveDockFromDom() {
    const order = dockRegion().map(el => el.classList.contains('dock-sep') ? '|' : el.dataset.appId).filter(Boolean);
    ST().set({ dockOrder: order });
  }
  function moveDock(id, dir) {
    const region = dockRegion();
    const el = region.find(x => x.dataset?.appId === id);
    if (!el) return;
    const i = region.indexOf(el), j = i + dir;
    if (j < 0 || j >= region.length) return;
    flip(region, () => { dir < 0 ? region[j].before(el) : region[j].after(el); });
    saveDockFromDom();
  }
  function flip(els, mutate) {
    const first = new Map(els.map(el => [el, el.getBoundingClientRect().left]));
    mutate();
    if (reduce()) return;
    els.forEach(el => {
      const dx = first.get(el) - el.getBoundingClientRect().left;
      if (!dx || el.classList.contains('ws-drag-src')) return;
      el.style.transition = 'none';
      el.style.transform = `translateX(${dx}px)`;
      requestAnimationFrame(() => { el.style.transition = 'transform .22s cubic-bezier(.22,1,.36,1)'; el.style.transform = ''; });
    });
  }
  let suppressClick = false;
  document.addEventListener('click', e => { if (suppressClick && e.target.closest('#dock')) { e.preventDefault(); e.stopImmediatePropagation(); suppressClick = false; } }, true);
  document.addEventListener('pointerdown', e => {
    const btn = e.target.closest?.('#dock .dock-item[data-app-id]');
    if (!btn || e.button !== 0 || !dockRegion().includes(btn)) return;
    const sx = e.clientX, sy = e.clientY;
    let ghost = null, started = false;
    const start = () => {
      started = true;
      const r = btn.getBoundingClientRect();
      ghost = btn.cloneNode(true);
      ghost.className = btn.className + ' ws-dock-ghost';
      ghost.querySelector('.dock-tooltip')?.remove();
      Object.assign(ghost.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      ghost._ox = sx - r.left; ghost._oy = sy - r.top;
      document.body.appendChild(ghost);
      btn.classList.add('ws-drag-src');
      document.documentElement.classList.add('ws-dock-dragging');
    };
    const move = ev => {
      if (!started) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return; start(); }
      ghost.style.transform = `translate3d(${ev.clientX - sx}px, ${Math.max(-60, Math.min(10, ev.clientY - sy))}px, 0) scale(1.14)`;
      const region = dockRegion().filter(el => el !== btn);
      let before = null;
      for (const el of region) { const r = el.getBoundingClientRect(); if (ev.clientX < r.left + r.width / 2) { before = el; break; } }
      const cur = btn.nextElementSibling;
      const lastOfRegion = region[region.length - 1];
      if (before === cur || (!before && btn.previousElementSibling === lastOfRegion)) return;
      flip(dockRegion(), () => { if (before) before.before(btn); else lastOfRegion.after(btn); });
    };
    const up = () => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      if (!started) return;
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 60);
      const r = btn.getBoundingClientRect();
      btn.classList.remove('ws-drag-src');
      document.documentElement.classList.remove('ws-dock-dragging');
      if (reduce()) ghost.remove();
      else {
        ghost.style.transition = 'transform .2s cubic-bezier(.22,1,.36,1), opacity .2s';
        ghost.style.transform = `translate3d(${r.left - parseFloat(ghost.style.left)}px, ${r.top - parseFloat(ghost.style.top)}px, 0) scale(1)`;
        setTimeout(() => ghost.remove(), 200);
      }
      saveDockFromDom();
    };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
  });

  // little launch bounce on the dock icon when an app opens
  const hookOpen = () => {
    const wm = WM();
    if (!wm || wm.__wsOpen) return;
    wm.__wsOpen = true;
    const orig = wm.open;
    wm.open = function (id, opts) {
      const before = wm.getWindows().length;
      const rec = orig.call(this, id, opts);
      if (rec && wm.getWindows().length > before && !reduce()) {
        const b = document.querySelector(`#dock .dock-item[data-app-id="${CSS.escape(id)}"]`);
        if (b) { b.classList.remove('ws-launch'); void b.offsetWidth; b.classList.add('ws-launch'); setTimeout(() => b.classList.remove('ws-launch'), 700); }
      }
      return rec;
    };
  };

  /* ============================== Custom dropdowns for <select> ============================== */
  const enhanced = new Set();
  const CHEV = '<svg class="ws-sel-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function syncSelect(sel) {
    const btn = sel._wsBtn;
    if (!btn) return;
    if (!sel.isConnected) { btn.remove(); enhanced.delete(sel); return; }
    const opt = sel.options[sel.selectedIndex];
    const label = opt ? opt.textContent : '';
    if (btn._label !== label) { btn.querySelector('.ws-sel-l').textContent = label; btn._label = label; }
    btn.disabled = sel.disabled;
    const hid = sel.hidden || sel.style.display === 'none';
    if (btn.hidden !== hid) btn.hidden = hid;
    if (btn.title !== (sel.title || '')) btn.title = sel.title || '';
  }
  function enhanceSelect(sel) {
    if (sel._wsBtn || sel.multiple || (sel.size && sel.size > 1) || sel.closest('.ws-menu, .ws-no-enhance')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ws-select ' + [...sel.classList].join(' ');
    btn.style.cssText = sel.style.cssText;
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.innerHTML = `<span class="ws-sel-l"></span>${CHEV}`;
    sel._wsBtn = btn;
    sel.classList.add('ws-native');
    sel.tabIndex = -1;
    sel.after(btn);
    enhanced.add(sel);
    syncSelect(sel);
    const choose = i => {
      if (i < 0 || i >= sel.options.length || sel.options[i].disabled) return;
      if (sel.selectedIndex !== i) {
        sel.selectedIndex = i;
        sel.dispatchEvent(new Event('input', { bubbles: true }));
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      syncSelect(sel);
    };
    const open = kb => {
      const r = btn.getBoundingClientRect();
      const items = [];
      [...sel.children].forEach(node => {
        if (node.tagName === 'OPTGROUP') {
          items.push({ header: node.label });
          [...node.children].forEach(o => items.push({ label: o.textContent, checked: o.selected, disabled: o.disabled, action: () => choose(o.index) }));
        } else if (node.tagName === 'OPTION' && !node.hidden) {
          items.push({ label: node.textContent, checked: node.selected, disabled: node.disabled, action: () => choose(node.index) });
        }
      });
      btn.classList.add('open');
      const m = openMenu(items, r.left, r.bottom + 4, { anchor: r, minWidth: Math.max(140, r.width), cls: 'ws-listbox', onClose: () => btn.classList.remove('open') });
      setTimeout(() => (m.el.querySelector('.ws-mi.checked') || m.el.querySelector('.ws-mi:not([disabled])'))?.focus({ preventScroll: false }), kb ? 10 : 30);
    };
    btn.addEventListener('click', e => { e.stopPropagation(); if (btn.classList.contains('open')) closeMenus(0); else open(false); });
    btn.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        let i = sel.selectedIndex;
        do { i += e.key === 'ArrowDown' ? 1 : -1; } while (i >= 0 && i < sel.options.length && sel.options[i].disabled);
        choose(i);
      } else if (e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown')) { e.preventDefault(); open(true); }
    });
    sel.addEventListener('change', () => syncSelect(sel));
    sel.addEventListener('input', () => syncSelect(sel));
  }
  const scan = root => {
    if (!root || root.nodeType !== 1) return;
    if (root.tagName === 'SELECT') enhanceSelect(root);
    else root.querySelectorAll?.('select').forEach(enhanceSelect);
  };
  let scanQ = new Set(), scanT = 0;
  new MutationObserver(muts => {
    let sel = false; muts.forEach(m => { if (m.target.tagName === 'SELECT') sel = true; m.addedNodes.forEach(n => { if (n.nodeType === 1 && (n.tagName === 'SELECT' || n.firstElementChild)) { scanQ.add(n); sel = true; } }); });
    if (sel && !scanT) scanT = requestAnimationFrame(() => { scanT = 0; scanQ.forEach(scan); scanQ.clear(); enhanced.forEach(syncSelect); });
  }).observe(document.documentElement, { childList: true, subtree: true });
  // code that sets .value directly doesn't fire events: keep the labels honest
  setInterval(() => enhanced.forEach(syncSelect), 600);

  /* ============================== Tooltips (instead of the browser's) ============================== */
  let tipEl = null, tipT = 0, tipFor = null;
  function hideTip() { clearTimeout(tipT); tipFor = null; tipEl?.classList.remove('on'); }
  document.addEventListener('pointerover', e => {
    const el = e.target.closest?.('[title], [data-ws-tip]');
    if (!el || el.closest('.ws-menu') || el === tipFor) return;
    if (el.hasAttribute('title')) {
      const t = el.getAttribute('title');
      el.removeAttribute('title');
      if (t) el.dataset.wsTip = t; else return;
    }
    const text = el.dataset.wsTip;
    if (!text || el.closest('#dock')) return;
    hideTip();
    tipFor = el;
    tipT = setTimeout(() => {
      if (tipFor !== el || !el.isConnected || menuStack.length) return;
      if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'ws-tip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
      tipEl.textContent = text;
      tipEl.classList.remove('on');
      const r = el.getBoundingClientRect(), tr = tipEl.getBoundingClientRect();
      let top = r.bottom + 8, below = true;
      if (top + tr.height > window.innerHeight - 6) { top = r.top - tr.height - 8; below = false; }
      const left = Math.max(6, Math.min(window.innerWidth - tr.width - 6, r.left + r.width / 2 - tr.width / 2));
      tipEl.style.left = left + 'px';
      tipEl.style.top = top + 'px';
      tipEl.dataset.side = below ? 'below' : 'above';
      requestAnimationFrame(() => tipEl.classList.add('on'));
    }, 420);
  });
  document.addEventListener('pointerout', e => { if (tipFor && (!e.relatedTarget || !tipFor.contains(e.relatedTarget))) hideTip(); });
  document.addEventListener('pointerdown', hideTip, true);
  document.addEventListener('wheel', hideTip, { passive: true, capture: true });

  /* ============================== Desktop effects ============================== */
  document.addEventListener('pointerdown', e => {
    if (e.button !== 0 || reduce()) return;
    const t = e.target;
    if (!(t instanceof Element) || t.closest('.wos-window, #dock-wrap, #topbar, .ws-menu, button, input, select, textarea, a, .desk-widget, #stage, .pk-card')) return;
    if (!t.closest('#desktop, #lock-screen, #na-picker')) return;
    burst(e.clientX, e.clientY);
  });
  // a click: a soft ring opens, small sparks fly out and a dot of light fades
  function burst(x, y) {
    const box = document.createElement('div'); box.className = 'ws-burst'; box.style.left = x + 'px'; box.style.top = y + 'px';
    const n = 9, turn = Math.random() * 360, ease = 'cubic-bezier(.16,1,.3,1)';
    box.innerHTML = '<i class="ring"></i><i class="glow"></i>' + '<b></b>'.repeat(n);
    document.body.appendChild(box);
    box.children[0].animate([{ transform: 'scale(.15)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], { duration: 620, easing: ease, fill: 'both' });
    box.children[1].animate([{ transform: 'scale(.3)', opacity: .8 }, { transform: 'scale(1)', opacity: 0 }], { duration: 480, easing: 'ease-out', fill: 'both' });
    for (let i = 0; i < n; i++) {
      const a = turn + i * 360 / n + (Math.random() * 14 - 7), far = 26 + Math.random() * 16, len = 5 + Math.random() * 6;
      const s = box.children[i + 2]; s.style.width = len + 'px';
      s.animate([{ transform: `rotate(${a}deg) translateX(7px) scaleX(.3)`, opacity: 1 }, { transform: `rotate(${a}deg) translateX(${far * .8}px) scaleX(1)`, opacity: 1, offset: .45 }, { transform: `rotate(${a}deg) translateX(${far}px) scaleX(0)`, opacity: 0 }], { duration: 520 + Math.random() * 160, easing: ease, fill: 'both' });
    }
    setTimeout(() => box.remove(), 720);
  }

  function init() {
    hookOpen();
    scan(document.body);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
