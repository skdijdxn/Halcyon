// Video wallpapers: picks a size the device can play smoothly (720p to 4K), steps down if it can't keep up, and runs the wallpaper picker.
window.HalcyonVideo = (() => {
  'use strict';
  const ST = () => window.HalcyonState, TIERS = [720, 1080, 1440, 2160], RATE = { 720: 2e6, 1080: 5e6, 1440: 7e6, 2160: 12.5e6 };
  const $ = (s, r = document) => r.querySelector(s);
  const still = () => document.documentElement.dataset.anim === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const label = t => +t === 2160 ? '4K' : t + 'p';
  const CAP = 'halcyon.wp.cap.v1';   // a size this device struggled with, remembered for a week
  const readCap = () => { try { const c = JSON.parse(localStorage.getItem(CAP)); return c && Date.now() - c.at < 6048e5 ? c.max : 9999; } catch { return 9999; } };

  let cur = null, tier = 0, vid = null, key = '', seq = 0, watch = 0;

  /* ---------- which size? ---------- */
  function limits() {
    const n = navigator, net = n.connection || {}, cores = n.hardwareConcurrency || 4, mem = n.deviceMemory || 8;
    const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600, tablet = matchMedia('(pointer: coarse)').matches && !phone;
    let max = cores >= 8 && mem >= 8 ? 2160 : 1440;   // 4K by itself only on a strong computer with a 4K screen
    if (phone || tablet) max = phone ? 1080 : 1440;
    if (cores <= 4 || mem <= 4) max = Math.min(max, 1080);
    if (cores <= 2 || mem <= 2) max = 720;
    if (net.saveData || /2g|3g/.test(net.effectiveType || '')) max = 720;
    else if (net.downlink && net.downlink < 5) max = Math.min(max, 1080);
    return Math.min(max, readCap());
  }
  async function choose(p) {
    const top = p.max || 1440, sizes = TIERS.filter(t => t <= top), q = ST().get('wpQuality');
    if (q && q !== 'auto') return Math.min(+q, top);
    // how many pixels tall the picture is once it covers the screen
    const need = Math.max(innerHeight, innerWidth * 9 / 16) * (devicePixelRatio || 1), max = Math.max(720, limits());
    let pick = sizes.find(t => t >= need * 0.85) || top;
    pick = Math.min(pick, max);
    pick = [...sizes].reverse().find(t => t <= pick) || 720;
    while (pick > 720 && navigator.mediaCapabilities?.decodingInfo) {
      try {
        const i = await navigator.mediaCapabilities.decodingInfo({ type: 'file', video: { contentType: `video/mp4; codecs="avc1.6400${pick > 1440 ? '33' : pick > 1080 ? '32' : '28'}"`, width: pick * 16 / 9, height: pick, bitrate: RATE[pick], framerate: 30 } });
        // 1440p and 4K only where the graphics chip does the work; on the processor they'd slow everything else down
        if (i.supported && i.smooth && (pick <= 1080 || i.powerEfficient)) break;
      } catch { break; }
      pick = sizes[sizes.indexOf(pick) - 1];
    }
    return pick;
  }

  /* ---------- playing ---------- */
  const ready = () => { window.__HALCYON_WP_READY = 1; window.__SL?.set?.('wallpaper'); };
  function paused() { return document.hidden || window.__programRunning || document.body.classList.contains('has-fullscreen-win') || (window.HalcyonWallpaper?.covered && !picker); }
  function sync() { if (!vid) return; if (paused()) vid.pause(); else if (vid.paused) vid.play().catch(() => { }); }

  async function show(p) {
    const k = p.id + '|' + ST().get('wpQuality') + '|' + still();
    if (k === key) return;
    const same = cur?.id === p.id; key = k; cur = p;
    const my = ++seq, bg = $('#wallpaper-bg');
    if (!same) {
      // the still picture first, so there's never a black gap
      const im = new Image(); im.src = `wallpapers/${p.id}/poster.webp`;
      try { await Promise.race([im.decode(), new Promise(r => setTimeout(r, 2500))]); } catch { }
      if (my !== seq) return;
      crossfade(bg, `url("wallpapers/${p.id}/poster.webp")`, p.pos);
    }
    ready();
    if (still()) { drop(vid); vid = null; tier = 0; return; }
    const t = await choose(p);
    if (my === seq) play(p, t, my);
  }
  function crossfade(bg, img, pos) {
    if (!still() && bg.animate) {
      const old = bg.cloneNode(false); old.removeAttribute('id'); old.className = 'wp-old'; old.dataset.naDyn = '';
      bg.after(old); old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease' }).onfinish = () => old.remove();
    }
    bg.style.background = ''; bg.style.backgroundImage = img; bg.style.backgroundPosition = pos || 'center';
    if (vid && vid._id !== cur.id) { drop(vid); vid = null; }
  }
  function drop(v) { if (!v) return; v.style.opacity = 0; clearInterval(watch); setTimeout(() => { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }, 750); }
  function play(p, t, my) {
    const v = document.createElement('video');
    Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto', _id: p.id });
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.disablePictureInPicture = true;
    v.style.objectPosition = p.pos || 'center'; v.style.opacity = 0;
    v.src = `wallpapers/${p.id}/${t}.mp4`;
    v.addEventListener('error', () => { const lower = TIERS[TIERS.indexOf(t) - 1]; v.remove(); if (my === seq && lower) play(p, lower, my); });   // that size wasn't uploaded, or can't be played
    v.addEventListener('playing', () => {
      if (my !== seq) { drop(v); return; }
      if (vid === v) return;
      const old = vid; vid = v; tier = t;
      v.style.opacity = 1; if (old) drop(old);
      follow(v, p, t, my); sync(); tell();
    });
    $('#wallpaper-clips').appendChild(v);
    v.play().catch(() => { });
  }
  // dropped frames mean this size is too much: use the next one down from now on
  function follow(v, p, t, my) {
    clearInterval(watch); if (t === 720 || ST().get('wpQuality') !== 'auto') return;
    let last = null, bad = 0;
    watch = setInterval(() => {
      if (v.paused || document.hidden || my !== seq) { last = null; return; }
      const q = v.getVideoPlaybackQuality?.(); if (!q) return;
      if (last) { const total = q.totalVideoFrames - last.t, lost = q.droppedVideoFrames - last.d; bad = total + lost > 30 && lost / Math.max(1, total) > 0.18 ? bad + 1 : Math.max(0, bad - 1); }
      last = { t: q.totalVideoFrames, d: q.droppedVideoFrames };
      if (bad >= 2) { clearInterval(watch); const lower = TIERS[TIERS.indexOf(t) - 1]; try { localStorage.setItem(CAP, JSON.stringify({ max: lower, at: Date.now() })); } catch { } play(p, lower, my); }
    }, 3000);
  }
  function hide() { if (!cur) return; seq++; cur = null; key = ''; drop(vid); vid = null; tier = 0; $('#wallpaper-bg').style.backgroundPosition = ''; }
  function describe() {
    const q = ST().get('wpQuality');
    if (!cur) return 'For the video wallpapers. Auto picks the best size this device plays smoothly.';
    if (still()) return 'Animations are off, so the wallpaper is a still picture.';
    if (!tier) return 'Loading\u2026';
    if (q === 'auto') return `Playing in ${label(tier)}, picked for this device`;
    return `Playing in ${label(tier)}${+q > tier ? `. This one doesn\u2019t come in ${label(+q)}` : ''}`;
  }
  const tell = () => { const n = picker && $('.pk-q', picker); if (n) n.textContent = describe(); };

  // a few seconds of the video while the pointer is on a card
  function hoverPreview(card, p) {
    if (p.kind !== 'video') return;
    let v = null;
    const on = () => { if (v || still()) return; v = document.createElement('video'); Object.assign(v, { muted: true, loop: true, playsInline: true }); v.className = 'wp-hover'; v.src = `wallpapers/${p.id}/preview.mp4`; v.addEventListener('playing', () => v?.classList.add('on')); (card.querySelector('.wp-swatch') || card).appendChild(v); v.play().catch(() => { }); };
    const off = () => { v?.remove(); v = null; };
    card.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') on(); }); card.addEventListener('pointerleave', off); card.addEventListener('focus', on); card.addEventListener('blur', off);
  }

  /* ---------- the picker: the first thing a new visitor sees, and in Settings afterwards ---------- */
  let picker = null;
  function openPicker(first = false) {
    if (picker) return;
    const before = { wallpaper: ST().get('wallpaper'), themeId: ST().get('themeId') }, back = document.activeElement;
    const all = window.HalcyonWallpaper.PRESETS;
    const card = p => `<button type="button" class="pk-card" role="radio" data-id="${p.id}"><span class="wp-swatch" style="background:${p.preview}"></span>${p.kind === 'video' ? `<span class="wp-live">${label(p.max)}</span>` : ''}<b>${p.name}</b></button>`;
    picker = document.createElement('div'); picker.id = 'na-picker'; picker.dataset.naDyn = ''; picker.setAttribute('role', 'dialog'); picker.setAttribute('aria-modal', 'true'); picker.setAttribute('aria-label', 'Choose a wallpaper');
    picker.innerHTML = `<div class="pk-top"><h1>${first ? 'Welcome. Pick a wallpaper.' : 'Pick a wallpaper'}</h1><p>${first ? 'You can change it any time in Settings.' : 'It changes behind this as you choose.'}</p></div>
      <div class="pk-low"><div class="pk-info"><div><h2></h2><span class="pk-q" aria-live="polite"></span></div><div class="pk-act">${first ? '<button type="button" class="wos-btn pk-login">I have an account</button>' : '<button type="button" class="wos-btn pk-cancel">Cancel</button>'}<button type="button" class="wos-btn wos-btn-primary pk-ok">${first ? 'Continue' : 'Use this one'}</button></div></div>
      <div class="pk-strip" role="radiogroup" aria-label="Wallpapers">${all.map(card).join('')}</div></div>`;
    document.body.appendChild(picker);
    document.documentElement.classList.add('na-picking');
    const strip = $('.pk-strip', picker), cards = [...picker.querySelectorAll('.pk-card')];
    cards.forEach(c => hoverPreview(c, all.find(p => p.id === c.dataset.id)));
    const pick = (id, focus) => {
      const p = all.find(x => x.id === id); if (!p) return;
      cards.forEach(c => { const on = c.dataset.id === id; c.setAttribute('aria-checked', on); c.tabIndex = on ? 0 : -1; if (on) { strip.scrollTo({ left: c.offsetLeft - strip.clientWidth / 2 + c.offsetWidth / 2, behavior: still() ? 'auto' : 'smooth' }); if (focus) c.focus({ preventScroll: true }); } });
      const h = $('h2', picker); if (h.textContent !== p.name) { h.textContent = p.name; if (!still()) h.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' }); }
      ST().set({ wallpaper: id });
      $('.pk-q', picker).textContent = describe();
    };
    const close = (ok, login) => {
      if (!picker) return;
      const el = picker; picker = null;
      if (!ok) ST().set(before);
      if (first || ok) ST().set({ pickedWallpaper: true });
      el.classList.remove('on'); el.inert = true; document.documentElement.classList.remove('na-picking');
      setTimeout(() => el.remove(), still() ? 0 : 500);
      if (first) window.HalcyonGate[login ? 'login' : 'welcome'](); else if (back?.isConnected) back.focus({ preventScroll: true });
      sync();
    };
    strip.addEventListener('click', e => { const c = e.target.closest('.pk-card'); if (c) pick(c.dataset.id); });
    strip.addEventListener('dblclick', e => { if (e.target.closest('.pk-card')) close(true); });
    strip.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); strip.scrollLeft += e.deltaY; } }, { passive: false });
    $('.pk-ok', picker).addEventListener('click', () => close(true)); $('.pk-cancel', picker)?.addEventListener('click', () => close(false)); $('.pk-login', picker)?.addEventListener('click', () => close(true, true));
    picker.addEventListener('keydown', e => {
      e.stopPropagation();
      const i = cards.findIndex(c => c.getAttribute('aria-checked') === 'true');
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); pick(cards[(i + (e.key === 'ArrowRight' ? 1 : -1) + cards.length) % cards.length].dataset.id, true); }
      else if (e.key === 'Enter' && !e.target.closest('.pk-cancel, .pk-login')) { e.preventDefault(); close(true); }
      else if (e.key === 'Escape' && !first) close(false);
      else if (e.key === 'Tab') { const f = [...picker.querySelectorAll('.pk-cancel, .pk-login, .pk-ok, .pk-card[tabindex="0"]')], n = f.indexOf(document.activeElement); e.preventDefault(); f[(n + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
    });
    if (first && ST().get('themeId') === 'amber') ST().set({ themeId: 'auto' });   // the old default colour: follow the wallpaper from now on
    pick(all.some(p => p.id === before.wallpaper) ? before.wallpaper : all[Math.floor(Math.random() * all.length)].id, true);
    requestAnimationFrame(() => requestAnimationFrame(() => picker?.classList.add('on')));
  }

  function init() {
    document.addEventListener('visibilitychange', sync);
    ST().on('wm:change', sync); ST().on('change', () => setTimeout(sync, 0));
    setInterval(sync, 1500);
    let t = 0, was = Math.max(innerWidth, innerHeight);
    addEventListener('resize', () => { clearTimeout(t); t = setTimeout(async () => { const now = Math.max(innerWidth, innerHeight); if (!cur || !vid || now < was * 1.2) return; was = now; const n = await choose(cur); if (cur && n > tier) play(cur, n, seq); }, 900); });
    // someone who already uploaded their own picture has picked
    if (ST().get('wallpaper') === 'custom') ST().set({ pickedWallpaper: true });
    if (!ST().get('pickedWallpaper')) openPicker(true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init, 0)); else init();
  return { show, hide, sync, describe, openPicker, hoverPreview, choose, label, get tier() { return tier; }, get open() { return !!picker; } };
})();
