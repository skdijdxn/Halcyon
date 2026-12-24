// The Music app: Discover, search, your songs, playlists, the player bar and the Now Playing view. The player itself is js/23-music.js.
(() => {
  'use strict';
  const M = window.HalcyonMusic, LIKED = 'pl-1', CLOUD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7.2 18.4a4.3 4.3 0 0 1-.5-8.6 5.6 5.6 0 0 1 10.800-.9 4.800 4.800 0 0 1-.5 9.500Z"/>#</svg>';
  const MORE = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.900"/><circle cx="12" cy="12" r="1.900"/><circle cx="19" cy="12" r="1.900"/></svg>', HEART = '<svg viewBox="0 0 24 24"><path d="M12 20.300 4.700 13.200a4.900 4.900 0 0 1 7-6.900l.3.300.3-.3a4.900 4.900 0 0 1 7 6.900Z"/></svg>';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; if (tag === 'button') n.type = 'button'; return n; };
  // a cover that always shows something: a note on a colour made from the title when there's no picture, or it doesn't load
  function cover(tr, cls = '') {
    const b = el('span', 'mx-cov ' + cls); let h = 7; for (const c of (tr?.title || '') + (tr?.artist || '')) h = (h * 31 + c.codePointAt(0)) % 360;
    b.style.setProperty('--h', h); b.innerHTML = window.HalcyonIcons.ui('music');
    if (tr?.art && /^(https?:|blob:|data:image\/)/i.test(tr.art)) { const i = new Image(); i.alt = ''; i.referrerPolicy = 'no-referrer'; i.loading = 'lazy'; i.decoding = 'async'; i.onload = () => i.classList.add('on'); i.onerror = () => i.remove(); i.src = tr.art; b.appendChild(i); }
    return b;
  }
  // the last songs played, newest first
  const LATELY = 'hal.music.lately', lately = () => { try { const l = JSON.parse(localStorage.getItem(LATELY) || '[]'); return Array.isArray(l) ? l.filter(t => t && t.id && t.title) : []; } catch { return []; } };
  let noted = '';
  window.HalcyonState.on('music:change', () => { const t = M.getState().track; if (!t || t.localId || t.id === noted || !M.getState().playing) return; noted = t.id; const { id, title, artist, albumTitle, art, duration } = t; try { localStorage.setItem(LATELY, JSON.stringify([{ ...keep(t), id, title, artist, albumTitle, art: /^blob:/.test(art || '') ? '' : art, duration }, ...lately().filter(x => x.id !== id)].slice(0, 12))); } catch { } });
  const same = (a, b) => !!a && !!b && a.id === b.id;
  const keep = t => ({ ...t, streamUrl: '', localUrl: '', art: /^blob:/.test(t.art || '') ? '' : t.art });
  const pls = () => M.playlists, plSave = l => M.setPlaylists(l || pls());
  function liked() { let p = pls().find(x => x.id === LIKED); if (!p) { p = { id: LIKED, name: 'Favorites', tracks: [] }; pls().unshift(p); } return p; }
  const isLiked = t => !!pls().find(x => x.id === LIKED)?.tracks.some(x => x.id === t.id);
  function like(t) { const p = liked(), on = isLiked(t); p.tracks = on ? p.tracks.filter(x => x.id !== t.id) : [keep(t), ...p.tracks]; plSave(); }
  async function newList(first) { const n = await window.HalcyonDialog.prompt({ title: 'New playlist', message: 'Name', value: '', okText: 'Create' }); if (!n?.trim()) return null; const p = { id: 'pl-' + Date.now().toString(36), name: n.trim().slice(0, 80), tracks: first ? [keep(first)] : [] }; plSave([...pls(), p]); return p; }
  function songMenu(t, x, y, extra = []) {
    const I = window.HalcyonIcons;
    window.HalcyonMenu.open([
      { label: 'Play next', icon: I.ui('next'), action: () => { M.enqueue(t, true); window.HalcyonState.toast('Playing next'); } }, { label: 'Add to queue', icon: I.ui('list'), action: () => { M.enqueue(t); window.HalcyonState.toast('Added to the queue'); } },
      { label: isLiked(t) ? 'Remove from Favorites' : 'Add to Favorites', icon: I.ui(isLiked(t) ? 'starFill' : 'star'), action: () => like(t) },
      { label: 'Add to playlist', icon: I.ui('plus'), submenu: [...pls().filter(p => p.id !== LIKED).map(p => ({ label: p.name, action: () => { if (!p.tracks.some(q => q.id === t.id)) { p.tracks.push(keep(t)); plSave(); } window.HalcyonState.toast(`Added to ${p.name}`); } })), { label: 'New playlist\u2026', icon: I.ui('plus'), action: () => newList(t) }] },
      ...extra.length ? ['sep', ...extra] : []], x, y);
  }

  window.HalcyonWM.registerApp({
    id: 'music', name: 'Music', short: 'Music', title: 'Music', width: 1160, height: 730,
    mount(container) {
      const I = window.HalcyonIcons, audio = M.audio;
      container.innerHTML = `<div class="mx"><div class="mx-bg"><canvas width="320" height="180"></canvas><canvas width="320" height="180"></canvas></div>
        <aside class="mx-side"><nav><button type="button" data-v="home">${I.ui('home')}<span>Home</span></button><button type="button" data-v="songs">${I.ui('music')}<span>Your songs</span></button><button type="button" data-v="liked">${HEART}<span>Favorites</span></button></nav>
          <div class="mx-pl-h"><span>Playlists</span><button type="button" class="ib mx-newpl" aria-label="New playlist" title="New playlist">${I.ui('plus')}</button></div><div class="mx-pls"></div>
          <button type="button" class="mx-desk"><span>Show on desktop</span><i></i></button></aside>
        <section class="mx-main"><form class="mx-top"><label class="fx-find mx-search">${I.ui('search')}<input type="search" placeholder="Songs, artists, albums" aria-label="Search music" autocomplete="off" spellcheck="false"></label><button type="button" class="wos-btn mx-add">${I.ui('upload')}<span>Add songs</span></button><input type="file" accept="audio/*,.mp3,.m4a,.flac,.opus,.ogg,.wav" multiple hidden></form><div class="mx-page" tabindex="-1"></div></section>
        <section class="mx-now" aria-label="Now playing" hidden><button type="button" class="ib mx-now-x" aria-label="Close" title="Close">${I.ui('down')}</button><div class="mx-now-l"><div class="mx-now-art"></div><h2></h2><p></p></div><div class="mx-now-r"><div class="fx-view mx-tabs" role="tablist"><button type="button" role="tab" data-t="lyrics">Lyrics</button><button type="button" role="tab" data-t="queue">Up next</button></div><div class="mx-lyr"></div><div class="mx-q"></div></div></section>
        <footer class="mx-bar"><button type="button" class="mx-cur" aria-label="Open Now Playing"><span class="mx-cur-art"></span><span class="mx-cur-t"><b></b><small></small></span></button><button type="button" class="ib mx-like" title="Favorite" aria-label="Favorite">${HEART}</button>
          <div class="mx-mid"><div class="mx-ctl"><button type="button" class="ib mx-shuf" title="Shuffle" aria-label="Shuffle">${I.ui('shuffle')}</button><button type="button" class="ib mx-prev" title="Previous" aria-label="Previous">${I.ui('prev')}</button><button type="button" class="mx-play" title="Play or pause"></button><button type="button" class="ib mx-next" title="Next" aria-label="Next">${I.ui('next')}</button><button type="button" class="ib mx-rep" title="Repeat" aria-label="Repeat">${I.ui('repeat')}</button></div>
            <div class="mx-line"><span class="mx-t0">0:00</span><input type="range" class="mx-seek" min="0" max="1000" value="0" step="1" aria-label="Position"><span class="mx-t1">0:00</span></div></div>
          <div class="mx-end"><button type="button" class="ib mx-lyrb" title="Lyrics" aria-label="Lyrics">${I.ui('lyrics')}</button><button type="button" class="ib mx-qb" title="Up next" aria-label="Up next">${I.ui('list')}</button><button type="button" class="ib mx-mute" title="Mute" aria-label="Mute">${I.ui('volume')}</button><input type="range" class="mx-vol" min="0" max="100" aria-label="Volume"></div></footer>
        <div class="fx-drop mx-drop">Drop songs to add them</div></div>`;
      const $ = s => container.querySelector(s), page = $('.mx-page'), root = $('.mx'), now = $('.mx-now'), file = $('input[type=file]'), seek = $('.mx-seek'), vol = $('.mx-vol'), lyr = $('.mx-lyr'), qEl = $('.mx-q');
      let view = 'home', arg = null, run = 0, list = [], seeking = false, tab = 'lyrics', lastTrack = null, lyrKey = '', line = -2, wheel = 0, unmute = 0.75;
      const cur = () => M.getState().track;

      /* ----- pages ----- */
      function go(v, a = null) { view = v; arg = a; run++; page.scrollTop = 0; closeNow(); side(); draw(); }
      function side() {
        container.querySelectorAll('.mx-side [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === view));
        $('.mx-pls').replaceChildren(...pls().filter(p => p.id !== LIKED).map(p => { const b = el('button', 'mx-pl' + (view === 'list' && arg === p.id ? ' on' : '')); b.append(cover(p.tracks[0] || { title: p.name }), el('span', '', p.name)); b.onclick = () => go('list', p.id); b.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); listMenu(p, e.clientX, e.clientY); }; return b; }));
      }
      function listMenu(p, x, y) {
        window.HalcyonMenu.open([{ label: 'Play', icon: I.ui('play'), action: () => M.play(p.tracks, 0) }, { label: 'Rename\u2026', icon: I.ui('edit'), action: async () => { const n = await window.HalcyonDialog.prompt({ title: 'Rename playlist', message: 'Name', value: p.name, okText: 'Rename' }); if (n?.trim()) { p.name = n.trim().slice(0, 80); plSave(); } } }, 'sep',
          { label: 'Delete playlist', icon: I.ui('trash'), danger: true, action: async () => { if (await window.HalcyonDialog.confirm({ title: 'Delete playlist', message: `Delete \u201c${p.name}\u201d? The songs themselves stay.`, okText: 'Delete', danger: true })) { plSave(pls().filter(q => q !== p)); if (view === 'list' && arg === p.id) go('home'); } } }], x, y);
      }
      function rows(tracks, opts = {}) {
        list = tracks; const box = el('div', 'mx-rows');
        tracks.forEach((t, i) => {
          const r = el('div', 'mx-row'); r.dataset.id = t.id; r.tabIndex = 0; r.setAttribute('role', 'button'); r.setAttribute('aria-label', `Play ${t.title} by ${t.artist}`);
          const art = cover(t); art.append(el('em')); const meta = el('span', 'mx-m'); meta.append(el('b', '', t.title), el('small', '', t.artist)); r.append(art, meta, el('span', 'mx-al', t.albumTitle || ''));
          if (opts.songs) { const c = el('button', 'ib mx-cloud'); c.dataset.id = t.localId; c.onclick = e => { e.stopPropagation(); if (!t.cloud) toCloud(t); }; r.append(c); cloudMark(c, t); }
          const h = el('button', 'ib mx-h' + (isLiked(t) ? ' on' : '')); h.innerHTML = HEART; h.setAttribute('aria-label', 'Favorite'); h.onclick = e => { e.stopPropagation(); like(t); };
          const d = el('span', 'mx-d', t.duration ? M.fmtTime(t.duration) : ''), m = el('button', 'ib'); m.innerHTML = MORE; m.setAttribute('aria-label', 'More'); r.append(h, d, m);
          const play = () => { if (same(cur(), t)) M.toggle(); else M.play(tracks, i); }, menu = (x, y) => songMenu(t, x, y, opts.extra?.(t, i) || []);
          r.onclick = play; r.onkeydown = e => { if (e.target === r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); play(); } }; m.onclick = e => { e.stopPropagation(); const q = m.getBoundingClientRect(); menu(q.right - 200, q.bottom + 4); }; r.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); menu(e.clientX, e.clientY); };
          box.appendChild(r);
        });
        return box;
      }
      const none = (title, text, btn, fn) => { const n = el('div', 'mx-none'); n.append(el('h3', '', title), el('p', '', text)); if (btn) { const b = el('button', 'wos-btn wos-btn-primary', btn); b.onclick = fn; n.append(b); } return n; };
      function head(title, sub, tracks, more) {
        const h = el('header', 'mx-head'), t = el('div'); t.append(el('h1', '', title)); if (sub) t.append(el('p', '', sub)); const a = el('div', 'mx-acts');
        if (tracks?.length) { const p = el('button', 'wos-btn wos-btn-primary'); p.innerHTML = I.ui('play') + '<span>Play</span>'; p.onclick = () => { if (M.getState().shuffle) M.toggleShuffle(); M.play(tracks, 0); }; const s = el('button', 'wos-btn'); s.innerHTML = I.ui('shuffle') + '<span>Shuffle</span>'; s.onclick = () => { if (!M.getState().shuffle) M.toggleShuffle(); M.play(tracks, Math.floor(Math.random() * tracks.length)); }; a.append(p, s); }
        if (more) a.append(more); h.append(tracks ? cover(tracks[0] || { title }, 'big') : '', t); t.append(a); return h;
      }
      const long = l => { const s = l.reduce((a, t) => a + (t.duration || 0), 0), m = Math.round(s / 60); return `${l.length} song${l.length === 1 ? '' : 's'}${m ? `, ${m >= 60 ? Math.floor(m / 60) + ' hr ' : ''}${m % 60} min` : ''}`; };
      async function draw() {
        const me = run, ok = () => me === run && page.isConnected; list = [];
        if (view === 'home') { home(); return mark(); }
        if (view === 'songs') {
          const l = await M.uploads.list(); if (!ok()) return; const up = M.uploads, saved = l.filter(t => t.cloud).length;
          const note = el('p', 'mx-note', up.canSave() ? `${saved} of ${up.limits().songs} saved to your account, encrypted. Each can be ${Math.round(up.limits().bytes / 1048576)} MB.` : 'Kept in this browser. Log in to Halcyon to have them on your other devices.');
          page.replaceChildren(head('Your songs', l.length ? long(l) : '', l.length ? l : null), l.length ? note : none('Add your own music', 'Pick audio files from your device, or drop them anywhere in this window. Titles and covers are read from the files.', 'Add songs', () => file.click()), rows(l, { songs: true, extra: t => [!t.cloud && up.canSave() && { label: 'Save to account', icon: CLOUD.replace('#', ''), action: () => toCloud(t) }, { label: 'Delete song', icon: I.ui('trash'), danger: true, action: async () => { if (await window.HalcyonDialog.confirm({ title: 'Delete song', message: `Delete \u201c${t.title}\u201d from your songs${t.cloud ? ' and your account' : ''}? It also leaves your playlists.`, okText: 'Delete', danger: true })) M.deleteUpload(t.localId); } }].filter(Boolean) }));
          return mark();
        }
        if (view === 'liked' || view === 'list') {
          const p = view === 'liked' ? pls().find(x => x.id === LIKED) || { name: 'Favorites', tracks: [] } : pls().find(x => x.id === arg); if (!p) return go('home');
          let l = p.tracks; if (l.some(t => t.localId)) { const mine = await M.uploads.list(); if (!ok()) return; l = l.map(t => t.localId ? mine.find(m => m.localId === t.localId) : t).filter(Boolean); } else l = l.filter(t => !/^blob:/.test(t.localUrl || ''));
          let more; if (view === 'list') { more = el('button', 'ib'); more.innerHTML = MORE; more.setAttribute('aria-label', 'More'); more.onclick = () => { const r = more.getBoundingClientRect(); listMenu(p, r.left, r.bottom + 4); }; }
          page.replaceChildren(head(p.name, l.length ? long(l) : '', l, more), l.length ? rows(l, { extra: t => [{ label: 'Remove from this playlist', icon: I.ui('trash'), danger: true, action: () => { p.tracks = p.tracks.filter(x => x.id !== t.id); plSave(); } }] }) : none(view === 'liked' ? 'No favorites yet' : 'Nothing in here yet', view === 'liked' ? 'Press the heart on any song to keep it here.' : 'Right-click a song and choose Add to playlist.', 'Find songs', () => go('home')));
          return mark();
        }
        page.replaceChildren(wait());
        if (view === 'search') { const r = await M.search(arg).catch(() => ({ tracks: [], albums: [] })); if (!ok()) return; found(arg, r.tracks, r.albums); }
        if (view === 'album') { const l = await M.openAlbum(arg).catch(() => []); if (!ok()) return; page.replaceChildren(head(arg.title, arg.artist, l.length ? l : [{ title: arg.title, artist: arg.artist, art: arg.art }]), l.length ? rows(l) : none('Couldn\u2019t open this album', 'The music server didn\u2019t answer. Try again in a moment.', 'Try again', () => go('album', arg))); }
        mark();
      }
      const wait = () => { const w = el('div', 'mx-rows'); w.setAttribute('aria-busy', 'true'); for (let i = 0; i < 9; i++) w.append(el('div', 'mx-row wait')); return w; };
      function found(q, tracks, albums) {
        if (!tracks.length) return page.replaceChildren(none(`Nothing found for \u201c${q}\u201d`, 'Check the spelling. If every search comes back empty, the music servers may be blocked on this network.', 'Try again', () => go('search', q)));
        const out = [head('Results', `\u201c${q}\u201d`)];
        if (albums.length) { const r = el('div', 'mh-row'); albums.forEach((a, i) => { const c = card(a, i); c.onclick = () => go('album', a); r.append(c); }); const s = el('section', 'mx-sec'); s.append(el('h3', '', 'Albums'), r); out.push(s); }
        const s = el('section', 'mx-sec'); s.append(el('h3', '', 'Songs'), rows(tracks)); out.push(s); page.replaceChildren(...out);
      }
      function card(t, n) { const c = el('button', 'mh-card'); c.dataset.id = t.id; c.style.setProperty('--d', Math.min(n, 9)); const i = cover(t); i.append(el('em')); i.lastChild.innerHTML = I.ui('play'); c.append(i, el('b', '', t.title), el('small', '', t.artist)); c.title = `${t.title} \u2013 ${t.artist}`; return c; }
      function hero() {
        const h = el('div', 'mx-hero wait'), me = run, last = lately();
        M.home.get(0).then(l => {
          if (me !== run) return; const t = l[0]; if (!t) return h.remove(); h.className = 'mx-hero'; h.dataset.id = t.id; const txt = el('div'), acts = el('div', 'mx-acts'), p = el('button', 'wos-btn wos-btn-primary'), q = el('button', 'wos-btn', 'Add to queue');
          p.innerHTML = I.ui('play') + '<span>Play</span>'; p.onclick = () => same(cur(), t) ? M.toggle() : M.play(l, 0); q.onclick = () => { M.enqueue(t); window.HalcyonState.toast('Added to the queue'); }; acts.append(p, q); txt.append(el('span', 'k', 'Top of the week'), el('h1', '', t.title), el('p', '', t.artist), acts);
          const b = cover(t, 'bk'); h.replaceChildren(b, cover(t, 'fr'), txt); h.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); songMenu(t, e.clientX, e.clientY); };
        });
        if (!last.length) return [h];
        const s = el('section', 'mx-sec'), g = el('div', 'mx-quick'); last.slice(0, 6).forEach((t, i) => { const b = el('button', 'mx-qk'); b.dataset.id = t.id; const c = cover(t); c.append(el('em')); const m = el('span', 'mx-m'); m.append(el('b', '', t.title), el('small', '', t.artist)); b.append(c, m); b.onclick = () => same(cur(), t) ? M.toggle() : M.play(last, i); b.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); songMenu(t, e.clientX, e.clientY); }; g.append(b); });
        s.append(el('h3', '', 'Listen again'), g); return [h, s];
      }
      function home() {
        const me = run; page.replaceChildren(...hero(), ...M.home.ROWS.map(([name, , sub], i) => {
          const s = el('section', 'mx-sec'), h = el('header'), r = el('div', 'mh-row'); h.append(el('h3', '', name)); if (sub) h.append(el('span', '', sub));
          for (const d of [-1, 1]) { const b = el('button', 'mh-go'); b.dataset.d = d; b.innerHTML = I.ui('back'); b.className = 'ib'; b.innerHTML = I.ui(d < 0 ? 'back' : 'fwd'); b.setAttribute('aria-label', d < 0 ? 'Back' : 'More'); b.onclick = () => r.scrollBy({ left: d * r.clientWidth * .85, behavior: 'smooth' }); h.append(b); }
          for (let k = 0; k < 9; k++) { const w = el('div', 'mh-card wait'); w.innerHTML = '<span class="mx-cov"></span><b></b><small></small>'; r.append(w); } s.append(h, r);
          M.home.get(i).then(l => { if (me !== run) return; if (!l.length) { const e = el('div', 'mh-err', 'Couldn\u2019t load this row. '), b = el('button', 'wos-btn', 'Try again'); b.onclick = () => { run++; home(); }; e.append(b); r.replaceChildren(e); return; } r.replaceChildren(...l.map((t, n) => { const c = card(t, n); c.onclick = () => same(cur(), t) ? M.toggle() : M.play(l, n); c.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); songMenu(t, e.clientX, e.clientY); }; return c; })); mark(); });
          return s;
        }), el('p', 'mh-from', 'Songs on this page come from Audius, where artists share their own music, and Apple\u2019s public list of top songs.'));
      }

      /* ----- songs in the account ----- */
      function cloudMark(b, t) { const p = M.uploads.progress(t.localId); b.innerHTML = CLOUD.replace('#', t.cloud ? '<path d="m9.700 14.200 1.700 1.700 3.200-3.400"/>' : p ? '' : '<path d="M12 16.500v-4.300m-1.800 1.700 1.800-1.800 1.800 1.800"/>'); b.classList.toggle('on', !!t.cloud); b.classList.toggle('busy', !!p); b.style.setProperty('--p', p); b.title = t.cloud ? 'Saved to your account' : p ? `Saving, ${Math.round(p * 100)}%` : 'Save to your account'; b.setAttribute('aria-label', b.title); b.hidden = !M.uploads.canSave() && !t.cloud; }
      const toCloud = t => M.uploads.save(t.localId).catch(e => window.HalcyonState.toast(e.message, { title: t.title }));
      async function add(files) {
        const l = [...files].filter(f => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|oga|flac|opus|webm)$/i.test(f.name)); if (!l.length) return window.HalcyonState.toast('Those aren\u2019t audio files.');
        const got = []; for (const f of l) got.push(await M.uploads.add(f)); const lost = got.filter(t => t.unsaved).length; go('songs');
        window.HalcyonState.toast(lost ? 'This browser has no room left, so those songs are gone after a reload.' : `Added ${got.length} song${got.length > 1 ? 's' : ''}`);
        if (M.uploads.canSave()) for (const t of got) if (!t.unsaved) { try { await M.uploads.save(t.localId); } catch (e) { window.HalcyonState.toast(`${e.message} It\u2019s still on this device.`, { title: t.title }); if (e.code !== 'big') break; } }
      }

      /* ----- what's playing ----- */
      function mark() {
        const st = M.getState(), id = st.track?.id;
        page.querySelectorAll('[data-id].mx-row, .mh-card[data-id], .mx-qk[data-id]').forEach(r => { const on = !!id && r.dataset.id === id; r.classList.toggle('on', on); const e = r.querySelector('em'); if (e) { const v = on && st.playing ? 'pause' : 'play'; if (e.dataset.i !== v) { e.dataset.i = v; e.innerHTML = I.ui(v); } } });
      }
      function bar() {
        const st = M.getState(), t = st.track; root.classList.toggle('has', !!t); root.classList.toggle('playing', st.playing);
        const play = $('.mx-play'), v = st.loading || st.buffering ? 'load' : st.playing ? 'pause' : 'play'; if (play.dataset.i !== v) { play.dataset.i = v; play.innerHTML = v === 'load' ? '<i class="mx-spin"></i>' : I.ui(v); play.setAttribute('aria-label', v === 'pause' ? 'Pause' : v === 'load' ? 'Loading' : 'Play'); }
        $('.mx-cur b').textContent = t ? t.title : 'Nothing playing'; $('.mx-cur small').textContent = t ? st.status || t.artist : 'Pick a song';
        $('.mx-shuf').classList.toggle('on', st.shuffle); const rp = $('.mx-rep'); rp.classList.toggle('on', st.repeat !== 'off'); rp.dataset.one = st.repeat === 'one'; rp.title = { off: 'Repeat is off', all: 'Repeating all', one: 'Repeating this song' }[st.repeat];
        const lk = $('.mx-like'); lk.classList.toggle('on', !!t && isLiked(t)); lk.disabled = !t; if (document.activeElement !== vol) vol.value = Math.round(st.volume * 100); vol.style.setProperty('--v', st.volume); $('.mx-mute').innerHTML = I.ui(st.volume ? 'volume' : 'volumeMute');
        const k = t ? t.id + t.art : ''; if (k !== lastTrack) { lastTrack = k; $('.mx-cur-art').replaceChildren(cover(t)); $('.mx-now-art').replaceChildren(cover(t, 'huge')); $('.mx-now h2').textContent = t?.title || ''; $('.mx-now p').textContent = t ? t.artist + (t.albumTitle ? ' \u00b7 ' + t.albumTitle : '') : ''; back(t?.art); }
      }
      function back(url) { const [a, b] = container.querySelectorAll('.mx-bg canvas'), next = a.classList.contains('on') ? b : a, old = next === a ? b : a; if (!url) return old.classList.remove('on'); const im = new Image(); im.referrerPolicy = 'no-referrer'; im.onload = () => { if (cur()?.art !== url) return; const g = next.getContext('2d'), k = 420 / im.width; g.filter = 'blur(16px) saturate(1.35)'; g.drawImage(im, -50, (180 - im.height * k) / 2, 420, im.height * k); next.classList.add('on'); old.classList.remove('on'); }; im.onerror = () => old.classList.remove('on'); im.src = url; }
      function time() { const st = M.getState(), d = st.duration; if (!seeking) { seek.value = d ? st.currentTime / d * 1000 : 0; } const at = seeking ? seek.value / 1000 * d : st.currentTime; seek.style.setProperty('--v', d ? at / d : 0); $('.mx-t0').textContent = M.fmtTime(st.track ? at : 0); $('.mx-t1').textContent = M.fmtTime(st.track ? d : 0); if (!now.hidden && tab === 'lyrics') lyricAt(st); }

      /* ----- Now Playing: lyrics and the queue ----- */
      function openNow(t) { tab = t || tab; now.hidden = false; requestAnimationFrame(() => now.classList.add('on')); root.classList.add('now'); tabs(); }
      function closeNow() { if (now.hidden) return; now.classList.remove('on'); root.classList.remove('now'); setTimeout(() => { if (!now.classList.contains('on')) now.hidden = true; }, 380); tabs(); }
      function tabs() { const on = now.classList.contains('on') || root.classList.contains('now'); container.querySelectorAll('.mx-tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === tab)); lyr.hidden = tab !== 'lyrics'; qEl.hidden = tab !== 'queue'; $('.mx-lyrb').classList.toggle('on', on && tab === 'lyrics'); $('.mx-qb').classList.toggle('on', on && tab === 'queue'); if (on) tab === 'queue' ? queue() : lyrics(true); }
      function lyrics(force) {
        const st = M.getState(), L = st.lyrics || {}, k = !st.track ? 'none' : st.lyricsLoading ? 'wait' + st.track.id : st.track.id + '|' + (L.synced?.length || 0) + '|' + (L.plain?.length || 0); if (k === lyrKey && !force) return; if (k !== lyrKey) line = -2; else if (lyr.childElementCount) return; lyrKey = k;
        if (!st.track) return lyr.replaceChildren(el('p', 'mx-l-none', 'Play a song to see its lyrics.')); if (st.lyricsLoading) return lyr.replaceChildren(el('p', 'mx-l-none', 'Looking for lyrics\u2026'));
        if (L.synced?.length) { lyr.className = 'mx-lyr sync'; lyr.replaceChildren(...L.synced.map((x, i) => { const b = el('button', '', x.text || '\u266a'); b.dataset.i = i; b.onclick = () => M.seek(x.time); return b; })); lyr.scrollTop = 0; return; }
        lyr.className = 'mx-lyr'; const plain = L.plain && L.plain !== 'No lyrics found.' ? L.plain.split(/\r?\n/) : null; lyr.replaceChildren(...plain ? plain.map(x => el('p', '', x || '\u00a0')) : [el('p', 'mx-l-none', 'No lyrics for this song.')]);
      }
      function lyricAt(st) {
        const S = st.lyrics?.synced; if (!S?.length || !lyr.classList.contains('sync')) return; const t = st.currentTime + Number(window.HalcyonStage?.getConfig?.().lyricOffset || 0) + .12; let i = -1; while (i + 1 < S.length && S[i + 1].time <= t) i++;
        if (i === line) return; line = i; [...lyr.children].forEach((b, n) => { b.classList.toggle('on', n === i); b.style.setProperty('--f', Math.min(5, Math.abs(n - i))); }); const b = lyr.children[Math.max(0, i)]; if (b && Date.now() - wheel > 2500) lyr.scrollTo({ top: b.offsetTop - lyr.clientHeight * .36, behavior: 'smooth' });
      }
      function queue() {
        const st = M.getState(), at = Math.max(0, st.idx), l = st.queue.slice(at, at + 80); if (!l.length) return qEl.replaceChildren(el('p', 'mx-l-none', 'The queue is empty.'));
        qEl.replaceChildren(...l.map((t, n) => { const i = at + n, r = el('div', 'mx-row' + (n === 0 && st.idx >= 0 ? ' on' : '')), m = el('span', 'mx-m'); m.append(el('b', '', t.title), el('small', '', t.artist)); r.append(cover(t), m, el('span', 'mx-d', t.duration ? M.fmtTime(t.duration) : '')); r.onclick = () => i === st.idx ? M.toggle() : M.playIndex(i);
          if (n) { const x = el('button', 'ib'); x.innerHTML = I.ui('close'); x.setAttribute('aria-label', 'Remove from queue'); x.onclick = e => { e.stopPropagation(); M.removeAt(i); }; r.append(x); r.draggable = true; r.ondragstart = e => e.dataTransfer.setData('text/x-halcyon-q', String(i)); r.ondragover = e => { e.preventDefault(); r.classList.add('to'); }; r.ondragleave = () => r.classList.remove('to'); r.ondrop = e => { e.preventDefault(); e.stopPropagation(); r.classList.remove('to'); const f = parseInt(e.dataTransfer.getData('text/x-halcyon-q'), 10); if (f >= 0 && f !== i) M.move(f, i); }; }
          return r; }));
      }

      /* ----- wiring ----- */
      container.querySelectorAll('.mx-side [data-v]').forEach(b => b.onclick = () => { $('.mx-search input').value = ''; go(b.dataset.v); }); $('.mx-newpl').onclick = async () => { const p = await newList(); if (p) go('list', p.id); };
      $('.mx-desk').onclick = () => { const c = window.HalcyonStage.getConfig(), on = !c.player; window.HalcyonStage.setConfig({ player: on }); desk(); window.HalcyonState.toast(on ? 'The player shows on your desktop while music is on' : 'Desktop player is off'); }; const desk = () => $('.mx-desk').classList.toggle('on', !!window.HalcyonStage.getConfig().player); desk();
      $('.mx-top').onsubmit = e => { e.preventDefault(); const q = $('.mx-search input').value.trim(); if (q) go('search', q); else go('home'); }; $('.mx-add').onclick = () => file.click(); file.onchange = () => { const f = [...file.files]; file.value = ''; if (f.length) add(f); };
      $('.mx-play').onclick = () => M.toggle(); $('.mx-prev').onclick = () => M.prev(); $('.mx-next').onclick = () => M.next(); $('.mx-shuf').onclick = () => M.toggleShuffle(); $('.mx-rep').onclick = () => M.toggleLoop(); $('.mx-like').onclick = () => cur() && like(cur());
      const nowTab = t => root.classList.contains('now') && tab === t ? closeNow() : openNow(t); $('.mx-lyrb').onclick = () => nowTab('lyrics'); $('.mx-qb').onclick = () => nowTab('queue'); $('.mx-cur').onclick = () => cur() && (root.classList.contains('now') ? closeNow() : openNow()); $('.mx-now-x').onclick = closeNow; container.querySelectorAll('.mx-tabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; tabs(); }); lyr.onwheel = lyr.ontouchmove = () => { wheel = Date.now(); };
      seek.oninput = () => { seeking = true; time(); }; seek.onchange = () => { const d = M.getState().duration; if (d) M.seek(seek.value / 1000 * d); seeking = false; }; vol.oninput = () => { M.setVolume(vol.value / 100); }; $('.mx-mute').onclick = () => { const v = audio.volume; if (v) { unmute = v; M.setVolume(0); } else M.setVolume(unmute || .75); };
      let over = 0; const files = e => [...e.dataTransfer?.types || []].includes('Files'); root.addEventListener('dragenter', e => { if (files(e)) { over++; root.classList.add('drop'); } }); root.addEventListener('dragleave', e => { if (files(e) && --over <= 0) { over = 0; root.classList.remove('drop'); } }); root.addEventListener('dragover', e => { if (files(e)) e.preventDefault(); }); root.addEventListener('drop', e => { if (!files(e)) return; e.preventDefault(); e.stopPropagation(); over = 0; root.classList.remove('drop'); add(e.dataTransfer.files); });
      const off = [['music:change', () => { bar(); mark(); if (!now.hidden) tab === 'queue' ? queue() : lyrics(); }], ['music:lyrics', () => { if (!now.hidden) lyrics(); }], ['music:seek', () => { line = -2; time(); }], ['music:playlists', () => { side(); if (view === 'liked' || view === 'list') draw(); else page.querySelectorAll('.mx-row').forEach((r, i) => list[i] && r.querySelector('.mx-h')?.classList.toggle('on', isLiked(list[i]))); bar(); }], ['music:uploads', () => { if (view === 'songs') draw(); }], ['music:upload', d => { const b = page.querySelector(`.mx-cloud[data-id="${CSS.escape(d.id)}"]`); if (b) cloudMark(b, { localId: d.id }); }], ['acct:change', () => { side(); if (view === 'songs' && !M.uploads.progress('')) draw(); }]].map(([e, f]) => window.HalcyonState.on(e, f));
      const tick = setInterval(() => { if (!document.hidden && (M.getState().playing || seeking)) time(); }, 200); side(); draw(); bar(); time();
      return { cleanup() { clearInterval(tick); off.forEach(f => f()); } };
    }
  });
  window.HalcyonMusic.cover = cover;
})();
