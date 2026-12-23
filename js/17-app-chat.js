
(() => {
  'use strict';

  const CHAT_STORE = 'wavedos.chat.v1';

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function renderMarkdown(raw) {
    let s = esc(raw);
    const blocks = [];
    s = s.replace(/```([\w-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
      const idx = blocks.length;
      blocks.push(
        `<div class="chat-codeblock">` +
        `<div class="chat-codehead"><span>${lang || 'code'}</span><button type="button" class="chat-codecopy">${window.WavedIcons.ui('copy')}<span>Copy</span></button></div>` +
        `<pre><code>${code.replace(/\n$/, '')}</code></pre></div>`
      );
      return `@@CODE${idx}@@`;
    });

    s = s
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

    const lines = s.split('\n');
    const out = [];
    let para = [], listType = '';

    const flush = () => { if (para.length) { out.push('<p>' + para.join('<br>') + '</p>'); para = []; } };
    const endList = () => { if (listType) { out.push(`</${listType}>`); listType = ''; } };

    for (const line of lines) {
      const hd = line.match(/^(#{1,4})\s+(.+)$/);
      if (hd) { flush(); endList(); out.push(`<h${Math.min(4, hd[1].length + 1)}>${hd[2]}</h${Math.min(4, hd[1].length + 1)}>`); continue; }
      const bq = line.match(/^&gt;\s?(.*)$/);
      if (bq) { flush(); endList(); out.push(`<blockquote>${bq[1]}</blockquote>`); continue; }
      const ul = line.match(/^\s*[-*]\s+(.+)$/);
      const ol = line.match(/^\s*\d+[.)]\s+(.+)$/);
      if (ul || ol) {
        flush();
        const type = ul ? 'ul' : 'ol';
        if (listType !== type) { endList(); out.push(`<${type}>`); listType = type; }
        out.push(`<li>${ul ? ul[1] : ol[1]}</li>`);
      } else if (!line.trim()) { flush(); endList(); }
      else if (/^@@CODE\d+@@$/.test(line.trim())) { flush(); endList(); out.push(line.trim()); }
      else { endList(); para.push(line); }
    }
    flush(); endList();
    return out.join('').replace(/@@CODE(\d+)@@/g, (_, n) => blocks[Number(n)] || '') || '<p></p>';
  }

  window.HalcyonMarkdown = renderMarkdown;

  function loadStore() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CHAT_STORE) || '{}');
      const chats = Array.isArray(parsed.chats) ? parsed.chats : [];
      // a reply that was cut off by a reload would stay "typing" forever
      chats.forEach(c => { c.messages = (c.messages || []).filter(m => !(m.streaming && !m.text)); c.messages.forEach(m => { delete m.streaming; delete m.status; }); });
      return { chats, activeId: parsed.activeId || null };
    } catch { return { chats: [], activeId: null }; }
  }

  function saveStore(data) {
    try { localStorage.setItem(CHAT_STORE, JSON.stringify(data)); } catch { }
  }

  window.WavedWM.registerApp({
    id: 'chat',
    name: 'Halcyon AI',
    short: 'Halcyon AI',
    title: 'Halcyon AI',
    width: 920,
    height: 610,
    mount(container, win) {
      const I = window.WavedIcons;
      const MODELS = window.WavedAI.MODELS;
      const store = loadStore();
      let filter = '', isSending = false, abortCtrl = null, railOpen = true;

      container.innerHTML = `
        <div class="chat-app">
          <aside class="chat-rail">
            <div class="chat-rail-head">
              <button type="button" class="wos-btn chat-new-btn">${I.ui('plus')}<span>New chat</span></button>
              <input type="text" class="wos-input chat-search" placeholder="Search" autocomplete="off" spellcheck="false" />
            </div>
            <div class="chat-list"></div>
          </aside>

          <section class="chat-main">
            <div class="chat-topbar">
              <div class="chat-topbar-left">
                <button type="button" class="wos-btn chat-toggle-rail" style="width:28px;padding:0;" title="Sidebar">${I.ui('sidebar')}</button>
                <select class="chat-select chat-model-sel" aria-label="Model">
                  ${MODELS.map(m => `<option value="${m.id}">${m.label}</option>`).join('')}
                </select>
              </div>
              <div class="chat-topbar-right">
                <button type="button" class="wos-btn chat-clear-btn" style="height:27px;">New</button>
              </div>
            </div>

            <div class="chat-scroll">
              <div class="chat-empty">
                <div class="chat-empty-atom">${I.app('chat')}</div>
                <div class="chat-empty-title">Halcyon AI</div>
                <div class="chat-empty-sub">Ask anything</div>
                <div class="chat-nokey" hidden><span>Add your own Gemini API key to start chatting. It stays in this browser.</span><button type="button" class="wos-btn wos-btn-primary chat-addkey">Add a key</button></div>
                <div class="chat-ideas">${['Explain a topic simply', 'Write a short story', 'Debug some code', 'Plan my week'].map(t => `<button type="button">${t}</button>`).join('')}</div>
              </div>
              <div class="chat-thread" hidden></div>
            </div>

            <div class="chat-composer-wrap">
              <div class="chat-composer">
                <textarea class="chat-textarea" rows="1" placeholder="Message…"></textarea>
                <button type="button" class="wos-btn chat-send-btn" aria-label="Send">${I.ui('send')}</button>
              </div>
            </div>
          </section>
        </div>
      `;

      const railEl = container.querySelector('.chat-rail');
      const listEl = container.querySelector('.chat-list');
      const searchEl = container.querySelector('.chat-search');
      const scrollEl = container.querySelector('.chat-scroll');
      const emptyEl = container.querySelector('.chat-empty');
      const threadEl = container.querySelector('.chat-thread');
      const modelSel = container.querySelector('.chat-model-sel');
      const taEl = container.querySelector('.chat-textarea');
      const sendBtn = container.querySelector('.chat-send-btn');

      modelSel.value = window.WavedState.get('aiModel') || MODELS[0].id;
      const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const getActive = () => store.chats.find(c => c.id === store.activeId) || null;

      function createChat() {
        const c = { id: uid(), title: 'New chat', messages: [], updatedAt: Date.now() };
        store.chats.unshift(c);
        store.activeId = c.id;
        saveStore(store);
        render();
        taEl.focus();
        return c;
      }

      function renderSidebar() {
        listEl.innerHTML = '';
        const q = filter.trim().toLowerCase();
        store.chats.filter(c => !q || (c.title || '').toLowerCase().includes(q)).forEach(c => {
          const row = document.createElement('div');
          row.className = 'chat-item' + (c.id === store.activeId ? ' active' : '');
          row.innerHTML = `<span class="chat-item-title"></span><button type="button" class="chat-item-del" title="Delete">${I.ui('trash')}</button>`;
          row.querySelector('.chat-item-title').textContent = c.title || 'New chat';
          row.addEventListener('click', () => { store.activeId = c.id; saveStore(store); render(); });
          row.querySelector('.chat-item-del').addEventListener('click', e => {
            e.stopPropagation();
            store.chats = store.chats.filter(x => x.id !== c.id);
            if (store.activeId === c.id) store.activeId = store.chats[0]?.id || null;
            saveStore(store);
            render();
          });
          listEl.appendChild(row);
        });
      }

      const syncKey = () => {
        const has = !!window.WavedAI.resolveKey();
        container.querySelector('.chat-nokey').hidden = has;
        container.querySelector('.chat-ideas').hidden = !has;
      };
      container.querySelector('.chat-addkey').addEventListener('click', () => window.WavedWM.open('settings', { tab: 'ai' }));
      container.querySelectorAll('.chat-ideas button').forEach(b => b.addEventListener('click', () => { taEl.value = b.textContent + ': '; taEl.focus(); }));
      const unsubKey = window.WavedState.on('change', syncKey);

      function renderThread() {
        const c = getActive();
        syncKey();
        if (!c || !c.messages.length) {
          emptyEl.hidden = false;
          threadEl.hidden = true;
          win.setTitle('Halcyon AI');
          return;
        }
        emptyEl.hidden = true;
        threadEl.hidden = false;
        win.setTitle(c.title || 'Halcyon AI');
        threadEl.innerHTML = '';

        c.messages.forEach((m, idx) => {
          const wrap = document.createElement('div');
          wrap.className = 'chat-msg ' + (m.role === 'user' ? 'chat-msg-user' : 'chat-msg-ai');
          if (m.streaming) wrap.dataset.streaming = '1';

          if (m.role === 'user') {
            wrap.innerHTML = `<div class="chat-user-bubble"></div>`;
            wrap.querySelector('.chat-user-bubble').textContent = m.text;
          } else {
            const body = document.createElement('div');
            body.className = 'chat-ai-body';
            if (m.text) {
              body.innerHTML = renderMarkdown(m.text);
              if (m.streaming) body.insertAdjacentHTML('beforeend', '<span class="chat-cursor"></span>');
            } else if (m.streaming) {
              body.innerHTML = `<div class="chat-status-line">${esc(m.status || '…')}<span class="chat-cursor"></span></div>`;
            }
            wrap.appendChild(body);

            if (!m.streaming && m.text) {
              const acts = document.createElement('div');
              acts.className = 'chat-msg-actions';

              const copyBtn = document.createElement('button');
              copyBtn.type = 'button';
              copyBtn.className = 'chat-mini-act';
              copyBtn.innerHTML = `${I.ui('copy')}<span>Copy</span>`;
              copyBtn.addEventListener('click', () => {
                navigator.clipboard?.writeText(m.text).catch(() => { });
                copyBtn.innerHTML = `${I.ui('check')}<span>Copied</span>`;
                setTimeout(() => { copyBtn.innerHTML = `${I.ui('copy')}<span>Copy</span>`; }, 1200);
              });
              acts.appendChild(copyBtn);

              if (idx === c.messages.length - 1 && !isSending) {
                const regenBtn = document.createElement('button');
                regenBtn.type = 'button';
                regenBtn.className = 'chat-mini-act';
                regenBtn.innerHTML = `${I.ui('reload')}<span>Retry</span>`;
                regenBtn.addEventListener('click', () => {
                  c.messages.pop();
                  const prevUser = c.messages.pop();
                  if (prevUser) { taEl.value = prevUser.text; sendMessage(); }
                });
                acts.appendChild(regenBtn);
              }
              wrap.appendChild(acts);
            }
          }
          threadEl.appendChild(wrap);
        });

        scrollEl.scrollTop = scrollEl.scrollHeight;
      }

      threadEl.addEventListener('click', e => {
        const btn = e.target.closest('.chat-codecopy');
        if (!btn) return;
        const codeEl = btn.closest('.chat-codeblock')?.querySelector('pre code');
        if (!codeEl) return;
        navigator.clipboard?.writeText(codeEl.textContent || '').catch(() => { });
        btn.innerHTML = `${I.ui('check')}<span>Copied</span>`;
        setTimeout(() => { btn.innerHTML = `${I.ui('copy')}<span>Copy</span>`; }, 1200);
      });

      function updateStreamingDom(msg) {
        const el = threadEl.querySelector('[data-streaming="1"]');
        if (!getActive()?.messages.includes(msg)) return;   // looking at another chat while this one finishes
        if (!el) return renderThread();
        const body = el.querySelector('.chat-ai-body');
        if (!body) return;
        body.innerHTML = msg.text
          ? renderMarkdown(msg.text) + '<span class="chat-cursor"></span>'
          : `<div class="chat-status-line">${esc(msg.status || '…')}<span class="chat-cursor"></span></div>`;
        if (scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight < 180) scrollEl.scrollTop = scrollEl.scrollHeight;
      }

      function render() { renderSidebar(); renderThread(); }

      async function sendMessage() {
        if (isSending) { abortCtrl?.abort(); return; }
        const text = taEl.value.trim();
        if (!text) return;

        if (text === '/clear') { taEl.value = ''; createChat(); return; }
        if (text === '/key') { taEl.value = ''; window.WavedWM.open('settings', { tab: 'ai' }); return; }

        let chat = getActive();
        if (!chat) chat = createChat();

        taEl.value = '';
        taEl.style.height = 'auto';

        chat.messages.push({ role: 'user', text, at: Date.now() });
        if (chat.messages.filter(m => m.role === 'user').length === 1) chat.title = text.replace(/\s+/g, ' ').slice(0, 38);
        chat.updatedAt = Date.now();

        const contents = chat.messages
          .filter(m => !m.streaming && !m.error && m.text)
          .map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] }));

        const chosenModel = modelSel.value || MODELS[0].id;
        const waitMsg = { role: 'assistant', text: '', model: chosenModel, streaming: true, status: '…', at: Date.now() };
        chat.messages.push(waitMsg);
        isSending = true;
        abortCtrl = new AbortController();
        sendBtn.innerHTML = I.ui('stop');
        saveStore(store);
        render();

        let queued = false;
        const queueUpdate = () => {
          if (queued) return;
          queued = true;
          requestAnimationFrame(() => { queued = false; updateStreamingDom(waitMsg); });
        };

        try {
          const res = await window.WavedAI.stream({
            contents,
            system: (window.WavedState.get('aiInstructions') || '').trim(),
            model: chosenModel,
            signal: abortCtrl.signal,
            onText: t => { waitMsg.text = t; queueUpdate(); },
            onStatus: st => { waitMsg.status = st; queueUpdate(); }
          });
          waitMsg.model = res.model;
          if (!waitMsg.text.trim()) waitMsg.text = 'No response returned.';
        } catch (err) {
          if (err?.name === 'AbortError') {
            if (!waitMsg.text.trim()) waitMsg.text = '_Stopped._';
          } else {
            waitMsg.error = true;
            waitMsg.text = (waitMsg.text ? waitMsg.text + '\n\n' : '') + `Error: ${err?.message || 'Request failed'}`;
          }
        } finally {
          waitMsg.streaming = false;
          waitMsg.status = '';
          isSending = false;
          abortCtrl = null;
          sendBtn.innerHTML = I.ui('send');
          saveStore(store);
          render();
          taEl.focus();
        }
      }

      container.querySelector('.chat-new-btn').addEventListener('click', createChat);
      container.querySelector('.chat-clear-btn').addEventListener('click', createChat);
      container.querySelector('.chat-toggle-rail').addEventListener('click', () => {
        railOpen = !railOpen;
        railEl.classList.toggle('collapsed', !railOpen);
      });
      searchEl.addEventListener('input', () => { filter = searchEl.value; renderSidebar(); });
      modelSel.addEventListener('change', () => window.WavedState.set({ aiModel: modelSel.value }));
      taEl.addEventListener('input', () => {
        taEl.style.height = 'auto';
        taEl.style.height = Math.min(taEl.scrollHeight, 160) + 'px';
      });
      taEl.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
      });
      sendBtn.addEventListener('click', sendMessage);

      render();
      setTimeout(() => taEl.focus(), 40);

      return { cleanup() { unsubKey(); abortCtrl?.abort(); } };
    }
  });
})();

