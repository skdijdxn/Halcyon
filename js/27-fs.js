
(() => {
  'use strict';

  const FS_KEY = 'hal.fs.v1';
  const IDE_KEY = 'hal.halcyonide.v1';
  const NOTES_KEY = 'hal.notes.v1';

  const DEFAULT_FS = {
    '/Home': { type: 'dir', mtime: Date.now() },
    '/Home/Desktop': { type: 'dir', mtime: Date.now() },
    '/Home/Documents': { type: 'dir', mtime: Date.now() },
    '/Home/Downloads': { type: 'dir', mtime: Date.now() },
    '/Home/Media': { type: 'dir', mtime: Date.now() },
    '/Home/Documents/Welcome.txt': {
      type: 'file',
      mime: 'text/plain',
      content: 'Halcyon Virtual Filesystem\n\n- /Code syncs live with Halcyon IDE.\n- /Notes syncs live with Notes.\n- Upload local text, code, audio, image, or video files into any folder.\n',
      mtime: Date.now()
    },
    '/Trash': { type: 'dir', mtime: Date.now() }
  };

  function loadStore() {
    try {
      const raw = JSON.parse(localStorage.getItem(FS_KEY) || 'null');
      if (raw && typeof raw === 'object' && raw['/Home']) return raw;
    } catch { }
    return JSON.parse(JSON.stringify(DEFAULT_FS));
  }

  function saveStore(fs) {
    try { localStorage.setItem(FS_KEY, JSON.stringify(fs)); return true; }
    catch { window.HalcyonState?.toast('There isn\u2019t enough room in this browser to save that. Files here can only hold about 5 MB in total.', { title: 'Files', duration: 6000, force: true }); return false; }
  }

  function normPath(p) {
    const clean = ('/' + String(p || '/Home').replace(/\\/g, '/')).replace(/\/+/g, '/').replace(/\/$/, '');
    return clean || '/';
  }

  function parentDir(p) {
    const n = normPath(p);
    const idx = n.lastIndexOf('/');
    return idx <= 0 ? '/Home' : n.slice(0, idx);
  }

  function baseName(p) {
    const n = normPath(p);
    const idx = n.lastIndexOf('/');
    return idx >= 0 ? n.slice(idx + 1) : n;
  }

  function extOf(name) {
    const m = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    return m ? m[1] : '';
  }

  function guessMime(name) {
    const e = extOf(name);
    const map = {
      txt: 'text/plain', md: 'text/markdown', html: 'text/html', htm: 'text/html',
      css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', ts: 'text/typescript',
      json: 'application/json', py: 'text/x-python', sh: 'text/x-shellscript', xml: 'text/xml',
      svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
      webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', wav: 'audio/wav',
      m4a: 'audio/mp4', ogg: 'audio/ogg', flac: 'audio/flac', mp4: 'video/mp4', webm: 'video/webm'
    };
    return map[e] || 'application/octet-stream';
  }

  function isTextLike(name, mime) {
    const m = String(mime || '');
    if (m.startsWith('text/') || m === 'application/json' || m === 'image/svg+xml') return true;
    return /^(txt|md|html|htm|css|js|mjs|ts|tsx|jsx|json|py|sh|yml|yaml|toml|ini|cfg|log|csv|xml|c|cpp|h|rs|go|java)$/i.test(extOf(name));
  }

  function isCodeLike(name) {
    return /^(html|htm|css|js|mjs|ts|tsx|jsx|json|py|sh|xml|c|cpp|h|rs|go|java)$/i.test(extOf(name));
  }

  function fmtBytes(n) {
    const b = Math.max(0, Number(n) || 0);
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function fmtDate(ms) {
    if (!ms) return '—';
    const d = new Date(ms);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' +
      d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function readIdeFiles() {
    try {
      const obj = JSON.parse(localStorage.getItem(IDE_KEY) || 'null');
      return obj && typeof obj === 'object' ? obj : {};
    } catch { return {}; }
  }
  function writeIdeFiles(obj) {
    try { localStorage.setItem(IDE_KEY, JSON.stringify(obj)); } catch { }
  }

  function readNotes() {
    try {
      const arr = JSON.parse(localStorage.getItem(NOTES_KEY) || 'null');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }
  function writeNotes(arr) {
    try { localStorage.setItem(NOTES_KEY, JSON.stringify(arr)); } catch { }
    window.HalcyonState?.emit('notes:reload');
  }

  window.HalcyonFS = {
    load: loadStore,
    save: saveStore,
    norm: normPath,
    mime: guessMime,
    writeFile(path, content, mime) {
      const fs = loadStore();
      const np = normPath(path);
      fs[np] = { type: 'file', content: String(content ?? ''), mime: mime || guessMime(np), mtime: Date.now() };
      saveStore(fs);
      window.HalcyonState?.emit('fs:change');
    }
  };

  window.HalcyonWM.registerApp({
    id: 'files',
    name: 'Files',
    short: 'Files',
    title: 'Files',
    width: 1040,
    height: 660,
    mount(container, win, opts = {}) {
      const I = window.HalcyonIcons;
      let fs = loadStore();
      let curDir = normPath(opts.path || '/Home');
      let history = [curDir];
      let histPos = 0;
      let viewMode = 'grid', sortBy = 'name';
      try { const v = JSON.parse(localStorage.getItem('hal.files.view') || '{}'); viewMode = v.view === 'list' ? 'list' : 'grid'; sortBy = ['name', 'date', 'type', 'size'].includes(v.sort) ? v.sort : 'name'; } catch { }
      const keepView = () => { try { localStorage.setItem('hal.files.view', JSON.stringify({ view: viewMode, sort: sortBy })); } catch { } };
      let selectedKey = '';
      let searchQ = '';
      let linuxEntries = [];
      let linuxRemotePath = '';
      let linuxLoading = false;
      let linuxError = '';
      let linuxFileCache = new Map();

      const linuxOn = () => !!window.HalcyonLinux?.getWsUrl?.();
      const NAMES = { '/Home': 'Home', '/Code': 'IDE projects', '/Notes': 'Notes', '/Music': 'Music queue', '/Linux': 'Linux', '/Trash': 'Trash' };
      const KIND = { '/Home': 'home', '/Home/Desktop': 'desktop', '/Home/Documents': 'documents', '/Home/Downloads': 'downloads', '/Home/Media': 'media', '/Code': 'code', '/Notes': 'notes', '/Music': 'music', '/Linux': 'linux' };
      const TINT = { '/Code': '#62c6d6', '/Notes': '#f0c25a', '/Music': '#ff8abf', '/Linux': '#8fe08f' };
      const PLACES = [
        ['', ['/Home', '/Home/Desktop', '/Home/Documents', '/Home/Downloads', '/Home/Media']],
        ['From your apps', ['/Code', '/Notes', '/Music', '/Linux']],
        ['', ['/Trash']]
      ];

      function isLinuxDir(d) { return d === '/Linux' || d.startsWith('/Linux/'); }
      function toRemotePath(d) {
        if (d === '/Linux') return '';
        return d.slice('/Linux'.length) || '/';
      }
      function fromRemotePath(rp) {
        const clean = normPath(rp || '/');
        return '/Linux' + (clean === '/' ? '' : clean);
      }

      async function loadLinuxDir(vDir) {
        if (!window.HalcyonLinux) { linuxError = 'Linux bridge unavailable'; linuxEntries = []; render(); return; }
        linuxLoading = true;
        linuxError = '';
        render();
        try {
          const res = await window.HalcyonLinux.listDir(toRemotePath(vDir));
          linuxRemotePath = res.path || '/';
          linuxEntries = (res.entries || []).map(e => ({
            key: fromRemotePath(e.path),
            remotePath: e.path,
            name: e.name,
            type: e.type === 'dir' ? 'dir' : 'file',
            source: 'linux',
            mime: e.type === 'dir' ? 'inode/directory' : guessMime(e.name),
            size: e.size || 0,
            content: linuxFileCache.get(e.path) ?? null,
            mtime: e.mtime || Date.now()
          }));
          if (curDir === '/Linux' && linuxRemotePath && linuxRemotePath !== '/') {
            curDir = fromRemotePath(linuxRemotePath);
            history[histPos] = curDir;
          }
        } catch (err) {
          linuxError = err?.message || 'Unable to connect to Linux container';
          linuxEntries = [];
        } finally {
          linuxLoading = false;
          render();
        }
      }

      container.innerHTML = `<div class="fx">
        <aside class="fx-side"><nav></nav><div class="fx-room"><div><span>Storage</span><b></b></div><i><u></u></i></div></aside>
        <section class="fx-main">
          <div class="fx-bar">
            <button type="button" class="ib fx-back" title="Back" aria-label="Back">${I.ui('back')}</button><button type="button" class="ib fx-fwd" title="Forward" aria-label="Forward">${I.ui('fwd')}</button>
            <div class="fx-path"></div>
            <label class="fx-find">${I.ui('search')}<input type="search" placeholder="Search this folder" autocomplete="off" spellcheck="false" aria-label="Search this folder"></label>
            <button type="button" class="ib fx-sort" title="Sort" aria-label="Sort">${I.ui('sort')}</button>
            <div class="fx-view" role="group" aria-label="View"><button type="button" data-v="grid" title="Icons" aria-label="Icons">${I.ui('grid')}</button><button type="button" data-v="list" title="List" aria-label="List">${I.ui('list')}</button></div>
            <button type="button" class="wos-btn wos-btn-primary fx-new">${I.ui('plus')}<span>New</span></button>
            <input type="file" multiple hidden>
          </div>
          <div class="fx-body"><div class="fx-pane" tabindex="-1"></div><aside class="fe-inspector" hidden></aside></div>
          <footer class="fx-foot"></footer>
          <div class="fx-drop">Drop to add to this folder</div>
        </section>
      </div>`;


      const $ = q => container.querySelector(q);
      const placesEl = $('.fx-side nav'), backBtn = $('.fx-back'), fwdBtn = $('.fx-fwd'), crumbsEl = $('.fx-path'), searchIn = $('.fx-find input'), filesPane = $('.fx-pane'), inspEl = $('.fe-inspector'), fileIn = $('input[type=file]'), footEl = $('.fx-foot'), rootEl = $('.fx');

      function listEntries(dir) {
        fs = loadStore();
        const items = [];

        if (isLinuxDir(dir)) {
          linuxEntries.forEach(it => items.push(it));
        } else if (dir === '/Code') {
          const ide = readIdeFiles();
          Object.entries(ide).forEach(([name, content]) => {
            const str = String(content ?? '');
            items.push({
              key: '/Code/' + name,
              name,
              type: 'file',
              source: 'ide',
              mime: guessMime(name),
              size: new Blob([str]).size,
              content: str,
              mtime: Date.now()
            });
          });
        } else if (dir === '/Notes') {
          const notes = readNotes();
          notes.forEach(n => {
            const title = (n.title || 'Untitled').replace(/[\\/:*?"<>|]/g, '_') + '.md';
            const body = String(n.body || '');
            items.push({
              key: '/Notes/' + n.id,
              noteId: n.id,
              name: title,
              type: 'file',
              source: 'notes',
              mime: 'text/markdown',
              size: new Blob([body]).size,
              content: body,
              mtime: n.updated || Date.now()
            });
          });
        } else if (dir === '/Music') {
          const st = window.HalcyonMusic?.getState?.();
          (st?.queue || []).forEach((tr, i) => {
            items.push({
              key: '/Music/' + i + ':' + (tr.id || tr.title),
              trackIdx: i,
              track: tr,
              name: `${tr.title} — ${tr.artist}.m4a`,
              type: 'file',
              source: 'music',
              mime: 'audio/mp4',
              size: (tr.duration || 180) * 16000,
              mtime: Date.now()
            });
          });
        } else {

          const prefix = dir === '/' ? '/' : dir + '/';
          if (dir === '/Home') {
            items.push(
              { key: '/Code', name: NAMES['/Code'], type: 'dir', virtual: true, mtime: 0 },
              { key: '/Notes', name: 'Notes', type: 'dir', virtual: true, mtime: 0 },
              { key: '/Music', name: NAMES['/Music'], type: 'dir', virtual: true, mtime: 0 }
            );
          }
          Object.entries(fs).forEach(([k, v]) => {
            if (!k.startsWith(prefix) || k === dir) return;
            const rest = k.slice(prefix.length);
            if (!rest || rest.includes('/')) return;
            const content = String(v.content ?? '');
            items.push({
              key: k,
              name: rest,
              type: v.type || 'file',
              source: 'fs',
              mime: v.mime || (v.type === 'dir' ? 'inode/directory' : guessMime(rest)),
              size: v.type === 'dir' ? 0 : (v.size || new Blob([content]).size),
              content,
              dataUrl: v.dataUrl || '',
              origPath: v.origPath || '',
              mtime: v.mtime || Date.now()
            });
          });
        }

        items.forEach(it => { if (!it.mime) it.mime = it.type === 'dir' ? 'inode/directory' : guessMime(it.name); });
        const q = searchQ.trim().toLowerCase();
        const filtered = q ? items.filter(it => it.name.toLowerCase().includes(q)) : items;
        filtered.sort((a, b) => {
          if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
          const by = { date: (b.mtime || 0) - (a.mtime || 0), size: (b.size || 0) - (a.size || 0), type: extOf(a.name).localeCompare(extOf(b.name)) }[sortBy] || 0;
          return by || a.name.localeCompare(b.name, undefined, { numeric: true });
        });
        return filtered;
      }

      const folderIcon = k => k === '/Trash' ? I.trash() : I.folder(KIND[k] || '', TINT[k] || '');
      const iconFor = item => item.type === 'dir' ? folderIcon(item.key) : I.file(item.name);
      const trashName = item => curDir === '/Trash' ? item.name.replace(/^[a-z0-9]{6,10}_/, '') : item.name;

      function navigate(nextDir, push = true) {
        curDir = normPath(nextDir);
        selectedKey = '';
        if (push) {
          history = history.slice(0, histPos + 1);
          history.push(curDir);
          histPos = history.length - 1;
        }
        if (isLinuxDir(curDir)) {
          loadLinuxDir(curDir);
        } else {
          render();
        }
      }

      function updateStorageBar() {
        let used = 0;
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            used += (k.length + (localStorage.getItem(k) || '').length) * 2;
          }
        } catch { }
        const max = 10 * 1024 * 1024, pct = Math.min(100, used / max * 100);   // counted as two bytes a letter, so this is the usual 5 MB
        $('.fx-room b').textContent = `${fmtBytes(used / 2)} of 5 MB`;
        $('.fx-room u').style.transform = `scaleX(${Math.max(.02, pct / 100)})`; $('.fx-room').classList.toggle('full', pct > 88);
      }

      function renderPlaces() {
        placesEl.replaceChildren(...PLACES.flatMap(([title, list]) => {
          const out = []; if (title) { const h = document.createElement('h4'); h.textContent = title; out.push(h); } else if (list[0] === '/Trash') out.push(document.createElement('hr'));
          for (const k of list) {
            if (k === '/Linux' && !linuxOn()) continue;
            const b = document.createElement('button'), on = k === '/Linux' ? isLinuxDir(curDir) : k === curDir; b.type = 'button'; b.className = on ? 'on' : ''; if (on) b.setAttribute('aria-current', 'page');
            b.innerHTML = folderIcon(k) + '<span></span>'; b.lastChild.textContent = NAMES[k] || baseName(k); b.onclick = () => navigate(k); out.push(b);
          }
          return out;
        }));
      }

      function renderCrumbs() {
        const parts = curDir.split('/').filter(Boolean); let acc = '';
        crumbsEl.replaceChildren(...parts.flatMap((seg, i) => {
          acc += '/' + seg; const to = acc, b = document.createElement('button'); b.type = 'button'; b.textContent = NAMES[to] || seg; b.onclick = () => navigate(to); if (i === parts.length - 1) b.className = 'on';
          if (!i) return [b]; const s = document.createElement('span'); s.innerHTML = I.ui('chevron'); return [s, b];
        }));
        backBtn.disabled = histPos <= 0;
        fwdBtn.disabled = histPos >= history.length - 1;
      }

      async function downloadItem(item) {
        let content = item.content;
        if (item.source === 'linux' && content === null) {
          try {
            const res = await window.HalcyonLinux.readFile(item.remotePath);
            if (res.isBinary) {
              const bin = atob(res.content || '');
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              const a = document.createElement('a');
              a.href = URL.createObjectURL(new Blob([bytes], { type: item.mime || 'application/octet-stream' }));
              a.download = item.name;
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 2000);
              return;
            }
            content = res.content || '';
            linuxFileCache.set(item.remotePath, content);
            item.content = content;
          } catch (err) {
            window.HalcyonState.toast(err?.message || 'Download failed');
            return;
          }
        }
        const a = document.createElement('a');
        if (item.dataUrl) {
          a.href = item.dataUrl;
        } else {
          a.href = URL.createObjectURL(new Blob([content || ''], { type: item.mime || 'text/plain' }));
          setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }
        a.download = item.name;
        a.click();
      }

      async function openItem(item) {
        if (item.type === 'dir') { navigate(item.key); return; }
        if (item.source === 'linux') {
          try {
            const res = await window.HalcyonLinux.readFile(item.remotePath);
            if (!res.isBinary) {
              linuxFileCache.set(item.remotePath, res.content);
              item.content = res.content;
              if (isCodeLike(item.name)) {
                const ide = readIdeFiles();
                ide[item.name] = res.content;
                writeIdeFiles(ide);
                window.HalcyonWM.open('wavecode', { file: item.name });
                window.HalcyonState.toast(`Opened ${item.name} in Halcyon IDE`);
                return;
              }
            }
          } catch (err) {
            window.HalcyonState.toast(err?.message || 'Could not read Linux file');
          }
          selectedKey = item.key;
          renderInspector(item);
          return;
        }
        if (item.source === 'ide') {
          window.HalcyonWM.open('wavecode', { file: item.name });
          return;
        }
        if (item.source === 'notes') {
          window.HalcyonWM.open('notes', { id: item.noteId });
          return;
        }
        if (item.source === 'music') {
          window.HalcyonMusic?.playIndex?.(item.trackIdx);
          window.HalcyonWM.open('music');
          return;
        }
        if (item.mime.startsWith('audio/') && item.dataUrl) {
          window.HalcyonMusic?.play([{ id: 'fs-' + Date.now(), title: item.name.replace(/\.[^.]+$/, ''), artist: 'Local File', duration: 0, art: '', localUrl: item.dataUrl }], 0);
          window.HalcyonState.toast(`Playing ${item.name}`);
          return;
        }
        if (isCodeLike(item.name)) {
          const ide = readIdeFiles();
          ide[item.name] = item.content || '';
          writeIdeFiles(ide);
          window.HalcyonWM.open('wavecode', { file: item.name });
          return;
        }
        selectedKey = item.key;
        renderInspector(item);
      }

      async function deleteItem(item) {
        if (item.virtual) return;
        if (item.source === 'music') {
          const tr = item.track || {};
          const up = !!tr.localId;
          const ok = await window.HalcyonDialog.confirm({
            title: up ? 'Remove Upload' : 'Remove from Queue',
            message: up ? `Remove "${tr.title}" from your uploaded songs? It's also taken out of your playlists.` : `Take "${tr.title}" out of the music queue?`,
            okText: 'Remove', danger: true
          });
          if (!ok) return;
          if (up) await window.HalcyonMusic?.deleteUpload?.(tr.localId);
          else window.HalcyonMusic?.removeAt?.(item.trackIdx);
          window.HalcyonState.toast(`Removed ${tr.title || 'song'}`);
          selectedKey = '';
          render();
          return;
        }
        if (item.source === 'linux') {
          if (!(await window.HalcyonDialog.confirm({ title: 'Delete File', message: `Delete ${item.remotePath} from the Linux container?`, okText: 'Delete', danger: true }))) return;
          try {
            await window.HalcyonLinux.deletePath(item.remotePath);
            linuxFileCache.delete(item.remotePath);
            window.HalcyonState.toast(`Deleted ${item.name}`);
            selectedKey = '';
            loadLinuxDir(curDir);
          } catch (err) {
            window.HalcyonState.toast(err?.message || 'Delete failed');
          }
          return;
        }
        if (item.source === 'ide') {
          const ide = readIdeFiles();
          delete ide[item.name];
          writeIdeFiles(ide);
          window.HalcyonState.toast(`Deleted ${item.name}`);
          selectedKey = '';
          render();
          return;
        }
        if (item.source === 'notes') {
          const notes = readNotes().filter(n => n.id !== item.noteId);
          writeNotes(notes);
          window.HalcyonState.toast(`Deleted ${item.name}`);
          selectedKey = '';
          render();
          return;
        }
        if (item.source !== 'fs') return;
        fs = loadStore();
        if (curDir === '/Trash') {
          delete fs[item.key];
          Object.keys(fs).forEach(k => { if (k.startsWith(item.key + '/')) delete fs[k]; });
          window.HalcyonState.toast(`Permanently deleted ${item.name}`);
        } else {
          const trashKey = '/Trash/' + Date.now().toString(36) + '_' + item.name;
          fs[trashKey] = { ...fs[item.key], origPath: item.key, mtime: Date.now() };
          delete fs[item.key];
          window.HalcyonState.toast(`Moved ${item.name} to Trash`);
        }
        saveStore(fs);
        selectedKey = '';
        render();
      }

      function restoreItem(item) {
        if (curDir !== '/Trash' || item.source !== 'fs') return;
        fs = loadStore();
        const dest = item.origPath && !fs[item.origPath] ? item.origPath : ('/Home/Documents/' + item.name.replace(/^[a-z0-9]+_/, ''));
        const rec = { ...fs[item.key], mtime: Date.now() };
        delete rec.origPath;
        fs[dest] = rec;
        delete fs[item.key];
        saveStore(fs);
        selectedKey = '';
        window.HalcyonState.toast(`Restored to ${dest}`);
        render();
      }

      async function renameItem(item) {
        if (item.virtual || item.source === 'music') return;
        const next = await window.HalcyonDialog.prompt({ title: 'Rename', message: 'New name', value: item.name, okText: 'Rename', selectStem: true });
        if (!next || !next.trim() || next.trim() === item.name) return;
        const clean = next.trim().replace(/[\\/]/g, '_');
        if (item.source === 'ide') {
          const ide = readIdeFiles();
          ide[clean] = ide[item.name] ?? '';
          delete ide[item.name];
          writeIdeFiles(ide);
          selectedKey = '/Code/' + clean;
          render();
          return;
        }
        if (item.source === 'notes') {
          const notes = readNotes();
          const hit = notes.find(n => n.id === item.noteId);
          if (hit) { hit.title = clean.replace(/\.md$/i, ''); hit.updated = Date.now(); writeNotes(notes); }
          render();
          return;
        }
        fs = loadStore();
        const dest = normPath(parentDir(item.key) + '/' + clean);
        if (fs[dest]) return window.HalcyonState.toast('Name already exists');
        fs[dest] = { ...fs[item.key], mime: item.type === 'dir' ? 'inode/directory' : guessMime(clean), mtime: Date.now() };
        delete fs[item.key];
        if (item.type === 'dir') {
          Object.keys(fs).forEach(k => {
            if (k.startsWith(item.key + '/')) {
              const nk = dest + k.slice(item.key.length);
              fs[nk] = fs[k];
              delete fs[k];
            }
          });
        }
        saveStore(fs);
        selectedKey = dest;
        render();
      }

      function renderInspector(item) {
        if (!item) { inspEl.hidden = true; inspEl.innerHTML = ''; return; }
        inspEl.hidden = false;
        const isImg = item.mime.startsWith('image/') && item.dataUrl;
        const isVid = item.mime.startsWith('video/') && item.dataUrl;
        const isAud = item.mime.startsWith('audio/') && item.dataUrl;
        const canEditText = item.type === 'file' && !item.dataUrl && isTextLike(item.name, item.mime) && item.source !== 'music';

        inspEl.innerHTML = `
          <div class="fe-insp-head">
            <span class="fe-insp-ico">${iconFor(item)}</span>
            <div style="min-width:0;flex:1;">
              <div class="fe-insp-name">${esc(trashName(item))}</div>
              <div class="fe-insp-meta">${item.type === 'dir' ? 'Folder' : fmtBytes(item.size)}${item.mtime ? `, changed ${fmtDate(item.mtime)}` : ''}</div>
            </div>
            <button type="button" class="ib fe-insp-close" aria-label="Close">${I.ui('close')}</button>
          </div>
          <div class="fe-insp-preview">
            ${isImg ? `<img src="${item.dataUrl}" alt="" />` : ''}
            ${isVid ? `<video src="${item.dataUrl}" controls playsinline></video>` : ''}
            ${isAud ? `<audio src="${item.dataUrl}" controls style="width:100%;"></audio>` : ''}
            ${canEditText ? `<textarea class="fe-insp-editor" spellcheck="false"></textarea>` : ''}
            ${!isImg && !isVid && !isAud && !canEditText ? `<div class="fe-insp-blank">${iconFor(item)}</div>` : ''}
          </div>
          <div class="fe-insp-actions">
            ${canEditText ? `<button type="button" class="wos-btn wos-btn-primary fe-act-save">Save</button>` : ''}
            <button type="button" class="wos-btn fe-act-open">Open</button>
            ${item.type === 'file' && item.source !== 'music' ? `<button type="button" class="wos-btn fe-act-dl">${I.ui('download')}</button>` : ''}
            ${!item.virtual && !KIND[item.key] && item.source !== 'music' ? `<button type="button" class="wos-btn fe-act-ren">${I.ui('edit')}</button>` : ''}
            ${curDir === '/Trash' ? `<button type="button" class="wos-btn wos-btn-primary fe-act-rest">Restore</button>` : ''}
            ${!item.virtual && !KIND[item.key] ? `<button type="button" class="wos-btn wos-btn-danger fe-act-del" title="${item.source === 'music' ? 'Remove song' : 'Delete'}">${I.ui('trash')}</button>` : ''}
          </div>
        `;

        const ed = inspEl.querySelector('.fe-insp-editor');
        if (ed) {
          if (item.source === 'linux' && item.content === null) {
            ed.value = 'Loading from Linux container…';
            ed.disabled = true;
            window.HalcyonLinux?.readFile(item.remotePath).then(res => {
              if (!res.isBinary) {
                linuxFileCache.set(item.remotePath, res.content);
                item.content = res.content;
                if (ed.isConnected) { ed.value = res.content; ed.disabled = false; }
              } else if (ed.isConnected) {
                ed.value = `[Binary file — ${fmtBytes(res.size)}]`;
              }
            }).catch(err => {
              if (ed.isConnected) ed.value = 'Error: ' + (err?.message || 'Read failed');
            });
          } else {
            ed.value = item.content || '';
          }
        }
        inspEl.querySelector('.fe-insp-close')?.addEventListener('click', () => { selectedKey = ''; render(); });
        inspEl.querySelector('.fe-act-open')?.addEventListener('click', () => openItem(item));
        inspEl.querySelector('.fe-act-dl')?.addEventListener('click', () => downloadItem(item));
        inspEl.querySelector('.fe-act-ren')?.addEventListener('click', () => renameItem(item));
        inspEl.querySelector('.fe-act-del')?.addEventListener('click', () => deleteItem(item));
        inspEl.querySelector('.fe-act-rest')?.addEventListener('click', () => restoreItem(item));
        inspEl.querySelector('.fe-act-save')?.addEventListener('click', async () => {
          const val = ed.value;
          if (item.source === 'linux') {
            try {
              await window.HalcyonLinux.writeFile(item.remotePath, val);
              linuxFileCache.set(item.remotePath, val);
              item.content = val;
              window.HalcyonState.toast(`Saved ${item.name} to Linux`);
            } catch (err) {
              window.HalcyonState.toast(err?.message || 'Save failed');
            }
            return;
          }
          if (item.source === 'ide') {
            const ide = readIdeFiles();
            ide[item.name] = val;
            writeIdeFiles(ide);
          } else if (item.source === 'notes') {
            const notes = readNotes();
            const hit = notes.find(n => n.id === item.noteId);
            if (hit) { hit.body = val; hit.updated = Date.now(); writeNotes(notes); }
          } else if (item.source === 'fs') {
            fs = loadStore();
            if (fs[item.key]) { fs[item.key].content = val; fs[item.key].mtime = Date.now(); saveStore(fs); }
          }
          window.HalcyonState.toast(`Saved ${item.name}`);
          render();
        });
      }

      const nothing = (icon, title, text, btn) => { const n = document.createElement('div'); n.className = 'fx-none'; n.innerHTML = `${icon}<h3></h3><p></p>`; n.querySelector('h3').textContent = title; n.querySelector('p').textContent = text; if (btn) { const b = document.createElement('button'); b.type = 'button'; b.className = 'wos-btn'; b.textContent = btn[0]; b.onclick = btn[1]; n.append(b); } return n; };
      let shown = [];
      function select(item) { selectedKey = item ? item.key : ''; filesPane.querySelectorAll('.fx-i').forEach(n => { const on = n.dataset.k === selectedKey; n.classList.toggle('on', on); n.setAttribute('aria-selected', on); }); renderInspector(item); }
      function itemMenu(item, x, y) {
        const fixed = item.virtual || Object.keys(KIND).includes(item.key);
        window.HalcyonMenu.open([{ label: 'Open', icon: I.ui(item.type === 'dir' ? 'folder' : 'ext'), action: () => openItem(item) }, item.type === 'file' && item.source !== 'music' && { label: 'Download', icon: I.ui('download'), action: () => downloadItem(item) },
          curDir === '/Trash' && { label: 'Put back', icon: I.ui('back'), action: () => restoreItem(item) }, !fixed && item.source !== 'music' && curDir !== '/Trash' && { label: 'Rename\u2026', icon: I.ui('edit'), action: () => renameItem(item) },
          ...(fixed ? [] : ['sep', { label: item.source === 'music' ? 'Remove from queue' : curDir === '/Trash' ? 'Delete for good' : item.source === 'fs' ? 'Move to Trash' : 'Delete', icon: I.ui('trash'), danger: true, action: () => deleteItem(item) }])].filter(Boolean), x, y);
      }
      function make(item, i) {
        const el = document.createElement('button'); el.type = 'button'; el.className = 'fx-i' + (item.type === 'dir' ? ' dir' : ''); el.dataset.k = item.key; el.title = trashName(item); el.setAttribute('role', 'option');
        const pic = item.mime.startsWith('image/') && item.dataUrl ? `<span class="p"><img src="${esc(item.dataUrl)}" alt="" loading="lazy"></span>` : `<span class="p">${iconFor(item)}</span>`;
        el.innerHTML = pic + '<b></b>' + (viewMode === 'list' ? `<small>${item.type === 'dir' ? 'Folder' : (extOf(item.name) || 'File').toUpperCase()}</small><small>${item.type === 'dir' ? '' : fmtBytes(item.size)}</small><small>${item.mtime ? fmtDate(item.mtime) : ''}</small>` : ''); el.querySelector('b').textContent = trashName(item);
        el.onclick = e => { e.stopPropagation(); select(item); }; el.ondblclick = e => { e.stopPropagation(); openItem(item); }; el.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); select(item); itemMenu(item, e.clientX, e.clientY); };
        el.onkeydown = e => {
          const all = [...filesPane.querySelectorAll('.fx-i')], at = all.indexOf(el), per = viewMode === 'list' ? 1 : all.filter(n => n.offsetTop === el.offsetTop).length || 1, go = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: per, ArrowUp: -per }[e.key];
          if (go) { e.preventDefault(); const n = all[Math.max(0, Math.min(all.length - 1, at + go))]; n.focus(); n.click(); } else if (e.key === 'Enter') { e.preventDefault(); openItem(item); } else if (e.key === 'F2') { e.preventDefault(); if (!item.virtual && !KIND[item.key]) renameItem(item); } else if (e.key === 'Delete' && !item.virtual && !KIND[item.key]) deleteItem(item); else if (e.key === 'Backspace') goBack();
        };
        return el;
      }
      function render() {
        renderPlaces(); renderCrumbs(); updateStorageBar();
        const items = shown = listEntries(curDir), top = filesPane.scrollTop; container.querySelectorAll('.fx-view button').forEach(b => { b.classList.toggle('on', b.dataset.v === viewMode); b.setAttribute('aria-pressed', b.dataset.v === viewMode); });
        $('.fx-new').hidden = curDir === '/Trash' || curDir === '/Music'; footEl.replaceChildren(`${items.length} ${items.length === 1 ? 'item' : 'items'}`); if (curDir === '/Trash' && items.length) { const b = document.createElement('button'); b.type = 'button'; b.className = 'wos-btn wos-btn-danger'; b.textContent = 'Empty Trash'; b.onclick = emptyTrash; footEl.append(b); }
        win.setTitle(`Files \u2014 ${NAMES[curDir] || baseName(curDir) || 'Home'}`); searchIn.placeholder = `Search ${NAMES[curDir] || baseName(curDir)}`;
        filesPane.className = 'fx-pane ' + viewMode; filesPane.setAttribute('role', 'listbox');
        const stop = n => { filesPane.replaceChildren(n); renderInspector(null); };
        if (isLinuxDir(curDir) && linuxLoading) return stop(nothing(I.folder('linux', '#8fe08f'), 'Loading\u2026', 'Asking your Linux server for its files.'));
        if (isLinuxDir(curDir) && linuxError) return stop(nothing(I.folder('linux', '#8fe08f'), 'Couldn\u2019t open Linux', linuxError, ['Try again', () => navigate(curDir, false)]));
        if (!items.length) return stop(searchQ ? nothing(I.file('a'), 'No matches', `Nothing here is called \u201c${searchQ}\u201d.`) : curDir === '/Trash' ? nothing(I.trash(), 'Trash is empty', 'Things you delete wait here until you empty it.') : curDir === '/Music' ? nothing(folderIcon('/Music'), 'The queue is empty', 'Songs you play in Music show up here.', ['Open Music', () => window.HalcyonWM.open('music')]) : nothing(folderIcon(curDir), 'This folder is empty', 'Drop files here, or add some from this device.', ['Add files', () => fileIn.click()]));
        const groups = searchQ || curDir !== '/Home' ? [['', items]] : [['Folders', items.filter(i => i.type === 'dir' && !i.virtual)], ['From your apps', items.filter(i => i.virtual)], ['Files', items.filter(i => i.type !== 'dir')], ['Recent', recent()]];
        const head = viewMode === 'list' ? '<div class="fx-head"><span>Name</span><span>Type</span><span>Size</span><span>Changed</span></div>' : ''; filesPane.innerHTML = groups.length > 1 ? '' : head;
        for (const [title, list] of groups) { if (!list.length) continue; if (title) { const h = document.createElement('h3'); h.textContent = title; filesPane.append(h); } const g = document.createElement('div'); g.className = 'fx-g'; g.append(...list.map(make)); filesPane.append(g); }
        filesPane.scrollTop = top; select(items.find(i => i.key === selectedKey) || null);
      }
      // the last things you changed, wherever they are
      function recent() { return Object.entries(fs).filter(([k, v]) => v.type === 'file' && k.startsWith('/Home/') && k.split('/').length > 3).sort((a, b) => (b[1].mtime || 0) - (a[1].mtime || 0)).slice(0, 6).map(([k, v]) => ({ key: k, name: baseName(k), type: 'file', source: 'fs', mime: v.mime || guessMime(k), size: v.size || new Blob([String(v.content ?? '')]).size, content: String(v.content ?? ''), dataUrl: v.dataUrl || '', mtime: v.mtime })); }
      async function emptyTrash() { if (!(await window.HalcyonDialog.confirm({ title: 'Empty Trash', message: 'Delete everything in Trash for good?', okText: 'Empty Trash', danger: true }))) return; fs = loadStore(); for (const k of Object.keys(fs)) if (k.startsWith('/Trash/')) delete fs[k]; saveStore(fs); render(); }

      const goBack = () => { if (histPos > 0) { histPos--; navigate(history[histPos], false); } };
      backBtn.addEventListener('click', goBack);
      fwdBtn.addEventListener('click', () => { if (histPos < history.length - 1) { histPos++; navigate(history[histPos], false); } });
      searchIn.addEventListener('input', () => { searchQ = searchIn.value.trim(); render(); });
      container.querySelectorAll('.fx-view button').forEach(b => b.addEventListener('click', () => { viewMode = b.dataset.v; keepView(); render(); }));
      const under = (el, items, w = 0) => { const q = el.getBoundingClientRect(); window.HalcyonMenu.open(items, w ? q.right - w : q.left, q.bottom + 6); };
      const newItems = () => [{ label: 'File\u2026', icon: I.ui('file'), action: newFile }, { label: 'Folder\u2026', icon: I.ui('folder'), disabled: ['/Code', '/Notes'].includes(curDir), action: newFolder }, 'sep', { label: 'Add from this device\u2026', icon: I.ui('upload'), action: () => fileIn.click() }];
      $('.fx-new').addEventListener('click', e => under(e.currentTarget, newItems(), 236));
      const sorts = () => [['name', 'Name'], ['date', 'Last changed'], ['type', 'Type'], ['size', 'Size']].map(([v, n]) => ({ label: n, checked: sortBy === v, action: () => { sortBy = v; keepView(); render(); } }));
      $('.fx-sort').addEventListener('click', e => under(e.currentTarget, [{ header: 'Sort by' }, ...sorts()], 236));
      filesPane.addEventListener('contextmenu', e => { if (e.target.closest('.fx-i')) return; e.preventDefault(); e.stopPropagation(); select(null); window.HalcyonMenu.open([...(curDir === '/Trash' || curDir === '/Music' ? [] : [...newItems(), 'sep']), { label: 'Sort by', icon: I.ui('sort'), submenu: sorts() }, { label: 'Refresh', icon: I.ui('reload'), action: () => navigate(curDir, false) }], e.clientX, e.clientY); });
      let over = 0; const carries = e => [...(e.dataTransfer?.types || [])].includes('Files');
      rootEl.addEventListener('dragenter', e => { if (carries(e)) { over++; rootEl.classList.add('drop'); } }); rootEl.addEventListener('dragleave', e => { if (carries(e) && --over <= 0) { over = 0; rootEl.classList.remove('drop'); } });
      rootEl.addEventListener('dragover', e => { if (carries(e)) e.preventDefault(); }); rootEl.addEventListener('drop', e => { if (!carries(e)) return; e.preventDefault(); e.stopPropagation(); over = 0; rootEl.classList.remove('drop'); addFiles([...e.dataTransfer.files]); });

      async function newFile() {
        if (curDir === '/Music' || curDir === '/Trash') return window.HalcyonState.toast('Files can\u2019t be made here.');
        const name = await window.HalcyonDialog.prompt({ title: 'New file', message: 'File name', value: curDir === '/Code' ? 'script.js' : isLinuxDir(curDir) ? 'script.py' : 'untitled.txt', okText: 'Create', selectStem: true });
        if (!name || !name.trim()) return;
        const clean = name.trim().replace(/[\\/]/g, '_');
        if (isLinuxDir(curDir)) {
          const base = linuxRemotePath || toRemotePath(curDir) || '/home/guest';
          const dest = (base === '/' ? '' : base) + '/' + clean;
          try {
            await window.HalcyonLinux.writeFile(dest, '');
            loadLinuxDir(curDir);
          } catch (err) { window.HalcyonState.toast(err?.message || 'Create failed'); }
          return;
        }
        if (curDir === '/Code') {
          const ide = readIdeFiles();
          ide[clean] = ide[clean] ?? '';
          writeIdeFiles(ide);
          selectedKey = '/Code/' + clean;
          render();
          return;
        }
        if (curDir === '/Notes') {
          const notes = readNotes();
          const n = { id: 'note-' + Date.now().toString(36), title: clean.replace(/\.md$/i, ''), body: '', updated: Date.now() };
          notes.unshift(n);
          writeNotes(notes);
          selectedKey = '/Notes/' + n.id;
          render();
          return;
        }
        fs = loadStore();
        const dest = normPath(curDir + '/' + clean);
        fs[dest] = { type: 'file', mime: guessMime(clean), content: '', mtime: Date.now() };
        saveStore(fs);
        selectedKey = dest;
        render();
      }

      async function newFolder() {
        if (curDir === '/Code' || curDir === '/Notes' || curDir === '/Music' || curDir === '/Trash') {
          return window.HalcyonState.toast('Folders can\u2019t be made here.');
        }
        const name = await window.HalcyonDialog.prompt({ title: 'New folder', message: 'Folder name', value: 'New folder', okText: 'Create' });
        if (!name || !name.trim()) return;
        const clean = name.trim().replace(/[\\/]/g, '_');
        if (isLinuxDir(curDir)) {
          const base = linuxRemotePath || toRemotePath(curDir) || '/home/guest';
          const dest = (base === '/' ? '' : base) + '/' + clean;
          try {
            await window.HalcyonLinux.mkdir(dest);
            loadLinuxDir(curDir);
          } catch (err) { window.HalcyonState.toast(err?.message || 'mkdir failed'); }
          return;
        }
        fs = loadStore();
        const dest = normPath(curDir + '/' + clean);
        fs[dest] = { type: 'dir', mtime: Date.now() };
        saveStore(fs);
        selectedKey = dest;
        render();
      }

      fileIn.addEventListener('change', () => { const l = [...fileIn.files]; fileIn.value = ''; addFiles(l); });
      function addFiles(list) {
        if (!list.length) return;
        const targetDir = (curDir === '/Music' || curDir === '/Trash' || curDir === '/Notes') ? '/Home/Downloads' : curDir; let left = list.length, bad = 0;
        const done = ok => { if (!ok) bad++; if (--left) return; render(); if (bad < list.length) window.HalcyonState.toast(`Added ${list.length - bad} file${list.length - bad === 1 ? '' : 's'} to ${NAMES[targetDir] || baseName(targetDir)}`); };
        list.forEach(file => {
          const clean = file.name.replace(/[\\/]/g, '_');
          const mime = file.type || guessMime(clean);
          const rd = new FileReader();
          if (isTextLike(clean, mime) && file.size < 512 * 1024) {
            rd.onload = async () => {
              const txt = String(rd.result || '');
              if (isLinuxDir(targetDir)) {
                const base = linuxRemotePath || toRemotePath(targetDir) || '/home/guest';
                try {
                  await window.HalcyonLinux.writeFile((base === '/' ? '' : base) + '/' + clean, txt);
                  loadLinuxDir(curDir);
                } catch (err) { window.HalcyonState.toast(err?.message || 'Upload failed'); }
                return;
              }
              if (targetDir === '/Code') {
                const ide = readIdeFiles();
                ide[clean] = txt;
                writeIdeFiles(ide);
              } else {
                fs = loadStore();
                fs[normPath(targetDir + '/' + clean)] = { type: 'file', mime, content: txt, size: file.size, mtime: Date.now() };
                if (!saveStore(fs)) return done(false);
              }
              done(true);
            };
            rd.readAsText(file);
          } else {
            rd.onload = () => {
              const dUrl = String(rd.result || '');
              fs = loadStore();
              fs[normPath(targetDir + '/' + clean)] = { type: 'file', mime, dataUrl: dUrl, size: file.size, mtime: Date.now() };
              done(saveStore(fs));
            };
            rd.readAsDataURL(file);
          }
        });
      }

      filesPane.addEventListener('click', () => select(null));

      const unsubFs = window.HalcyonState.on('fs:change', render);
      render();

      return {
        onParams(p) { if (p?.path) navigate(p.path); },
        cleanup() { unsubFs(); }
      };
    }
  });
})();

