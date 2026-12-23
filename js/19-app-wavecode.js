
(() => {
  'use strict';

  const IDE_KEY = 'wavedos.halcyonide.v1';

  const DEFAULT_FILES = {
    'index.html': `<!doctype html>\n<html>\n<head>\n  <meta charset="utf-8" />\n  <link rel="stylesheet" href="style.css" />\n</head>\n<body>\n  <main class="card">\n    <h1>Halcyon IDE</h1>\n    <p id="out">Live preview is running.</p>\n    <button id="btn">Click me</button>\n  </main>\n  <script src="app.js"><\/script>\n</body>\n</html>\n`,
    'style.css': `body {\n  margin: 0;\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  background: #0b0d12;\n  color: #f3f5fa;\n  font-family: Inter, system-ui, sans-serif;\n}\n.card {\n  padding: 24px 30px;\n  border-radius: 14px;\n  background: rgba(255,255,255,0.06);\n  border: 1px solid rgba(255,255,255,0.14);\n  text-align: center;\n}\nbutton {\n  margin-top: 10px;\n  padding: 8px 14px;\n  border-radius: 8px;\n  border: 0;\n  background: #fff;\n  color: #0b0d12;\n  font-weight: 600;\n  cursor: pointer;\n}\n`,
    'app.js': `let clicks = 0;\ndocument.getElementById('btn')?.addEventListener('click', () => {\n  clicks++;\n  document.getElementById('out').textContent = 'Clicked ' + clicks + ' times';\n  console.log('clicks =', clicks);\n});\n`
  };

  function loadFiles() {
    try {
      const obj = JSON.parse(localStorage.getItem(IDE_KEY) || 'null');
      if (obj && typeof obj === 'object' && Object.keys(obj).length) return obj;
    } catch { }
    return { ...DEFAULT_FILES };
  }

  function saveFiles(obj) {
    try { localStorage.setItem(IDE_KEY, JSON.stringify(obj)); } catch { }
  }
  function esc(s) { return String(s || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])); }

  function renderAiReply(raw) {
    let s = esc(raw);
    const blocks = [];
    s = s.replace(/```([\w.-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
      const idx = blocks.length;
      const cleanCode = code.replace(/\n$/, '');
      blocks.push({ lang: lang || 'code', raw: cleanCode });
      return `@@CODE${idx}@@`;
    });
    s = s
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');
    const html = s.replace(/@@CODE(\d+)@@/g, (_, n) => {
      const b = blocks[Number(n)];
      return `<div class="chat-codeblock"><div class="chat-codehead"><span>${b.lang}</span><div style="display:flex;gap:4px;"><button type="button" class="chat-codecopy ide-ai-apply" data-bidx="${n}">Apply to File</button><button type="button" class="chat-codecopy ide-ai-copy" data-bidx="${n}">Copy</button></div></div><pre><code>${b.raw}</code></pre></div>`;
    });
    return { html, blocks };
  }

  window.WavedWM.registerApp({
    id: 'wavecode',
    name: 'Halcyon IDE',
    short: 'IDE',
    title: 'Halcyon IDE',
    width: 1120,
    height: 680,
    mount(container, win, opts = {}) {
      const I = window.WavedIcons;
      const files = loadFiles();
      let openTabs = Object.keys(files).slice(0, 3);
      let activeFile = (opts?.file && opts.file in files) ? opts.file : (openTabs[0] || Object.keys(files)[0]);
      if (activeFile && !openTabs.includes(activeFile)) openTabs.push(activeFile);
      let showPreview = true;
      let showConsole = false;
      let showAi = true;
      let autoEdit = true;
      let lastSnapshot = null;
      let aiMessages = [];
      let aiBusy = false;
      let aiAbort = null;
      const codeStore = [];

      container.innerHTML = `
        <div class="ide-wrap">
          <div class="app-toolbar">
            <button type="button" class="wos-btn ide-new" style="height:28px;">${I.ui('plus')}<span>File</span></button>
            <button type="button" class="wos-btn ide-run" style="height:28px;">${I.ui('play')}<span>Run JS</span></button>
            <button type="button" class="wos-btn ide-run-linux" style="height:28px;" title="Sync workspace & run active file in Railway Linux container">${I.ui('terminal')}<span>Run Linux</span></button>
            <button type="button" class="wos-btn wos-btn-primary ide-prev-btn" style="height:28px;">Preview</button>
            <button type="button" class="wos-btn ide-cons-btn" style="height:28px;">Console</button>
            <span style="flex:1;"></span>
            <button type="button" class="wos-btn wos-btn-primary ide-ai-toggle" style="height:28px;">${I.ui('atom')}<span>Halcyon AI</span></button>
            <button type="button" class="wos-btn ide-dl" style="height:28px;">${I.ui('download')}<span>Export</span></button>
          </div>
          <div class="ide-body">
            <aside class="ide-files">
              <div class="ide-file-list"></div>
            </aside>
            <section class="ide-main">
              <div class="ide-tabs"></div>
              <div class="ide-editor-split">
                <div class="ide-code-pane">
                  <div class="ide-gutter">1</div>
                  <textarea class="ide-textarea" spellcheck="false" autocomplete="off"></textarea>
                </div>
                <div class="ide-preview-pane">
                  <iframe class="ide-preview-frame" sandbox="allow-scripts allow-modals"></iframe>
                </div>
                <aside class="ide-ai-pane">
                  <div class="ide-ai-head">
                    <span style="display:flex;align-items:center;gap:6px;font-weight:600;">${I.ui('atom')}<span>Halcyon AI</span></span>
                    <div style="display:flex;gap:4px;">
                      <button type="button" class="wos-btn wos-btn-primary ide-ai-auto" title="Allow Halcyon AI to directly create, edit, and delete workspace files" style="height:23px;padding:0 7px;font-size:11px;">Auto-Edit</button>
                      <button type="button" class="wos-btn ide-ai-undo" hidden title="Revert last AI edit" style="height:23px;padding:0 7px;font-size:11px;">Undo</button>
                      <button type="button" class="wos-btn ide-ai-quick" data-q="Find any bugs in the project files and fix them directly." style="height:23px;padding:0 7px;font-size:11px;">Fix</button>
                      <button type="button" class="wos-btn ide-ai-clear" style="height:23px;padding:0 7px;font-size:11px;">Clear</button>
                    </div>
                  </div>
                  <div class="ide-ai-log"></div>
                  <div class="ide-ai-foot">
                    <textarea class="wos-input ide-ai-in" rows="2" placeholder="Tell Halcyon AI what to build or edit across your files…"></textarea>
                    <button type="button" class="wos-btn wos-btn-primary ide-ai-send" style="height:32px;width:34px;padding:0;">${I.ui('send')}</button>
                  </div>
                </aside>
              </div>
              <div class="ide-console" hidden></div>
            </section>
          </div>
          <div class="app-statusbar">
            <span class="ide-status-file">index.html</span>
            <span class="ide-status-pos">Ln 1, Col 1</span>
          </div>
        </div>
      `;

      const fileListEl = container.querySelector('.ide-file-list');
      const tabsEl = container.querySelector('.ide-tabs');
      const gutterEl = container.querySelector('.ide-gutter');
      const editorEl = container.querySelector('.ide-textarea');
      const previewPane = container.querySelector('.ide-preview-pane');
      const previewFrame = container.querySelector('.ide-preview-frame');
      const aiPane = container.querySelector('.ide-ai-pane');
      const aiLogEl = container.querySelector('.ide-ai-log');
      const aiIn = container.querySelector('.ide-ai-in');
      const aiSendBtn = container.querySelector('.ide-ai-send');
      const aiAutoBtn = container.querySelector('.ide-ai-auto');
      const aiUndoBtn = container.querySelector('.ide-ai-undo');
      const consoleEl = container.querySelector('.ide-console');
      const statusFile = container.querySelector('.ide-status-file');
      const statusPos = container.querySelector('.ide-status-pos');

      function updateGutter() {
        const count = (editorEl.value || '').split('\n').length;
        let out = '';
        for (let i = 1; i <= count; i++) out += i + '\n';
        gutterEl.textContent = out;
      }

      function updateCursor() {
        const pos = editorEl.selectionStart || 0;
        const before = editorEl.value.slice(0, pos).split('\n');
        statusPos.textContent = `Ln ${before.length}, Col ${before[before.length - 1].length + 1}`;
      }

      function buildPreviewDoc() {
        let html = files['index.html'] || '<!doctype html><html><body></body></html>';
        const logBridge = `<script>(function(){const send=(t,a)=>{try{parent.postMessage({__wcLog:1,t,m:a.map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(' ')},'*');}catch{}};['log','warn','error'].forEach(k=>{const o=console[k];console[k]=(...a)=>{send(k,a);o.apply(console,a);};});window.addEventListener('error',e=>send('error',[e.message]));})();<\/script>`;

        html = html.replace(/<link[^>]*href=["'](?:\.\/)?([^"']+\.css)["'][^>]*>/gi, (m, fname) => {
          return (fname in files) ? `<style>\n${files[fname]}\n</style>` : m;
        });
        html = html.replace(/<script([^>]*)src=["'](?:\.\/)?([^"']+\.m?js)["'][^>]*><\/script>/gi, (m, attrs, fname) => {
          if (!(fname in files)) return m;
          const safeJs = String(files[fname] || '').replace(/<\/script>/gi, '<\\/script>');
          const modAttr = /type\s*=\s*["']module["']/i.test(attrs) ? ' type="module"' : '';
          return `<script${modAttr}>\n${safeJs}\n<\/script>`;
        });
        return logBridge + html;
      }

      let previewTimer = 0;
      function refreshPreview() {
        if (!showPreview) return;
        clearTimeout(previewTimer);
        previewTimer = setTimeout(() => { previewFrame.srcdoc = buildPreviewDoc(); }, 180);
      }

      function logConsole(type, msg) {
        showConsole = true;
        consoleEl.hidden = false;
        const line = document.createElement('div');
        line.style.color = type === 'error' ? 'var(--err)' : type === 'warn' ? '#e5c07b' : 'var(--tx-2)';
        line.textContent = `[${type}] ${msg}`;
        consoleEl.appendChild(line);
        consoleEl.scrollTop = consoleEl.scrollHeight;
      }

      const onMsg = e => { if (e.data && e.data.__wcLog) logConsole(e.data.t, e.data.m); };
      window.addEventListener('message', onMsg);

      function parseAiFileOps(rawText) {
        const text = String(rawText || '');
        const ops = [];
        let cleaned = text;

        cleaned = cleaned.replace(/<<<FILE:\s*([^\r\n>]+?)>>>\r?\n?([\s\S]*?)<<<END_FILE>>>/g, (_, name, body) => {
          const fname = name.trim().replace(/^["'`]+|["'`]+$/g, '').replace(/^\.\//, '');
          if (fname) ops.push({ action: 'write', name: fname, content: body.replace(/\r\n/g, '\n').replace(/\n$/, '') + '\n' });
          return '';
        });

        cleaned = cleaned.replace(/<<<DELETE:\s*([^\r\n>]+?)>>>/g, (_, name) => {
          const fname = name.trim().replace(/^["'`]+|["'`]+$/g, '').replace(/^\.\//, '');
          if (fname) ops.push({ action: 'delete', name: fname });
          return '';
        });

        if (!ops.length) {
          cleaned = cleaned.replace(/```(?:[a-z0-9_-]*[:\s]+)?([a-zA-Z0-9._/-]+\.(?:html|htm|css|js|mjs|ts|json|md|txt|svg))\r?\n([\s\S]*?)```/g, (full, fname, body) => {
            const cleanName = fname.trim().replace(/^\.\//, '');
            if (cleanName && body.trim()) {
              ops.push({ action: 'write', name: cleanName, content: body.replace(/\r\n/g, '\n') });
              return '';
            }
            return full;
          });
        }

        let pendingFile = '';
        const partial = cleaned.match(/<<<FILE:\s*([^\r\n>]+?)>>>[\s\S]*$/);
        if (partial) {
          pendingFile = partial[1].trim();
          cleaned = cleaned.slice(0, partial.index);
        }

        return { ops, prose: cleaned.trim(), pendingFile };
      }

      function applyAiFileOps(ops) {
        if (!ops.length) return [];
        lastSnapshot = { files: { ...files }, openTabs: openTabs.slice(), activeFile };
        if (aiUndoBtn) aiUndoBtn.hidden = false;

        const applied = [];
        for (const op of ops) {
          if (op.action === 'delete') {
            if (op.name in files && Object.keys(files).length > 1) {
              delete files[op.name];
              openTabs = openTabs.filter(t => t !== op.name);
              if (activeFile === op.name) activeFile = openTabs[0] || Object.keys(files)[0];
              applied.push({ kind: 'deleted', name: op.name });
            }
          } else if (op.action === 'write') {
            const existed = op.name in files;
            files[op.name] = op.content;
            if (!openTabs.includes(op.name)) openTabs.push(op.name);
            applied.push({ kind: existed ? 'updated' : 'created', name: op.name });
          }
        }
        if (applied.length) {
          const firstWritten = applied.find(a => a.kind !== 'deleted');
          if (firstWritten && (firstWritten.name in files)) activeFile = firstWritten.name;
          saveFiles(files);
          window.WavedState?.emit?.('fs:change');
          render();
          window.WavedState?.toast?.(`Halcyon AI edited ${applied.length} file${applied.length > 1 ? 's' : ''}`);
        }
        return applied;
      }

      function renderAiLog() {
        codeStore.length = 0;
        aiLogEl.innerHTML = '';
        if (!aiMessages.length) {
          aiLogEl.innerHTML = `<div class="dim" style="padding:14px;font-size:12px;">Halcyon AI has full access to all <strong>${Object.keys(files).length} workspace files</strong> and can edit, create, or fix them directly.</div>`;
          return;
        }
        aiMessages.forEach(m => {
          const item = document.createElement('div');
          item.className = 'ide-ai-msg ' + (m.role === 'user' ? 'u' : 'a');
          if (m.role === 'user') {
            item.textContent = m.text;
          } else {
            const parsedOps = parseAiFileOps(m.text || '');
            const displayBody = parsedOps.prose || (parsedOps.pendingFile ? '' : (m.applied?.length ? 'Applied changes:' : (m.status || '…')));
            let html = '';
            if (displayBody) {
              const parsed = renderAiReply(displayBody);
              const offset = codeStore.length;
              parsed.blocks.forEach(b => codeStore.push(b.raw));
              html += parsed.html.replace(/data-bidx="(\d+)"/g, (_, idx) => `data-bidx="${offset + Number(idx)}"`);
            }
            if (parsedOps.pendingFile) {
              html += `<div class="ide-ai-chip pending">Editing <strong>${esc(parsedOps.pendingFile)}</strong>…</div>`;
            }
            if (Array.isArray(m.applied) && m.applied.length) {
              html += `<div class="ide-ai-changes">${m.applied.map(c => {
                const sym = c.kind === 'created' ? '+' : c.kind === 'deleted' ? '×' : '✓';
                return `<button type="button" class="ide-ai-chip ${c.kind}" data-jump-file="${esc(c.name)}"><span>${sym}</span><span>${c.kind} <strong>${esc(c.name)}</strong></span></button>`;
              }).join('')}</div>`;
            }
            item.innerHTML = html || esc(m.status || '…');
          }
          aiLogEl.appendChild(item);
        });
        aiLogEl.scrollTop = aiLogEl.scrollHeight;
      }

      aiLogEl.addEventListener('click', e => {
        const jumpBtn = e.target.closest('[data-jump-file]');
        if (jumpBtn) {
          const fname = jumpBtn.dataset.jumpFile;
          if (fname && (fname in files)) {
            activeFile = fname;
            if (!openTabs.includes(fname)) openTabs.push(fname);
            render();
          }
          return;
        }
        const applyBtn = e.target.closest('.ide-ai-apply');
        if (applyBtn) {
          const raw = codeStore[Number(applyBtn.dataset.bidx)];
          if (raw !== undefined) {
            lastSnapshot = { files: { ...files }, openTabs: openTabs.slice(), activeFile };
            if (aiUndoBtn) aiUndoBtn.hidden = false;
            const ta = document.createElement('textarea');
            ta.innerHTML = raw;
            files[activeFile] = ta.value;
            saveFiles(files);
            editorEl.value = ta.value;
            updateGutter();
            refreshPreview();
            window.WavedState.toast(`Applied to ${activeFile}`);
          }
          return;
        }
        const copyBtn = e.target.closest('.ide-ai-copy');
        if (copyBtn) {
          const raw = codeStore[Number(copyBtn.dataset.bidx)];
          if (raw !== undefined) {
            const ta = document.createElement('textarea');
            ta.innerHTML = raw;
            navigator.clipboard?.writeText(ta.value).catch(() => { });
            copyBtn.textContent = 'Copied';
            setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1200);
          }
        }
      });

      function buildProjectContext() {
        const names = Object.keys(files);
        let budget = 28000;
        const parts = [`Active file: ${activeFile}`, `Workspace files (${names.length}): ${names.join(', ')}`];

        const ordered = [activeFile, ...names.filter(n => n !== activeFile)];
        for (const n of ordered) {
          const body = String(files[n] ?? '');
          const slice = body.length > budget ? body.slice(0, Math.max(0, budget)) + '\n/* ...truncated... */' : body;
          budget -= slice.length;
          parts.push(`\n--- FILE: ${n} ---\n${slice}\n--- END: ${n} ---`);
          if (budget <= 0) break;
        }
        return parts.join('\n');
      }

      async function askIdeAi(promptText) {
        if (aiBusy) { aiAbort?.abort(); return; }
        const q = (promptText !== undefined ? promptText : aiIn.value).trim();
        if (!q) return;
        aiIn.value = '';
        showAi = true;
        aiPane.hidden = false;

        aiMessages.push({ role: 'user', text: q });
        const wait = { role: 'assistant', text: '', status: 'Reading workspace files…', applied: [] };
        aiMessages.push(wait);
        aiBusy = true;
        aiAbort = new AbortController();
        aiSendBtn.innerHTML = I.ui('stop');
        renderAiLog();

        const ctx = buildProjectContext();
        const contents = aiMessages.slice(0, -1).map((m, i) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: i === aiMessages.length - 2 ? `${ctx}\n\nUser request: ${m.text}` : m.text }]
        }));

        const sysPrompt = autoEdit
          ? `You are Halcyon AI, an autonomous coding agent built into Halcyon IDE with FULL READ & WRITE PERMISSION over all workspace files.
When the user asks you to build, edit, fix, style, or add features, DO NOT just explain or spit out snippets — directly write the complete updated files using this exact format:

<<<FILE:filename.ext>>>
(complete file contents here — no markdown backticks around it)
<<<END_FILE>>>

To delete a file, output:
<<<DELETE:filename.ext>>>

Rules:
- You may edit multiple files (e.g. index.html, style.css, app.js) or create new files in one response.
- Always include the FULL updated contents inside <<<FILE:...>>> so the IDE saves and live-previews immediately.
- Outside the file blocks, write only a brief 1-2 sentence summary of what you changed.
- If the user only asks a pure question (like "explain this"), answer concisely without file blocks.`
          : 'You are Halcyon AI inside Halcyon IDE. You can see all workspace files. Be concise and answer or provide clean code blocks when asked.';

        try {
          await window.WavedAI.stream({
            contents,
            system: sysPrompt,
            signal: aiAbort.signal,
            onText: t => { wait.text = t; renderAiLog(); },
            onStatus: st => { wait.status = st; renderAiLog(); }
          });
          if (autoEdit && wait.text) {
            const { ops } = parseAiFileOps(wait.text);
            if (ops.length) {
              wait.applied = applyAiFileOps(ops);
            }
          }
        } catch (err) {
          if (err?.name !== 'AbortError') wait.text = 'Error: ' + (err?.message || 'Request failed');
        } finally {
          aiBusy = false;
          aiAbort = null;
          aiSendBtn.innerHTML = I.ui('send');
          renderAiLog();
        }
      }

      function render() {
        fileListEl.innerHTML = '';
        Object.keys(files).forEach(name => {
          const row = document.createElement('div');
          row.className = 'ide-file-row' + (name === activeFile ? ' active' : '');
          row.innerHTML = `<span style="display:flex;align-items:center;gap:6px;overflow:hidden;"><span style="opacity:.7">${I.ui('file')}</span><span style="overflow:hidden;text-overflow:ellipsis;">${name}</span></span><button type="button" class="chat-item-del" title="Delete">${I.ui('trash')}</button>`;
          row.addEventListener('click', () => {
            activeFile = name;
            if (!openTabs.includes(name)) openTabs.push(name);
            render();
          });
          row.querySelector('.chat-item-del').addEventListener('click', e => {
            e.stopPropagation();
            if (Object.keys(files).length <= 1) return;
            delete files[name];
            openTabs = openTabs.filter(t => t !== name);
            if (activeFile === name) activeFile = openTabs[0] || Object.keys(files)[0];
            saveFiles(files);
            render();
          });
          fileListEl.appendChild(row);
        });

        tabsEl.innerHTML = '';
        openTabs.forEach(name => {
          if (!(name in files)) return;
          const tab = document.createElement('button');
          tab.type = 'button';
          tab.className = 'ide-tab' + (name === activeFile ? ' active' : '');
          tab.innerHTML = `<span>${name}</span><span class="ide-tab-x" style="opacity:.5">×</span>`;
          tab.addEventListener('click', e => {
            if (e.target.classList.contains('ide-tab-x') && openTabs.length > 1) {
              openTabs = openTabs.filter(t => t !== name);
              if (activeFile === name) activeFile = openTabs[0];
            } else activeFile = name;
            render();
          });
          tabsEl.appendChild(tab);
        });

        editorEl.value = files[activeFile] ?? '';
        statusFile.textContent = activeFile;
        win.setTitle(`Halcyon IDE — ${activeFile}`);
        previewPane.hidden = !showPreview;
        aiPane.hidden = !showAi;
        consoleEl.hidden = !showConsole;
        updateGutter();
        updateCursor();
        refreshPreview();
        renderAiLog();
      }

      editorEl.addEventListener('input', () => {
        files[activeFile] = editorEl.value;
        saveFiles(files);
        updateGutter();
        updateCursor();
        refreshPreview();
      });
      editorEl.addEventListener('scroll', () => { gutterEl.scrollTop = editorEl.scrollTop; });
      editorEl.addEventListener('keyup', updateCursor);
      editorEl.addEventListener('click', updateCursor);
      editorEl.addEventListener('keydown', e => {
        if (e.key === 'Tab') {
          e.preventDefault();
          const s = editorEl.selectionStart, end = editorEl.selectionEnd;
          editorEl.value = editorEl.value.slice(0, s) + '  ' + editorEl.value.slice(end);
          editorEl.selectionStart = editorEl.selectionEnd = s + 2;
          editorEl.dispatchEvent(new Event('input'));
        }
      });

      container.querySelector('.ide-new').addEventListener('click', async () => {
        const name = await window.WavedDialog.prompt({ title: 'New File', message: 'File name', value: `file${Object.keys(files).length + 1}.js`, okText: 'Create' });
        if (!name || !name.trim()) return;
        const clean = name.trim();
        if (!(clean in files)) files[clean] = '';
        activeFile = clean;
        if (!openTabs.includes(clean)) openTabs.push(clean);
        saveFiles(files);
        render();
        editorEl.focus();
      });
      container.querySelector('.ide-prev-btn').addEventListener('click', () => { showPreview = !showPreview; render(); });
      container.querySelector('.ide-cons-btn').addEventListener('click', () => { showConsole = !showConsole; consoleEl.hidden = !showConsole; });
      container.querySelector('.ide-ai-toggle').addEventListener('click', () => { showAi = !showAi; aiPane.hidden = !showAi; });
      aiAutoBtn?.addEventListener('click', () => {
        autoEdit = !autoEdit;
        aiAutoBtn.classList.toggle('wos-btn-primary', autoEdit);
        window.WavedState?.toast?.(autoEdit ? 'Halcyon AI auto-edit enabled' : 'Halcyon AI read-only mode');
      });
      aiUndoBtn?.addEventListener('click', () => {
        if (!lastSnapshot) return;
        Object.keys(files).forEach(k => delete files[k]);
        Object.assign(files, lastSnapshot.files);
        openTabs = lastSnapshot.openTabs.slice();
        activeFile = lastSnapshot.activeFile;
        lastSnapshot = null;
        aiUndoBtn.hidden = true;
        saveFiles(files);
        window.WavedState?.emit?.('fs:change');
        render();
        window.WavedState?.toast?.('Reverted last AI edit');
      });
      container.querySelector('.ide-ai-clear').addEventListener('click', () => { aiMessages = []; renderAiLog(); });
      container.querySelectorAll('.ide-ai-quick').forEach(b => b.addEventListener('click', () => askIdeAi(b.dataset.q)));
      aiSendBtn.addEventListener('click', () => askIdeAi());
      aiIn.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); askIdeAi(); } });

      container.querySelector('.ide-run').addEventListener('click', () => {
        consoleEl.innerHTML = '';
        const src = activeFile.endsWith('.js') ? files[activeFile] : (files['app.js'] || '');
        if (!src) return logConsole('warn', 'No JS code to run.');
        const fakeConsole = {
          log: (...a) => logConsole('log', a.map(x => typeof x === 'object' ? JSON.stringify(x) : String(x)).join(' ')),
          warn: (...a) => logConsole('warn', a.join(' ')),
          error: (...a) => logConsole('error', a.join(' '))
        };
        // your code runs in a box of its own, so a pasted script can't read your account or files
        const box = document.createElement('iframe'); box.setAttribute('sandbox', 'allow-scripts allow-modals'); box.hidden = true;
        const hear = e => { if (e.source !== box.contentWindow || !Array.isArray(e.data)) return; const [kind, args] = e.data; if (kind === 'done') { setTimeout(stop, 15000); return; } (fakeConsole[kind] || fakeConsole.log)(...[].concat(args).map(String)); };
        const stop = () => { window.removeEventListener('message', hear); box.remove(); };
        window.addEventListener('message', hear);
        box.srcdoc = `<script>(()=>{const s=x=>{try{return typeof x==='object'&&x?JSON.stringify(x):String(x)}catch(e){return String(x)}},send=(k,a)=>parent.postMessage([k,a.map(s)],'*');for(const k of['log','warn','error'])console[k]=(...a)=>send(k,a);onerror=(m)=>send('error',[m]);onunhandledrejection=e=>send('error',[e.reason&&e.reason.message||e.reason]);try{const r=new Function(${JSON.stringify(src).replace(/</g, '\\u003c')})();if(r!==undefined)send('log',[r])}catch(e){send('error',[e.message||e])}parent.postMessage(['done',[]],'*')})()<\/script>`;
        document.body.appendChild(box);
      });

      const runLinuxBtn = container.querySelector('.ide-run-linux');
      runLinuxBtn?.addEventListener('click', async () => {
        if (!window.WavedLinux) return logConsole('error', 'Linux bridge unavailable.');
        let cmd = window.WavedLinux.commandForFile(activeFile);
        if (!cmd) {
          cmd = (await window.WavedDialog.prompt({ title: 'Run in Linux', message: `Command to run ${activeFile} in the Linux container`, value: `python3 ${activeFile}`, okText: 'Run', mono: true })) || '';
          cmd = cmd.trim();
          if (!cmd) return;
        }
        consoleEl.innerHTML = '';
        runLinuxBtn.disabled = true;
        logConsole('log', `Syncing ${Object.keys(files).length} workspace files → Linux container…`);
        logConsole('log', `$ ${cmd}`);
        try {
          const res = await window.WavedLinux.exec(cmd, { files: { ...files }, timeoutMs: 20000 });
          if (res.stdout) res.stdout.replace(/\r\n/g, '\n').split('\n').forEach(l => logConsole('log', l));
          if (res.stderr) res.stderr.replace(/\r\n/g, '\n').split('\n').forEach(l => { if (l) logConsole('error', l); });
          logConsole(res.ok ? 'log' : 'warn', `Exited with code ${res.code ?? 0}${res.durationMs ? ` (${res.durationMs}ms)` : ''}`);
        } catch (err) {
          logConsole('error', err?.message || 'Linux execution failed');
        } finally {
          runLinuxBtn.disabled = false;
        }
      });

      container.querySelector('.ide-dl').addEventListener('click', () => {
        const blob = new Blob([files[activeFile] || ''], { type: 'text/plain' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = activeFile; a.click();
        URL.revokeObjectURL(a.href);
      });

      render();
      return {
        onParams(p) {
          if (p?.file) {
            const fresh = loadFiles();
            Object.assign(files, fresh);
            if (p.file in files) {
              activeFile = p.file;
              if (!openTabs.includes(p.file)) openTabs.push(p.file);
              render();
            }
          }
        },
        cleanup() { window.removeEventListener('message', onMsg); aiAbort?.abort(); }
      };
    }
  });
})();

