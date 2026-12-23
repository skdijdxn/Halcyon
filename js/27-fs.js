
(() => {
  'use strict';

  const FS_KEY = 'wavedos.fs.v1';
  const IDE_KEY = 'wavedos.halcyonide.v1';
  const NOTES_KEY = 'wavedos.notes.v1';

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
    catch { window.WavedState?.toast('There isn\u2019t enough room in this browser to save that. Files here can only hold about 5 MB in total.', { title: 'Files', duration: 6000, force: true }); return false; }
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
    window.WavedState?.emit('notes:reload');
  }

  window.WavedFS = {
    load: loadStore,
    save: saveStore,
    norm: normPath,
    mime: guessMime,
    writeFile(path, content, mime) {
      const fs = loadStore();
      const np = normPath(path);
      fs[np] = { type: 'file', content: String(content ?? ''), mime: mime || guessMime(np), mtime: Date.now() };
      saveStore(fs);
      window.WavedState?.emit('fs:change');
    }
  };

  window.WavedWM.registerApp({
    id: 'files',
    name: 'Files',
    short: 'Files',
    title: 'Files',
    width: 980,
    height: 620,
    mount(container, win, opts = {}) {
      const I = window.WavedIcons;
      let fs = loadStore();
      let curDir = normPath(opts.path || '/Home');
      let history = [curDir];
      let histPos = 0;
      let viewMode = 'grid';
      let selectedKey = '';
      let searchQ = '';
      let linuxEntries = [];
      let linuxRemotePath = '';
      let linuxLoading = false;
      let linuxError = '';
      let linuxFileCache = new Map();

      const PLACES = [
        { path: '/Home', label: 'Home', icon: 'home' },
        { path: '/Home/Desktop', label: 'Desktop', icon: 'folder' },
        { path: '/Home/Documents', label: 'Documents', icon: 'file' },
        { path: '/Home/Downloads', label: 'Downloads', icon: 'download' },
        { path: '/Home/Media', label: 'Media', icon: 'image' },
        { sep: true },
        { path: '/Linux', label: 'Linux Container', icon: 'terminal' },
        { path: '/Code', label: 'Halcyon IDE', icon: 'code' },
        { path: '/Notes', label: 'Notes', icon: 'file' },
        { path: '/Music', label: 'Music Queue', icon: 'music' },
        { sep: true },
        { path: '/Trash', label: 'Trash', icon: 'trash' }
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
        if (!window.WavedLinux) { linuxError = 'Linux bridge unavailable'; linuxEntries = []; render(); return; }
        linuxLoading = true;
        linuxError = '';
        render();
        try {
          const res = await window.WavedLinux.listDir(toRemotePath(vDir));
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

      container.innerHTML = `
        <div class="app-split fe-app">
          <aside class="app-sidebar fe-sidebar">
            <div class="fe-places"></div>
            <div class="fe-storage-box">
              <div class="fe-st-row"><span>Storage</span><span class="mono fe-st-pct">0 KB</span></div>
              <div class="fe-st-bar"><div class="fe-st-fill"></div></div>
            </div>
          </aside>

          <section class="app-main fe-main">
            <div class="app-toolbar fe-toolbar">
              <button type="button" class="wos-btn fe-back" style="width:28px;height:28px;padding:0;" title="Back">${I.ui('back')}</button>
              <button type="button" class="wos-btn fe-fwd" style="width:28px;height:28px;padding:0;" title="Forward">${I.ui('fwd')}</button>
              <div class="fe-crumbs"></div>
              <input type="text" class="wos-input fe-search" style="width:170px;height:28px;" placeholder="Filter…" autocomplete="off" spellcheck="false" />
              <div class="set-seg fe-view-seg">
                <button type="button" data-v="grid" class="active" title="Grid View">${I.ui('grid')}</button>
                <button type="button" data-v="list" title="List View">${I.ui('list')}</button>
              </div>
              <button type="button" class="wos-btn fe-new-file" style="height:28px;" title="New File">${I.ui('plus')}<span>File</span></button>
              <button type="button" class="wos-btn fe-new-dir" style="height:28px;" title="New Folder">${I.ui('folderPlus')}</button>
              <button type="button" class="wos-btn fe-upload" style="height:28px;" title="Upload from device">${I.ui('upload')}</button>
              <input type="file" class="fe-file-in" multiple hidden />
            </div>

            <div class="fe-body">
              <div class="fe-pane-files"></div>
              <aside class="fe-inspector" hidden></aside>
            </div>

            <div class="app-statusbar fe-status">
              <span class="fe-stat-count">0 items</span>
              <span class="fe-stat-path mono"></span>
            </div>
          </section>
        </div>
      `;

      const placesEl = container.querySelector('.fe-places');
      const stPctEl = container.querySelector('.fe-st-pct');
      const stFillEl = container.querySelector('.fe-st-fill');
      const backBtn = container.querySelector('.fe-back');
      const fwdBtn = container.querySelector('.fe-fwd');
      const crumbsEl = container.querySelector('.fe-crumbs');
      const searchIn = container.querySelector('.fe-search');
      const filesPane = container.querySelector('.fe-pane-files');
      const inspEl = container.querySelector('.fe-inspector');
      const statCountEl = container.querySelector('.fe-stat-count');
      const statPathEl = container.querySelector('.fe-stat-path');
      const fileIn = container.querySelector('.fe-file-in');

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
          const st = window.WavedMusic?.getState?.();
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
              { key: '/Code', name: 'Code (Halcyon IDE)', type: 'dir', virtual: true, mtime: Date.now() },
              { key: '/Notes', name: 'Notes', type: 'dir', virtual: true, mtime: Date.now() },
              { key: '/Music', name: 'Music Queue', type: 'dir', virtual: true, mtime: Date.now() }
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
          return a.name.localeCompare(b.name);
        });
        return filtered;
      }

      function iconFor(item) {
        if (item.type === 'dir') return I.ui('folder');
        const m = String(item.mime || '');
        if (m.startsWith('image/')) return I.ui('image');
        if (m.startsWith('audio/')) return I.ui('music');
        if (m.startsWith('video/')) return I.ui('video');
        if (isCodeLike(item.name)) return I.ui('code');
        return I.ui('file');
      }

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
        const max = 5 * 1024 * 1024;
        const pct = Math.min(100, Math.round((used / max) * 100));
        stPctEl.textContent = fmtBytes(used);
        stFillEl.style.width = `${Math.max(4, pct)}%`;
      }

      function renderPlaces() {
        placesEl.innerHTML = '';
        PLACES.forEach(p => {
          if (p.sep) {
            const sep = document.createElement('div');
            sep.className = 'menu-sep';
            placesEl.appendChild(sep);
            return;
          }
          const btn = document.createElement('button');
          btn.type = 'button';
          const isAct = p.path === '/Linux' ? isLinuxDir(curDir) : curDir === p.path;
          btn.className = 'set-tab' + (isAct ? ' active' : '');
          btn.innerHTML = `${I.ui(p.icon)}<span>${esc(p.label)}</span>`;
          btn.addEventListener('click', () => navigate(p.path));
          placesEl.appendChild(btn);
        });
      }

      function renderCrumbs() {
        crumbsEl.innerHTML = '';
        const parts = curDir.split('/').filter(Boolean);
        let acc = '';
        parts.forEach((seg, idx) => {
          acc += '/' + seg;
          const target = acc;
          if (idx > 0) {
            const s = document.createElement('span');
            s.className = 'fe-crumb-sep';
            s.textContent = '/';
            crumbsEl.appendChild(s);
          }
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'fe-crumb' + (idx === parts.length - 1 ? ' active' : '');
          b.textContent = seg;
          b.addEventListener('click', () => navigate(target));
          crumbsEl.appendChild(b);
        });
        backBtn.disabled = histPos <= 0;
        fwdBtn.disabled = histPos >= history.length - 1;
      }

      async function downloadItem(item) {
        let content = item.content;
        if (item.source === 'linux' && content === null) {
          try {
            const res = await window.WavedLinux.readFile(item.remotePath);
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
            window.WavedState.toast(err?.message || 'Download failed');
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
            const res = await window.WavedLinux.readFile(item.remotePath);
            if (!res.isBinary) {
              linuxFileCache.set(item.remotePath, res.content);
              item.content = res.content;
              if (isCodeLike(item.name)) {
                const ide = readIdeFiles();
                ide[item.name] = res.content;
                writeIdeFiles(ide);
                window.WavedWM.open('wavecode', { file: item.name });
                window.WavedState.toast(`Opened ${item.name} in Halcyon IDE`);
                return;
              }
            }
          } catch (err) {
            window.WavedState.toast(err?.message || 'Could not read Linux file');
          }
          selectedKey = item.key;
          renderInspector(item);
          return;
        }
        if (item.source === 'ide') {
          window.WavedWM.open('wavecode', { file: item.name });
          return;
        }
        if (item.source === 'notes') {
          window.WavedWM.open('notes');
          return;
        }
        if (item.source === 'music') {
          window.WavedMusic?.playIndex?.(item.trackIdx);
          window.WavedWM.open('music');
          return;
        }
        if (item.mime.startsWith('audio/') && item.dataUrl) {
          window.WavedMusic?.play([{ id: 'fs-' + Date.now(), title: item.name.replace(/\.[^.]+$/, ''), artist: 'Local File', duration: 0, art: '', localUrl: item.dataUrl }], 0);
          window.WavedState.toast(`Playing ${item.name}`);
          return;
        }
        if (isCodeLike(item.name)) {
          const ide = readIdeFiles();
          ide[item.name] = item.content || '';
          writeIdeFiles(ide);
          window.WavedWM.open('wavecode', { file: item.name });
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
          const ok = await window.WavedDialog.confirm({
            title: up ? 'Remove Upload' : 'Remove from Queue',
            message: up ? `Remove "${tr.title}" from your uploaded songs? It's also taken out of your playlists.` : `Take "${tr.title}" out of the music queue?`,
            okText: 'Remove', danger: true
          });
          if (!ok) return;
          if (up) await window.WavedMusic?.deleteUpload?.(tr.localId);
          else window.WavedMusic?.removeAt?.(item.trackIdx);
          window.WavedState.toast(`Removed ${tr.title || 'song'}`);
          selectedKey = '';
          render();
          return;
        }
        if (item.source === 'linux') {
          if (!(await window.WavedDialog.confirm({ title: 'Delete File', message: `Delete ${item.remotePath} from the Linux container?`, okText: 'Delete', danger: true }))) return;
          try {
            await window.WavedLinux.deletePath(item.remotePath);
            linuxFileCache.delete(item.remotePath);
            window.WavedState.toast(`Deleted ${item.name}`);
            selectedKey = '';
            loadLinuxDir(curDir);
          } catch (err) {
            window.WavedState.toast(err?.message || 'Delete failed');
          }
          return;
        }
        if (item.source === 'ide') {
          const ide = readIdeFiles();
          delete ide[item.name];
          writeIdeFiles(ide);
          window.WavedState.toast(`Deleted ${item.name}`);
          selectedKey = '';
          render();
          return;
        }
        if (item.source === 'notes') {
          const notes = readNotes().filter(n => n.id !== item.noteId);
          writeNotes(notes);
          window.WavedState.toast(`Deleted ${item.name}`);
          selectedKey = '';
          render();
          return;
        }
        if (item.source !== 'fs') return;
        fs = loadStore();
        if (curDir === '/Trash') {
          delete fs[item.key];
          Object.keys(fs).forEach(k => { if (k.startsWith(item.key + '/')) delete fs[k]; });
          window.WavedState.toast(`Permanently deleted ${item.name}`);
        } else {
          const trashKey = '/Trash/' + Date.now().toString(36) + '_' + item.name;
          fs[trashKey] = { ...fs[item.key], origPath: item.key, mtime: Date.now() };
          delete fs[item.key];
          window.WavedState.toast(`Moved ${item.name} to Trash`);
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
        window.WavedState.toast(`Restored to ${dest}`);
        render();
      }

      async function renameItem(item) {
        if (item.virtual || item.source === 'music') return;
        const next = await window.WavedDialog.prompt({ title: 'Rename', message: 'New name', value: item.name, okText: 'Rename', selectStem: true });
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
        if (fs[dest]) return window.WavedState.toast('Name already exists');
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
              <div class="fe-insp-name">${esc(item.name)}</div>
              <div class="dim mono" style="font-size:10.5px;">${item.type === 'dir' ? 'Folder' : fmtBytes(item.size)} · ${fmtDate(item.mtime)}</div>
            </div>
            <button type="button" class="wos-btn fe-insp-close" style="width:24px;height:24px;padding:0;">${I.ui('close')}</button>
          </div>
          <div class="fe-insp-preview">
            ${isImg ? `<img src="${item.dataUrl}" alt="" />` : ''}
            ${isVid ? `<video src="${item.dataUrl}" controls playsinline></video>` : ''}
            ${isAud ? `<audio src="${item.dataUrl}" controls style="width:100%;"></audio>` : ''}
            ${canEditText ? `<textarea class="fe-insp-editor" spellcheck="false"></textarea>` : ''}
            ${!isImg && !isVid && !isAud && !canEditText ? `<div class="fe-insp-blank">${iconFor(item)}<span class="dim" style="font-size:11.5px;">${esc(item.mime || 'Folder')}</span></div>` : ''}
          </div>
          <div class="fe-insp-actions">
            ${canEditText ? `<button type="button" class="wos-btn wos-btn-primary fe-act-save">Save</button>` : ''}
            <button type="button" class="wos-btn fe-act-open">${item.type === 'dir' ? 'Open Folder' : 'Open'}</button>
            ${item.type === 'file' && item.source !== 'music' ? `<button type="button" class="wos-btn fe-act-dl">${I.ui('download')}</button>` : ''}
            ${!item.virtual && item.source !== 'music' ? `<button type="button" class="wos-btn fe-act-ren">${I.ui('edit')}</button>` : ''}
            ${curDir === '/Trash' ? `<button type="button" class="wos-btn wos-btn-primary fe-act-rest">Restore</button>` : ''}
            ${!item.virtual ? `<button type="button" class="wos-btn wos-btn-danger fe-act-del" title="${item.source === 'music' ? 'Remove song' : 'Delete'}">${I.ui('trash')}</button>` : ''}
          </div>
        `;

        const ed = inspEl.querySelector('.fe-insp-editor');
        if (ed) {
          if (item.source === 'linux' && item.content === null) {
            ed.value = 'Loading from Linux container…';
            ed.disabled = true;
            window.WavedLinux?.readFile(item.remotePath).then(res => {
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
              await window.WavedLinux.writeFile(item.remotePath, val);
              linuxFileCache.set(item.remotePath, val);
              item.content = val;
              window.WavedState.toast(`Saved ${item.name} to Linux`);
            } catch (err) {
              window.WavedState.toast(err?.message || 'Save failed');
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
          window.WavedState.toast(`Saved ${item.name}`);
          render();
        });
      }

      function render() {
        renderPlaces();
        renderCrumbs();
        updateStorageBar();

        const items = listEntries(curDir);
        statCountEl.textContent = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
        statPathEl.textContent = curDir;
        win.setTitle(`Files — ${baseName(curDir) || 'Home'}`);

        filesPane.className = 'fe-pane-files ' + (viewMode === 'grid' ? 'fe-grid' : 'fe-list');
        filesPane.innerHTML = '';

        if (isLinuxDir(curDir) && linuxLoading) {
          filesPane.innerHTML = `<div class="fe-empty dim">Loading Linux container filesystem…</div>`;
          renderInspector(null);
          return;
        }
        if (isLinuxDir(curDir) && linuxError) {
          filesPane.innerHTML = `<div class="fe-empty dim">${esc(linuxError)}</div>`;
          renderInspector(null);
          return;
        }
        if (!items.length) {
          filesPane.innerHTML = `<div class="fe-empty dim">${curDir === '/Trash' ? 'Trash is empty.' : 'This folder is empty.'}</div>`;
          renderInspector(null);
          return;
        }

        let selectedItem = null;
        items.forEach(item => {
          const isSel = item.key === selectedKey;
          if (isSel) selectedItem = item;
          const el = document.createElement('button');
          el.type = 'button';
          el.className = 'fe-item' + (isSel ? ' selected' : '') + (item.type === 'dir' ? ' is-dir' : '');
          if (viewMode === 'grid') {
            const thumb = item.mime.startsWith('image/') && item.dataUrl
              ? `<img class="fe-thumb-img" src="${item.dataUrl}" alt="" />`
              : `<span class="fe-item-ico">${iconFor(item)}</span>`;
            el.innerHTML = `${thumb}<span class="fe-item-name">${esc(item.name)}</span>`;
          } else {
            el.innerHTML = `
              <span class="fe-item-ico">${iconFor(item)}</span>
              <span class="fe-item-name">${esc(item.name)}</span>
              <span class="fe-item-meta mono dim">${item.type === 'dir' ? 'Folder' : fmtBytes(item.size)}</span>
              <span class="fe-item-date mono dim">${fmtDate(item.mtime)}</span>
            `;
          }
          el.addEventListener('click', e => {
            e.stopPropagation();
            selectedKey = item.key;
            render();
          });
          el.addEventListener('dblclick', e => {
            e.stopPropagation();
            openItem(item);
          });
          filesPane.appendChild(el);
        });

        renderInspector(selectedItem);
      }

      backBtn.addEventListener('click', () => { if (histPos > 0) { histPos--; navigate(history[histPos], false); } });
      fwdBtn.addEventListener('click', () => { if (histPos < history.length - 1) { histPos++; navigate(history[histPos], false); } });
      searchIn.addEventListener('input', () => { searchQ = searchIn.value; render(); });
      container.querySelectorAll('.fe-view-seg button').forEach(b => {
        b.addEventListener('click', () => {
          viewMode = b.dataset.v;
          container.querySelectorAll('.fe-view-seg button').forEach(x => x.classList.toggle('active', x === b));
          render();
        });
      });

      container.querySelector('.fe-new-file').addEventListener('click', async () => {
        if (curDir === '/Music' || curDir === '/Trash') return window.WavedState.toast('Cannot create files here');
        const name = await window.WavedDialog.prompt({ title: 'New File', message: 'File name', value: curDir === '/Code' ? 'script.js' : isLinuxDir(curDir) ? 'script.py' : 'untitled.txt', okText: 'Create', selectStem: true });
        if (!name || !name.trim()) return;
        const clean = name.trim().replace(/[\\/]/g, '_');
        if (isLinuxDir(curDir)) {
          const base = linuxRemotePath || toRemotePath(curDir) || '/home/guest';
          const dest = (base === '/' ? '' : base) + '/' + clean;
          try {
            await window.WavedLinux.writeFile(dest, '');
            loadLinuxDir(curDir);
          } catch (err) { window.WavedState.toast(err?.message || 'Create failed'); }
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
      });

      container.querySelector('.fe-new-dir').addEventListener('click', async () => {
        if (curDir === '/Code' || curDir === '/Notes' || curDir === '/Music' || curDir === '/Trash') {
          return window.WavedState.toast('Folders can be created inside /Home or /Linux');
        }
        const name = await window.WavedDialog.prompt({ title: 'New Folder', message: 'Folder name', value: 'New Folder', okText: 'Create' });
        if (!name || !name.trim()) return;
        const clean = name.trim().replace(/[\\/]/g, '_');
        if (isLinuxDir(curDir)) {
          const base = linuxRemotePath || toRemotePath(curDir) || '/home/guest';
          const dest = (base === '/' ? '' : base) + '/' + clean;
          try {
            await window.WavedLinux.mkdir(dest);
            loadLinuxDir(curDir);
          } catch (err) { window.WavedState.toast(err?.message || 'mkdir failed'); }
          return;
        }
        fs = loadStore();
        const dest = normPath(curDir + '/' + clean);
        fs[dest] = { type: 'dir', mtime: Date.now() };
        saveStore(fs);
        selectedKey = dest;
        render();
      });

      container.querySelector('.fe-upload').addEventListener('click', () => fileIn.click());
      fileIn.addEventListener('change', () => {
        const list = Array.from(fileIn.files || []);
        if (!list.length) return;
        const targetDir = (curDir === '/Music' || curDir === '/Trash' || curDir === '/Notes') ? '/Home/Downloads' : curDir;
        list.forEach(file => {
          const clean = file.name.replace(/[\\/]/g, '_');
          const mime = file.type || guessMime(clean);
          // programs are too big for this small file store, and belong in Windows Programs anyway
          if (window.HalcyonExe?.isProg(file.name) && !/\.(bat|com)$/i.test(file.name)) {
            file.arrayBuffer().then(b => window.WavedWM.open('exe', { files: [{ path: file.name, bytes: new Uint8Array(b) }] }));
            return;
          }
          const rd = new FileReader();
          if (isTextLike(clean, mime) && file.size < 512 * 1024) {
            rd.onload = async () => {
              const txt = String(rd.result || '');
              if (isLinuxDir(targetDir)) {
                const base = linuxRemotePath || toRemotePath(targetDir) || '/home/guest';
                try {
                  await window.WavedLinux.writeFile((base === '/' ? '' : base) + '/' + clean, txt);
                  loadLinuxDir(curDir);
                } catch (err) { window.WavedState.toast(err?.message || 'Upload failed'); }
                return;
              }
              if (targetDir === '/Code') {
                const ide = readIdeFiles();
                ide[clean] = txt;
                writeIdeFiles(ide);
              } else {
                fs = loadStore();
                fs[normPath(targetDir + '/' + clean)] = { type: 'file', mime, content: txt, size: file.size, mtime: Date.now() };
                saveStore(fs);
              }
              render();
            };
            rd.readAsText(file);
          } else {
            rd.onload = () => {
              const dUrl = String(rd.result || '');
              fs = loadStore();
              fs[normPath(targetDir + '/' + clean)] = { type: 'file', mime, dataUrl: dUrl, size: file.size, mtime: Date.now() };
              saveStore(fs);
              render();
            };
            rd.readAsDataURL(file);
          }
        });
        fileIn.value = '';
        window.WavedState.toast(`Uploaded ${list.length} file${list.length > 1 ? 's' : ''}`);
      });

      filesPane.addEventListener('click', () => { selectedKey = ''; render(); });

      const unsubFs = window.WavedState.on('fs:change', render);
      render();

      return {
        onParams(p) { if (p?.path) navigate(p.path); },
        cleanup() { unsubFs(); }
      };
    }
  });
})();

