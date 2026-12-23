
(() => {
  'use strict';

  let cachedBrowserHtml = '';
  let decompressPromise = null;

  async function getBrowserHtml() {
    if (cachedBrowserHtml) return cachedBrowserHtml;
    if (!window.__WAVED_BROWSER_GZ_B64) return '';
    if (!decompressPromise) {
      decompressPromise = (async () => {
        const bin = atob(window.__WAVED_BROWSER_GZ_B64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const ds = new DecompressionStream('gzip');
        const stream = new Blob([bytes]).stream().pipeThrough(ds);
        const text = await new Response(stream).text();
        cachedBrowserHtml = text;
        return text;
      })();
    }
    return decompressPromise;
  }

  window.WavedBrowserHtml = { get: getBrowserHtml };

  window.WavedWM.registerApp({
    id: 'browser',
    name: 'Browser',
    short: 'Browser',
    title: 'Browser',
    width: 1120,
    height: 700,
    mount(container, win, opts = {}) {
      container.innerHTML = `
        <div class="browser-stage" style="flex:1;min-height:0;background:transparent;">
          <iframe class="browser-frame b-update-frame" data-win-id="${win.id}" style="background:transparent;"
            allow="accelerometer *; autoplay *; clipboard-read *; clipboard-write *; encrypted-media *; fullscreen *; gyroscope *; picture-in-picture *; web-share *; cross-origin-isolated"
            allowfullscreen></iframe>
        </div>
      `;

      const frame = container.querySelector('.b-update-frame');
      let pendingUrl = opts?.url || '';
      let pendingGame = opts?.game || null;
      let frameReady = false;

      if (window.__wavedStandalone?.warmup) {
        try { window.__wavedStandalone.warmup(); } catch { }
      }

      const sendToBrowser = (msg) => {
        try { frame.contentWindow?.postMessage(msg, '*'); } catch { }
      };

      const pushExpFlags = () => {
        const flags = window.WavedState?.get?.('expFlags');
        if (flags && typeof flags === 'object') {
          sendToBrowser({ type: 'sodium:exp-flags', flags });
        }
      };

      frame.addEventListener('load', () => {
        frameReady = true;
        pushExpFlags();
        if (pendingGame) {
          const g = pendingGame;
          pendingGame = null;
          setTimeout(() => sendToBrowser({ type: 'sodium:launch-game', game: g }), 260);
        }
        if (pendingUrl) {
          const u = pendingUrl;
          pendingUrl = '';
          setTimeout(() => sendToBrowser({ type: 'sodium:navigate', url: u }), 260);
        }
      });

      const unsubState = window.WavedState.on('change', () => {
        if (frameReady) pushExpFlags();
      });

      if (window.__WAVED_BROWSER_GZ_B64) {
        getBrowserHtml().then(html => {
          if (html && frame.isConnected) frame.srcdoc = html;
        }).catch(() => {
          if (frame.isConnected) frame.src = './WavedOS/browser-update.html';
        });
      } else {
        frame.src = './browser-update.html';
      }

      return {
        onParams(p) {
          if (p && p.game) {
            if (frameReady) sendToBrowser({ type: 'sodium:launch-game', game: p.game });
            else pendingGame = p.game;
          }
          if (p && p.url) {
            if (frameReady) sendToBrowser({ type: 'sodium:navigate', url: p.url });
            else pendingUrl = p.url;
          }
        },
        cleanup() {
          unsubState();
          try { frame.srcdoc = ''; frame.src = 'about:blank'; } catch { }
        }
      };
    }
  });
})();

