
window.HalcyonControlCenter = (() => {
  'use strict';

  let open = false;
  let showWispList = false;
  let lastVolume = 0.85;
  let lastNotifiedTrackId = '';

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function fmtRel(ms) {
    const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (sec < 10) return 'just now';
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m`;
    return `${Math.floor(min / 60)}h`;
  }

  async function pingWisp(url) {
    const start = performance.now();
    return new Promise(resolve => {
      let done = false;
      const finish = ms => { if (!done) { done = true; resolve(ms); } };
      const timer = setTimeout(() => { try { ws.close(); } catch { } finish(-1); }, 3000);
      let ws;
      try {
        ws = new WebSocket(url);
        ws.onopen = () => { clearTimeout(timer); const ms = Math.round(performance.now() - start); try { ws.close(); } catch { } finish(ms); };
        ws.onerror = () => { clearTimeout(timer); finish(-1); };
      } catch { clearTimeout(timer); finish(-1); }
    });
  }

  function getAudioVol() {
    const a = window.HalcyonMusic?.audio;
    if (!a) return 0.85;
    return a.muted ? 0 : (Number.isFinite(a.volume) ? a.volume : 0.85);
  }

  function setAudioVol(v) {
    const clamped = Math.max(0, Math.min(1, Number(v) || 0));
    if (clamped > 0.01) lastVolume = clamped;
    const m = window.HalcyonMusic;
    if (m?.setVolume) m.setVolume(clamped);
    else if (m?.audio) m.audio.volume = clamped;
    if (m?.audio) m.audio.muted = clamped <= 0.001;
  }

  function render() {
    const panel = document.getElementById('control-center');
    const trigger = document.getElementById('btn-control-center');
    const dndBadge = document.getElementById('tb-dnd-ico');
    const st = window.HalcyonState.get();
    if (dndBadge) dndBadge.hidden = !st.dnd;
    if (trigger) trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!panel) return;
    panel.hidden = !open;
    if (!open) return;
    const keep = panel.scrollTop;
    requestAnimationFrame(() => { panel.scrollTop = keep; });

    const I = window.HalcyonIcons;
    const stage = window.HalcyonStage?.getConfig?.() || {};
    const stageOn = !!(stage.player || stage.lights);
    const side = stage.queueSide === 'right' ? 'Right' : 'Left';
    const glassMap = { clear: 'Clear', balanced: 'Frosted', solid: 'Solid' };
    const glassLabel = glassMap[st.glass] || 'Clear';
    const vol = Math.round(getAudioVol() * 100);

    const mst = window.HalcyonMusic?.getState?.() || null;
    const curTrack = mst?.track || null;

    const wispPool = window.__halcyonStandalone?.getWispPool?.() || (Array.isArray(window.__HALCYON_WISP_URLS) ? window.__HALCYON_WISP_URLS : []);
    const activeWisp = st.wispUrl || window.__halcyonStandalone?.getWispUrl?.() || window.__HALCYON_WISP_URL || wispPool[0] || '';
    const latencies = window.__HALCYON_WISP_LATENCIES instanceof Map ? window.__HALCYON_WISP_LATENCIES : new Map();
    const activeMs = latencies.get(activeWisp);
    const activeHost = activeWisp ? activeWisp.replace(/^wss?:\/\//, '').replace(/\/.*$/, '') : 'Auto';

    const notifs = window.HalcyonState.getNotifications?.() || [];

    panel.innerHTML = `
      <div class="cc-grid">
        <button type="button" class="cc-tile ${stageOn ? 'on' : ''}" data-cc="stage">
          <span class="cc-tile-ico">${I.app('stage')}</span>
          <span class="cc-tile-meta"><b>Stage</b><span>${stageOn ? 'Active' : 'Off'}</span></span>
        </button>
        <button type="button" class="cc-tile on" data-cc="side">
          <span class="cc-tile-ico">${I.ui('sidebar')}</span>
          <span class="cc-tile-meta"><b>Queue Side</b><span>${side}</span></span>
        </button>
        <button type="button" class="cc-tile ${st.dnd ? 'on' : ''}" data-cc="dnd">
          <span class="cc-tile-ico">${I.ui('moon')}</span>
          <span class="cc-tile-meta"><b>Focus</b><span>${st.dnd ? 'Do Not Disturb' : 'Off'}</span></span>
        </button>
        <button type="button" class="cc-tile on" data-cc="glass">
          <span class="cc-tile-ico">${I.ui('sliders')}</span>
          <span class="cc-tile-meta"><b>Glass</b><span>${glassLabel}</span></span>
        </button>
      </div>

      <div class="cc-card cc-vol-card">
        <div class="cc-card-head">
          <span>Sound</span>
          <span class="mono cc-vol-pct">${vol}%</span>
        </div>
        <div class="cc-vol-row">
          <button type="button" class="cc-ico-btn cc-mute-btn" title="Mute / Unmute">${vol === 0 ? I.ui('volumeMute') : I.ui('volume')}</button>
          <input type="range" class="cc-slider cc-vol-slider" min="0" max="100" value="${vol}" aria-label="Volume" />
        </div>
      </div>

      ${curTrack ? `
        <div class="cc-card cc-media-card">
          <div class="cc-media-art">${curTrack.art ? `<img src="${esc(curTrack.art)}" alt="" onerror="this.remove()" />` : I.ui('music')}</div>
          <div class="cc-media-meta">
            <div class="cc-media-title">${esc(curTrack.title)}</div>
            <div class="cc-media-artist">${esc(curTrack.artist)}</div>
          </div>
          <div class="cc-media-ctrls">
            <button type="button" class="cc-ico-btn" data-cc-media="prev" title="Previous">${I.ui('prev')}</button>
            <button type="button" class="cc-ico-btn cc-play-bare" data-cc-media="toggle" title="Play / Pause">${mst.playing ? I.ui('pause') : I.ui('play')}</button>
            <button type="button" class="cc-ico-btn" data-cc-media="next" title="Next">${I.ui('next')}</button>
          </div>
        </div>
      ` : ''}

      <div class="cc-card cc-wisp-card">
        <div class="cc-card-head">
          <span style="display:flex;align-items:center;gap:6px;">${I.ui('globe')}<span>Wisp Proxy</span></span>
          <div style="display:flex;gap:5px;align-items:center;">
            <span class="cc-ping-pill ${activeMs > 0 ? 'ok' : activeMs < 0 ? 'err' : ''}">${activeMs > 0 ? activeMs + 'ms' : activeMs < 0 ? 'offline' : 'auto'}</span>
            <button type="button" class="cc-mini-btn" data-cc="ping-wisp">Ping</button>
            <button type="button" class="cc-mini-btn" data-cc="toggle-wisp">${showWispList ? 'Hide' : 'Switch'}</button>
          </div>
        </div>
        <div class="cc-wisp-active mono">${esc(activeHost)}</div>
        ${showWispList ? `
          <div class="cc-wisp-list">
            ${wispPool.slice(0, 8).map(u => {
              const ms = latencies.get(u);
              const host = u.replace(/^wss?:\/\//, '').replace(/\/.*$/, '');
              return `<button type="button" class="cc-wisp-opt ${u === activeWisp ? 'active' : ''}" data-wisp-url="${esc(u)}">
                <span class="mono">${esc(host)}</span>
                <span class="mono ${ms > 0 ? 'ok' : ms < 0 ? 'err' : 'dim'}">${ms > 0 ? ms + 'ms' : ms < 0 ? 'off' : '—'}</span>
              </button>`;
            }).join('')}
          </div>
        ` : ''}
      </div>

      <div class="cc-cloak-row">
        <button type="button" class="cc-pill-btn" data-cc="cloak-blank">${I.ui('eyeOff')}<span>about:blank</span></button>
        <button type="button" class="cc-pill-btn" data-cc="cloak-blob"><span>Blob</span></button>
        <button type="button" class="cc-pill-btn cc-panic" data-cc="panic"><span>Panic</span></button>
      </div>

      <div class="cc-card cc-notif-card">
        <div class="cc-card-head">
          <span style="display:flex;align-items:center;gap:6px;">${I.ui('bell')}<span>Notifications (${notifs.length})</span></span>
          ${notifs.length ? `<button type="button" class="cc-mini-btn" data-cc="clear-notifs">Clear</button>` : ''}
        </div>
        <div class="cc-notif-list">
          ${notifs.length
            ? notifs.slice(0, 6).map(n => `
              <div class="cc-notif-item">
                <div class="cc-notif-top">
                  <span class="cc-notif-t">${esc(n.title || 'Halcyon')}</span>
                  <span class="cc-notif-time">${fmtRel(n.time)}</span>
                </div>
                <div class="cc-notif-msg">${esc(n.text)}</div>
              </div>
            `).join('')
            : `<div class="cc-notif-empty">No recent notifications</div>`
          }
        </div>
      </div>
    `;

    const volSlider = panel.querySelector('.cc-vol-slider');
    const volPctEl = panel.querySelector('.cc-vol-pct');
    volSlider?.addEventListener('input', () => {
      const val = Number(volSlider.value);
      setAudioVol(val / 100);
      if (volPctEl) volPctEl.textContent = `${val}%`;
    });
    panel.querySelector('.cc-mute-btn')?.addEventListener('click', () => {
      const cur = getAudioVol();
      setAudioVol(cur > 0.01 ? 0 : (lastVolume || 0.85));
      render();
    });
  }

  function toggle(forceState) {
    open = typeof forceState === 'boolean' ? forceState : !open;
    render();
  }

  function close() {
    if (!open) return;
    open = false;
    render();
  }

  function init() {
    const panel = document.getElementById('control-center');
    const trigger = document.getElementById('btn-control-center');
    const ccIco = document.getElementById('tb-cc-ico');
    const dndIco = document.getElementById('tb-dnd-ico');
    if (ccIco) ccIco.innerHTML = window.HalcyonIcons.ui('controlCenter');
    if (dndIco) dndIco.innerHTML = window.HalcyonIcons.ui('moon');

    trigger?.addEventListener('click', e => {
      e.stopPropagation();

      document.querySelectorAll('.tb-dropdown').forEach(el => { el.hidden = true; });
      const ctx = document.getElementById('context-menu');
      if (ctx) ctx.hidden = true;
      toggle();
    });

    panel?.addEventListener('click', async e => {
      e.stopPropagation();
      const mediaBtn = e.target.closest('[data-cc-media]');
      if (mediaBtn) {
        const act = mediaBtn.dataset.ccMedia;
        if (act === 'prev') window.HalcyonMusic?.prev?.();
        else if (act === 'next') window.HalcyonMusic?.next?.();
        else if (act === 'toggle') window.HalcyonMusic?.toggle?.();
        setTimeout(render, 40);
        return;
      }

      const wispOpt = e.target.closest('[data-wisp-url]');
      if (wispOpt) {
        const u = wispOpt.dataset.wispUrl;
        window.__halcyonStandalone?.setWispUrl?.(u);
        window.HalcyonState.set({ wispUrl: u });
        window.HalcyonState.toast('Switched relay', { title: 'Browser' });
        render();
        return;
      }

      const actBtn = e.target.closest('[data-cc]');
      if (!actBtn) return;
      const act = actBtn.dataset.cc;
      const st = window.HalcyonState.get();

      if (act === 'stage') {
        const c = window.HalcyonStage?.getConfig?.() || {};
        const nextOn = !(c.player || c.lights);
        window.HalcyonStage?.setConfig?.({ player: nextOn, lights: nextOn });
        render();
      } else if (act === 'side') {
        const curSide = (window.HalcyonStage?.getConfig?.()?.queueSide || 'left');
        const nextSide = curSide === 'left' ? 'right' : 'left';
        window.HalcyonStage?.setConfig?.({ queueSide: nextSide, queue: true });
        render();
      } else if (act === 'dnd') {
        const nextDnd = !st.dnd;
        window.HalcyonState.set({ dnd: nextDnd });
        window.HalcyonState.toast(nextDnd ? 'Do Not Disturb enabled' : 'Do Not Disturb off', { force: true });
        render();
      } else if (act === 'glass') {
        const order = ['clear', 'balanced', 'solid'];
        const next = order[(order.indexOf(st.glass || 'clear') + 1) % order.length];
        window.HalcyonState.set({ glass: next });
        render();
      } else if (act === 'toggle-wisp') {
        showWispList = !showWispList;
        render();
      } else if (act === 'ping-wisp') {
        const pool = (window.__halcyonStandalone?.getWispPool?.() || window.__HALCYON_WISP_URLS || []).slice(0, 8);
        if (!(window.__HALCYON_WISP_LATENCIES instanceof Map)) window.__HALCYON_WISP_LATENCIES = new Map();
        actBtn.disabled = true;
        actBtn.textContent = '…';
        await Promise.all(pool.map(async u => { window.__HALCYON_WISP_LATENCIES.set(u, await pingWisp(u)); }));
        showWispList = true;
        render();
      } else if (act === 'cloak-blank') {
        close();
        window.HalcyonState.openInAboutBlank();
      } else if (act === 'cloak-blob') {
        close();
        window.HalcyonState.openInBlob();
      } else if (act === 'panic') {
        const redir = st.panicRedirect || 'https://www.google.com';
        location.replace(/^https?:\/\//i.test(redir) ? redir : 'https://' + redir);
      } else if (act === 'clear-notifs') {
        window.HalcyonState.clearNotifications();
        render();
      }
    });

    document.addEventListener('click', e => {
      if (!open) return;
      if (!e.target.closest('#control-center') && !e.target.closest('#btn-control-center')) close();
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && open) close();
    });

    window.HalcyonState.on('change', () => { if (!panel?.matches(':has(.cc-slider:active)')) render(); });
    window.HalcyonState.on('stage:change', () => { if (open) render(); });
    window.HalcyonState.on('notif:change', () => { if (open) render(); });
    window.HalcyonState.on('music:change', raw => {
      if (open) render();
      const ms = raw && raw.track !== undefined ? raw : window.HalcyonMusic?.getState?.();
      const cur = ms?.track;
      if (cur && ms?.playing && cur.id && cur.id !== lastNotifiedTrackId) {
        lastNotifiedTrackId = cur.id;
        window.HalcyonState.toast(`${cur.title} — ${cur.artist}`, { title: 'Now Playing', duration: 2800 });
      }
    });

    render();
  }

  return { init, toggle, close, render };
})();

