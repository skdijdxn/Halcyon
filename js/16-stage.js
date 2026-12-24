// Halcyon Stage, part 3: the player on the desktop, the queue, the song background, and what runs when. © Itsuki's Chat Hub.
// Lights are js/13, lyrics js/14, the settings app js/24-app-stage.js, the look css/05-stage.css.
window.HalcyonStage = (() => {
  'use strict';
  const PLAYERS = [['deck', 'Deck', 'Row of covers and a bar'], ['fan', 'Fan', 'Covers spread like cards'], ['disc', 'Disc', 'A record with a ring around it'], ['dial', 'Dial', 'A big knob you can click'], ['console', 'Console', 'Cover, buttons and what\u2019s next'], ['marquee', 'Marquee', 'A large title'], ['wide', 'Wide', 'One long card'], ['tile', 'Tile', 'Only the cover'], ['duet', 'Duet', 'Cover with the lyrics beside it'], ['pocket', 'Pocket', 'Small, with a clock']].map(([id, name, sub]) => ({ id, name, sub }));
  const DEFAULTS = { lights: true, look: 'comet', motion: 'music', place: 'all', thickness: .22, glow: .72, sparks: .45, artColors: true, c1: '#a78bfa', c2: '#38bdf8', sensitivity: .55, reaction: .65, smooth: .5, player: true, design: 'deck', mini: false, aura: true, lyrics: true, lyricStyle: 'lens', lyricOffset: 0, breaks: true, background: true, video: true, dim: .42, eco: true, queue: true, queueSide: 'left' };
  const $ = id => document.getElementById(id), root = document.documentElement, M = () => window.HalcyonMusic, S = () => window.HalcyonState, I = n => window.HalcyonIcons.ui(n);
  const el = (t, k, x) => { const n = document.createElement(t); if (k) n.className = k; if (x != null) n.textContent = x; return n; }, time = s => M().fmtTime(s);
  const cfg = () => ({ ...DEFAULTS, ...(S()?.get('stage') || {}) });
  function set(p) { const n = { ...cfg(), ...p }; S().set({ stage: n }); refresh(); S().emit('stage:change', n); }

  /* ---------- on only while a song plays ---------- */
  let seenAt = 0, quiet = 0;
  function live(st) { if (!st?.track) return false; if (st.playing || st.loading) { seenAt = performance.now(); return true; } return performance.now() - seenAt < 380; }   // the short gap between two songs doesn't count as a pause
  function mood(st) { const on = live(st); clearTimeout(quiet); if (on && !st.playing && !st.loading) quiet = setTimeout(refresh, 400); root.classList.toggle('song-on', on && cfg().player); root.classList.toggle('song-off', !on); return on; }

  /* ---------- colours, from the cover ---------- */
  let colors = null, colorOf = '';
  const hex = h => { const n = parseInt(String(h).slice(1), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }, pair = c => c.artColors && colors ? colors : [hex(c.c1), hex(c.c2)];
  function paint() { const [a, b] = pair(cfg()), dark = (c, k) => `rgb(${c.map(v => Math.round(v * k)).join(' ')})`; for (const [k, v] of [['--s1', a.join(' ')], ['--s2', b.join(' ')], ['--glass-song', `linear-gradient(120deg, ${dark(a, .5)}, ${dark(b, .34)})`]]) root.style.setProperty(k, v); }
  async function takeColors(url) {
    if (url === colorOf) return; colorOf = url; if (!url) { colors = null; return paint(); }
    const read = src => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onerror = no; i.onload = () => { try { const c = el('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = 40; g.drawImage(i, 0, 0, 40, 40); ok(window.HalcyonLights.palette(g.getImageData(0, 0, 40, 40).data)); } catch (e) { no(e); } }; i.src = src; });
    const p = await read(url).catch(async () => { const u = await relay(url, 'image/jpeg'); return u ? read(u).catch(() => null) : null; }); if (colorOf === url) { colors = p; paint(); }
  }

  /* ---------- background: the song's video, or its cover ---------- */
  const relayed = new Map(), pics = new Map();
  function relay(url, type) { if (!/^https?:/i.test(url) || !window.HalcyonNet?.hasWisp?.()) return Promise.resolve(''); if (relayed.has(url)) return relayed.get(url); const p = window.HalcyonNet.wisp(url, { lane: 'bulk', timeoutMs: 25000 }).then(r => { const m = window.HalcyonNet.mimeOf(r.headers, type); return r.bytes?.length > 500 && !/^text/.test(m) ? URL.createObjectURL(new Blob([r.bytes], { type: m })) : ''; }).catch(() => ''); relayed.set(url, p); if (relayed.size > 24) { const [k, old] = relayed.entries().next().value; relayed.delete(k); old.then(u => u && URL.revokeObjectURL(u)); } return p; }
  function picture(url) { if (pics.has(url)) return pics.get(url); const ok = x => new Promise(r => { const i = new Image(); i.referrerPolicy = 'no-referrer'; i.onload = () => r(x); i.onerror = () => r(''); i.src = x; }), p = ok(url).then(async x => x || ok(await relay(url, 'image/jpeg') || 'data:,')); pics.set(url, p); if (pics.size > 40) pics.delete(pics.keys().next().value); return p; }
  let want = '', have = '', clip = '', film = null;
  function dropFilm() { clip = ''; const v = film; film = null; $('stage-bg').classList.remove('filmed'); if (v) { v.classList.remove('on'); setTimeout(() => { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }, 900); } }
  let clipIs = null, checked = 0;
  function playFilm(c) {
    const url = c.url; if (url === clip) { if (film?.paused) film.play().catch(() => { }); return; } dropFilm(); clip = url; clipIs = c; const more = [...(c.more || [])];
    const go = (src, last) => {
      if (clip !== url) return; const v = Object.assign(el('video'), { muted: true, loop: true, playsInline: true, preload: 'auto' }); let over = false;
      const fail = async () => { if (over) return; over = true; clearTimeout(slow); v.removeAttribute('src'); v.load(); v.remove(); if (clip !== url) return; if (more.length) return go(more.shift()); const u = c.kind !== 'full' && !last && await relay(url, 'video/mp4'); if (u) go(u, true); else if (clip === url) M().dropClip(url); }, slow = setTimeout(fail, 20000);
      v.onloadeddata = () => { if (over) return; clearTimeout(slow); if (clip !== url) return v.remove(); film = v; follow(true); if (live(M().getState())) v.play().catch(() => { }); requestAnimationFrame(() => { v.classList.add('on'); $('stage-bg').classList.add('filmed'); }); }; v.onerror = () => { if (film !== v) fail(); }; v.src = src; $('stage-bg').querySelector('.sb-film').append(v);
    }; go(url);
  }
  // a whole music video that is as long as the song stays in time with it
  function follow(now) { if (!film || clipIs?.kind !== 'full' || (!now && performance.now() - checked < 2000)) return; checked = performance.now(); const st = M().getState(), d = film.duration; if (!st.duration || !d || Math.abs(d - st.duration) > 6) return; const t = Math.min(st.currentTime, d - .3); if (Math.abs(film.currentTime - t) > .8) film.currentTime = Math.max(0, t); }
  const covered = () => document.hidden || (window.HalcyonWM?.getWindows?.() || []).some(w => w.maximized && !w.minimized);
  function background(st) {
    const c = cfg(), box = $('stage-bg'), pic = box.querySelector('.sb-pic'), on = mood(st), url = c.background && st?.track ? st.track.artBig || st.track.art || '' : '', video = c.background && c.video && st?.track && st.clips?.length ? st.clips[st.clipIdx || 0] : null;
    if (url !== want) { want = url; have = ''; if (url) picture(url).then(u => { if (want === url && u) { have = u; background(M().getState()); } }); }
    const show = on && c.background && !!(have || video); box.classList.toggle('on', show); window.HalcyonWallpaper?.setPaused?.(show && !covered());
    if (!show) { film?.pause(); if (!st?.track || !video) dropFilm(); return; }
    if (pic.dataset.u !== have) { const old = pic.cloneNode(false), had = pic.dataset.u; pic.dataset.u = have; pic.style.backgroundImage = have ? `url("${have.replace(/["\\\n]/g, '')}")` : ''; if (had) { old.dataset.naDyn = ''; pic.after(old); old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, fill: 'forwards' }).onfinish = () => old.remove(); } }
    if (!video) dropFilm(); else if (covered()) film?.pause(); else playFilm(video);
  }

  /* ---------- the player ---------- */
  const DOTS = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.900"/><circle cx="12" cy="12" r="1.900"/><circle cx="19" cy="12" r="1.900"/></svg>';
  const btn = (a, icon, label, k = '') => `<button type="button" class="sp-b ${k}" data-a="${a}" aria-label="${label}" title="${label}">${icon}</button>`;
  const art = (k = '') => `<span class="sp-art ${k}" data-a="music" title="Open Music"></span>`, names = '<span class="sp-names"><b></b><small></small></span>', clock = '<span class="sp-time"><i class="c">0:00</i> / <i class="d">0:00</i></span>', track = '<span class="sp-seek" data-a="seek"><i><b></b></i></span>';
  const keys = () => `<span class="sp-keys">${btn('prev', I('prev'), 'Previous')}${btn('toggle', '', 'Play or pause', 'main')}${btn('next', I('next'), 'Next')}</span>`, side = () => `<span class="sp-side">${btn('lyrics', I('lyrics'), 'Lyrics')}${btn('queue', I('list'), 'Continue Playing')}${btn('more', DOTS, 'More')}</span>`;
  const bar = () => `<div class="sp-bar">${art()}<div class="sp-mid"><div class="sp-line">${names}${clock}</div>${track}</div>${keys()}${side()}</div>`;
  const PARTS = {
    mini: () => `<div class="sp-card">${art()}${names}${keys()}${btn('mini', I('expand'), 'Bigger')}</div>`,
    deck: c => (c.lyrics ? '' : '<div class="sp-row"></div>') + bar(), fan: c => (c.lyrics ? '' : '<div class="sp-row"></div>') + bar(),
    disc: () => `<div class="sp-round">${art('spin')}<svg class="sp-ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48"/><circle class="p" cx="50" cy="50" r="48" pathLength="1"/></svg></div>${names}<div class="sp-card">${clock}${keys()}${side()}</div>`,
    dial: () => `<div class="sp-round" data-a="turn" title="Click to jump">${art()}<span class="sp-ticks"></span><span class="sp-hand"></span></div>${names}<div class="sp-card">${clock}${keys()}${side()}</div>`,
    console: () => `<div class="sp-card">${art()}<div class="sp-mid">${names}${track}<div class="sp-line">${keys()}${clock}${side()}</div></div><div class="sp-next"></div></div>`,
    marquee: () => `<div class="sp-mq">${art()}<div class="sp-mid">${names}${track}<div class="sp-line">${keys()}${clock}${side()}</div></div></div>`,
    wide: () => `<div class="sp-card">${art()}<div class="sp-mid"><div class="sp-line">${names}${keys()}</div>${track}<div class="sp-line">${clock}${side()}</div></div></div>`,
    tile: () => `<div class="sp-tile">${art()}<div class="sp-over">${keys()}</div></div>${names}${track}`,
    duet: () => `<div class="sp-card">${art()}<div class="sp-mid"><div class="sp-words"><p></p><p></p><p></p></div>${names}${track}<div class="sp-line">${keys()}${clock}${side()}</div></div></div>`,
    pocket: () => `<div class="sp-card"><span class="sp-clock"></span>${art()}<div class="sp-mid">${names}<div class="sp-words"><p></p></div>${track}</div>${keys()}${btn('more', DOTS, 'More')}</div>`
  };
  const ownWords = c => !c.mini && (c.design === 'duet' || c.design === 'pocket'); let built = '', dressed = '';
  function player(st) {
    const c = cfg(), stage = $('stage'), host = $('stage-player'), show = !!(c.player && st?.track); stage.hidden = !show; if (!show) { root.classList.remove('queue-left', 'song-on'); return; }
    const d = c.mini ? 'mini' : PARTS[c.design] ? c.design : 'deck', key = d + c.lyrics; if (built !== key) { built = key; dressed = ''; host.dataset.d = d; host.innerHTML = PARTS[d](c) + '<form class="sp-find" hidden><input type="text" placeholder="Search for a song" aria-label="Search for a song" autocomplete="off"></form>'; wire(host); }
    const t = st.track, q = (s, f) => host.querySelectorAll(s).forEach(f), id = [t.id, t.art, st.idx, st.queue.length].join('|');
    if (dressed !== id) { dressed = id; q('.sp-art', n => n.replaceChildren(M().cover(t))); q('.sp-names b', n => n.textContent = t.title); q('.sp-row', n => row(n, st, d)); q('.sp-next', n => n.replaceChildren(...st.queue.slice(st.idx + 1, st.idx + 5).map((x, i) => { const b = el('button', 'sp-n'); b.type = 'button'; b.append(M().cover(x), el('span', '', x.title)); b.onclick = () => M().playIndex(st.idx + 1 + i); return b; }))); }
    q('.sp-names small', n => n.textContent = st.status || t.artist); const v = st.loading || st.buffering ? 'load' : st.playing ? 'pause' : 'play'; q('.main', n => { if (n.dataset.v !== v) { n.dataset.v = v; n.innerHTML = v === 'load' ? '<i class="mx-spin"></i>' : I(v); } });
    q('[data-a=lyrics]', n => n.classList.toggle('on', c.lyrics)); q('[data-a=queue]', n => n.classList.toggle('on', c.queue)); stage.classList.toggle('aura', c.aura); progress(st); queue(st, c); fit();
  }
  function row(n, st, d) { const L = st.queue.length, R = Math.min(2, Math.floor((L - 1) / 2) || (L > 1 ? 1 : 0)), out = []; for (let k = -R; k <= R; k++) { const i = (st.idx + k + L) % L; if (k && i === st.idx) continue; const b = el('button', 'sp-c'); b.type = 'button'; b.style.setProperty('--k', k); b.style.zIndex = 5 - Math.abs(k); b.title = st.queue[i].title; b.append(M().cover(st.queue[i])); b.onclick = () => k ? M().playIndex(i) : M().toggle(); out.push(b); } n.replaceChildren(...out); let lock = 0; n.onwheel = e => { e.preventDefault(); if (Date.now() - lock < 300) return; lock = Date.now(); if (e.deltaY + e.deltaX > 0) M().next(); else M().prev(); }; }
  function progress(st) {
    follow(); const host = $('stage-player'), p = st.duration ? Math.min(1, st.currentTime / st.duration) : 0; host.style.setProperty('--p', p.toFixed(4)); $('stage-queue').style.setProperty('--p', p.toFixed(4)); const put = (s, v) => host.querySelectorAll(s).forEach(n => { if (n.textContent !== v) n.textContent = v; }); put('.c', time(st.currentTime)); put('.d', time(st.duration));
    const words = host.querySelectorAll('.sp-words p'); if (words.length) { const L = st.lyrics?.synced || [], a = window.HalcyonLyrics.at(L, st.currentTime + Number(cfg().lyricOffset || 0)), t = i => L[i]?.text || '', v = words.length === 1 ? [t(a.i)] : L.length ? [t(a.i - 1), t(a.i) || '\u266a', t(a.i + 1)] : ['', st.lyricsLoading ? 'Looking for lyrics\u2026' : 'No lyrics for this one', '']; words.forEach((n, i) => { if (n.textContent !== v[i]) { n.textContent = v[i]; n.animate?.([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: getComputedStyle(n).opacity, transform: 'none' }], { duration: 260, easing: 'ease-out' }); } }); }
    host.querySelectorAll('.sp-clock').forEach(n => { const d = new Date(), v = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; if (n.textContent !== v) n.textContent = v; });
  }
  function wire(host) {
    host.onclick = e => {
      const n = e.target.closest('[data-a]'); if (!n) return; e.stopPropagation(); const m = M(), c = cfg(), r = n.getBoundingClientRect();
      ({ prev: () => m.prev(), next: () => m.next(), toggle: () => m.toggle(), music: () => window.HalcyonWM.open('music'), lyrics: () => set({ lyrics: !c.lyrics }), queue: () => set({ queue: !c.queue }), mini: () => set({ mini: !c.mini }), more: () => more(r), seek: () => m.seek((e.clientX - r.left) / r.width * m.getState().duration), turn: () => { const a = Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) / Math.PI / 2; m.seek((a + 1) % 1 * m.getState().duration); } })[n.dataset.a]?.();
    };
    const f = host.querySelector('.sp-find'), i = f.firstChild; i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') f.hidden = true; }; f.onsubmit = async e => { e.preventDefault(); const q = i.value.trim(); if (!q) return; f.hidden = true; S().toast(`Searching \u201c${q}\u201d\u2026`); const r = await M().search(q); if (r.tracks.length) M().play(r.tracks, 0); else S().toast('Nothing found'); };
  }
  function more(r) {
    const c = cfg(), st = M().getState(), clips = st.clips || [];
    window.HalcyonMenu.open([
      { label: 'Search for a song', icon: I('search'), action: () => { const f = document.querySelector('.sp-find'); f.hidden = false; f.firstChild.focus(); } }, { label: 'Shuffle', checked: st.shuffle, action: () => M().toggleShuffle() }, { label: { off: 'Repeat: off', all: 'Repeat: all', one: 'Repeat: this song' }[st.repeat], checked: st.repeat !== 'off', action: () => M().toggleLoop() }, 'sep',
      { label: 'Song background', checked: c.background, action: () => set({ background: !c.background }) }, clips.length > 1 && { label: 'Next video', icon: I('video'), action: () => M().setClipIndex((st.clipIdx || 0) + 1) }, { label: 'Edge lights', checked: c.lights, action: () => set({ lights: !c.lights }) }, { label: 'Player design', icon: I('livePhoto'), submenu: PLAYERS.map(p => ({ label: p.name, checked: c.design === p.id && !c.mini, action: () => set({ design: p.id, mini: false }) })) }, { label: 'Small player', checked: c.mini, action: () => set({ mini: !c.mini }) }, 'sep',
      { label: 'Stage settings', icon: I('sliders'), action: () => window.HalcyonWM.open('stage', { tab: 'player' }) }, { label: 'Hide the player', icon: I('close'), action: () => { set({ player: false }); S().toast('Turn it back on in Music, under Desktop player.'); } }
    ].filter(Boolean), r.left, r.top, { anchor: r });
  }

  /* ---------- Continue Playing ---------- */
  let qSig = '', qList = '', qText = '', qOpen = false, qSong = '';
  function queue(st, c) {
    const box = $('stage-queue'), m = M(), show = c.queue && !c.mini && c.design !== 'console' && st.queue.length > 1; box.hidden = !show; root.classList.toggle('queue-left', show && c.queueSide !== 'right'); box.classList.toggle('right', c.queueSide === 'right'); if (!show) { qSig = ''; return; }
    const ids = st.queue.map(t => t.id + (t.art ? 1 : 0)).join(), sig = [ids, qText, qOpen, st.idx, st.playing, st.shuffle].join('|'); if (sig === qSig) return; qSig = sig;
    if (!box.firstChild) {
      box.innerHTML = `<div class="sq"><header><h2>Continue Playing<small></small></h2>${btn('shuf', I('shuffle'), 'Shuffle')}${btn('find', I('search'), 'Search')}${btn('play', '', 'Play or pause', 'main')}</header><form><input type="text" placeholder="Filter, or press Enter to search" aria-label="Filter the queue" autocomplete="off">${btn('shut', I('close'), 'Close search')}</form><div class="sq-list"></div></div>`;
      const i = box.querySelector('input'), redo = () => queue(m.getState(), cfg()), shut = () => { qOpen = false; qText = i.value = ''; redo(); };
      box.querySelector('header').onclick = e => ({ shuf: () => m.toggleShuffle(), play: () => m.toggle(), find: () => { qOpen = true; redo(); i.focus(); } })[e.target.closest('[data-a]')?.dataset.a]?.(); box.querySelector('[data-a=shut]').onclick = shut; i.oninput = () => { qText = i.value; redo(); }; i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') shut(); };
      box.querySelector('form').onsubmit = async e => { e.preventDefault(); const q = i.value.trim(); if (!q) return; const r = await m.search(q); if (r.tracks.length) { shut(); m.play(r.tracks, 0); } else S().toast('Nothing found'); };
      const l = box.querySelector('.sq-list'); l.onclick = e => { const r = e.target.closest('.sq-r'); if (!r) return; const n = +r.dataset.i; if (e.target.closest('.sq-x')) m.removeAt(n); else if (n === m.getState().idx) m.toggle(); else m.playIndex(n); }; l.onkeydown = e => { if (e.key === 'Enter' && e.target.classList.contains('sq-r')) e.target.click(); };
    }
    const q = box.firstChild, list = q.querySelector('.sq-list'), main = q.querySelector('.main'), v = st.playing ? 'pause' : 'play', find = qText.trim().toLowerCase(); q.classList.toggle('find', qOpen); q.querySelector('form').inert = !qOpen; q.querySelector('small').textContent = `${st.queue.length} songs`; q.querySelector('[data-a=shuf]').classList.toggle('on', st.shuffle); if (main.dataset.v !== v) { main.dataset.v = v; main.innerHTML = I(v); }
    if (qList !== ids + find) { qList = ids + find; const rows = []; st.queue.forEach((s, i) => { if (rows.length > 120 || (find && !`${s.title} ${s.artist}`.toLowerCase().includes(find))) return; const r = el('div', 'sq-r'), n = el('span', 'sq-c'), t = el('span', 'sq-t'), p = el('span', 'sq-p'), x = el('button', 'sq-x'), e = el('span', 'sq-eq'); r.dataset.i = i; r.tabIndex = 0; r.setAttribute('role', 'button'); r.title = `${s.title} \u2013 ${s.artist}`; e.append(el('i'), el('i'), el('i')); n.append(m.cover(s), e); p.append(el('i')); t.append(el('b', '', s.title), el('small', '', s.artist), p); x.type = 'button'; x.innerHTML = I('close'); x.setAttribute('aria-label', 'Remove from the queue'); r.append(n, t, el('span', 'sq-d', s.duration ? time(s.duration) : ''), x); rows.push(r); }); if (!rows.length) rows.push(el('p', 'sq-none', 'Not in this list. Press Enter to search for it.')); list.replaceChildren(...rows); }
    let cur; list.querySelectorAll('.sq-r').forEach(r => { const on = +r.dataset.i === st.idx; r.classList.toggle('on', on); r.classList.toggle('past', +r.dataset.i < st.idx); if (on) cur = r; });
    if (qSong !== st.track.id) { const first = !qSong; qSong = st.track.id; if (cur && !list.matches(':hover')) list.scrollTo({ top: cur.offsetTop - 74, behavior: first ? 'auto' : 'smooth' }); }
  }

  /* ---------- lyrics ---------- */
  let view = null, mode = '';
  function lyrics(st) {
    const c = cfg(), box = $('stage-lyrics'), show = c.lyrics && !c.mini && !ownWords(c); box.hidden = !show; if (!show || !live(st)) return;
    const L = st.lyrics?.synced || [], plain = st.lyrics?.plain && st.lyrics.plain !== 'No lyrics found.' ? st.lyrics.plain : '', busy = st.loading || st.lyricsLoading, kind = !busy && L.length ? 'timed' : !busy && plain ? 'plain' : 'song', key = kind + st.track.id + (kind === 'song' ? st.track.art : '');
    if (key !== mode) { mode = key; view?.destroy(); view = null; box.replaceChildren(); delete box.dataset.style; box.dataset.kind = kind; if (kind === 'timed') view = new window.HalcyonLyrics.View(box); else if (kind === 'plain') { const d = el('div', 'st-plain'); d.append(...plain.split(/\r?\n/).map(x => el('p', '', x || '\u00a0'))); box.append(d); } else { const n = el('div', 'st-song'), d = el('div'); d.append(el('h2', '', st.track.title), el('p', '', st.track.artist), el('small')); n.append(M().cover(st.track), d); box.append(n); } }
    if (kind === 'timed') view.draw(L, Math.max(0, st.currentTime + Number(c.lyricOffset || 0)), c.lyricStyle, st.track.id, c.breaks);
    else if (kind === 'plain') { const d = box.firstChild, len = st.duration || 180, p = Math.max(0, Math.min(1, (st.currentTime - len * .06) / (len * .86))); d.style.transform = `translate3d(0, ${(-p * Math.max(0, d.scrollHeight - 40)).toFixed(1)}px, 0)`; }
    else { const s = box.querySelector('small'), v = st.loading ? '' : st.lyricsLoading ? 'Looking for lyrics\u2026' : 'No lyrics for this one'; if (s.textContent !== v) s.textContent = v; box.firstChild.classList.toggle('wait', st.loading); }
  }
  // the words get the free space between the queue, the widgets and the player
  function fit() { const box = $('stage-lyrics'), stage = $('stage').getBoundingClientRect(), W = innerWidth; let l = 24, r = W - 24; const by = b => { if (!b.width) return; if (b.left + b.width / 2 < W / 2) l = Math.max(l, b.right + 28); else r = Math.min(r, b.left - 28); }; if (!$('stage-queue').hidden) by($('stage-queue').getBoundingClientRect()); document.querySelectorAll('.desk-widget').forEach(w => { const b = w.getBoundingClientRect(); if (b.right < W * .36 || b.left > W * .64) by(b); }); if (r - l < 380) { l = 24; r = W - 24; } const w = Math.min(1040, r - l), top = $('stage-player').getBoundingClientRect().top - stage.top; Object.assign(box.style, { left: (l + r - w) / 2 + 'px', width: w + 'px', height: Math.max(120, Math.min(520, top - 40)) + 'px', top: Math.max(10, (top - Math.min(520, top - 40)) / 2 - 4) + 'px' }); }

  /* ---------- the loop ---------- */
  let raf = 0, last = 0, lit = 0, worded = 0, moved = 0, lights = null, glowAt = 0;
  function loop(now) {
    const st = M().getState(), c = cfg(), on = live(st), cv = $('stage-lights'); if (!on && now - glowAt > 700) { raf = 0; lights?.clear(); cv.hidden = true; return; } raf = requestAnimationFrame(loop); if (document.hidden || root.classList.contains('wm-dragging')) { last = now; return; } if (on) glowAt = now;
    if (c.lights && !document.body.classList.contains('has-fullscreen-win') && now - lit >= (c.eco ? 32 : 15)) {
      const dt = Math.min(.1, (now - (lit || now)) / 1000); lit = now; lights ||= new window.HalcyonLights.Lights(cv); if (lights.ok) { const [c1, c2] = pair(c), hits = lights.beat.last; if (c.look === 'caption') { const a = window.HalcyonLyrics.at(st.lyrics?.synced || [], st.currentTime); lights.say(st.lyrics?.synced?.[a.i]?.text || `${st.track.title} \u2013 ${st.track.artist}`); } cv.hidden = false; lights.draw(dt, on, st.playing ? M().getMeter() : { decibels: -60, punch: 0 }, { ...c, c1, c2 }); if (c.aura && c.motion === 'music' && lights.beat.last !== hits) $('stage-player').querySelector('.sp-art')?.animate([{ filter: 'brightness(1.16)' }, { filter: 'none' }], { duration: 260 }); }
    } else if (!c.lights || document.body.classList.contains('has-fullscreen-win')) { if (!cv.hidden) { lights?.clear(); cv.hidden = true; } }
    if (c.player && on && st.track) { if (now - worded > 45) { worded = now; lyrics(st); } if (now - moved > 100) { moved = now; progress(st); } } last = now;
  }
  function refresh() { const st = M()?.getState?.(); if (!st) return; paint(); root.style.setProperty("--dim", cfg().dim); takeColors(st.track?.art || ''); background(st); player(st); if (st.track && cfg().player) lyrics(st); if (!raf && live(st)) raf = requestAnimationFrame(loop); }
  function init() {
    paint(); const s = S(); for (const e of ['music:change', 'music:clips', 'music:lyrics', 'wm:change']) s.on(e, refresh); s.on('music:seek', () => { follow(true); const st = M().getState(); if (!st.track || !cfg().player) return; progress(st); lyrics(st); }); document.addEventListener('visibilitychange', refresh); let t = 0; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (!$('stage').hidden) fit(); }, 80); });
    document.addEventListener('contextmenu', e => { if (e.target.closest?.('#stage-player')) { e.preventDefault(); e.stopPropagation(); more({ left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY, width: 0, height: 0 }); } }, true); refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  return { PLAYERS, DEFAULTS, getConfig: cfg, setConfig: set };
})();
