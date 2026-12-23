
(() => {
  'use strict';

  const NOTES_KEY = 'wavedos.notes.v1';   // [{ id, title, body, updated, pinned }] - also read by Files (/Notes) and search

  function loadNotes() {
    try {
      const arr = JSON.parse(localStorage.getItem(NOTES_KEY) || 'null');
      if (Array.isArray(arr)) return arr.filter(n => n && n.id);
    } catch { }
    return [];
  }

  const when = ms => {
    const d = new Date(ms), now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: !window.WavedState.get('clock24h') });
    const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
    if (days === 1) return 'Yesterday';
    if (days < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
  };

  window.WavedWM.registerApp({
    id: 'notes',
    name: 'Notes',
    short: 'Notes',
    title: 'Notes',
    width: 820,
    height: 540,
    mount(container, win, opts = {}) {
      const I = window.WavedIcons;
      let notes = loadNotes();
      const order = () => notes.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updated - a.updated);
      let activeId = opts.id && notes.some(n => n.id === opts.id) ? opts.id : order()[0]?.id || null;
      let query = '', reading = false, saveT = 0;

      container.innerHTML = `
        <div class="app-split notes-app">
          <aside class="app-sidebar">
            <div class="notes-top">
              <input type="text" class="wos-input n-find" placeholder="Search notes" spellcheck="false" aria-label="Search notes" />
              <button type="button" class="wos-btn wos-btn-primary n-new" title="New note" aria-label="New note">${I.ui('plus')}</button>
            </div>
            <div class="notes-list"></div>
          </aside>
          <section class="app-main">
            <div class="notes-blank" hidden><p>No note selected</p><button type="button" class="wos-btn wos-btn-primary n-new">Write a note</button></div>
            <div class="notes-page">
              <div class="app-toolbar">
                <input type="text" class="n-title" placeholder="Title" spellcheck="false" aria-label="Title" />
                <button type="button" class="wos-btn n-pin" title="Pin to top" aria-label="Pin to top">${I.ui('pin')}</button>
                <button type="button" class="wos-btn n-read">Preview</button>
                <button type="button" class="wos-btn n-export" title="Download as Markdown" aria-label="Download as Markdown">${I.ui('download')}</button>
                <button type="button" class="wos-btn wos-btn-danger n-del" title="Delete" aria-label="Delete">${I.ui('trash')}</button>
              </div>
              <textarea class="note-editor" placeholder="Write anything. Markdown works: # heading, - list, - [ ] to-do, **bold**" aria-label="Note"></textarea>
              <div class="note-read chat-ai-body" hidden></div>
              <div class="app-statusbar"><span class="n-stats"></span><span class="n-saved"></span></div>
            </div>
          </section>
        </div>`;

      const $ = s => container.querySelector(s);
      const listEl = $('.notes-list'), titleIn = $('.n-title'), editor = $('.note-editor'), readEl = $('.note-read');
      const cur = () => notes.find(n => n.id === activeId);

      function save() {
        clearTimeout(saveT); saveT = 0;
        try { localStorage.setItem(NOTES_KEY, JSON.stringify(notes)); $('.n-saved').textContent = 'Saved'; }
        catch { $('.n-saved').textContent = 'Not saved: browser storage is full'; }
      }
      const saveSoon = () => { $('.n-saved').textContent = 'Saving\u2026'; clearTimeout(saveT); saveT = setTimeout(save, 250); };

      function drawList() {
        listEl.innerHTML = '';
        const q = query.toLowerCase(), show = order().filter(n => !q || (n.title + '\n' + n.body).toLowerCase().includes(q));
        if (!show.length) { listEl.innerHTML = `<div class="notes-none">${notes.length ? 'No matches' : 'Your notes show up here'}</div>`; return; }
        show.forEach(n => {
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'note-item' + (n.id === activeId ? ' active' : '');
          row.innerHTML = `<b></b><span><i>${when(n.updated)}</i> <em></em></span>${n.pinned ? I.ui('pin') : ''}`;
          row.querySelector('b').textContent = n.title || 'Untitled';
          row.querySelector('em').textContent = (n.body || 'Empty').replace(/[#*`>\n]+/g, ' ').trim().slice(0, 60);
          row.addEventListener('click', () => { if (saveT) save(); activeId = n.id; render(); });
          listEl.appendChild(row);
        });
      }
      function stats() {
        const t = cur()?.body || '', w = t.trim() ? t.trim().split(/\s+/).length : 0;
        $('.n-stats').textContent = `${w} ${w === 1 ? 'word' : 'words'}, ${t.length} characters`;
      }
      function drawRead() {
        const n = cur(); if (!n) return;
        let k = -1;
        readEl.innerHTML = window.HalcyonMarkdown(n.body || '_Nothing here yet._').replace(/<li>\[( |x|X)\]\s*/g, (_, c) => `<li class="n-todo"><input type="checkbox" data-k="${++k}" ${c === ' ' ? '' : 'checked'}> `);
      }
      function render() {
        const n = cur();
        $('.notes-blank').hidden = !!n; $('.notes-page').hidden = !n;
        drawList();
        if (!n) return;
        titleIn.value = n.title === 'Untitled' ? '' : n.title;
        editor.value = n.body || '';
        editor.hidden = reading; readEl.hidden = !reading;
        $('.n-read').textContent = reading ? 'Edit' : 'Preview';
        $('.n-pin').classList.toggle('wos-btn-primary', !!n.pinned);
        $('.n-saved').textContent = '';
        if (reading) drawRead();
        stats();
      }
      function add() {
        const n = { id: 'n-' + Date.now().toString(36), title: '', body: '', updated: Date.now() };
        notes.unshift(n); activeId = n.id; reading = false; query = ''; $('.n-find').value = '';
        save(); render(); titleIn.focus();
      }

      titleIn.addEventListener('input', () => { const n = cur(); if (!n) return; n.title = titleIn.value; n.updated = Date.now(); saveSoon(); drawList(); });
      titleIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); editor.focus(); } });
      editor.addEventListener('input', () => { const n = cur(); if (!n) return; n.body = editor.value; n.updated = Date.now(); saveSoon(); stats(); drawList(); });
      editor.addEventListener('keydown', e => {
        if (e.key === 'Tab') { e.preventDefault(); editor.setRangeText('  ', editor.selectionStart, editor.selectionEnd, 'end'); editor.dispatchEvent(new Event('input')); }
        else if (e.key === 'Enter' && !e.shiftKey) {
          // carry a list on to the next line; a second Enter on an empty item ends it
          const at = editor.selectionStart, from = editor.value.lastIndexOf('\n', at - 1) + 1, line = editor.value.slice(from, at);
          const m = /^(\s*)([-*]|\d+[.)])( \[[ xX]\])? (.*)$/.exec(line);
          if (!m) return;
          e.preventDefault();
          if (!m[4].trim()) editor.setRangeText('', from, at, 'end');
          else editor.setRangeText('\n' + m[1] + (/\d/.test(m[2]) ? (parseInt(m[2]) + 1) + m[2].slice(-1) : m[2]) + (m[3] ? ' [ ]' : '') + ' ', at, editor.selectionEnd, 'end');
          editor.dispatchEvent(new Event('input'));
        }
      });
      readEl.addEventListener('change', e => {
        const k = +e.target.dataset.k, n = cur(); if (!n || Number.isNaN(k)) return;
        let i = -1;
        n.body = n.body.replace(/^(\s*(?:[-*]|\d+[.)])\s+)\[( |x|X)\]/gm, (all, pre, c) => ++i === k ? `${pre}[${c === ' ' ? 'x' : ' '}]` : all);
        n.updated = Date.now(); save(); drawList();
      });
      container.querySelectorAll('.n-new').forEach(b => b.addEventListener('click', add));
      $('.n-find').addEventListener('input', e => { query = e.target.value.trim(); drawList(); });
      $('.n-read').addEventListener('click', () => { reading = !reading; render(); if (!reading) editor.focus(); });
      $('.n-pin').addEventListener('click', () => { const n = cur(); n.pinned = !n.pinned; save(); render(); });
      $('.n-del').addEventListener('click', () => {
        const i = notes.findIndex(n => n.id === activeId); if (i < 0) return;
        const [gone] = notes.splice(i, 1);
        activeId = order()[0]?.id || null; save(); render();
        if (gone.body || gone.title) window.WavedState.toast(`Deleted \u201c${gone.title || 'Untitled'}\u201d`, {
          duration: 6000, action: { label: 'Undo', run: () => {
            // the window may be closed by now, so put it back in storage and refresh whatever is open
            const all = loadNotes(); all.splice(Math.min(i, all.length), 0, gone);
            try { localStorage.setItem(NOTES_KEY, JSON.stringify(all)); } catch { }
            window.WavedState.emit('notes:reload', gone.id);
          } }
        });
      });
      $('.n-export').addEventListener('click', () => {
        const n = cur(); if (!n) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([n.body], { type: 'text/markdown' }));
        a.download = (n.title || 'note').replace(/[\\/:*?"<>|]/g, '_') + '.md';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      });
      const off = window.WavedState.on('notes:reload', id => { notes = loadNotes(); if (id) activeId = id; render(); });

      render();
      return {
        onParams(p) { if (p?.id && notes.some(n => n.id === p.id)) { activeId = p.id; render(); } },
        cleanup() { if (saveT) save(); off(); }
      };
    }
  });
})();
