
window.WavedWebApps = (() => {
  'use strict';

  const PRESETS = [
    { name: 'Discord', url: 'https://discord.com/app', color: '#5865f2' },
    { name: 'YouTube', url: 'https://www.youtube.com', color: '#ef4444' },
    { name: 'Spotify', url: 'https://open.spotify.com', color: '#22c55e' },
    { name: 'GitHub', url: 'https://github.com', color: '#94a3b8' },
    { name: 'Reddit', url: 'https://www.reddit.com', color: '#f97316' },
    { name: 'Twitch', url: 'https://www.twitch.tv', color: '#a855f7' },
    { name: 'X', url: 'https://x.com', color: '#e5e7eb' },
    { name: 'GeForce NOW', url: 'https://play.geforcenow.com', color: '#84cc16' }
  ];

  const registeredIds = new Set();

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function normalizeUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    return 'https://' + s;
  }

  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
  }

  function faviconOf(url) {
    try {
      const u = new URL(url);
      return `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(u.hostname)}`;
    } catch { return ''; }
  }

  function getApps() {
    const list = window.WavedState?.get?.('webApps');
    return Array.isArray(list) ? list : [];
  }

  function saveApps(nextList) {
    window.WavedState?.set?.({ webApps: nextList });
    syncFromState();
    window.WavedState?.emit?.('webapps:change', nextList);
  }

  function addApp({ name, url, color = '', pinned = true }) {
    const cleanUrl = normalizeUrl(url);
    if (!cleanUrl) return null;
    const cleanName = String(name || '').trim() || hostOf(cleanUrl).split('.')[0] || 'Web App';
    const list = getApps().slice();
    const existing = list.find(a => a.url.toLowerCase() === cleanUrl.toLowerCase());
    if (existing) {
      existing.name = cleanName;
      existing.pinned = true;
      saveApps(list);
      return existing;
    }
    const item = {
      id: 'wa-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name: cleanName,
      url: cleanUrl,
      color: color || '#60a5fa',
      pinned: pinned !== false
    };
    list.push(item);
    saveApps(list);
    window.WavedState?.toast?.(`Pinned ${cleanName} to Dock`, { title: 'Web Apps' });
    return item;
  }

  function removeApp(id) {
    const list = getApps();
    const target = list.find(a => a.id === id);
    const next = list.filter(a => a.id !== id);

    window.WavedWM?.getWindows?.().forEach(w => {
      if (w.app.id === id) window.WavedWM.close(w.id);
    });
    saveApps(next);
    if (target) window.WavedState?.toast?.(`Removed ${target.name}`, { title: 'Web Apps' });
  }

  function togglePin(id) {
    const list = getApps().map(a => a.id === id ? { ...a, pinned: !a.pinned } : a);
    saveApps(list);
  }

  function renderAppIconHtml(app) {
    const fav = faviconOf(app.url);
    const letter = esc((app.name || 'W').trim().charAt(0).toUpperCase());
    return `<span class="wa-dock-ico" style="--wa-c:${esc(app.color || '#60a5fa')}">
      ${fav ? `<img src="${esc(fav)}" alt="" onerror="this.remove()" />` : ''}
      <span class="wa-dock-letter">${letter}</span>
    </span>`;
  }

  function registerCustomWebApp(app) {
    window.WavedWM.registerApp({
      id: app.id,
      name: app.name,
      short: app.name,
      title: app.name,
      isWebApp: true,
      webAppMeta: app,
      width: 1080,
      height: 680,
      mount(container, win) {
        const I = window.WavedIcons;
        container.innerHTML = `
          <div class="wa-win-wrap">
            <div class="wa-mini-bar">
              <button type="button" class="wos-btn wa-back" title="Back">${I.ui('back')}</button>
              <button type="button" class="wos-btn wa-fwd" title="Forward">${I.ui('fwd')}</button>
              <button type="button" class="wos-btn wa-reload" title="Reload">${I.ui('reload')}</button>
              <button type="button" class="wos-btn wa-home" title="Home (${esc(hostOf(app.url))})">${I.ui('home')}</button>
              <div class="wa-url-pill mono">${esc(hostOf(app.url))}</div>
              <button type="button" class="wos-btn wa-open-br" title="Open in Browser">${I.ui('ext')}</button>
              <button type="button" class="wos-btn wos-btn-danger wa-unpin" title="Remove Web App">${I.ui('trash')}</button>
            </div>
            <div class="browser-stage" style="flex:1;min-height:0;background:transparent;">
              <iframe class="browser-frame wa-frame" data-win-id="${win.id}" style="background:transparent;"
                allow="accelerometer *; autoplay *; clipboard-read *; clipboard-write *; encrypted-media *; fullscreen *; gyroscope *; picture-in-picture *; web-share *; cross-origin-isolated"
                allowfullscreen></iframe>
            </div>
          </div>
        `;

        const frame = container.querySelector('.wa-frame');
        const send = msg => { try { frame.contentWindow?.postMessage(msg, '*'); } catch { } };

        if (window.__wavedStandalone?.warmup) {
          try { window.__wavedStandalone.warmup(); } catch { }
        }

        frame.addEventListener('load', () => {
          const flags = window.WavedState?.get?.('expFlags');
          if (flags) send({ type: 'sodium:exp-flags', flags });
          setTimeout(() => send({ type: 'sodium:webapp-mode', url: app.url, name: app.name }), 240);
        });

        container.querySelector('.wa-back')?.addEventListener('click', () => send({ type: 'sodium:webapp-cmd', cmd: 'back' }));
        container.querySelector('.wa-fwd')?.addEventListener('click', () => send({ type: 'sodium:webapp-cmd', cmd: 'forward' }));
        container.querySelector('.wa-reload')?.addEventListener('click', () => send({ type: 'sodium:webapp-cmd', cmd: 'reload' }));
        container.querySelector('.wa-home')?.addEventListener('click', () => send({ type: 'sodium:webapp-cmd', cmd: 'navigate', url: app.url }));
        container.querySelector('.wa-open-br')?.addEventListener('click', () => window.WavedWM.open('browser', { url: app.url }));
        container.querySelector('.wa-unpin')?.addEventListener('click', async () => {
          if (await window.WavedDialog.confirm({ title: 'Remove Web App', message: `Remove "${app.name}" from your Web Apps?`, okText: 'Remove', danger: true })) removeApp(app.id);
        });

        if (window.WavedBrowserHtml?.get && window.__WAVED_BROWSER_GZ_B64) {
          window.WavedBrowserHtml.get().then(html => {
            if (html && frame.isConnected) frame.srcdoc = html;
          }).catch(() => {
            if (frame.isConnected) frame.src = './WavedOS/browser-update.html';
          });
        } else {
          frame.src = './browser-update.html';
        }

        return {
          cleanup() {
            try { frame.srcdoc = ''; frame.src = 'about:blank'; } catch { }
          }
        };
      }
    });
  }

  function syncFromState() {
    const list = getApps();
    const keepIds = new Set(list.map(a => a.id));
    registeredIds.forEach(id => {
      if (!keepIds.has(id)) {
        window.WavedWM.unregisterApp?.(id);
        registeredIds.delete(id);
      }
    });
    list.forEach(app => {
      registerCustomWebApp(app);
      registeredIds.add(app.id);
    });
    window.WavedState?.emit?.('dock:refresh');
  }

  function registerManagerApp() {
    window.WavedWM.registerApp({
      id: 'webapps',
      name: 'Web Apps',
      short: 'Web Apps',
      title: 'Pin Proxied Web Apps',
      width: 680,
      height: 540,
      mount(container) {
        const I = window.WavedIcons;

        function render() {
          const apps = getApps();
          container.innerHTML = `
            <div class="wa-mgr">
              <div class="wa-mgr-head">
                <div>
                  <div class="set-title" style="margin:0;">Pin Proxied Web App</div>
                  <div class="dim" style="font-size:12px;">Turn any site into a standalone glass Dock app running through Halcyon Proxy.</div>
                </div>
              </div>

              <form class="wa-add-form">
                <input type="text" class="wos-input wa-in-name" placeholder="App name (e.g. Discord)" style="width:170px;" />
                <input type="text" class="wos-input wa-in-url" placeholder="https://discord.com/app" style="flex:1;" required />
                <button type="submit" class="wos-btn wos-btn-primary">${I.ui('pin')}<span>Pin to Dock</span></button>
              </form>

              <div class="wa-section-lbl">Quick Presets</div>
              <div class="wa-presets">
                ${PRESETS.map(p => {
                  const pinned = apps.some(a => a.url.toLowerCase() === p.url.toLowerCase());
                  return `<button type="button" class="wa-preset-btn ${pinned ? 'pinned' : ''}" data-preset-url="${esc(p.url)}" data-preset-name="${esc(p.name)}" data-preset-color="${esc(p.color)}">
                    ${renderAppIconHtml(p)}
                    <span>${esc(p.name)}</span>
                    <span class="wa-preset-tag">${pinned ? 'Pinned' : '+ Pin'}</span>
                  </button>`;
                }).join('')}
              </div>

              <div class="wa-section-lbl">Your Web Apps (${apps.length})</div>
              <div class="wa-list">
                ${apps.length ? apps.map(a => `
                  <div class="wa-row">
                    ${renderAppIconHtml(a)}
                    <div class="wa-row-meta">
                      <div class="wa-row-name">${esc(a.name)}</div>
                      <div class="wa-row-url mono dim">${esc(a.url)}</div>
                    </div>
                    <button type="button" class="wos-btn wa-row-open" data-id="${esc(a.id)}">Open</button>
                    <button type="button" class="wos-btn ${a.pinned !== false ? 'wos-btn-primary' : ''} wa-row-pin" data-id="${esc(a.id)}">${a.pinned !== false ? 'Pinned' : 'Unpinned'}</button>
                    <button type="button" class="wos-btn wos-btn-danger wa-row-del" data-id="${esc(a.id)}">${I.ui('trash')}</button>
                  </div>
                `).join('') : `<div class="dim" style="font-size:12px;padding:12px 4px;">No custom Web Apps yet — pick a preset above or enter any URL.</div>`}
              </div>
            </div>
          `;

          container.querySelector('.wa-add-form')?.addEventListener('submit', e => {
            e.preventDefault();
            const name = container.querySelector('.wa-in-name')?.value.trim() || '';
            const url = container.querySelector('.wa-in-url')?.value.trim() || '';
            if (!url) return;
            addApp({ name, url, pinned: true });
            render();
          });

          container.querySelectorAll('.wa-preset-btn').forEach(btn => {
            btn.addEventListener('click', () => {
              addApp({ name: btn.dataset.presetName, url: btn.dataset.presetUrl, color: btn.dataset.presetColor, pinned: true });
              render();
            });
          });

          container.querySelectorAll('.wa-row-open').forEach(btn => {
            btn.addEventListener('click', () => window.WavedWM.open(btn.dataset.id));
          });
          container.querySelectorAll('.wa-row-pin').forEach(btn => {
            btn.addEventListener('click', () => { togglePin(btn.dataset.id); render(); });
          });
          container.querySelectorAll('.wa-row-del').forEach(btn => {
            btn.addEventListener('click', () => { removeApp(btn.dataset.id); render(); });
          });
        }

        const unsub = window.WavedState.on('webapps:change', render);
        render();
        return { cleanup() { unsub(); } };
      }
    });
  }

  function init() {
    registerManagerApp();
    syncFromState();
  }

  return {
    init,
    getApps,
    addApp,
    removeApp,
    togglePin,
    syncFromState,
    renderAppIconHtml
  };
})();

