// Chat Hub's window. chathub.html is the auto-update page: it fetches the newest Chat Hub from GitHub and swaps in new builds by itself.
// To change it, replace chathub.html and run build_loader.py (it copies the page into js/25-chathub-page.js). This file frames it and shows a cover while it loads.
(() => {
  'use strict';

  const LINK = window.__halcyonLink; delete window.__halcyonLink;
  const BIRD = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M2.500 8.400 10.100 6.700C11.200 4.700 13.200 3.500 15.500 3.500c3.300 0 5.900 2.600 5.900 5.900 0 5.500-4.700 8.700-9.600 11.300.6-2.600.4-4.600-.6-6.300-.9-1.600-1.400-3-1.200-4.400L2.500 8.400ZM15.600 6.700a1.150 1.150 0 1 0 0 2.300 1.150 1.150 0 0 0 0-2.300Z"/></svg>';
  const CHAT = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 9h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 3v-3H8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z" fill="#fff"/><g fill="#5865f2"><circle cx="12" cy="15" r="1.600"/><circle cx="16" cy="15" r="1.600"/><circle cx="20" cy="15" r="1.600"/></g></svg>';

  window.HalcyonWM.registerApp({
    id: 'ich',
    name: 'Chat Hub',
    short: 'Chat',
    title: 'Chat Hub',
    width: 1020,
    height: 650,
    mount(container, win, opts = {}) {
      container.innerHTML = `<div class="ich-wrap"><iframe class="browser-frame ich-frame" title="Chat Hub"
        allow="camera; microphone; display-capture; autoplay; fullscreen; clipboard-read; clipboard-write; picture-in-picture; screen-wake-lock" allowfullscreen></iframe>
        <div class="ich-cover" role="status"><div class="ich-pair"><span class="a">${BIRD}</span><i></i><i></i><i></i><span class="b">${CHAT}</span></div><b>Chat Hub</b><p>Opening\u2026</p><div class="ich-line"><u></u></div></div></div>`;
      // the page goes in as srcdoc, not a file: opened as file://, a browser won't let two files talk to each other
      const frame = container.querySelector('.ich-frame'), cover = container.querySelector('.ich-cover'), say = cover.querySelector('p'), line = cover.querySelector('u');
      let open = false, t0 = Date.now(), timer = 0, use = 'dark', looks = 0; const moving = () => document.documentElement.classList.contains('wm-dragging');
      let last = '', soon = 0;
      const reveal = () => { if (open) return; open = true; cover.classList.add('off'); frame.classList.add('on'); setTimeout(() => cover.remove(), 700); };
      // Chat Hub draws its own glass (it knows it's in Halcyon). Here: keep the loader page between us see-through, and show our cover until it's ready.
      function sync() {
        if (Date.now() - t0 > 30000) reveal();
        try {
          const outer = frame.contentDocument; if (frame.contentWindow.HalcyonICHLink !== LINK) frame.contentWindow.HalcyonICHLink = LINK;   // given to this frame only, never put on Halcyon's own window
          const inner = outer.querySelector('iframe'), doc = inner?.contentDocument;
          if (!open || looks++ % 5 === 0) use = /^(only )?light$/.test(doc?.documentElement ? inner.contentWindow.getComputedStyle(doc.documentElement).colorScheme : 'dark') ? 'light' : 'dark';   // asking makes the browser finish all pending styling, so only now and then   // a frame is only see-through when both sides use the same scheme
          if (frame.style.colorScheme !== use) frame.style.colorScheme = use;
          let el = outer.getElementById('halcyon-clear'); if (!el) { el = outer.createElement('style'); el.id = 'halcyon-clear'; outer.head.appendChild(el); }
          const css = `html{color-scheme:${use}!important}html,body,iframe{background:transparent!important}iframe{color-scheme:${use}!important}`; if (el.textContent !== css) el.textContent = css;
          const retry = outer.getElementById('retry'); if (retry && !retry.hidden) reveal();
          if (!doc?.body) return;
          if (doc.title && doc.title !== last) win.setTitle(last = doc.title);
          if (open) return;
          const c = doc.body.classList, boot = doc.getElementById('boot'), text = boot?.querySelector('p')?.textContent.trim() || '';
          if (c.contains('ready') || c.contains('auth-ready') || boot?.querySelector('button, .boot-err') || (!boot && doc.readyState === 'complete' && doc.getElementById('app')?.children.length)) return reveal();
          const pct = +(/(\d+)%/.exec(text) || [])[1] || 0; if (pct) line.style.width = pct + '%'; else if (/connect|sign/i.test(text)) line.style.width = '100%';
          say.textContent = /connect/i.test(text) ? 'Connecting\u2026' : /sign/i.test(text) ? 'Signing you in\u2026' : pct ? `Loading ${pct}%` : 'Opening\u2026';
        } catch { }
      }
      frame.addEventListener('load', sync);
      const loop = () => { if (!moving()) sync(); timer = setTimeout(loop, open ? 1200 : 120); };
      // one linked account: Chat Hub logs in with it. Several: ask which one first.
      const start = () => { if (container.isConnected) { t0 = Date.now(); frame.srcdoc = window.__CHATHUB_PAGE; loop(); } };
      window.HalcyonLinks.list().then(async list => {
        if (opts.fresh || !window.HalcyonAccount.info().signedIn || !list.length) return start();
        if (list.length === 1) { if (!list[0].active) await window.HalcyonLinks.choose(list[0].email); return start(); }
        const pick = document.createElement('div'); pick.className = 'ich-pick'; pick.innerHTML = '<h2>Who\u2019s chatting?</h2>'; const kids = [...cover.children]; cover.replaceChildren(pick);
        const go = async fn => { cover.replaceChildren(...kids); await fn(); start(); };
        for (const x of [...list].sort((a, b) => b.active - a.active)) { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = window.HalcyonGate.avatar({ name: x.username, color: '#5865f2' }) + '<span></span>'; b.lastChild.textContent = x.username; b.onclick = () => go(() => window.HalcyonLinks.choose(x.email)); pick.appendChild(b); }
        const other = document.createElement('button'); other.type = 'button'; other.className = 'alt'; other.textContent = 'Use another account'; other.onclick = () => go(() => window.HalcyonLinks.another()); pick.appendChild(other); pick.querySelector('button').focus();
      }).catch(start);
      const off = window.HalcyonState.on('change', () => { clearTimeout(soon); soon = setTimeout(sync, 150); });
      return { cleanup() { clearTimeout(timer); clearTimeout(soon); off(); frame.srcdoc = ''; } };
    }
  });
})();
