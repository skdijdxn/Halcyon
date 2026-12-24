(() => {
  'use strict';

  const IDE_KEY = 'hal.halcyonide.v1';

  const DEFAULT_FILES = {
    'index.html': `<!doctype html>\n<html>\n<head>\n  <meta charset="utf-8" />\n  <link rel="stylesheet" href="style.css" />\n</head>\n<body>\n  <main class="card">\n    <h1>Hello!</h1>\n    <p id="out">Change the code and watch this page follow.</p>\n    <button id="btn">Click me</button>\n  </main>\n  <script src="app.js"><\/script>\n</body>\n</html>\n`,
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
    try { localStorage.setItem(IDE_KEY, JSON.stringify(obj)); return true; } catch { return false; }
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
      return `<div class="chat-codeblock"><div class="chat-codehead"><span>${b.lang}</span><div style="display:flex;gap:4px;"><button type="button" class="chat-codecopy ide-ai-apply" data-bidx="${n}">Use in file</button><button type="button" class="chat-codecopy ide-ai-copy" data-bidx="${n}">Copy</button></div></div><pre><code>${b.raw}</code></pre></div>`;
    });
    return { html, blocks };
  }

  /* ---------- colours for code: one pass over the text, good enough for small projects ---------- */
  const KW = /^(?:as|async|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|export|extends|finally|for|from|function|if|import|in|instanceof|let|new|of|return|static|super|switch|this|throw|try|typeof|var|void|while|with|yield|def|elif|except|lambda|pass|raise|global|nonlocal|not|and|or|is|print|fn|mut|pub|struct|impl|use|int|float|double|char|bool|public|private|protected|package|func|echo|fi|then|done)$/, LIT = /^(?:true|false|null|undefined|NaN|Infinity|None|True|False|self|document|window|console)$/;
  const langOf = n => { const e = (/\.([a-z0-9]+)$/i.exec(n || '') || [])[1]?.toLowerCase(); return { htm: 'html', html: 'html', svg: 'html', xml: 'html', css: 'css', json: 'js', js: 'js', mjs: 'js', jsx: 'js', ts: 'js', tsx: 'js', c: 'js', cpp: 'js', h: 'js', rs: 'js', go: 'js', java: 'js', py: 'py', sh: 'py', yml: 'py', yaml: 'py', toml: 'py', md: 'md' }[e] || ''; };
  const LANG = { html: 'HTML', htm: 'HTML', css: 'CSS', js: 'JavaScript', mjs: 'JavaScript', json: 'JSON', ts: 'TypeScript', py: 'Python', md: 'Markdown', sh: 'Shell', svg: 'SVG', xml: 'XML', txt: 'Plain text' };
  const E = t => t.replace(/[&<>]/g, c => c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'), T = (c, t) => `<i class="t-${c}">${E(t)}</i>`;
  function pass(src, re, f) { let out = '', at = 0, m; re.lastIndex = 0; while ((m = re.exec(src))) { if (m.index > at) out += E(src.slice(at, m.index)); out += f(m); at = re.lastIndex; if (!m[0]) re.lastIndex++; } return out + E(src.slice(at)); }
  const script = (t, py) => pass(t, py ? /(#[^\n]*)|("""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|\b(\d[\w.]*)\b|([A-Za-z_]\w*)(\s*\()?/g : /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|`(?:\\.|[^`\\])*`?)|\b(\d[\w.]*)\b|([A-Za-z_$][\w$]*)(\s*\()?/g,
    m => m[1] ? T('c', m[1]) : m[2] ? T('s', m[2]) : m[3] ? T('n', m[3]) : (KW.test(m[4]) ? T('k', m[4]) : LIT.test(m[4]) ? T('n', m[4]) : m[5] ? T('f', m[4]) : E(m[4])) + E(m[5] || ''));
  const style = t => pass(t, /(\/\*[\s\S]*?(?:\*\/|$))|("[^"\n]*"?|'[^'\n]*'?)|(@[\w-]+)|(#[0-9a-fA-F]{3,8}\b|-?\b\d*\.?\d+(?:%|[a-z]+)?\b)|(--?[\w-]+|[\w-]+)(?=\s*:[^:{}]*[;}\n])|([\w-]+)(?=\()|([.#][\w-]+)/g, m => m[1] ? T('c', m[1]) : m[2] ? T('s', m[2]) : m[3] ? T('k', m[3]) : m[4] ? T('n', m[4]) : m[5] ? T('a', m[5]) : m[6] ? T('f', m[6]) : T('f', m[7]));
  const tag = t => pass(t, /^(<\/?)([\w:!-]+)|([\w:@.-]+)(?=\s*=)|("[^"]*"?|'[^']*'?)|(\/?>)$/g, m => m[1] ? T('p', m[1]) + T('k', m[2]) : m[3] ? T('a', m[3]) : m[4] ? T('s', m[4]) : T('p', m[5]));
  function paint(src, lang) {
    if (!lang || src.length > 60000) return E(src);
    if (lang === 'css') return style(src); if (lang === 'js' || lang === 'py') return script(src, lang === 'py');
    if (lang === 'md') return pass(src, /^(#{1,6} [^\n]*)|(```[\s\S]*?(?:```|$)|`[^`\n]+`)|(\*\*[^*\n]+\*\*)|^(\s*(?:[-*]|\d+\.) )|^(>[^\n]*)|(\[[^\]\n]*\]\([^)\n]*\))/gm, m => m[1] ? T('k', m[1]) : m[2] ? T('s', m[2]) : m[3] ? T('n', m[3]) : m[4] ? T('f', m[4]) : m[5] ? T('c', m[5]) : T('a', m[6]));
    return pass(src, /(<!--[\s\S]*?(?:-->|$))|(<script\b[^>]*>)([\s\S]*?)(?=<\/script|$)|(<style\b[^>]*>)([\s\S]*?)(?=<\/style|$)|(<\/?[\w!][^>]*>?)/gi, m => m[1] ? T('c', m[1]) : m[2] ? tag(m[2]) + script(m[3]) : m[4] ? tag(m[4]) + style(m[5]) : tag(m[6]));
  }

  window.HalcyonWM.registerApp({
    id: 'wavecode',
    name: 'Halcyon IDE',
    short: 'IDE',
    title: 'Halcyon IDE',
    width: 1160,
    height: 700,
    mount(container, win, opts = {}) {
      const I = window.HalcyonIcons, ST = window.HalcyonState, D = window.HalcyonDialog;
      const files = loadFiles(), linux = () => !!window.HalcyonLinux?.getWsUrl?.();
      let openTabs = Object.keys(files).slice(0, 3);
      let activeFile = (opts?.file && opts.file in files) ? opts.file : (openTabs[0] || Object.keys(files)[0]);
      if (activeFile && !openTabs.includes(activeFile)) openTabs.push(activeFile);
      const see = { files: true, preview: true, console: false, ai: false };
      let autoEdit = true, lastSnapshot = null, aiMessages = [], aiBusy = false, aiAbort = null, unseen = 0;
      const codeStore = [], place = {};   // place: where the cursor was in each file
      const PANELS = [['files', 'sidebar', 'Files'], ['preview', 'screen', 'Preview'], ['console', 'terminal', 'Console'], ['ai', 'spark', 'AI']];
      const IDEAS = ['Make this page look better', 'Build a small to-do app', 'Add a dark and light switch', 'Explain what this project does'];

      container.innerHTML = `<div class="cx">
        <div class="cx-bar">
          <button type="button" class="cx-run">${I.ui('play')}<span>Run</span></button>
          <button type="button" class="wos-btn cx-linux" hidden>${I.ui('terminal')}<span>Run on Linux</span></button>
          <span class="cx-gap"></span>
          <div class="cx-show" role="group" aria-label="Panels">${PANELS.map(([k, i, n]) => `<button type="button" data-p="${k}">${I.ui(i)}<span>${n}</span></button>`).join('')}</div>
          <button type="button" class="ib cx-dl" title="Download files" aria-label="Download files">${I.ui('download')}</button>
        </div>
        <div class="cx-body">
          <aside class="cx-files">
            <header><b>Files</b><button type="button" class="ib cx-new" title="New file" aria-label="New file">${I.ui('plus')}</button><button type="button" class="ib cx-up" title="Add from this device" aria-label="Add from this device">${I.ui('upload')}</button></header>
            <div class="cx-list"></div><input type="file" multiple hidden>
          </aside>
          <section class="cx-main">
            <div class="cx-split">
              <div class="cx-edit">
                <div class="cx-tabs" role="tablist"></div>
                <div class="cx-code"><div class="cx-line"></div><div class="cx-gut" aria-hidden="true"></div><div class="cx-in"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Code"></textarea></div></div>
              </div>
              <div class="cx-grip" role="separator" aria-label="Resize the preview"></div>
              <div class="cx-prev"><header><span>Preview</span><button type="button" class="ib cx-size" title="Phone size" aria-label="Phone size">${I.ui('phone')}</button><button type="button" class="ib cx-re" title="Reload" aria-label="Reload">${I.ui('reload')}</button><button type="button" class="ib cx-pop" title="Open in a new tab" aria-label="Open in a new tab">${I.ui('ext')}</button></header><div class="cx-frame"><iframe sandbox="allow-scripts allow-modals" title="Preview"></iframe></div></div>
            </div>
            <div class="cx-con"><header><span>Console</span><button type="button" class="ib cx-wipe" title="Clear" aria-label="Clear">${I.ui('trash')}</button><button type="button" class="ib cx-conx" title="Close" aria-label="Close">${I.ui('close')}</button></header><div class="cx-out" aria-live="polite"></div></div>
          </section>
          <aside class="cx-ai">
            <header>${I.ui('spark')}<b>Halcyon AI</b><button type="button" class="ib cx-undo" hidden title="Undo the last AI edit" aria-label="Undo the last AI edit">${I.ui('back')}</button><button type="button" class="ib cx-fresh" title="New chat" aria-label="New chat">${I.ui('plus')}</button><button type="button" class="ib cx-aix" title="Close" aria-label="Close">${I.ui('close')}</button></header>
            <div class="cx-log"></div>
            <div class="cx-ask"><textarea rows="2" placeholder="Ask for a change" aria-label="Ask Halcyon AI"></textarea><div><label title="Let the AI change your files itself"><input type="checkbox" checked><span>Edit my files</span></label><button type="button" class="cx-send" aria-label="Send">${I.ui('send')}</button></div></div>
          </aside>
        </div>
        <footer class="cx-foot"><span class="cx-lang"></span><span class="cx-pos"></span><span class="cx-gap"></span><span class="cx-err"></span><span class="cx-saved">Saved</span></footer>
      </div>`;

      const $ = q => container.querySelector(q), root = $('.cx'), ed = $('.cx-in textarea'), pre = $('.cx-in pre'), gut = $('.cx-gut'), lineEl = $('.cx-line'), out = $('.cx-out'), logEl = $('.cx-log'), ask = $('.cx-ask textarea'), frame = $('.cx-frame iframe'), fileIn = $('.cx-files input[type=file]'), undoBtn = $('.cx-undo');
      const LH = 21, PAD = 12;

      /* ----- the editor ----- */
      let paintT = 0, lines = 0;
      function colour() { pre.innerHTML = paint(ed.value, langOf(activeFile)) + '\n'; }
      function gutter() { const n = ed.value.split('\n').length; if (n !== lines) { lines = n; gut.innerHTML = Array.from({ length: n }, (_, i) => `<span>${i + 1}</span>`).join(''); } }
      function cursor() {
        const b = ed.value.slice(0, ed.selectionStart).split('\n'), row = b.length;
        $('.cx-pos').textContent = `Line ${row}, column ${b[row - 1].length + 1}`;
        lineEl.style.transform = `translateY(${PAD + (row - 1) * LH - ed.scrollTop}px)`; gut.querySelector('.on')?.classList.remove('on'); gut.children[row - 1]?.classList.add('on');
      }
      function follow() { pre.style.transform = `translate(${-ed.scrollLeft}px, ${-ed.scrollTop}px)`; gut.style.transform = `translateY(${-ed.scrollTop}px)`; cursor(); }
      let saveT = 0;
      function changed() {
        files[activeFile] = ed.value; if (ed.value.length < 12000) colour(); else { clearTimeout(paintT); paintT = setTimeout(colour, 120); }
        gutter(); cursor(); $('.cx-saved').textContent = 'Saving\u2026'; clearTimeout(saveT); saveT = setTimeout(save, 300); refresh();
      }
      function save() { clearTimeout(saveT); saveT = 0; $('.cx-saved').textContent = saveFiles(files) === false ? 'Not saved: storage is full' : 'Saved'; }
      const type = (text, a = ed.selectionStart, b = ed.selectionEnd) => { ed.setSelectionRange(a, b); if (!document.execCommand('insertText', false, text)) { ed.setRangeText(text, a, b, 'end'); changed(); } };   // execCommand keeps Ctrl+Z working
      const PAIR = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
      ed.addEventListener('input', changed); ed.addEventListener('scroll', follow, { passive: true });
      for (const e of ['keyup', 'click', 'focus']) ed.addEventListener(e, cursor);
      ed.addEventListener('keydown', e => {
        const a = ed.selectionStart, b = ed.selectionEnd, v = ed.value, from = v.lastIndexOf('\n', a - 1) + 1, mod = e.ctrlKey || e.metaKey;
        if (mod && e.key === 's') { e.preventDefault(); save(); return; }
        if (mod && e.key === 'Enter') { e.preventDefault(); run(); return; }
        if (mod && e.key === '/') {   // comment the lines out, or back in
          e.preventDefault(); const l = langOf(activeFile), end = v.indexOf('\n', b) < 0 ? v.length : v.indexOf('\n', b), block = v.slice(from, end), [o, c] = l === 'html' || l === 'md' ? ['<!-- ', ' -->'] : l === 'css' ? ['/* ', ' */'] : l === 'py' ? ['# ', ''] : ['// ', ''];
          const L = block.split('\n'), on = L.every(x => !x.trim() || x.trim().startsWith(o.trim())); type(L.map(x => !x.trim() ? x : on ? x.replace(o, '').replace(o.trim(), '').replace(c && x.trimEnd().endsWith(c.trim()) ? c : '\0', '') : x.replace(/^(\s*)(.*)$/, `$1${o}$2${c}`)).join('\n'), from, end); ed.setSelectionRange(from, ed.selectionEnd); return;
        }
        if (e.key === 'Tab') {
          e.preventDefault(); if (a === b && !e.shiftKey) return type('  ');
          const end = b, L = v.slice(from, end).split('\n').map(x => e.shiftKey ? x.replace(/^ {1,2}|^\t/, '') : '  ' + x); type(L.join('\n'), from, end); ed.setSelectionRange(from, from + L.join('\n').length);
        } else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          e.preventDefault(); const pad = /^\s*/.exec(v.slice(from, a))[0], open = /[{[(>]$/.test(v.slice(from, a).trimEnd()) && !/\/>$|<\/[^>]*>$/.test(v.slice(from, a).trimEnd()), shut = /^[}\])]|^<\//.test(v.slice(b));
          if (open && shut) { type('\n' + pad + '  \n' + pad); const p = ed.selectionEnd - pad.length - 1; ed.setSelectionRange(p, p); } else type('\n' + pad + (open && langOf(activeFile) !== 'md' ? '  ' : ''));
          if (e.key) requestAnimationFrame(cursor);
        } else if (PAIR[e.key] && !mod && !e.altKey && activeFile && langOf(activeFile) && langOf(activeFile) !== 'md') {
          const next = v[a] || ' '; if (a === b && (!/[\s)\]}>;,]/.test(next) || (/["'`]/.test(e.key) && /\w/.test(v[a - 1] || '')))) return;
          e.preventDefault(); const mid = v.slice(a, b); type(e.key + mid + PAIR[e.key]); ed.setSelectionRange(a + 1, a + 1 + mid.length);
        } else if (a === b && !mod && /^[)\]}"'`]$/.test(e.key) && v[a] === e.key) { e.preventDefault(); ed.setSelectionRange(a + 1, a + 1); }
        else if (e.key === 'Backspace' && a === b && PAIR[v[a - 1]] && v[a] === PAIR[v[a - 1]]) { e.preventDefault(); type('', a - 1, a + 1); }
      });

      /* ----- the preview and the console ----- */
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
      let prevT = 0;
      function refresh(now) { if (!see.preview) return; clearTimeout(prevT); prevT = setTimeout(() => { errs = 0; count(); frame.srcdoc = buildPreviewDoc(); }, now ? 0 : 420); }
      let errs = 0; const count = () => { $('.cx-err').textContent = errs ? `${errs} error${errs > 1 ? 's' : ''}` : ''; const b = container.querySelector('[data-p="console"]'); b.classList.toggle('dot', unseen > 0 && !see.console); };
      function print(kind, msg) {
        if (kind === 'error') errs++; if (!see.console) unseen++;
        const r = document.createElement('div'); r.className = 'cx-r ' + kind; r.append(document.createElement('i'), document.createElement('span')); r.lastChild.textContent = msg; out.appendChild(r); if (out.childElementCount > 500) out.firstChild.remove(); out.scrollTop = out.scrollHeight; count();
      }
      const onMsg = e => { if (e.source === frame.contentWindow && e.data && e.data.__wcLog) print(e.data.t, String(e.data.m)); };
      window.addEventListener('message', onMsg);
      function show(k, on = !see[k]) { see[k] = on; if (k === 'console' && on) { unseen = 0; count(); } panels(); if (k === 'preview' && on) refresh(true); if (k === 'ai' && on) ask.focus(); }
      function panels() { for (const [k] of PANELS) { root.classList.toggle('no-' + k, !see[k]); const b = container.querySelector(`[data-p="${k}"]`); b.classList.toggle('on', see[k]); b.setAttribute('aria-pressed', see[k]); } $('.cx-linux').hidden = !linux(); }

      // Run: a page starts again in the preview. A script opened by itself runs in a box of its own, so pasted code can't read your account or files.
      function run() {
        save(); out.replaceChildren(); errs = 0;
        const linked = Object.values(files).some(t => new RegExp(`src=["'](?:\\./)?${activeFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(t));
        if (!/\.m?js$/i.test(activeFile) || linked) { if (!see.preview) show('preview', true); return refresh(true); }
        show('console', true); const src = files[activeFile] || ''; if (!src.trim()) return print('warn', 'This file is empty.');
        const fakeConsole = {
          log: (...a) => print('log', a.map(x => typeof x === 'object' ? JSON.stringify(x) : String(x)).join(' ')),
          warn: (...a) => print('warn', a.join(' ')),
          error: (...a) => print('error', a.join(' '))
        };
        // your code runs in a box of its own, so a pasted script can't read your account or files
        const box = document.createElement('iframe'); box.setAttribute('sandbox', 'allow-scripts allow-modals'); box.hidden = true;
        const hear = e => { if (e.source !== box.contentWindow || !Array.isArray(e.data)) return; const [kind, args] = e.data; if (kind === 'done') { setTimeout(stop, 15000); return; } (fakeConsole[kind] || fakeConsole.log)(...[].concat(args).map(String)); };
        const stop = () => { window.removeEventListener('message', hear); box.remove(); };
        window.addEventListener('message', hear);
        box.srcdoc = `<script>(()=>{const s=x=>{try{return typeof x==='object'&&x?JSON.stringify(x):String(x)}catch(e){return String(x)}},send=(k,a)=>parent.postMessage([k,a.map(s)],'*');for(const k of['log','warn','error'])console[k]=(...a)=>send(k,a);onerror=(m)=>send('error',[m]);onunhandledrejection=e=>send('error',[e.reason&&e.reason.message||e.reason]);try{const r=new Function(${JSON.stringify(src).replace(/</g, '\\u003c')})();if(r!==undefined)send('log',[r])}catch(e){send('error',[e.message||e])}parent.postMessage(['done',[]],'*')})()<\/script>`;
        document.body.appendChild(box);
      }
      async function runLinux() {
        let cmd = window.HalcyonLinux.commandForFile(activeFile);
        if (!cmd) { cmd = ((await D.prompt({ title: 'Run on Linux', message: `Command to run ${activeFile}`, value: `python3 ${activeFile}`, okText: 'Run', mono: true })) || '').trim(); if (!cmd) return; }
        out.replaceChildren(); show('console', true); const b = $('.cx-linux'); b.disabled = true; print('info', '$ ' + cmd);
        try { const r = await window.HalcyonLinux.exec(cmd, { files: { ...files }, timeoutMs: 20000 }); (r.stdout || '').split(/\r?\n/).forEach(l => l && print('log', l)); (r.stderr || '').split(/\r?\n/).forEach(l => l && print('error', l)); print(r.ok ? 'info' : 'warn', `Finished with code ${r.code ?? 0}`); }
        catch (e) { print('error', e?.message || 'Couldn\u2019t run it'); } finally { b.disabled = false; }
      }

      /* ----- files and tabs ----- */
      function open(name) { if (!(name in files)) return; if (activeFile in files) place[activeFile] = [ed.selectionStart, ed.scrollTop]; activeFile = name; if (!openTabs.includes(name)) openTabs.push(name); render(); ed.focus(); }
      function closeTab(name) { if (openTabs.length < 2) return; const i = openTabs.indexOf(name); openTabs = openTabs.filter(t => t !== name); if (activeFile === name) activeFile = openTabs[Math.max(0, i - 1)]; render(); }
      async function rename(name) { const n = (await D.prompt({ title: 'Rename', message: 'New name', value: name, okText: 'Rename', selectStem: true }))?.trim().replace(/[\\/]/g, '_'); if (!n || n === name) return; if (n in files) return ST.toast(`There\u2019s already a file called ${n}`); const old = Object.entries(files); for (const k in files) delete files[k]; for (const [k, v] of old) files[k === name ? n : k] = v; openTabs = openTabs.map(t => t === name ? n : t); if (activeFile === name) activeFile = n; save(); render(); }
      function remove(name) {
        if (Object.keys(files).length < 2) return ST.toast('A project needs at least one file.'); const was = files[name]; delete files[name]; openTabs = openTabs.filter(t => t !== name); if (!openTabs.length) openTabs = [Object.keys(files)[0]]; if (activeFile === name) activeFile = openTabs[0]; save(); render();
        ST.toast(`Deleted ${name}`, { duration: 6000, action: { label: 'Undo', run: () => { const all = loadFiles(); if (!(name in all)) all[name] = was; saveFiles(all); if (root.isConnected) { files[name] = was; render(); } } } });
      }
      const save1 = name => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([files[name] || ''], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
      const menu = (name, e) => { e.preventDefault(); e.stopPropagation(); window.HalcyonMenu.open([{ label: 'Open', icon: I.ui('file'), action: () => open(name) }, { label: 'Rename\u2026', icon: I.ui('edit'), action: () => rename(name) }, { label: 'Make a copy', icon: I.ui('copy'), action: () => { const m = /^(.*?)(\.[^.]*)?$/.exec(name); let n, i = 2; do n = `${m[1]}-${i++}${m[2] || ''}`; while (n in files); files[n] = files[name]; save(); open(n); } }, { label: 'Download', icon: I.ui('download'), action: () => save1(name) }, 'sep', { label: 'Delete', icon: I.ui('trash'), danger: true, action: () => remove(name) }], e.clientX, e.clientY); };
      function render() {
        $('.cx-list').replaceChildren(...Object.keys(files).sort((a, b) => a.localeCompare(b)).map(name => {
          const r = document.createElement('div'); r.className = 'cx-f' + (name === activeFile ? ' on' : ''); r.innerHTML = `<button type="button" class="n">${I.mark(name)}<span></span></button><button type="button" class="ib" title="More" aria-label="More">${I.ui('more')}</button>`; r.querySelector('.n span:last-child').textContent = name;
          r.querySelector('.n').onclick = () => open(name); r.querySelector('.n').ondblclick = () => rename(name); r.querySelector('.ib').onclick = e => { const q = e.currentTarget.getBoundingClientRect(); menu(name, { preventDefault() { }, stopPropagation() { e.stopPropagation(); }, clientX: q.left, clientY: q.bottom + 4 }); }; r.oncontextmenu = e => menu(name, e); return r;
        }));
        $('.cx-tabs').replaceChildren(...openTabs.filter(n => n in files).map(name => {
          const t = document.createElement('div'); t.className = 'cx-t' + (name === activeFile ? ' on' : ''); t.innerHTML = `<button type="button" role="tab" aria-selected="${name === activeFile}">${I.mark(name)}<span></span></button><button type="button" class="x" aria-label="Close tab">${I.ui('close')}</button>`; t.querySelector('span:last-child').textContent = name;
          t.firstChild.onclick = () => open(name); t.lastChild.onclick = () => closeTab(name); t.onauxclick = e => { if (e.button === 1) closeTab(name); }; t.oncontextmenu = e => menu(name, e); return t;
        }));
        $('.cx-tabs .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        ed.value = files[activeFile] ?? ''; const [p, y] = place[activeFile] || [0, 0]; ed.setSelectionRange(p, p); ed.scrollTop = y; ed.scrollLeft = 0; lines = 0;
        colour(); gutter(); follow(); $('.cx-lang').textContent = LANG[activeFile.split('.').pop().toLowerCase()] || 'Plain text'; win.setTitle(`Halcyon IDE \u2014 ${activeFile}`); panels(); refresh(true); drawLog();
      }

      /* ----- the AI ----- */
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
      function applyOps(ops) {
        if (!ops.length) return []; lastSnapshot = { files: { ...files }, openTabs: openTabs.slice(), activeFile }; undoBtn.hidden = false; const done = [];
        for (const op of ops) {
          if (op.action === 'delete') { if (op.name in files && Object.keys(files).length > 1) { delete files[op.name]; openTabs = openTabs.filter(t => t !== op.name); if (!openTabs.length) openTabs = [Object.keys(files)[0]]; if (activeFile === op.name) activeFile = openTabs[0]; done.push({ kind: 'deleted', name: op.name }); } }
          else { done.push({ kind: op.name in files ? 'updated' : 'created', name: op.name }); files[op.name] = op.content; if (!openTabs.includes(op.name)) openTabs.push(op.name); }
        }
        const f = done.find(d => d.kind !== 'deleted'); if (f) activeFile = f.name; if (done.length) { save(); ST.emit('fs:change'); render(); } return done;
      }
      const plain = html => { const t = document.createElement('textarea'); t.innerHTML = html; return t.value; };
      function drawLog() {
        codeStore.length = 0; logEl.replaceChildren();
        if (!aiMessages.length) { const n = document.createElement('div'); n.className = 'cx-hi'; n.innerHTML = `<h3>What should we build?</h3><p>The AI can read all ${Object.keys(files).length} files in this project.</p>${IDEAS.map(t => `<button type="button">${t}</button>`).join('')}`; n.querySelectorAll('button').forEach(b => { b.onclick = () => askAi(b.textContent); }); logEl.append(n); return; }
        for (const m of aiMessages) {
          const el = document.createElement('div'); el.className = 'cx-m ' + (m.role === 'user' ? 'u' : 'a'); if (m.role === 'user') { el.textContent = m.text; logEl.append(el); continue; }
          const p = parseAiFileOps(m.text || ''), body = p.prose || (m.applied?.length ? 'Done.' : ''); let html = '';
          if (body) { const r = renderAiReply(body), off = codeStore.length; r.blocks.forEach(b => codeStore.push(b.raw)); html += r.html.replace(/data-bidx="(\d+)"/g, (_, i) => `data-bidx="${off + +i}"`); }
          if (p.pendingFile) html += `<div class="cx-chip wait">${I.mark(p.pendingFile)}<span>Writing ${esc(p.pendingFile)}</span></div>`;
          for (const c of m.applied || []) html += `<button type="button" class="cx-chip" data-f="${esc(c.name)}">${I.mark(c.name)}<span>${esc(c.name)}</span><small>${c.kind}</small></button>`;
          el.innerHTML = html || `<span class="cx-think">${esc(m.status || 'Thinking\u2026')}</span>`; logEl.append(el);
        }
        logEl.scrollTop = logEl.scrollHeight;
      }
      logEl.addEventListener('click', e => {
        const f = e.target.closest('[data-f]'); if (f) return open(f.dataset.f); const b = e.target.closest('.ide-ai-apply, .ide-ai-copy'); if (!b) return; const raw = codeStore[+b.dataset.bidx]; if (raw === undefined) return;
        if (b.classList.contains('ide-ai-copy')) { navigator.clipboard?.writeText(plain(raw)).catch(() => { }); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1200); } else { lastSnapshot = { files: { ...files }, openTabs: openTabs.slice(), activeFile }; undoBtn.hidden = false; files[activeFile] = plain(raw); save(); render(); ST.toast(`Put into ${activeFile}`); }
      });
      function buildProjectContext() {
        const names = Object.keys(files);
        let budget = 16000;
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
      let drawT = 0; const drawSoon = () => { if (!drawT) drawT = setTimeout(() => { drawT = 0; if (root.isConnected) drawLog(); }, 90); };
      async function askAi(text) {
        if (aiBusy) { aiAbort?.abort(); return; } const q = (text ?? ask.value).trim(); if (!q) return; if (text == null) ask.value = ''; if (!see.ai) show('ai', true);
        aiMessages.push({ role: 'user', text: q }); const m = { role: 'assistant', text: '', status: 'Reading your files\u2026', applied: [] }; aiMessages.push(m); aiBusy = true; aiAbort = new AbortController(); $('.cx-send').innerHTML = I.ui('stop'); drawLog();
        const ctx = buildProjectContext(), said = aiMessages.slice(0, -1), contents = said.map((x, i) => ({ role: x.role === 'assistant' ? 'model' : 'user', parts: [{ text: i === said.length - 1 ? `${ctx}\n\nUser request: ${x.text}` : (x.role === 'assistant' && parseAiFileOps(x.text).prose) || x.text.slice(0, 1500) || 'Done.' }] }));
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
          await window.HalcyonAI.stream({ contents, system: sysPrompt, signal: aiAbort.signal, onText: t => { m.text = t; drawSoon(); }, onStatus: s => { m.status = s; drawSoon(); } });
          if (autoEdit) m.applied = applyOps(parseAiFileOps(m.text).ops);
        } catch (e) { if (e?.name === 'AbortError') { m.text = m.text || 'Stopped.'; } else m.text = (parseAiFileOps(m.text).prose + '\n\n' + (e?.message || 'Something went wrong.')).trim(); }
        finally { aiBusy = false; aiAbort = null; if (root.isConnected) { $('.cx-send').innerHTML = I.ui('send'); drawLog(); } }
      }

      /* ----- wiring ----- */
      container.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => show(b.dataset.p); });
      $('.cx-run').onclick = run; $('.cx-linux').onclick = runLinux; $('.cx-re').onclick = () => refresh(true); $('.cx-conx').onclick = () => show('console', false); $('.cx-aix').onclick = () => show('ai', false); $('.cx-wipe').onclick = () => { out.replaceChildren(); errs = unseen = 0; count(); };
      $('.cx-size').onclick = e => { const on = $('.cx-frame').classList.toggle('phone'), b = e.currentTarget; b.innerHTML = I.ui(on ? 'screen' : 'phone'); b.title = on ? 'Full size' : 'Phone size'; b.setAttribute('aria-label', b.title); };
      $('.cx-pop').onclick = () => { const u = URL.createObjectURL(new Blob([`<!doctype html><title>Preview</title><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;display:block}</style><iframe sandbox="allow-scripts allow-modals" srcdoc="${buildPreviewDoc().replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></iframe>`], { type: 'text/html' })); window.open(u, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(u), 30000); };
      $('.cx-new').onclick = async () => { const n = (await D.prompt({ title: 'New file', message: 'File name', value: 'script.js', okText: 'Create', selectStem: true }))?.trim().replace(/[\\/]/g, '_'); if (!n) return; if (!(n in files)) files[n] = ''; save(); open(n); };
      $('.cx-up').onclick = () => fileIn.click(); fileIn.onchange = async () => { let last = ''; for (const f of fileIn.files) { if (f.size > 500000) { ST.toast(`${f.name} is too big for the editor.`); continue; } files[last = f.name.replace(/[\\/]/g, '_')] = await f.text(); } fileIn.value = ''; if (last) { save(); open(last); } };
      $('.cx-dl').onclick = e => { const q = e.currentTarget.getBoundingClientRect(); window.HalcyonMenu.open([{ label: `Download ${activeFile}`, icon: I.ui('file'), action: () => save1(activeFile) }, { label: 'Download as one page', icon: I.ui('globe'), action: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buildPreviewDoc().replace(/^<script>[\s\S]*?<\/script>/, '')], { type: 'text/html' })); a.download = 'page.html'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); } }, { label: 'Download all files', icon: I.ui('download'), action: () => Object.keys(files).forEach((n, i) => setTimeout(() => save1(n), i * 250)) }], q.right - 220, q.bottom + 6); };
      $('.cx-ask input').onchange = e => { autoEdit = e.target.checked; }; $('.cx-send').onclick = () => askAi(); ask.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); askAi(); } };
      $('.cx-fresh').onclick = () => { aiAbort?.abort(); aiMessages = []; drawLog(); ask.focus(); };
      undoBtn.onclick = () => { if (!lastSnapshot) return; for (const k in files) delete files[k]; Object.assign(files, lastSnapshot.files); openTabs = lastSnapshot.openTabs; activeFile = lastSnapshot.activeFile; lastSnapshot = null; undoBtn.hidden = true; save(); ST.emit('fs:change'); render(); ST.toast('Undid the last AI edit'); };
      const grip = $('.cx-grip'); grip.onpointerdown = e => { e.preventDefault(); grip.setPointerCapture(e.pointerId); root.classList.add('sizing'); const box = $('.cx-split').getBoundingClientRect(); grip.onpointermove = m => $('.cx-prev').style.setProperty('--w', Math.min(75, Math.max(18, (box.right - m.clientX) / box.width * 100)) + '%'); grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = grip.onpointerup = null; root.classList.remove('sizing'); }; };

      render();
      return {
        onParams(p) { if (p?.file) { if (saveT) save(); Object.assign(files, loadFiles()); if (p.file in files) open(p.file); } },
        cleanup() { if (saveT) save(); window.removeEventListener('message', onMsg); aiAbort?.abort(); clearTimeout(prevT); }
      };
    }
  });
})();
