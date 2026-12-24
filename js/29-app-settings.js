
(() => {
  'use strict';

  const TABS = [
    { id: 'account', label: 'Account' },
    { id: 'theme', label: 'Appearance' },
    { id: 'desktop', label: 'Desktop & Dock' },
    { id: 'proxy', label: 'Proxy & Wisp' },
    { id: 'cloaking', label: 'Cloaking' },
    { id: 'ai', label: 'Halcyon AI' },
    { id: 'data', label: 'Your Data' },
    { id: 'keys', label: 'Shortcuts' },
    { id: 'about', label: 'About' },
    { id: 'legal', label: 'License Agreement' }
  ];

  // sidebar icons: thin lines, with one part softly filled in your colour (css: .set-ic)
  const ICONS = {
    account: '<circle class="f" cx="12" cy="8" r="4.250"/><path d="M4 20.250c.7-3.700 3.900-5.500 8-5.500s7.300 1.800 8 5.500"/>',
    theme: '<path class="f" d="M12 3c-5.200 0-9.250 3.900-9.250 9s4 9 9 9c1.300 0 2.100-.9 2.100-2 0-1.300-1-1.700-1-2.800 0-1 .8-1.600 1.900-1.600h2.300c2.400 0 4.200-1.500 4.200-4.100C21.250 6.250 17.200 3 12 3Z"/><g class="s"><circle cx="7.250" cy="11.750" r="1.250"/><circle cx="10.250" cy="7.500" r="1.250"/><circle cx="15.250" cy="7.750" r="1.250"/></g>',
    desktop: '<rect x="2.750" y="3.750" width="18.500" height="13" rx="3"/><rect class="f" x="7" y="11.500" width="10" height="2.750" rx="1.375"/><path d="M8.500 20.250h7M12 16.750v3.500"/>',
    proxy: '<circle cx="12" cy="12" r="9.250"/><path class="f" d="M12 2.750c-2.600 0-4.250 4-4.250 9.250s1.650 9.250 4.250 9.250 4.250-4 4.250-9.250S14.600 2.750 12 2.750Z"/><path d="M3.250 9.250h17.500M3.250 14.750h17.500"/>',
    cloaking: '<path class="f" d="M4.750 20.250V10.500a7.250 7.250 0 0 1 14.500 0v9.750l-2.420-1.900-2.410 1.900L12 18.350l-2.420 1.900-2.410-1.900Z"/><path d="M9.500 9.750v1.500M14.500 9.750v1.500" stroke-width="2.200"/>',
    ai: '<path class="f" d="M10.250 3.750c.9 4.600 2.400 6.100 7 7-4.600.9-6.100 2.400-7 7-.9-4.600-2.400-6.100-7-7 4.600-.9 6.100-2.400 7-7Z"/><path d="M18.750 15.250v5M16.250 17.750h5"/>',
    data: '<ellipse class="f" cx="12" cy="5.750" rx="7.750" ry="3"/><path d="M4.250 5.750v12.500c0 1.650 3.470 3 7.750 3s7.750-1.350 7.750-3V5.750M4.250 12c0 1.650 3.470 3 7.750 3s7.750-1.350 7.750-3"/>',
    keys: '<rect x="2.250" y="5.250" width="19.500" height="13.500" rx="3.250"/><path d="M6.500 9.500h.01M10.200 9.500h.01M13.900 9.500h.01M17.500 9.500h.01" stroke-width="2.200"/><rect class="f" x="7.250" y="12.750" width="9.500" height="2.750" rx="1.375"/>',
    about: '<circle class="f" cx="12" cy="12" r="9.250"/><path d="M12 11.250v5"/><path d="M12 7.750h.01" stroke-width="2.400"/>',
    legal: '<path class="f" d="M7 2.750h6.750L19.250 8.250V18.500a2.750 2.750 0 0 1-2.750 2.750H7a2.750 2.750 0 0 1-2.750-2.750v-13A2.750 2.750 0 0 1 7 2.750Z"/><path d="M13.750 2.750V6.500c0 .97.78 1.750 1.750 1.750h3.750M8 12.250h7.500M8 16.250h4.500"/>'
  };

  const escA = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  async function pingWisp(url) {
    const start = performance.now();
    return new Promise(resolve => {
      let done = false;
      const finish = ms => { if (!done) { done = true; resolve(ms); } };
      const timer = setTimeout(() => { try { ws.close(); } catch { } finish(-1); }, 3500);
      let ws;
      try {
        ws = new WebSocket(url);
        ws.onopen = () => { clearTimeout(timer); const ms = Math.round(performance.now() - start); try { ws.close(); } catch { } finish(ms); };
        ws.onerror = () => { clearTimeout(timer); finish(-1); };
      } catch { clearTimeout(timer); finish(-1); }
    });
  }

  window.HalcyonWM.registerApp({
    id: 'settings',
    name: 'Settings',
    short: 'Settings',
    title: 'Settings',
    width: 860,
    height: 590,
    mount(container, win, opts = {}) {
      const I = window.HalcyonIcons;
      let activeTab = opts.tab || 'theme';
      const wispLatencies = window.__HALCYON_WISP_LATENCIES instanceof Map ? window.__HALCYON_WISP_LATENCIES : new Map();

      container.innerHTML = `
        <div class="app-split">
          <aside class="app-sidebar">
            <div class="set-nav"></div>
          </aside>
          <section class="app-main">
            <div class="set-pane"></div>
          </section>
        </div>
      `;

      const navEl = container.querySelector('.set-nav');
      const paneEl = container.querySelector('.set-pane');

      function renderNav() {
        navEl.innerHTML = '';
        TABS.forEach(t => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'set-tab' + (t.id === activeTab ? ' active' : '');
          btn.innerHTML = `<span class="set-ic"><svg viewBox="0 0 24 24">${ICONS[t.id]}</svg></span><span>${t.label}</span>`;
          btn.addEventListener('click', () => { activeTab = t.id; render(); });
          navEl.appendChild(btn);
        });
      }

      function renderPane() {
        const st = window.HalcyonState.get();
        const keepScroll = paneEl.scrollTop;
        requestAnimationFrame(() => { if (shownTab === activeTab && keepScroll) paneEl.scrollTop = keepScroll; });
        paneEl.innerHTML = '';

        if (activeTab === 'account') window.HalcyonGate.pane(paneEl, renderPane);
        else if (activeTab === 'legal') window.HalcyonGate.legalPane(paneEl);
        else if (activeTab === 'theme') {
          paneEl.innerHTML = `
            <div class="set-title">Appearance</div>
            <div class="set-group">
              <div class="set-row set-row-col">
                <div class="set-label">Colour</div>
                <div class="na-themes">
                  ${window.HalcyonState.THEMES.map(t => `<button type="button" data-theme-id="${t.id}" class="${st.themeId === t.id ? 'active' : ''}" style="--c:${t.acc};--b:${t.bg}"><i></i><span>${t.name}</span></button>`).join('')}
                  <label class="${st.themeId === 'custom' ? 'active' : ''}" style="--c:${escA(st.customAccent || '#ff7ab6')};--b:#101014"><i></i><span>Custom</span><input type="color" class="s-accent" value="${escA(st.customAccent || '#ff7ab6')}" /></label>
                </div>
              </div>
              <div class="set-row">
                <div><div class="set-label">Seasonal colour</div><div class="set-sub">Changes the colour for holidays through the year</div></div>
                <button type="button" class="wos-btn ${st.holiday === 'auto' ? 'wos-btn-primary' : ''} s-season">${st.holiday === 'auto' ? 'On' : 'Off'}</button>
              </div>
              <div class="set-row">
                <div><div class="set-label">Live glass blur</div><div class="set-sub">Blurs what\u2019s really behind each window, all the time. Much heavier. Leave it off unless you have a strong graphics card.</div></div>
                <button type="button" class="wos-btn s-live-glass">${st.liveGlass ? 'On' : 'Off'}</button>
              </div>
              <div class="set-row">
                <div><div class="set-label">Glass Mode</div><div class="set-sub">Clear, Frosted, or Solid surfaces (auto-synced to Browser)</div></div>
                <div class="set-seg" data-field="glass">
                  <button type="button" data-val="clear" class="${st.glass === 'clear' ? 'active' : ''}">Clear</button>
                  <button type="button" data-val="balanced" class="${st.glass === 'balanced' ? 'active' : ''}">Frosted</button>
                  <button type="button" data-val="solid" class="${st.glass === 'solid' ? 'active' : ''}">Solid</button>
                </div>
              </div>
              <div class="set-row">
                <div class="set-label">Interface Font</div>
                <select class="chat-select s-font">
                  <option value="system" ${st.font === 'system' ? 'selected' : ''}>Inter (Default)</option>
                  <option value="mono" ${st.font === 'mono' ? 'selected' : ''}>JetBrains Mono</option>
                  <option value="segoe" ${st.font === 'segoe' ? 'selected' : ''}>Segoe UI</option>
                  <option value="serif" ${st.font === 'serif' ? 'selected' : ''}>Serif</option>
                  <option value="pixel" ${st.font === 'pixel' ? 'selected' : ''}>Silkscreen (Pixel)</option>
                </select>
              </div>
              <div class="set-row">
                <div class="set-label">Animations</div>
                <button type="button" class="wos-btn ${st.animations ? 'wos-btn-primary' : ''} s-anim">${st.animations ? 'On' : 'Off'}</button>
              </div>
            </div>

            <div class="set-title" style="margin-top:4px;">Clock</div>
            <div class="set-group">
              <div class="set-row">
                <div class="set-label">Desktop Clock</div>
                <button type="button" class="wos-btn ${st.showDesktopClock ? 'wos-btn-primary' : ''} s-toggle-clk">${st.showDesktopClock ? 'Shown' : 'Hidden'}</button>
              </div>
              <div class="set-row">
                <div><div class="set-label">Clock Style</div><div class="set-sub">Bold, tall and thin, or drawn in text characters</div></div>
                <div class="set-seg" data-field="clockStyle">
                  <button type="button" data-val="classic" class="${st.clockStyle === 'classic' ? 'active' : ''}">Classic</button>
                  <button type="button" data-val="modern" class="${st.clockStyle === 'modern' ? 'active' : ''}">Tall</button>
                  <button type="button" data-val="ascii" class="${st.clockStyle === 'ascii' ? 'active' : ''}">ASCII</button>
                </div>
              </div>
              <div class="set-row" ${st.clockStyle === 'ascii' ? 'hidden' : ''}>
                <div class="set-label">Clock Colour</div>
                <div class="set-seg" data-field="clockColor">
                  ${[['auto', 'Match'], ['copper', 'Copper'], ['white', 'White'], ['ice', 'Ice'], ['rose', 'Rose'], ['mint', 'Mint']].map(([v, n]) => `<button type="button" data-val="${v}" class="${(st.clockColor || 'auto') === v ? 'active' : ''}"><i class="nc-swatch nc-sw-${v}"></i>${n}</button>`).join('')}
                </div>
              </div>
              <div class="set-row" ${st.clockStyle === 'ascii' ? '' : 'hidden'}>
                <div class="set-label">ASCII Font</div>
                <div class="set-seg" data-field="clockFont">
                  <button type="button" data-val="4max" class="${st.clockFont === '4max' ? 'active' : ''}">4Max</button>
                  <button type="button" data-val="slant" class="${st.clockFont === 'slant' ? 'active' : ''}">Slant</button>
                  <button type="button" data-val="small" class="${st.clockFont === 'small' ? 'active' : ''}">Small</button>
                </div>
              </div>
              <div class="set-row">
                <div class="set-label">Time Format</div>
                <div class="set-seg" data-field="clock24h">
                  <button type="button" data-val="false" class="${!st.clock24h ? 'active' : ''}">12h</button>
                  <button type="button" data-val="true" class="${st.clock24h ? 'active' : ''}">24h</button>
                </div>
              </div>
            </div>

            <div class="set-title na-bg-head" style="margin-top:4px;"><span>Background</span><button type="button" class="wos-btn s-wp-pick">Browse full screen</button></div>
            <div class="wp-grid"></div>
            <div class="set-group">
              <div class="set-row">
                <div><div class="set-label">Video quality</div><div class="set-sub s-wpq-now"></div></div>
                <div class="set-seg" data-field="wpQuality">${[['auto', 'Auto'], ['720', '720p'], ['1080', '1080p'], ['1440', '1440p'], ['2160', '4K']].map(([v, n]) => `<button type="button" data-val="${v}" class="${(st.wpQuality || 'auto') === v ? 'active' : ''}">${n}</button>`).join('')}</div>
              </div>
              <div class="set-row set-row-col">
                <div class="set-label">Custom Image or Video (.mp4 / .webm)</div>
                <div style="display:flex;gap:8px;">
                  <input type="text" class="wos-input s-wp-url" style="flex:1;" placeholder="Image or .mp4 URL" value="${/^https?:/i.test(st.customWallpaper || '') ? escA(st.customWallpaper) : ''}" />
                  <button type="button" class="wos-btn wos-btn-primary s-wp-apply">Apply</button>
                  <button type="button" class="wos-btn s-wp-upload">${I.ui('upload')}<span>File</span></button>
                  <input type="file" class="s-wp-file" accept="image/*,video/mp4,video/webm" hidden />
                </div>
              </div>
            </div>
          `;

          paneEl.querySelectorAll('[data-theme-id]').forEach(b => b.addEventListener('click', () => { window.HalcyonState.set({ themeId: b.dataset.themeId }); renderPane(); }));
          paneEl.querySelector('.s-accent').addEventListener('input', e => {
            window.HalcyonState.set({ themeId: 'custom', customAccent: e.target.value });
            paneEl.querySelectorAll('.na-themes .active').forEach(x => x.classList.remove('active'));
            e.target.parentElement.classList.add('active');
            e.target.parentElement.style.setProperty('--c', e.target.value);
          });
          paneEl.querySelector('.s-season').addEventListener('click', () => { window.HalcyonState.set({ holiday: st.holiday === 'auto' ? 'none' : 'auto' }); renderPane(); });
          const grid = paneEl.querySelector('.wp-grid');
          paneEl.querySelector('.s-wp-pick').addEventListener('click', () => window.HalcyonVideo.openPicker());
          const qn = paneEl.querySelector('.s-wpq-now'), qs = () => { qn.textContent = window.HalcyonVideo.describe(); }; qs(); setTimeout(() => qn.isConnected && qs(), 1500);
          window.HalcyonState.WALLPAPERS.forEach(wp => {
            const card = document.createElement('div');
            card.className = 'wp-card' + (st.wallpaper === wp.id ? ' active' : '');
            card.innerHTML = `<div class="wp-swatch" style="background:${wp.preview}"></div><div class="wp-label">${wp.name}</div>${wp.kind === 'video' ? `<span class="wp-live">${window.HalcyonVideo.label(wp.max)}</span>` : ''}`;
            window.HalcyonVideo.hoverPreview(card, wp);
            card.addEventListener('click', () => { window.HalcyonState.set({ wallpaper: wp.id }); renderPane(); });
            grid.appendChild(card);
          });

          paneEl.querySelectorAll('.set-seg[data-field] button').forEach(b => {
            b.addEventListener('click', () => {
              const field = b.parentElement.dataset.field;
              window.HalcyonState.set({ [field]: field === 'clock24h' ? b.dataset.val === 'true' : b.dataset.val });
              renderPane();
            });
          });
          paneEl.querySelector('.s-font').addEventListener('change', e => window.HalcyonState.set({ font: e.target.value }));
          paneEl.querySelector('.s-live-glass').addEventListener('click', () => { window.HalcyonState.set({ liveGlass: !st.liveGlass }); renderPane(); });
          paneEl.querySelector('.s-anim').addEventListener('click', () => { window.HalcyonState.set({ animations: !st.animations }); renderPane(); });
          paneEl.querySelector('.s-toggle-clk').addEventListener('click', () => { window.HalcyonState.set({ showDesktopClock: !st.showDesktopClock }); renderPane(); });
          const urlIn = paneEl.querySelector('.s-wp-url'), fileIn = paneEl.querySelector('.s-wp-file');
          paneEl.querySelector('.s-wp-apply').addEventListener('click', () => {
            const u = urlIn.value.trim();
            if (u) { window.HalcyonState.set({ wallpaper: 'custom', customWallpaper: u }); renderPane(); }
          });
          paneEl.querySelector('.s-wp-upload').addEventListener('click', () => fileIn.click());
          fileIn.addEventListener('change', () => {
            const f = fileIn.files?.[0];
            if (!f) return;
            window.HalcyonWallpaper.storeUpload(f).then(ref => {
              window.HalcyonState.set({ wallpaper: 'custom', customWallpaper: ref });
              renderPane();
            }).catch(() => window.HalcyonState.toast('That file couldn\u2019t be saved. Try a smaller one.', { title: 'Background' }));
          });
        }

        else if (activeTab === 'desktop' || activeTab === 'keys' || activeTab === 'about') {
          window.HalcyonShell.settingsPane(activeTab, paneEl, renderPane);
        }

        else if (activeTab === 'proxy') {
          const wispUrls = (window.__halcyonStandalone?.getWispPool?.() || (Array.isArray(window.__HALCYON_WISP_URLS) ? window.__HALCYON_WISP_URLS : []));
          const activeWisp = window.__halcyonStandalone?.getWispUrl?.() || '';
          const engines = window.HalcyonState.SEARCH_ENGINES;
          const exp = {
            riptide: false, membrane: true, blockWebRtc: true, stripReferer: false, spoofTz: false, verboseLogs: false,
            ...(st.expFlags || {}), blockWebRtc: true
          };
          const EXP_ITEMS = [
            ['riptide', 'Riptide', 'Prefetching and stream multiplexing'],
            ['membrane', 'Membrane', 'Prototype-level identity virtualization'],
            ['blockWebRtc', 'WebRTC IP Leak Protection', 'Always on — blocks RTCPeerConnection'],
            ['stripReferer', 'Strict Referrer Policy', 'Strip cross-origin Referer headers'],
            ['spoofTz', 'Spoof UTC Timezone', 'Report UTC timezone and locale'],
            ['verboseLogs', 'Verbose Proxy & Extension Diagnostics', 'Log proxy and extension events to console']
          ];

          paneEl.innerHTML = `
            <div class="set-title">Browser and proxy</div>
            <div class="set-group">
              <div class="set-row">
                <div><div class="set-label">Search Engine</div><div class="set-sub">Default search in Browser</div></div>
                <select class="chat-select s-eng">
                  ${Object.entries(engines).map(([k, v]) => `<option value="${k}" ${st.searchEngine === k ? 'selected' : ''}>${v.name}</option>`).join('')}
                </select>
              </div>
              <div class="set-row">
                <div><div class="set-label">Browser Identity</div><div class="set-sub">Mirror real fingerprint or disguise</div></div>
                <div class="set-seg" data-field="browserIdentity">
                  <button type="button" data-val="mirror" class="${st.browserIdentity === 'mirror' ? 'active' : ''}">Mirror</button>
                  <button type="button" data-val="disguise" class="${st.browserIdentity === 'disguise' ? 'active' : ''}">Disguise</button>
                </div>
              </div>
              <div class="set-row set-row-col">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <div class="set-label">User Agent</div>
                  <select class="chat-select s-ua">
                    <option value="auto" ${st.userAgent === 'auto' ? 'selected' : ''}>Auto</option>
                    <option value="chrome_win" ${st.userAgent === 'chrome_win' ? 'selected' : ''}>Chrome 131 — Windows</option>
                    <option value="chrome_mac" ${st.userAgent === 'chrome_mac' ? 'selected' : ''}>Chrome 131 — macOS</option>
                    <option value="firefox_win" ${st.userAgent === 'firefox_win' ? 'selected' : ''}>Firefox 133 — Windows</option>
                    <option value="safari_mac" ${st.userAgent === 'safari_mac' ? 'selected' : ''}>Safari 18 — macOS</option>
                    <option value="chrome_android" ${st.userAgent === 'chrome_android' ? 'selected' : ''}>Chrome 131 — Android</option>
                    <option value="custom" ${st.userAgent === 'custom' ? 'selected' : ''}>Custom</option>
                  </select>
                </div>
                <input type="text" class="wos-input s-ua-custom" placeholder="Mozilla/5.0 (...)" value="${escA(st.customUserAgent)}" ${st.userAgent === 'custom' ? '' : 'hidden'} />
              </div>
              <div class="set-row">
                <div><div class="set-label">Ad Blocker</div><div class="set-sub">Block ads & trackers in proxied pages</div></div>
                <button type="button" class="wos-btn ${st.adblock ? 'wos-btn-primary' : ''} s-adb">${st.adblock ? 'On' : 'Off'}</button>
              </div>
              <div class="set-row">
                <div><div class="set-label">Catch Popups in Proxy</div><div class="set-sub">Intercept window.open & _blank links</div></div>
                <button type="button" class="wos-btn ${st.catchPopups ? 'wos-btn-primary' : ''} s-pop">${st.catchPopups ? 'On' : 'Off'}</button>
              </div>
              <div class="set-row">
                <div><div class="set-label">Tab Holding (Save Tabs)</div><div class="set-sub">Restore open browser tabs on reload</div></div>
                <button type="button" class="wos-btn ${st.holdTabs ? 'wos-btn-primary' : ''} s-hold">${st.holdTabs ? 'On' : 'Off'}</button>
              </div>
            </div>

            <div class="set-title" style="margin-top:16px;">Relay server</div>
            <div class="set-group">
              <div class="set-row"><div><div class="set-label">Pick the fastest by itself</div><div class="set-sub">Pages reach you through a relay. These are free, public and run by other people. The one you use can see your IP address and which sites you open, but not what\u2019s on pages that use https.</div></div><button type="button" class="wos-btn s-wisp-auto">${st.wispUrl ? 'Off' : 'On'}</button></div>
              <div class="set-row set-row-col">
                <div class="wisp-list"></div>
                <div style="display:flex;gap:8px;margin-top:4px;">
                  <input type="text" class="wos-input s-wisp-custom" style="flex:1;" placeholder="Your own server: wss://" />
                  <button type="button" class="wos-btn wos-btn-primary s-wisp-use">Use</button>
                </div>
              </div>
            </div>

            <div class="set-title" style="margin-top:16px;">Experimental</div>
            <div class="set-group">
              ${EXP_ITEMS.map(([key, title, sub]) => `
                <div class="set-row">
                  <div><div class="set-label">${title}</div><div class="set-sub">${sub}</div></div>
                  <button type="button" class="wos-btn ${exp[key] ? 'wos-btn-primary' : ''} s-exp-btn" data-exp="${key}" ${key === 'blockWebRtc' ? 'disabled title="Always on in privacy-safe mode"' : ''}>${exp[key] ? 'On' : 'Off'}</button>
                </div>
              `).join('')}
            </div>
          `;

          const listEl = paneEl.querySelector('.wisp-list');
          const renderWispList = () => {
            listEl.innerHTML = '';
            if (!wispUrls.length) {
              listEl.textContent = 'No servers configured.';
              return;
            }
            wispUrls.forEach(u => {
              const row = document.createElement('button'), known = (window.__halcyonStandalone?.relays || []).find(r => r.url === u), ms = wispLatencies.get(u);
              row.type = 'button'; row.className = 'wisp-row' + (u === (st.wispUrl || activeWisp) ? ' active' : ''); row.style.textAlign = 'left';
              row.innerHTML = '<span><b></b><small></small></span><span></span>'; row.querySelector('b').textContent = known?.name || 'Your server'; row.querySelector('small').textContent = u.replace(/^wss?:\/\//, '').replace(/\/$/, '') + (known && known.by !== known.name ? `, by ${known.by}` : ''); row.lastChild.textContent = ms === undefined ? '' : ms < 0 ? 'No answer' : `${ms} ms`; row.lastChild.style.color = ms > 0 ? 'var(--ok)' : 'var(--err)';
              row.addEventListener('click', () => { window.__halcyonStandalone?.setWispUrl?.(u); window.HalcyonState.set({ wispUrl: u }); window.HalcyonState.toast(`Using ${known?.name || 'your server'}`); renderPane(); });
              listEl.appendChild(row);
            });
          };
          renderWispList();
          paneEl.querySelector('.s-wisp-auto').addEventListener('click', () => { if (st.wispUrl) { window.HalcyonState.set({ wispUrl: '' }); window.__halcyonStandalone?.autoWisp?.(); } else { window.HalcyonState.set({ wispUrl: activeWisp }); window.__halcyonStandalone?.setWispUrl?.(activeWisp); } renderPane(); });
          Promise.all(wispUrls.filter(u => !wispLatencies.has(u)).map(u => new Promise(res => { const t = performance.now(); let w; const end = ms => { clearTimeout(k); wispLatencies.set(u, ms); try { w?.close(); } catch { } res(); }, k = setTimeout(() => end(-1), 5000); try { w = new WebSocket(u); w.onopen = () => end(Math.round(performance.now() - t)); w.onerror = () => end(-1); } catch { end(-1); } }))).then(l => { if (l.length && listEl.isConnected) renderWispList(); });

          paneEl.querySelector('.s-wisp-use').addEventListener('click', () => {
            const u = paneEl.querySelector('.s-wisp-custom').value.trim();
            if (!/^wss:\/\//i.test(u)) return window.HalcyonState.toast('Must start with wss://');
            // Selecting a server is an explicit user action. It will receive your connection IP.
            window.__halcyonStandalone?.setWispUrl?.(u);
            window.__HALCYON_WISP_URL = u;
            window.HalcyonState.set({ wispUrl: u });
            renderPane();
          });
          paneEl.querySelector('.s-eng').addEventListener('change', e => window.HalcyonState.set({ searchEngine: e.target.value }));
          paneEl.querySelector('.s-ua').addEventListener('change', e => { window.HalcyonState.set({ userAgent: e.target.value }); renderPane(); });
          paneEl.querySelector('.s-ua-custom').addEventListener('change', e => window.HalcyonState.set({ customUserAgent: e.target.value.trim() }));
          paneEl.querySelector('.s-adb').addEventListener('click', () => { window.HalcyonState.set({ adblock: !st.adblock }); renderPane(); });
          paneEl.querySelector('.s-pop').addEventListener('click', () => { window.HalcyonState.set({ catchPopups: !st.catchPopups }); renderPane(); });
          paneEl.querySelector('.s-hold').addEventListener('click', () => { window.HalcyonState.set({ holdTabs: !st.holdTabs }); renderPane(); });
          paneEl.querySelectorAll('.s-exp-btn').forEach(b => {
            b.addEventListener('click', () => {
              const k = b.dataset.exp;
              if (k === 'blockWebRtc') return;
              const nextExp = { ...exp, [k]: !exp[k] };
              window.HalcyonState.set({ expFlags: nextExp });
              renderPane();
            });
          });
          paneEl.querySelectorAll('.set-seg button').forEach(b => {
            b.addEventListener('click', () => { window.HalcyonState.set({ [b.parentElement.dataset.field]: b.dataset.val }); renderPane(); });
          });
        }

        else if (activeTab === 'cloaking') {
          const presets = window.HalcyonState.CLOAK_PRESETS;
          paneEl.innerHTML = `
            <div class="set-title">Tab Cloaking</div>
            <div class="set-group">
              <div class="set-row">
                <div><div class="set-label">Tab Preset</div><div class="set-sub">Disguise browser tab title and icon</div></div>
                <select class="chat-select s-cloak">
                  ${presets.map(p => `<option value="${p.id}" ${st.cloakPreset === p.id ? 'selected' : ''}>${p.name}</option>`).join('')}
                </select>
              </div>
              <div class="set-row set-row-col">
                <div class="set-label">Custom Tab Title & Favicon URL</div>
                <div style="display:flex;gap:8px;">
                  <input type="text" class="wos-input s-ctitle" style="flex:1;" placeholder="Custom title" value="${escA(st.cloakTitle)}" />
                  <input type="text" class="wos-input s-cicon" style="flex:1;" placeholder="Favicon URL" value="${escA(st.cloakIcon)}" />
                  <button type="button" class="wos-btn wos-btn-primary s-csave">Apply</button>
                </div>
              </div>
              <div class="set-row">
                <div><div class="set-label">Auto Cloak on Open</div><div class="set-sub">Clicking Continue or pressing Enter on the lock screen automatically opens Halcyon in about:blank or Blob</div></div>
                <div class="set-seg s-auto-cloak">
                  <button type="button" data-val="off" class="${(st.autoCloakMode || 'off') === 'off' ? 'active' : ''}">Off</button>
                  <button type="button" data-val="blank" class="${st.autoCloakMode === 'blank' ? 'active' : ''}">about:blank</button>
                  <button type="button" data-val="blob" class="${st.autoCloakMode === 'blob' ? 'active' : ''}">Blob</button>
                </div>
              </div>
              <div class="set-row">
                <div><div class="set-label">Open Cloaked Tab Now</div><div class="set-sub">Immediately launch Halcyon inside a cloaked tab</div></div>
                <div style="display:flex;gap:8px;">
                  <button type="button" class="wos-btn wos-btn-primary s-blank">about:blank</button>
                  <button type="button" class="wos-btn s-blob">Blob</button>
                </div>
              </div>
              <div class="set-row">
                <div><div class="set-label">Panic Key</div><div class="set-sub">Instant redirect when pressed outside inputs</div></div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="wos-btn mono s-pkey">${escA(st.panicKey || 'Off')}</button>
                  <button type="button" class="wos-btn s-pclr">Clear</button>
                </div>
              </div>
              <div class="set-row set-row-col">
                <div class="set-label">Redirect URL</div>
                <div style="display:flex;gap:8px;">
                  <input type="text" class="wos-input s-predir" style="flex:1;" value="${escA(st.panicRedirect || 'https://www.google.com')}" />
                  <button type="button" class="wos-btn s-psave">Save</button>
                </div>
              </div>
            </div>
          `;
          paneEl.querySelector('.s-cloak').addEventListener('change', e => {
            window.HalcyonState.set({ cloakPreset: e.target.value, cloakTitle: '', cloakIcon: '' });
            window.HalcyonState.toast('Tab cloak updated');
            renderPane();
          });
          paneEl.querySelector('.s-csave').addEventListener('click', () => {
            window.HalcyonState.set({ cloakTitle: paneEl.querySelector('.s-ctitle').value.trim(), cloakIcon: paneEl.querySelector('.s-cicon').value.trim() });
            window.HalcyonState.toast('Custom cloak applied');
          });
          paneEl.querySelectorAll('.s-auto-cloak button').forEach(b => {
            b.addEventListener('click', () => {
              window.HalcyonState.set({ autoCloakMode: b.dataset.val });
              window.HalcyonState.toast(b.dataset.val === 'off' ? 'Auto cloak turned off' : `Auto cloak set to ${b.dataset.val === 'blob' ? 'Blob' : 'about:blank'}`);
              renderPane();
            });
          });
          paneEl.querySelector('.s-blank').addEventListener('click', () => window.HalcyonState.openInAboutBlank());
          paneEl.querySelector('.s-blob').addEventListener('click', () => window.HalcyonState.openInBlob());
          const pBtn = paneEl.querySelector('.s-pkey');
          pBtn.addEventListener('click', () => {
            pBtn.textContent = 'Press key…';
            const rec = ev => { ev.preventDefault(); window.removeEventListener('keydown', rec, true); if (ev.key !== 'Escape') window.HalcyonState.set({ panicKey: ev.key }); renderPane(); };
            window.addEventListener('keydown', rec, true);
          });
          paneEl.querySelector('.s-pclr').addEventListener('click', () => { window.HalcyonState.set({ panicKey: '' }); renderPane(); });
          paneEl.querySelector('.s-psave').addEventListener('click', () => {
            window.HalcyonState.set({ panicRedirect: paneEl.querySelector('.s-predir').value.trim() || 'https://www.google.com' });
            window.HalcyonState.toast('Redirect saved');
          });
        }

        else if (activeTab === 'ai') {
          paneEl.innerHTML = `
            <div class="set-title">Halcyon AI</div>
            <div class="set-group">
              <div class="set-row"><div><div class="set-label">Runs on Surge</div><div class="set-sub">Surge is Itsuki\u2019s Chat Hub\u2019s own AI. No key or sign-up. Everyone shares its daily limit, and your messages go through its server to Groq, which runs the models.</div></div><span class="dim s-ai-up">Checking\u2026</span></div>
              <div class="set-row"><div class="set-label">Model</div><select class="chat-select s-ai-model">${window.HalcyonAI.MODELS.map(m => `<option value="${m.id}" ${m.id === window.HalcyonAI.model ? 'selected' : ''}>${m.label}</option>`).join('')}</select></div>
              <div class="set-row set-row-col">
                <div><div class="set-label">Instructions</div><div class="set-sub">What the AI should always keep in mind. Leave it empty for the usual behaviour.</div></div>
                <textarea class="wos-input s-ai-inst" style="height:80px;padding:8px 10px;resize:vertical;">${escA(st.aiInstructions)}</textarea>
              </div>
              <div class="set-row"><span></span><button type="button" class="wos-btn wos-btn-primary s-ai-save">Save</button></div>
            </div>
          `;
          window.HalcyonAI.test().then(r => { const n = paneEl.querySelector('.s-ai-up'); if (n) { n.textContent = !r.ok ? 'Can\u2019t reach it' : r.backup ? 'Working (backup server)' : 'Working'; n.style.color = r.ok ? 'var(--ok)' : 'var(--err)'; } });
          paneEl.querySelector('.s-ai-model').addEventListener('change', e => window.HalcyonState.set({ aiModel: e.target.value }));
          paneEl.querySelector('.s-ai-save').addEventListener('click', () => {
            window.HalcyonState.set({ aiInstructions: paneEl.querySelector('.s-ai-inst').value.trim() });
            window.HalcyonState.toast('Saved');
          });
        }

        else if (activeTab === 'data') {
          const sessStats = window.__halcyonStandalone?.getSessionStats?.() || { cookies: 0, domains: 0 };
          const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
          paneEl.innerHTML = `
            <div class="set-title" style="margin-top:4px;">Privacy &amp; Local Data</div>
            <div class="set-group">
              <div class="set-row set-row-col">
                <div class="set-label">Where your things are</div>
                <div class="set-sub">${window.HalcyonAccount.info().signedIn ? 'In your account, encrypted on this device before they\u2019re sent. Browser cookies, the wallpaper picture you uploaded and songs you didn\u2019t save to your account stay on this device.' : 'You\u2019re a guest, so your files, notes and settings are in this browser only.'}</div>
              </div>
              <div class="set-row">
                <div>
                  <div class="set-label">Browser Session &amp; Cookies</div>
                  <div class="set-sub">Exports can contain active website logins. Keep the file private.</div>
                </div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="wos-btn s-sess-exp">Export</button>
                  <button type="button" class="wos-btn s-sess-imp">Import</button>
                  <input type="file" class="s-sess-file" accept=".json,application/json" hidden />
                  <button type="button" class="wos-btn wos-btn-danger s-sess-clr">Clear</button>
                </div>
              </div>
              <div class="set-row">
                <div><div class="set-label">Full Local Backup</div><div class="set-sub">Settings, notes, chats, playlists, and game saves</div></div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="wos-btn s-exp">Export</button>
                  <button type="button" class="wos-btn s-imp">Import</button>
                  <input type="file" class="s-imp-file" accept=".json,application/json" hidden />
                </div>
              </div>
              <div class="set-row">
                <div><div class="set-label">Clear Game Cache &amp; Saves</div><div class="set-sub">Refresh game catalog and clear saved game data</div></div>
                <button type="button" class="wos-btn wos-btn-danger s-clr-g">Clear</button>
              </div>
            </div>

            <div class="set-group">
              <div class="set-row"><div class="set-label">Lock Screen</div><button type="button" class="wos-btn s-lock">Lock</button></div>
              <div class="set-row"><div class="set-label">Reset Preferences</div><button type="button" class="wos-btn wos-btn-danger s-reset">Reset</button></div>
            </div>
          `;

          paneEl.querySelector('.s-sess-exp')?.addEventListener('click', () => {
            const data = window.__halcyonStandalone?.exportSession?.() || { v: 1, cookies: [], storage: {} };
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'halcyon-session.json'; a.click(); URL.revokeObjectURL(a.href);
          });
          const sessFile = paneEl.querySelector('.s-sess-file');
          paneEl.querySelector('.s-sess-imp')?.addEventListener('click', () => sessFile?.click());
          sessFile?.addEventListener('change', async () => {
            const f = sessFile.files?.[0];
            if (!f) return;
            try {
              const res = window.__halcyonStandalone?.importSession?.(JSON.parse(await f.text())) || { cookies: 0 };
              window.HalcyonState.toast(`Imported ${res.cookies || 0} cookies`);
              renderPane();
            } catch { window.HalcyonState.toast('Invalid session file'); }
          });
          paneEl.querySelector('.s-sess-clr')?.addEventListener('click', async () => {
            if (!(await window.HalcyonDialog.confirm({ title: 'Clear Browser Session', message: 'This signs you out of every site you opened in the Halcyon browser.', okText: 'Clear', danger: true }))) return;
            window.__halcyonStandalone?.clearSession?.();
            window.HalcyonState.toast('Browser cookies & session cleared');
            renderPane();
          });

          paneEl.querySelector('.s-exp')?.addEventListener('click', () => {
            const blob = new Blob([window.HalcyonState.exportData()], { type: 'application/json' });
            const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'halcyon-backup.json'; a.click(); URL.revokeObjectURL(a.href);
          });
          const impF = paneEl.querySelector('.s-imp-file');
          paneEl.querySelector('.s-imp')?.addEventListener('click', () => impF?.click());
          impF?.addEventListener('change', () => {
            const f = impF.files?.[0];
            if (!f) return;
            const rd = new FileReader();
            rd.onload = () => { try { window.HalcyonState.importData(String(rd.result || '')); window.HalcyonState.toast('Backup imported'); renderPane(); } catch { window.HalcyonState.toast('Invalid JSON'); } };
            rd.readAsText(f);
          });
          paneEl.querySelector('.s-clr-g')?.addEventListener('click', async () => {
            if (!(await window.HalcyonDialog.confirm({ title: 'Clear Game Saves', message: 'Your saved game progress and favourites will be deleted. This can\u2019t be undone.', okText: 'Delete', danger: true }))) return;
            window.HalcyonState.clearData('hal.g');
            window.HalcyonState.toast('Cleared game cache & saves');
          });

          paneEl.querySelector('.s-lock').addEventListener('click', () => window.HalcyonState.emit('os:lock'));
          paneEl.querySelector('.s-reset').addEventListener('click', async () => {
            if (!(await window.HalcyonDialog.confirm({ title: 'Reset Preferences', message: 'Put every setting back to its default? This also removes your saved AI key. Notes, files, playlists and pinned web apps stay.', okText: 'Reset', danger: true }))) return;
            window.HalcyonState.resetAll(); renderPane();
          });
        }
      }

      let shownTab = '';
      function render() { renderNav(); renderPane(); if (shownTab !== activeTab) { shownTab = activeTab; paneEl.scrollTop = 0; } }
      render();
      return {
        onParams(p) { if (p && p.tab) { activeTab = p.tab; render(); } },
        cleanup() { }
      };
    }
  });
})();

