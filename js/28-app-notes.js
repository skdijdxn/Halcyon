
(() => {
  'use strict';

  const NOTES_KEY = 'hal.notes.v1';   // [{ id, title, body, updated, pinned, color }] - also read by Files (/Notes) and search

  function loadNotes() {
    try {
      const arr = JSON.parse(localStorage.getItem(NOTES_KEY) || 'null');
      if (Array.isArray(arr)) return arr.filter(n => n && n.id);
    } catch { }
    return [];
  }

  const when = ms => {
    const d = new Date(ms), now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: !window.HalcyonState.get('clock24h') });
    const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
    if (days === 1) return 'Yesterday';
    if (days < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
  };

  const COLORS = [['', 'None'], ['#ff8a80', 'Red'], ['#ffb867', 'Orange'], ['#f3d667', 'Yellow'], ['#7fdba2', 'Green'], ['#6fbdff', 'Blue'], ['#c39bff', 'Purple'], ['#ff93c4', 'Pink']];
  // a list is easier to look through in parts
  const partOf = n => { if (n.pinned) return 'Pinned'; const d = Math.round((new Date(new Date().toDateString()) - new Date(new Date(n.updated).toDateString())) / 864e5); return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 7 ? 'This week' : d < 31 ? 'This month' : 'Older'; };
  const todos = b => { const m = (b || '').match(/^\s*(?:[-*]|\d+[.)])\s+\[[ xX]\]/gm) || []; return [m.filter(x => /\[[xX]\]/.test(x)).length, m.length]; };

  window.HalcyonWM.registerApp({
    id: 'notes',
    name: 'Notes',
    short: 'Notes',
    title: 'Notes',
    width: 940,
    height: 620,
    mount(container, win, opts = {}) {
      const I = window.HalcyonIcons;
      let notes = loadNotes();
      const order = () => notes.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updated - a.updated);
      let activeId = opts.id && notes.some(n => n.id === opts.id) ? opts.id : order()[0]?.id || null;
      let query = '', reading = false, saveT = 0;
      const TOOLS = [['heading', 'Heading'], ['bold', 'Bold (Ctrl B)'], ['italic', 'Italic (Ctrl I)'], '', ['list', 'List'], ['todo', 'To-do list'], ['quote', 'Quote'], '', ['code', 'Code'], ['link', 'Link (Ctrl K)']];

      container.innerHTML = `<div class="nx">
        <aside class="nx-side">
          <div class="nx-top"><label class="fx-find">${I.ui('search')}<input type="search" placeholder="Search notes" spellcheck="false" aria-label="Search notes"></label><button type="button" class="nx-new" title="New note" aria-label="New note">${I.ui('edit')}</button></div>
          <div class="nx-list"></div>
        </aside>
        <section class="nx-main">
          <div class="nx-blank" hidden><svg class="ap" viewBox="0 0 24 24"><path class="f" d="M19 10.5V6a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h3.500"/><path d="M8 7.750h7M8 11.750h4M20.300 12.950a1.850 1.850 0 0 1 0 2.600l-4.700 4.700-3.350.75.750-3.350 4.700-4.700a1.850 1.850 0 0 1 2.600 0Z"/></svg><h3>Write something down</h3><p>Notes save by themselves${window.HalcyonAccount?.info().signedIn ? ' and follow you to your other devices' : ''}.</p><button type="button" class="wos-btn wos-btn-primary nx-new">New note</button></div>
          <div class="nx-page">
            <div class="nx-bar"><div class="nx-tools" role="toolbar" aria-label="Formatting">${TOOLS.map(t => t ? `<button type="button" class="ib" data-f="${t[0]}" title="${t[1]}" aria-label="${t[1]}">${I.ui(t[0])}</button>` : '<i></i>').join('')}</div>
              <div class="fx-view nx-mode" role="group" aria-label="View"><button type="button" data-m="0">Write</button><button type="button" data-m="1">Read</button></div>
              <button type="button" class="ib nx-pin" title="Pin to top" aria-label="Pin to top"></button><button type="button" class="ib nx-more" title="More" aria-label="More">${I.ui('more')}</button></div>
            <div class="nx-paper"><div class="nx-col"><textarea class="nx-title" rows="1" placeholder="Title" spellcheck="false" aria-label="Title"></textarea><div class="nx-when"></div>
              <textarea class="nx-text" placeholder="Start writing" aria-label="Note"></textarea><div class="nx-read chat-ai-body" hidden></div></div></div>
            <footer class="fx-foot"><span class="nx-stats"></span><span class="nx-saved"></span></footer>
          </div>
        </section>
      </div>`;

      const $ = s => container.querySelector(s), listEl = $('.nx-list'), titleIn = $('.nx-title'), editor = $('.nx-text'), readEl = $('.nx-read'), paper = $('.nx-paper');
      const cur = () => notes.find(n => n.id === activeId);
      const grow = () => { titleIn.style.height = '0'; titleIn.style.height = titleIn.scrollHeight + 'px'; if (editor.hidden) return; const y = paper.scrollTop; editor.style.height = '0'; editor.style.height = Math.max(editor.scrollHeight + 40, paper.clientHeight - 150) + 'px'; paper.scrollTop = y; };

      function save() {
        clearTimeout(saveT); saveT = 0;
        try { localStorage.setItem(NOTES_KEY, JSON.stringify(notes)); $('.nx-saved').textContent = 'Saved'; }
        catch { $('.nx-saved').textContent = 'Not saved: browser storage is full'; }
      }
      const saveSoon = () => { $('.nx-saved').textContent = 'Saving\u2026'; clearTimeout(saveT); saveT = setTimeout(save, 250); };
      const touch = () => { const n = cur(); if (!n) return null; n.updated = Date.now(); saveSoon(); clearTimeout(listT); listT = setTimeout(drawList, 200); return n; };
      let listT = 0;

      function drawList() {
        const q = query.toLowerCase(), show = order().filter(n => !q || (n.title + '\n' + n.body).toLowerCase().includes(q)), y = listEl.scrollTop, out = []; let part = '';
        if (!show.length) { const d = document.createElement('p'); d.className = 'nx-none'; d.textContent = notes.length ? 'No notes match that.' : 'Your notes show up here.'; listEl.replaceChildren(d); return; }
        for (const n of show) {
          const p = partOf(n); if (p !== part) { part = p; const h = document.createElement('h4'); h.textContent = p; out.push(h); }
          const b = document.createElement('button'), [did, all] = todos(n.body); b.type = 'button'; b.className = 'nx-i' + (n.id === activeId ? ' on' : ''); if (n.color) b.style.setProperty('--nc', n.color);
          b.innerHTML = `<b></b><span></span><small><time>${when(n.updated)}</time>${all ? `<em>${I.ui('todo')}${did}/${all}</em>` : ''}</small>`;
          b.querySelector('b').textContent = n.title || 'Untitled'; b.querySelector('span').textContent = (n.body || '').replace(/^\s*(?:[-*]|\d+[.)])\s+(\[[ xX]\]\s*)?/gm, '').replace(/[#*`>_\n]+/g, ' ').trim().slice(0, 110) || 'Nothing written yet';
          b.onclick = () => { if (saveT) save(); activeId = n.id; render(); }; b.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); if (saveT) save(); activeId = n.id; render(); more(e.clientX, e.clientY); }; out.push(b);
        }
        listEl.replaceChildren(...out); listEl.scrollTop = y;
      }
      function stats() { const t = cur()?.body || '', w = t.trim() ? t.trim().split(/\s+/).length : 0; $('.nx-stats').textContent = `${w.toLocaleString()} ${w === 1 ? 'word' : 'words'}${w > 250 ? `, about ${Math.round(w / 220)} min to read` : ''}`; }
      function drawRead() {
        const n = cur(); if (!n) return; let k = -1;
        readEl.innerHTML = window.HalcyonMarkdown(n.body || '_Nothing here yet._').replace(/<li>\[( |x|X)\]\s*(.*?)<\/li>/g, (_, c, t) => `<li class="n-todo${c === ' ' ? '' : ' did'}"><label><input type="checkbox" data-k="${++k}" ${c === ' ' ? '' : 'checked'}><span>${t}</span></label></li>`);
      }
      function render() {
        const n = cur(); $('.nx-blank').hidden = !!n; $('.nx-page').hidden = !n; drawList(); if (!n) { win.setTitle('Notes'); return; }
        titleIn.value = n.title === 'Untitled' ? '' : n.title; editor.value = n.body || ''; editor.hidden = reading; readEl.hidden = !reading;
        $('.nx-when').textContent = new Date(n.updated).toLocaleString(undefined, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: !window.HalcyonState.get('clock24h') });
        container.querySelectorAll('.nx-mode button').forEach(b => { const on = !!+b.dataset.m === reading; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); $('.nx-tools').classList.toggle('off', reading); $('.nx-tools').inert = reading;
        const pin = $('.nx-pin'); pin.innerHTML = I.ui(n.pinned ? 'pinFill' : 'pin'); pin.classList.toggle('on', !!n.pinned); pin.title = n.pinned ? 'Unpin' : 'Pin to top'; pin.setAttribute('aria-label', pin.title); $('.nx-page').style.setProperty('--nc', n.color || 'transparent');
        $('.nx-saved').textContent = ''; if (reading) drawRead(); stats(); grow(); paper.scrollTop = 0;
      }
      function add() { if (saveT) save(); const n = { id: 'n-' + Date.now().toString(36), title: '', body: '', updated: Date.now() }; notes.unshift(n); activeId = n.id; reading = false; query = ''; $('.fx-find input').value = ''; save(); render(); titleIn.focus(); }

      /* ----- formatting: it's all Markdown underneath ----- */
      const type = (t, a, b) => { editor.focus(); editor.setSelectionRange(a, b); if (!document.execCommand('insertText', false, t)) { editor.setRangeText(t, a, b, 'end'); editor.dispatchEvent(new Event('input')); } };   // keeps Ctrl+Z working
      function wrap(mark) { const a = editor.selectionStart, b = editor.selectionEnd, v = editor.value, n = mark.length; if (v.slice(a - n, a) === mark && v.slice(b, b + n) === mark) { const t = v.slice(a, b); type(t, a - n, b + n); editor.setSelectionRange(a - n, a - n + t.length); return; } type(mark + v.slice(a, b) + mark, a, b); editor.setSelectionRange(a + n, b + n); }
      function each(pre, was) { const v = editor.value, a = v.lastIndexOf('\n', editor.selectionStart - 1) + 1, e = v.indexOf('\n', editor.selectionEnd), b = e < 0 ? v.length : e, L = v.slice(a, b).split('\n'), on = L.every(l => l.startsWith(pre)); type(L.map(l => on ? l.slice(pre.length) : pre + l.replace(was, '')).join('\n'), a, b); }
      const DO = { heading: () => each('## ', /^#{1,6} /), bold: () => wrap('**'), italic: () => wrap('*'), list: () => each('- ', /^\s*(?:- \[[ xX]\] |[-*] |> )/), todo: () => each('- [ ] ', /^\s*(?:[-*] |> )/), quote: () => each('> ', /^\s*(?:- \[[ xX]\] |[-*] )/), code: () => { const a = editor.selectionStart, b = editor.selectionEnd, t = editor.value.slice(a, b); if (t.includes('\n')) type('```\n' + t + '\n```', a, b); else wrap('`'); }, link: () => { const a = editor.selectionStart, b = editor.selectionEnd, t = editor.value.slice(a, b) || 'link'; type(`[${t}](https://)`, a, b); const at = a + t.length + 3; editor.setSelectionRange(at, at + 8); } };
      container.querySelectorAll('[data-f]').forEach(b => { b.onpointerdown = e => e.preventDefault(); b.onclick = () => DO[b.dataset.f](); });

      titleIn.addEventListener('input', () => { titleIn.value = titleIn.value.replace(/\n/g, ' '); grow(); const n = touch(); if (n) n.title = titleIn.value; });
      titleIn.addEventListener('keydown', e => { if (e.key === 'Enter' || (e.key === 'ArrowDown' && titleIn.selectionStart === titleIn.value.length)) { e.preventDefault(); if (reading) return; editor.focus(); editor.setSelectionRange(0, 0); } });
      editor.addEventListener('input', () => { const n = touch(); if (n) n.body = editor.value; stats(); grow(); });
      editor.addEventListener('keydown', e => {
        const mod = e.ctrlKey || e.metaKey, f = mod && !e.shiftKey && { b: 'bold', i: 'italic', k: 'link' }[e.key.toLowerCase()]; if (f) { e.preventDefault(); e.stopPropagation(); DO[f](); return; }
        if (e.key === 'Tab') { e.preventDefault(); type('  ', editor.selectionStart, editor.selectionEnd); }
        else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          // carry a list on to the next line; a second Enter on an empty item ends it
          const at = editor.selectionStart, from = editor.value.lastIndexOf('\n', at - 1) + 1, m = /^(\s*)([-*]|\d+[.)])( \[[ xX]\])? (.*)$/.exec(editor.value.slice(from, at)); if (!m) return; e.preventDefault();
          if (!m[4].trim()) type('', from, at); else type('\n' + m[1] + (/\d/.test(m[2]) ? (parseInt(m[2]) + 1) + m[2].slice(-1) : m[2]) + (m[3] ? ' [ ]' : '') + ' ', at, editor.selectionEnd);
        }
      });
      readEl.addEventListener('change', e => {
        const k = +e.target.dataset.k, n = cur(); if (!n || Number.isNaN(k)) return; let i = -1;
        n.body = n.body.replace(/^(\s*(?:[-*]|\d+[.)])\s+)\[( |x|X)\]/gm, (all, pre, c) => ++i === k ? `${pre}[${c === ' ' ? 'x' : ' '}]` : all); n.updated = Date.now(); editor.value = n.body; save(); drawList(); e.target.closest('.n-todo').classList.toggle('did', e.target.checked);
      });
      const paint = c => { const n = cur(); if (!n) return; if (c) n.color = c; else delete n.color; save(); render(); };
      function pin() { const n = cur(); if (!n) return; n.pinned = !n.pinned; save(); render(); }
      function remove() {
        const i = notes.findIndex(n => n.id === activeId); if (i < 0) return; const [gone] = notes.splice(i, 1); activeId = order()[0]?.id || null; save(); render();
        if (gone.body || gone.title) window.HalcyonState.toast(`Deleted \u201c${gone.title || 'Untitled'}\u201d`, { duration: 6000, action: { label: 'Undo', run: () => {
          // the window may be closed by now, so put it back in storage and refresh whatever is open
          const all = loadNotes(); all.splice(Math.min(i, all.length), 0, gone); try { localStorage.setItem(NOTES_KEY, JSON.stringify(all)); } catch { } window.HalcyonState.emit('notes:reload', gone.id);
        } } });
      }
      function download() { const n = cur(); if (!n) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([n.body], { type: 'text/markdown' })); a.download = (n.title || 'note').replace(/[\\/:*?"<>|]/g, '_') + '.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
      function more(x, y) { const n = cur(); if (!n) return; window.HalcyonMenu.open([{ label: n.pinned ? 'Unpin' : 'Pin to top', icon: I.ui(n.pinned ? 'pinFill' : 'pin'), action: pin }, { label: 'Colour', icon: `<span class="nx-dot" style="--nc:${n.color || 'transparent'}"></span>`, submenu: COLORS.map(([c, name]) => ({ label: name, checked: (n.color || '') === c, icon: `<span class="nx-dot" style="--nc:${c || 'transparent'}"></span>`, action: () => paint(c) })) }, { label: 'Make a copy', icon: I.ui('copy'), action: () => { const c = { ...n, id: 'n-' + Date.now().toString(36), title: (n.title || 'Untitled') + ' copy', pinned: false, updated: Date.now() }; notes.unshift(c); activeId = c.id; save(); render(); } }, { label: 'Copy the text', icon: I.ui('copy'), action: () => navigator.clipboard?.writeText(n.body || '').then(() => window.HalcyonState.toast('Copied')).catch(() => { }) }, { label: 'Download', icon: I.ui('download'), action: download }, 'sep', { label: 'Delete', icon: I.ui('trash'), danger: true, action: remove }], x, y); }
      container.querySelectorAll('.nx-new').forEach(b => b.addEventListener('click', add));
      $('.fx-find input').addEventListener('input', e => { query = e.target.value.trim(); drawList(); });
      container.querySelectorAll('.nx-mode button').forEach(b => b.addEventListener('click', () => { reading = !!+b.dataset.m; if (saveT) save(); render(); if (!reading) editor.focus({ preventScroll: true }); }));
      $('.nx-pin').addEventListener('click', pin); $('.nx-more').addEventListener('click', e => { const q = e.currentTarget.getBoundingClientRect(); more(q.right - 236, q.bottom + 6); });
      paper.addEventListener('pointerdown', e => { if ((e.target === paper || e.target.classList.contains('nx-col')) && !reading) { e.preventDefault(); editor.focus(); editor.setSelectionRange(editor.value.length, editor.value.length); } });
      const off = window.HalcyonState.on('notes:reload', id => { notes = loadNotes(); if (id) activeId = id; else if (!cur()) activeId = order()[0]?.id || null; render(); }), wide = new ResizeObserver(() => grow()); wide.observe(paper);

      render();
      return {
        onParams(p) { if (p?.id && notes.some(n => n.id === p.id)) { if (saveT) save(); activeId = p.id; render(); } },
        cleanup() { if (saveT) save(); clearTimeout(listT); off(); wide.disconnect(); }
      };
    }
  });
})();
