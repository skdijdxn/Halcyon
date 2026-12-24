
(() => {
  'use strict';

  const MONOCHROME_API = 'https://apiv2.monochrome.st/default';
  const MONOCHROME_INSTANCES_URL = 'https://monochrome.st/instances.json';
  const PL_KEY = 'hal.music.playlists.v1';
  // No credentials are bundled. Leave these empty (search falls back to the other sources), or fill in keys of your own.
  const TIDAL_CID = '';
  const TIDAL_CSEC = '';

  const DEAD_HOST_PATTERNS = /(?:monochrome\.tf|triton\.squid\.wtf|tidal\.kinoplus\.online|hifi\.p1nkhamster\.xyz)/i;
  const deadHosts = new Set();

  let HIFI_APIS = [
    'https://monochrome-api.samidy.com',
    'https://wolf.qqdl.site',
    'https://maus.qqdl.site',
    'https://vogel.qqdl.site',
    'https://hund.qqdl.site',
    'https://katze.qqdl.site'
  ];
  let STREAM_APIS = [
    'https://wolf.qqdl.site',
    'https://maus.qqdl.site',
    'https://vogel.qqdl.site',
    'https://hund.qqdl.site',
    'https://katze.qqdl.site',
    'https://monochrome-api.samidy.com'
  ];
  const PIPED_APIS = ['https://api.piped.private.coffee', 'https://pipedapi.kavin.rocks', 'https://pipedapi.adminforge.de'];

  let activeHifi = '', activeStream = '', instancesLoaded = false;
  let tidalToken = null, tidalTokenJob = null;

  async function loadInstances() {
    if (instancesLoaded) return;
    instancesLoaded = true;
    try {
      const inst = await window.HalcyonNet.jsonSmart(MONOCHROME_INSTANCES_URL, 5000);
      const keep = list => (Array.isArray(list) ? list : [])
        .map(u => String(u).replace(/\/+$/, ''))
        .filter(u => /^https?:\/\//i.test(u) && !DEAD_HOST_PATTERNS.test(u));
      if (inst?.api?.length) HIFI_APIS = [...new Set([...HIFI_APIS, ...keep(inst.api)])];
      if (inst?.streaming?.length) STREAM_APIS = [...new Set([...STREAM_APIS, ...keep(inst.streaming)])];
    } catch { }
  }

  const tidalCover = (cover, sz = '320x320') => {
    if (!cover) return '';
    if (/^https?:/i.test(cover)) return cover;
    return 'https://resources.tidal.com/images/' + String(cover).replace(/-/g, '/') + '/' + sz + '.jpg';
  };

  const fmtTime = s => {
    if (!Number.isFinite(s) || s < 0) return '0:00';
    return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  };

  async function getTidalToken() {
    if (tidalToken && Date.now() < tidalToken.exp) return tidalToken.val;
    if (!tidalTokenJob) {
      tidalTokenJob = (async () => {
        const d = await window.HalcyonNet.jsonSmart('https://auth.tidal.com/v1/oauth2/token', 5000, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + btoa(TIDAL_CID + ':' + TIDAL_CSEC) },
          body: new URLSearchParams({ client_id: TIDAL_CID, client_secret: TIDAL_CSEC, grant_type: 'client_credentials' }).toString()
        });
        if (!d?.access_token) throw new Error('tidal auth fail');
        tidalToken = { val: d.access_token, exp: Date.now() + (Number(d.expires_in) || 3600) * 1000 - 60000 };
        return tidalToken.val;
      })().finally(() => { tidalTokenJob = null; });
    }
    return tidalTokenJob;
  }

  async function tidalApi(path, params = {}) {
    if (!TIDAL_CID || !TIDAL_CSEC) return null;
    try {
      const tok = await getTidalToken();
      const u = new URL('https://api.tidal.com' + path);
      u.searchParams.set('countryCode', 'US');
      for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, String(v));
      return await window.HalcyonNet.jsonSmart(u.toString(), 5000, { headers: { Authorization: 'Bearer ' + tok } });
    } catch { return null; }
  }

  async function hifiGet(path) {
    await loadInstances();
    const hdrs = { Accept: 'application/json, */*', Origin: 'https://listen.tidal.com', Referer: 'https://listen.tidal.com/' };
    if (activeHifi && !deadHosts.has(activeHifi)) {
      const fast = await window.HalcyonNet.jsonSmart(activeHifi + path, 4500, { headers: hdrs });
      if (fast && (fast.data || Array.isArray(fast) || fast.items || fast.OriginalTrackUrl)) return fast;
      activeHifi = '';
    }
    const candidates = HIFI_APIS.filter(u => !deadHosts.has(u));
    for (let i = 0; i < candidates.length; i += 3) {
      try {
        return await Promise.any(candidates.slice(i, i + 3).map(async base => {
          const d = await window.HalcyonNet.jsonSmart(base + path, 5000, { headers: hdrs });
          if (d && (d.data || Array.isArray(d) || d.items || d.OriginalTrackUrl)) { activeHifi = base; return d; }
          deadHosts.add(base);
          throw new Error('empty');
        }));
      } catch { }
    }
    return null;
  }

  async function monoStreamGet(path) {
    await loadInstances();
    const hdrs = { Accept: 'application/json, */*', Origin: 'https://monochrome.st', Referer: 'https://monochrome.st/' };
    if (activeStream && !deadHosts.has(activeStream)) {
      const fast = await window.HalcyonNet.jsonSmart(activeStream + path, 4500, { headers: hdrs });
      if (fast && (fast.data || Array.isArray(fast) || fast.OriginalTrackUrl || fast.manifest)) return fast;
      activeStream = '';
    }
    const candidates = STREAM_APIS.filter(u => !deadHosts.has(u));
    for (let i = 0; i < candidates.length; i += 3) {
      try {
        return await Promise.any(candidates.slice(i, i + 3).map(async base => {
          const d = await window.HalcyonNet.jsonSmart(base + path, 5500, { headers: hdrs });
          if (d && (d.data || Array.isArray(d) || d.OriginalTrackUrl || d.manifest)) { activeStream = base; return d; }
          throw new Error('empty');
        }));
      } catch { }
    }
    return null;
  }

  function extractStreamUrl(d) {
    if (!d) return '';
    if (Array.isArray(d)) { for (const x of d) { const u = extractStreamUrl(x); if (u) return u; } return ''; }
    const obj = d.data || d;
    if (typeof d.OriginalTrackUrl === 'string' && d.OriginalTrackUrl) return d.OriginalTrackUrl;
    if (typeof obj.OriginalTrackUrl === 'string' && obj.OriginalTrackUrl) return obj.OriginalTrackUrl;
    if (typeof obj.url === 'string' && /^https?:/i.test(obj.url)) return obj.url;
    if (typeof obj.manifest === 'string' && obj.manifest) {
      try {
        const decoded = atob(obj.manifest);
        if (decoded.trim().startsWith('{')) {
          const mj = JSON.parse(decoded);
          if (Array.isArray(mj.urls) && mj.urls[0]) return mj.urls[0];
        } else {
          const um = decoded.match(/<BaseURL>([^<]+)<\/BaseURL>/i);
          if (um && um[1]) return um[1].replace(/&amp;/g, '&');
        }
      } catch { }
    }
    return '';
  }

  function mapTrack(x, fbAlb) {
    const it = x && (x.item || x);
    if (!it || !it.id || !it.title) return null;
    const alb = it.album || fbAlb || {};
    const artist = it.artist?.name
      || (Array.isArray(it.artists) && it.artists.map(a => a?.name).filter(Boolean).join(', '))
      || fbAlb?.artist?.name || 'Unknown';
    return {
      id: String(it.id), provider: 'hifi',
      title: it.title + (it.version ? ` (${it.version})` : ''),
      artist, albumId: alb.id ? String(alb.id) : '', albumTitle: alb.title || '',
      duration: Number(it.duration) || 0, art: tidalCover(alb.cover || it.cover || ''), streamUrl: ''
    };
  }

  async function resolveYtmVideoId(q) {
    const pickPiped = async () => {
      const pd = await window.HalcyonNet.jsonSmart('https://api.piped.private.coffee/search?q=' + encodeURIComponent(q) + '&filter=music_songs', 4500);
      const hit = pd?.items?.find(x => x?.url?.includes('v='));
      if (!hit) throw new Error('no piped');
      return hit.url.split('v=')[1].split('&')[0];
    };
    const pickInv = async () => {
      const d = await window.HalcyonNet.jsonWisp('https://yt.chocolatemoo53.com/api/v1/search?q=' + encodeURIComponent(q) + '&type=video', 6000);
      const hit = Array.isArray(d) ? d.find(x => x?.videoId) : null;
      if (!hit) throw new Error('no inv');
      return hit.videoId;
    };
    try { return await Promise.any([pickPiped(), pickInv()]); } catch { return ''; }
  }

  async function resolvePipedStream(vid) {
    try {
      return await Promise.any(PIPED_APIS.map(async base => {
        const d = await window.HalcyonNet.jsonSmart(base + '/streams/' + encodeURIComponent(vid), 8000);
        const list = (d?.audioStreams || []).filter(s => s?.url);
        const pick = list.find(s => /mp4|m4a/i.test(s.mimeType || '')) || list[0];
        if (pick?.url) return { url: pick.url };
        throw new Error('no stream');
      }));
    } catch { return null; }
  }

  async function resolveInvidiousAudio(vid) {
    const hosts = ['https://yt.chocolatemoo53.com', 'https://inv.nadeko.net', 'https://invidious.nerdvpn.de'];
    for (const base of hosts) {
      try {
        const d = await window.HalcyonNet.jsonSmart(base + '/api/v1/videos/' + encodeURIComponent(vid), 6500);
        const af = (d?.adaptiveFormats || []).filter(f => f && f.url && /^audio\//i.test(f.type || ''));
        if (!af.length) continue;
        af.sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
        const best = af.find(f => /mp4|m4a/i.test(f.type || '')) || af[0];
        if (best?.url) return { url: best.url };
      } catch { }
    }
    return null;
  }

  async function resolveItunesPreview(tr) {
    try {
      const q = `${leadArtist(tr.artist || '')} ${cleanTrackName(tr.title || '')}`.trim();
      if (!q) return null;
      const d = await window.HalcyonNet.jsonSmart(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=5&country=US`, 5000);
      const tLow = cleanTrackName(tr.title || '').toLowerCase();
      const hits = (d?.results || []).filter(x => x && typeof x.previewUrl === 'string' && /^https?:/i.test(x.previewUrl));
      const best = hits.find(x => cleanTrackName(x.trackName || '').toLowerCase() === tLow) || hits[0];
      if (best?.previewUrl) return { url: best.previewUrl };
    } catch { }
    return null;
  }

  async function resolveStream(tr, attempt = 0) {
    // from the Discover page: play exactly that, never look for a copy somewhere else
    if (tr.homeUrl) return attempt < 2 ? { url: tr.homeUrl } : null;
    if (tr.localId) { if (attempt) return null; const u = await Uploads.source(tr); return u ? { url: u, direct: true } : null; }
    if (/^fs-/.test(tr.id || '')) return attempt ? null : { url: tr.localUrl, direct: true };
    if (tr.localUrl && attempt === 0) return { url: tr.localUrl, direct: true };
    if (tr.streamUrl && attempt === 0) return { url: tr.streamUrl };
    await loadInstances();

    let id = tr.id;

    if (!id || !/^\d{5,11}$/.test(id) || attempt > 0) {
      const sq = `${leadArtist(tr.artist || '')} ${cleanTrackName(tr.title || '')}`.trim();
      if (sq) {
        const sd = await hifiGet('/search/?s=' + encodeURIComponent(sq))
          || await tidalApi('/v1/search/tracks', { query: sq, limit: 5 });
        const items = sd?.data?.items || sd?.items || [];
        const pick = items[Math.min(attempt, Math.max(0, items.length - 1))] || items[0];
        const first = pick && (pick.item || pick);
        if (first?.id && /^\d{5,11}$/.test(String(first.id))) id = String(first.id);
      }
    }

    const qualities = attempt === 0 ? ['HIGH', 'LOW', 'LOSSLESS'] : ['LOW', 'HIGH', 'LOSSLESS'];
    if (id && /^\d{5,11}$/.test(id)) {
      for (const q of qualities) {
        const d = await monoStreamGet(`/track/?id=${encodeURIComponent(id)}&quality=${q}`)
          || await hifiGet(`/track/?id=${encodeURIComponent(id)}&quality=${q}`);
        const u = extractStreamUrl(d);
        if (u) { tr.streamUrl = u; return { url: u }; }
      }
    }

    const vid = await resolveYtmVideoId(`${leadArtist(tr.artist || '')} ${cleanTrackName(tr.title || '')}`.trim());
    if (vid) {
      const inv = await resolveInvidiousAudio(vid);
      if (inv) { tr.streamUrl = inv.url; return inv; }
      const piped = await resolvePipedStream(vid);
      if (piped) { tr.streamUrl = piped.url; return piped; }
    }

    const prev = await resolveItunesPreview(tr);
    if (prev) return prev;
    return null;
  }

  function parseLrc(raw) {
    if (!raw) return [];
    const out = [];
    const lines = String(raw).split(/\r?\n/);
    for (const line of lines) {
      const matches = [...line.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
      if (!matches.length) continue;
      const body = line.replace(/\[[^\]]+\]/g, '').trim();

      const wordTags = [...body.matchAll(/<(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?>\s*([^<]+)/g)];
      let words = null;
      let text = body.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      if (wordTags.length) {
        words = [];
        for (const wm of wordTags) {
          const wMin = parseInt(wm[1], 10) || 0;
          const wSec = parseInt(wm[2], 10) || 0;
          const wFrac = wm[3] ? parseInt(wm[3].padEnd(3, '0').slice(0, 3), 10) / 1000 : 0;
          const wt = wMin * 60 + wSec + wFrac;
          const segWords = wm[4].trim().split(/\s+/).filter(Boolean);
          segWords.forEach((sw, si) => words.push({ time: wt + si * 0.14, text: sw }));
        }
        if (words.length) text = words.map(w => w.text).join(' ');
      }
      for (const m of matches) {
        const min = parseInt(m[1], 10) || 0;
        const sec = parseInt(m[2], 10) || 0;
        const frac = m[3] ? parseInt(m[3].padEnd(3, '0').slice(0, 3), 10) / 1000 : 0;
        out.push({ time: min * 60 + sec + frac, text, words });
      }
    }
    return out.sort((a, b) => a.time - b.time);
  }

  const lyricsCache = new Map();
  const clipsCache = new Map();

  function cleanTrackName(raw) {
    return String(raw || '')
      .replace(/\s*[\(\[][^)\]]*(feat\.|ft\.|official|video|audio|lyrics|explicit|remaster|deluxe|version|single|ep)[^)\]]*[\)\]]/gi, '')
      .replace(/\s*-\s*(single|ep)$/i, '')
      .trim();
  }

  function leadArtist(raw) {
    let s = String(raw || '');
    for (const sep of [',', ' & ', ' feat.', ' ft.', ' x ', ' with ']) {
      const idx = s.toLowerCase().indexOf(sep);
      if (idx >= 0) s = s.slice(0, idx);
    }
    return s.trim();
  }

  // uploads are often called "Artist - Title" with a label or a channel as the artist
  function songOf(tr) {
    const raw = String(tr.title || ''), i = raw.search(/\s[-\u2013\u2014]\s/), by = leadArtist(tr.artist || '');
    return i > 0 && cleanTrackName(raw.slice(i + 3)) ? { artist: leadArtist(raw.slice(0, i)), title: cleanTrackName(raw.slice(i + 3)) } : { artist: by, title: cleanTrackName(raw) };
  }

  // the whole music video. Only a real one: the song and the artist both match, it says it's the video, and it's about as long as the song.
  const flat = x => ` ${String(x || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  function isVideoOf(v, artist, title, dur) {
    const t = flat(v.title), song = flat(title), who = flat(artist), len = Number(v.length) || 0;
    if (!song.trim() || !who.trim() || !t.includes(song) || !(t.includes(who) || flat(v.by).replace(/ /g, '').includes(who.replace(/ /g, '')))) return false;
    if (!/ (official|music|original) (\w+ )?video | official (hd|4k) | m v | mv | video (oficial|clip|officiel) | clip officiel /.test(t)) return false;
    const other = t.match(/ (lyrics?|audio|visuali[sz]er|reaction|cover|karaoke|live|teaser|trailer|behind|making|slowed|sped|nightcore|8d|remix|instrumental|tutorial) /g) || [];
    if (other.some(x => !song.includes(x))) return false;
    return len > 60 && (!dur || Math.abs(len - dur) <= Math.max(45, dur * .35));
  }
  const VIDEO_HOSTS = ['https://yt.chocolatemoo53.com', 'https://inv.nadeko.net', 'https://invidious.nerdvpn.de'], fullCache = new Map();
  async function fetchFullVideo(tr) {
    if (!tr?.title || tr.localId) return null; const { artist, title } = songOf(tr), dur = Number(tr.duration) || 0, key = flat(artist) + '|' + flat(title); if (fullCache.has(key)) return fullCache.get(key);
    const q = encodeURIComponent(`${artist} ${title} official music video`), J = (u, ms) => window.HalcyonNet.jsonSmart(u, ms);
    const hit = list => { const v = list.slice(0, 12).filter(x => x.id && isVideoOf(x, artist, title, dur)); if (!v.length) throw new Error('none'); return dur ? v.sort((a, b) => Math.abs(a.length - dur) - Math.abs(b.length - dur))[0] : v[0]; };
    const find = [...PIPED_APIS.map(b => J(`${b}/search?q=${q}&filter=videos`, 7000).then(d => hit((d?.items || []).map(x => ({ id: (/v=([\w-]{11})/.exec(x.url || '') || [])[1], title: x.title, by: x.uploaderName, length: x.duration }))))), ...VIDEO_HOSTS.map(b => J(`${b}/api/v1/search?q=${q}&type=video`, 7000).then(d => hit((Array.isArray(d) ? d : []).map(x => ({ id: /^[\w-]{11}$/.test(x.videoId || '') ? x.videoId : '', title: x.title, by: x.author, length: x.lengthSeconds })))))];
    const v = await Promise.any(find).catch(() => null); if (!v) return null;
    const rank = h => h > 1080 ? 9 : Math.abs(h - 720) / 100, urls = [], add = u => { if (/^https:/i.test(u || '') && !urls.includes(u)) urls.push(u); };   // picture only: the sound is the song you're already playing
    await Promise.allSettled([...PIPED_APIS.map(b => J(`${b}/streams/${v.id}`, 9000).then(d => add((d?.videoStreams || []).filter(s => /mp4/i.test(s.mimeType || '') && /^avc/i.test(s.codec || 'avc') && s.height).sort((x, y) => rank(x.height) - rank(y.height))[0]?.url))), ...VIDEO_HOSTS.map(b => J(`${b}/api/v1/videos/${v.id}`, 9000).then(d => { const f = (d?.adaptiveFormats || []).filter(s => /^video\/mp4.*avc/i.test(s.type || '')).sort((x, y) => rank(parseInt(x.resolution)) - rank(parseInt(y.resolution)))[0]; if (f) add(`${b}/latest_version?id=${v.id}&itag=${encodeURIComponent(f.itag)}&local=true`); }))]);
    const out = urls.length ? { id: key + '#full', url: urls[0], more: urls.slice(1), label: v.title, kind: 'full' } : null; if (out) { fullCache.set(key, out); if (fullCache.size > 60) fullCache.delete(fullCache.keys().next().value); } return out;
  }

  async function fetchMusicVideos(tr) {
    if (!tr || !tr.title || tr.localId) return [];
    const { artist, title } = songOf(tr);
    const key = `${artist.toLowerCase()}|${title.toLowerCase()}`;
    if (clipsCache.has(key)) return clipsCache.get(key);

    const out = [];
    const seen = new Set();
    const add = (url, label, kind) => {
      if (!url || seen.has(url)) return;
      seen.add(url);
      out.push({ id: key + '#' + out.length, url, label, kind });
    };

    try {
      const q1 = encodeURIComponent(`${artist} ${title}`.trim());
      const q2 = encodeURIComponent(artist || title);
      const [d1, d2] = await Promise.all([
        window.HalcyonNet.jsonSmart(`https://itunes.apple.com/search?term=${q1}&entity=musicVideo&limit=8&country=US`, 6000),
        artist ? window.HalcyonNet.jsonSmart(`https://itunes.apple.com/search?term=${q2}&entity=musicVideo&limit=8&country=US`, 6000) : Promise.resolve(null)
      ]);
      const tLow = title.toLowerCase();
      const aLow = artist.toLowerCase();
      const score = item => {
        const it = cleanTrackName(item.trackName || '').toLowerCase();
        const ia = String(item.artistName || '').toLowerCase();
        let sc = 0;
        if (it === tLow) sc += 5;
        else if (it.includes(tLow) || tLow.includes(it)) sc += 3;
        if (aLow && ia.includes(aLow)) sc += 4;
        return sc;
      };
      const merged = [...(d1?.results || []), ...(d2?.results || [])]
        .filter(x => x && x.kind === 'music-video' && typeof x.previewUrl === 'string' && /^https?:/i.test(x.previewUrl))
        .filter(x => score(x) >= 7)   // the title and the artist have to match
        .sort((a, b) => score(b) - score(a));

      for (const item of merged.slice(0, 6)) {
        add(item.previewUrl, `${item.trackName || title} — ${item.artistName || artist}`, 'video');
      }
    } catch { }

    clipsCache.set(key, out);
    return out;
  }

  function pickBestLrcCandidate(arr, cleanTitle, artist, targetDur) {
    if (!Array.isArray(arr) || !arr.length) return null;
    const tLow = cleanTitle.toLowerCase();
    const aLow = leadArtist(artist || '').toLowerCase();
    const scored = arr
      .filter(x => x && (x.syncedLyrics || x.plainLyrics))
      .map(x => {
        let sc = 0;
        if (x.syncedLyrics) sc += 120;
        const xt = cleanTrackName(x.trackName || x.name || '').toLowerCase();
        const xa = String(x.artistName || '').toLowerCase();
        if (xt === tLow) sc += 30;
        else if (xt.includes(tLow) || tLow.includes(xt)) sc += 14;
        if (aLow && xa.includes(aLow)) sc += 25;
        if (targetDur > 10 && Number.isFinite(Number(x.duration)) && Number(x.duration) > 10) {
          const diff = Math.abs(Number(x.duration) - targetDur);
          if (diff <= 1.5) sc += 60;
          else if (diff <= 3.5) sc += 36;
          else if (diff <= 6) sc += 10;
          else sc -= diff * 3.5;
        }
        return { x, sc };
      })
      .sort((a, b) => b.sc - a.sc);
    return scored[0]?.x || null;
  }

  async function fetchLyricsData(tr, knownDuration = 0) {
    if (!tr || (tr.localId && tr.artist === 'Your upload')) return { plain: '', synced: [], duration: 0, candidates: [] };
    const targetDur = knownDuration > 10 ? knownDuration : (Number(tr.duration) || 0);
    const key = `${tr.id || `${tr.artist}::${tr.title}`}@${Math.round(targetDur / 4)}`;
    if (lyricsCache.has(key)) return lyricsCache.get(key);

    // many uploads are called "Artist - Song (Official) [Free download]": try what's on both sides of the dash as well as the uploader's name
    const tidy = x => cleanTrackName(x).replace(/\s*[\(\[][^)\]]*(free|download|dl|prod|out now|premiere|clip|visuali[sz]er|music|hq|hd|bootleg)[^)\]]*[\)\]]/gi, '').replace(/\s*\|\s*.*$/, '').replace(/\s+(prod\.?|ft\.?|feat\.?)\s.*$/i, '').replace(/^["\u201c]|["\u201d]$/g, '').trim();
    const pairs = [], put = (a, t) => { a = leadArtist(a || ''); t = tidy(t || ''); if (t && !pairs.some(p => p[0] === a && p[1] === t)) pairs.push([a, t]); };
    const dash = String(tr.title).split(/\s+[-\u2013\u2014]\s+/); if (dash.length > 1 && tr.provider === 'audius') { put(dash[0], dash.slice(1).join(' - ')); put(dash[1], dash[0]); } put(tr.artist, tr.title);
    const flat = x => tidy(x).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), get = u => window.HalcyonNet.jsonSmart('https://lrclib.net/api/' + u, 12000);
    const right = (x, [a, t]) => { if (!x || !(x.syncedLyrics || x.plainLyrics)) return 0; const xt = flat(x.trackName || x.name || ''), t2 = flat(t); if (!xt || !(xt === t2 || (Math.min(xt.length, t2.length) > 4 && (xt.includes(t2) || t2.includes(xt))))) return 0; const xa = flat(x.artistName || ''), a2 = flat(a), who = !!a2 && !!xa && (xa.includes(a2) || a2.includes(xa)), off = targetDur > 10 && x.duration > 10 ? Math.abs(x.duration - targetDur) : 99; if (!who && (off > 2.5 || xt !== t2)) return 0; return (who ? 40 : 0) + (xt === t2 ? 20 : 0) + (x.syncedLyrics && off < 12 ? 50 : 0) + Math.max(0, 40 - off * 4); };
    let hit = null, best = 0; const candidates = [];
    for (const pair of pairs) {
      const [a, t] = pair, found = (await Promise.all([get(`search?track_name=${encodeURIComponent(t)}&artist_name=${encodeURIComponent(a)}`), get(`search?q=${encodeURIComponent((a + ' ' + t).trim())}`)])).flatMap(x => Array.isArray(x) ? x : []);
      for (const x of found) { const n = right(x, pair); if (n) candidates.push(x); if (n > best) { best = n; hit = x; } } if (hit?.syncedLyrics) break;
    }
    const near = !(targetDur > 10 && hit?.duration > 10 && Math.abs(hit.duration - targetDur) > 12);   // timed for a different version: show the words without the timing
    const synced = hit?.syncedLyrics && near ? parseLrc(hit.syncedLyrics) : [];
    const plain = hit?.plainLyrics || (hit?.syncedLyrics ? hit.syncedLyrics.replace(/\[[^\]]+\]\s*/g, '').replace(/<[^>]+>/g, '') : 'No lyrics found.');
    const res = { plain, synced, duration: Number(hit?.duration) || 0, candidates };
    if (hit) lyricsCache.set(key, res);
    return res;
  }

  async function fetchLyrics(tr) {
    const data = await fetchLyricsData(tr);
    return data.plain || 'No lyrics found.';
  }

  const audio = new Audio();
  const PREFS = 'hal.music.prefs.v1', prefs = (() => { try { return JSON.parse(localStorage.getItem(PREFS)) || {}; } catch { return {}; } })();
  audio.volume = Number.isFinite(prefs.volume) ? Math.max(0, Math.min(1, prefs.volume)) : 0.75;

  const audioMeter = (() => {
    let ctx = null, analyser = null, srcNode = null, timeBuf = null, freqBuf = null;
    let connected = false, corsOk = false;
    let lp1 = 0, lp2 = 0, env = 0, bassNow = 0, bassUsual = 0.02;
    let lastT = performance.now();
    let zeroFrames = 0;

    // Listens to a copy of the sound (captureStream), never the player itself: songs from servers without CORS headers would go silent.
    function ensureGraph() {
      if (!corsOk || !(audio.captureStream || audio.mozCaptureStream)) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        if (!ctx) { ctx = new AC(); analyser = ctx.createAnalyser(); analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0.55; timeBuf = new Float32Array(analyser.fftSize); freqBuf = new Uint8Array(analyser.frequencyBinCount); }
        const st = (audio.captureStream || audio.mozCaptureStream).call(audio); if (!st.getAudioTracks().length) return;
        srcNode?.disconnect(); srcNode = ctx.createMediaStreamSource(st); srcNode.connect(analyser); connected = true;
      } catch { connected = false; }
    }
    function setCorsSafe(ok) { corsOk = !!ok; if (!ok) connected = false; }
    audio.addEventListener('playing', () => { if (ctx?.state === 'suspended') ctx.resume().catch(() => { }); setTimeout(ensureGraph, 60); });

    function sample() {
      const now = performance.now();
      const dt = Math.min(Math.max((now - lastT) / 1000, 0.004), 0.1);
      lastT = now;

      if (audio.paused || audio.ended) {
        env *= Math.exp(-dt / 0.08);
        bassNow *= Math.exp(-dt / 0.08);
        return { decibels: -120, punch: 0, bars: [0, 0, 0, 0] };
      }

      if (connected && ctx && analyser) {
        if (ctx.state === 'suspended') ctx.resume().catch(() => { });
        analyser.getFloatTimeDomainData(timeBuf);
        let sq = 0, bSq = 0;
        const c = 1 - Math.exp((-2 * Math.PI * 150) / (ctx.sampleRate || 44100));
        for (let i = 0; i < timeBuf.length; i++) {
          const v = timeBuf[i];
          sq += v * v;
          lp1 += c * (v - lp1);
          lp2 += c * (lp1 - lp2);
          bSq += lp2 * lp2;
        }
        const rms = Math.sqrt(sq / timeBuf.length);
        const bass = Math.sqrt(bSq / timeBuf.length);
        if (rms > 1e-5) {
          zeroFrames = 0;
          const step = t => 1 - Math.exp(-dt / t);
          env += (rms - env) * (rms > env ? step(0.01) : step(0.08));
          bassNow += (bass - bassNow) * (bass > bassNow ? step(0.008) : step(0.09));
          bassUsual += (bass - bassUsual) * step(1.2);
          const db = Math.max(20 * Math.log10(Math.max(env, 1e-6)), -120);
          const punch = bassUsual > 0.0005 ? bassNow / bassUsual : 0;
          analyser.getByteFrequencyData(freqBuf);
          const bars = [
            freqBuf[2] / 255,
            freqBuf[6] / 255,
            freqBuf[14] / 255,
            freqBuf[28] / 255
          ];
          return { decibels: db, punch, bars };
        }
        zeroFrames++;
      }

      const t = (audio.currentTime || 0);
      const bpm = 118;
      const beatPhase = (t * (bpm / 60)) % 1;
      const kick = Math.exp(-beatPhase * 9.5) * (0.85 + 0.35 * Math.sin(t * 1.7));
      const groove = 0.55 + 0.3 * Math.sin(t * 3.1) + 0.15 * Math.cos(t * 7.3);
      const punch = 0.85 + kick * 1.45;
      const db = -22 + groove * 12 + kick * 8;
      const bars = [
        Math.min(1, 0.25 + kick * 0.75),
        Math.min(1, 0.2 + 0.65 * Math.abs(Math.sin(t * 5.2))),
        Math.min(1, 0.2 + 0.65 * Math.abs(Math.cos(t * 4.1 + 1))),
        Math.min(1, 0.2 + 0.55 * Math.abs(Math.sin(t * 6.8 + 2)))
      ];
      return { decibels: db, punch, bars };
    }

    return { setCorsSafe, sample };
  })();

  const engine = {
    queue: [],
    albums: [],
    playlists: (() => { try { return JSON.parse(localStorage.getItem(PL_KEY) || '[]'); } catch { return []; } })(),
    idx: -1,
    shuffle: !!prefs.shuffle,
    repeat: ['off', 'all', 'one'].includes(prefs.repeat) ? prefs.repeat : 'off',
    played: [],
    fails: 0,
    savePrefs() { try { localStorage.setItem(PREFS, JSON.stringify({ volume: Math.round(audio.volume * 100) / 100, shuffle: this.shuffle, repeat: this.repeat })); } catch { } },
    play(list, i = 0) { this.queue = list.slice(); this.played = []; this.idx = -1; return this.playIndex(i); },
    status: '',
    loading: false,
    lyricsLoading: false,
    seq: 0,
    currentLyrics: { plain: '', synced: [] },
    currentClips: [],
    clipIdx: 0,
    savePl() {
      try { localStorage.setItem(PL_KEY, JSON.stringify(this.playlists)); } catch { }
    },
    reloadPlaylists() {
      try { this.playlists = JSON.parse(localStorage.getItem(PL_KEY) || '[]'); } catch { this.playlists = []; }
      window.HalcyonState?.emit?.('music:change', this.getState());
    },
    syncTopbar() {
      const pill = document.getElementById('tb-music-pill');
      const label = document.getElementById('tb-music-track');
      if (!pill || !label) return;
      const tr = this.queue[this.idx];
      if (!audio.paused && tr) { pill.hidden = false; label.textContent = tr.title; }
      else pill.hidden = true;
    },
    async playIndex(i) {
      if (i < 0 || i >= this.queue.length) return;
      const seq = ++this.seq;
      if (this.idx >= 0 && this.idx !== i) this.played.push(this.queue[this.idx]);
      this.idx = i;
      const tr = this.queue[i];
      tr._errRecovered = false;

      try {
        audio.oncanplay = null;
        audio.onerror = null;
        audio.pause();
        audio.currentTime = 0;
        audio.removeAttribute('src');
        audio.load();
      } catch { }

      this.status = 'Loading stream…';
      this.loading = true;
      this.lyricsLoading = true;
      this.currentLyrics = { plain: '', synced: [], duration: 0 };
      this.currentClips = [];
      this.clipIdx = 0;
      this.syncTopbar();
      window.HalcyonState.emit('music:change');
      window.HalcyonState.emit('music:track', tr);

      const lyrGuard = setTimeout(() => {
        if (seq === this.seq && this.lyricsLoading) {
          this.lyricsLoading = false;
          window.HalcyonState.emit('music:change');
        }
      }, 15000);
      fetchLyricsData(tr).then(data => {
        clearTimeout(lyrGuard);
        if (seq !== this.seq) return;
        this.currentLyrics = data;
        this.lyricsLoading = false;
        window.HalcyonState.emit('music:lyrics', { track: tr, ...data });
      }).catch(() => {
        clearTimeout(lyrGuard);
        if (seq === this.seq) { this.lyricsLoading = false; window.HalcyonState.emit('music:lyrics', { track: tr, plain: '', synced: [] }); }
      });

      fetchMusicVideos(tr).then(clips => {
        if (seq !== this.seq) return;
        const full = this.currentClips.filter(c => c.kind === 'full');
        this.currentClips = [...full, ...clips];
        this.clipIdx = 0;
        window.HalcyonState.emit('music:clips', { track: tr, clips: this.currentClips });
      }).catch(() => { });
      const st = window.HalcyonState.get('stage') || {};
      if (st.background !== false && st.video !== false) fetchFullVideo(tr).then(v => {   // nothing is looked up when videos are switched off
        if (!v || seq !== this.seq) return;
        this.currentClips = [v, ...this.currentClips.filter(c => c.kind !== 'full')];
        this.clipIdx = 0;
        window.HalcyonState.emit('music:clips', { track: tr, clips: this.currentClips });
      }).catch(() => { });

      const tryDirect = (url, withCors) => new Promise(res => {
        let done = false;
        const fin = ok => {
          if (done) return;
          done = true;
          clearTimeout(tm);
          audio.oncanplay = null;
          audio.onerror = null;
          if (!ok && seq === engine.seq) {
            try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch { }
          }
          res(ok);
        };
        const tm = setTimeout(() => fin(false), 7500);
        audio.oncanplay = () => {
          if (seq !== engine.seq) { fin(false); return; }
          audioMeter.setCorsSafe(withCors);
          audio.play().then(() => fin(true)).catch(err => fin(err?.name === 'NotAllowedError' || (err?.name === 'AbortError' && seq === engine.seq)));   // paused while it was loading is fine too
        };
        audio.onerror = () => fin(false);
        if (withCors) audio.crossOrigin = 'anonymous';
        else audio.removeAttribute('crossorigin');
        audio.src = url;
        audio.load();
      });

      const tryWispAudio = async (url) => {
        if (!window.HalcyonNet.hasWisp()) return false;
        try {
          this.status = 'Proxying audio…';
          window.HalcyonState.emit('music:change');
          const r = await window.HalcyonNet.wisp(url, { lane: 'bulk', timeoutMs: 22000, maxAttempts: 2 });
          if (seq !== this.seq) return false;
          const mime = window.HalcyonNet.mimeOf(r.headers, 'audio/mp4');
          if (!/^text\/html/i.test(mime) && r.bytes && r.bytes.length > 2048) {
            tr.localUrl = URL.createObjectURL(new Blob([r.bytes], { type: mime }));
            audio.crossOrigin = 'anonymous';
            audio.src = tr.localUrl;
            audioMeter.setCorsSafe(true);
            await audio.play();
            return true;
          }
        } catch { }
        return false;
      };

      let ok = false;
      for (let attempt = 0; attempt < 3 && !ok && seq === this.seq; attempt++) {
        if (attempt > 0) {
          tr.streamUrl = '';
          tr.localUrl = '';
          this.status = `Retrying stream (${attempt + 1}/3)…`;
          window.HalcyonState.emit('music:change');
        }
        const cand = await resolveStream(tr, attempt);
        if (seq !== this.seq) return;
        if (!cand?.url) continue;

        if (cand.direct) {
          ok = await tryDirect(cand.url, true);
        } else if (!cand.forceWisp) {
          ok = await tryDirect(cand.url, true);
          if (!ok && seq === this.seq) ok = await tryDirect(cand.url, false);
        }
        if (!ok && seq === this.seq) {
          ok = await tryWispAudio(cand.url);
        }
      }

      if (seq !== this.seq) return;
      this.loading = false;
      this.status = ok ? '' : 'Couldn\u2019t play this song';
      if (ok) this.fails = 0; else if (++this.fails < 3 && this.queue.length > 1 && this.repeat !== 'one') { window.HalcyonState.toast(`Couldn\u2019t play \u201c${tr.title}\u201d. Skipping it.`); setTimeout(() => { if (seq === this.seq) this.next(true); }, 900); }
      this.syncTopbar();
      window.HalcyonState.emit('music:change');
    },
    toggle() {
      if (this.idx < 0 && this.queue.length) return this.playIndex(0);
      if (!this.loading && !audio.getAttribute('src')) return this.playIndex(this.idx);   // it failed earlier: try again
      if (audio.paused) audio.play().catch(() => { });
      else audio.pause();
      this.syncTopbar();
      window.HalcyonState.emit('music:change');
    },
    // auto: the song ended by itself, so stop at the end of the list unless repeating
    next(auto = false) {
      const n = this.queue.length; if (!n) return;
      if (this.shuffle && n > 1) {
        const cur = this.queue[this.idx], seen = new Set([...this.played, cur]); let left = this.queue.filter(t => !seen.has(t));
        if (!left.length) { if (auto && this.repeat === 'off') return this.stopAtEnd(); this.played = []; left = this.queue.filter(t => t !== cur); }
        return this.playIndex(this.queue.indexOf(left[Math.floor(Math.random() * left.length)]));
      }
      if (this.idx + 1 >= n && auto && this.repeat === 'off') return this.stopAtEnd();
      return this.playIndex((this.idx + 1) % n);
    },
    stopAtEnd() { audio.pause(); this.syncTopbar(); window.HalcyonState.emit('music:change'); },
    prev() {
      const n = this.queue.length; if (!n) return;
      if (audio.currentTime > 4) return this.seek(0);
      if (this.shuffle) { while (this.played.length) { const i = this.queue.indexOf(this.played.pop()); if (i >= 0 && i !== this.idx) { this.idx = -1; return this.playIndex(i); } } }
      return this.playIndex((this.idx - 1 + n) % n);
    },
    seek(sec) {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = Math.max(0, Math.min(audio.duration, sec));
        window.HalcyonState.emit('music:seek', audio.currentTime);
      }
    },
    setVolume(v) {
      audio.volume = Math.max(0, Math.min(1, Number(v) || 0)); this.savePrefs();
      window.HalcyonState.emit('music:change');
    },
    async loadAlbum(alb) {
      let d = await hifiGet('/album/?id=' + encodeURIComponent(alb.id));
      if (!d) d = await tidalApi(`/v1/albums/${encodeURIComponent(alb.id)}/tracks`, { limit: 60 });
      const root = d?.data || d || {};
      const items = root.items || root.tracks || [];
      const tracks = items.map(x => mapTrack(x, { id: alb.id, title: alb.title, cover: alb.art, artist: { name: alb.artist } })).filter(Boolean);
      return tracks;
    }
  };

  audio.addEventListener('ended', () => {
    const tr = engine.queue[engine.idx];

    if (engine.loading || !tr || !audio.getAttribute('src')) return;
    const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
    const cur = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    if (cur < 2 && dur > 4) return;
    if (dur > 45 && cur < dur - 4 && !tr._truncRetried) {
      tr._truncRetried = true;
      audio.play().catch(() => { });
      return;
    }
    if (engine.repeat === 'one') { audio.currentTime = 0; audio.play().catch(() => { }); }
    else engine.next(true);
  });
  audio.addEventListener('loadedmetadata', () => {
    const tr = engine.queue[engine.idx];
    const realDur = Number.isFinite(audio.duration) ? audio.duration : 0;
    if (!tr || realDur <= 10) return;
    tr.duration = Math.round(realDur);
    const curLyr = engine.currentLyrics;
    if (curLyr && curLyr.duration > 10 && Math.abs(curLyr.duration - realDur) > 4) {
      const seqSnap = engine.seq;
      fetchLyricsData(tr, realDur).then(data => {
        if (seqSnap !== engine.seq) return;
        engine.currentLyrics = data;
        window.HalcyonState.emit('music:lyrics', { track: tr, ...data });
      }).catch(() => { });
    }
  });
  audio.addEventListener('play', () => { engine.loading = false; engine.syncTopbar(); window.HalcyonState.emit('music:change'); });
  audio.addEventListener('playing', () => { engine.loading = false; engine.syncTopbar(); window.HalcyonState.emit('music:change'); });
  audio.addEventListener('loadeddata', () => window.HalcyonState.emit('music:change'));
  audio.addEventListener('waiting', () => window.HalcyonState.emit('music:change'));
  audio.addEventListener('seeked', () => { engine.loading = false; window.HalcyonState.emit('music:seek', audio.currentTime); });
  audio.addEventListener('pause', () => { engine.syncTopbar(); window.HalcyonState.emit('music:change'); });
  audio.addEventListener('error', () => {

    const tr = engine.queue[engine.idx];
    if (!tr || engine.loading || !audio.getAttribute('src') || tr._errRecovered) return;
    tr._errRecovered = true;
    tr.streamUrl = '';
    engine.playIndex(engine.idx);
  });

  async function searchCatalog(rawQ) {
    await loadInstances();
    const query = (rawQ || '').trim() || 'Juice WRLD The Weeknd Travis Scott SZA';

    const hd = await hifiGet('/search/?s=' + encodeURIComponent(query));

    let tracks = (hd?.data?.items || hd?.items || []).map(x => mapTrack(x)).filter(Boolean);
    if (!tracks.length) {
      const td = await tidalApi('/v1/search/tracks', { query, limit: 24 });
      if (Array.isArray(td?.items)) tracks = td.items.map(x => mapTrack(x)).filter(Boolean);
    }

    if (!tracks.length) {
      const itd = await window.HalcyonNet.jsonSmart(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=24&country=US`, 6000);
      if (Array.isArray(itd?.results)) {
        tracks = itd.results.filter(x => x?.trackName).map(x => ({
          id: 'it-' + String(x.trackId || Math.random().toString(36).slice(2)),
          provider: 'itunes',
          title: x.trackName,
          artist: x.artistName || 'Unknown',
          albumId: x.collectionId ? String(x.collectionId) : '',
          albumTitle: x.collectionName || '',
          duration: x.trackTimeMillis ? Math.round(x.trackTimeMillis / 1000) : 0,
          art: (x.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
          streamUrl: ''
        }));
      }
    }

    const albumMap = new Map();
    tracks.forEach(tr => {
      if (tr.albumId && tr.albumTitle && tr.art && !albumMap.has(tr.albumId)) {
        albumMap.set(tr.albumId, { id: tr.albumId, title: tr.albumTitle, artist: tr.artist, art: tr.art });
      }
    });
    return { tracks, albums: Array.from(albumMap.values()).slice(0, 10) };
  }

  // ---- Discover: Audius (artists put their own songs there to be streamed for free, no key needed) and Apple's public Top Songs list (30-second previews) ----
  const Home = (() => {
    const AUD = 'https://api.audius.co/v1', BACK = 'https://discoveryprovider.audius.co/v1', APP = 'app_name=Halcyon', KEEP = 20 * 60e3, cache = new Map();
    const aud = t => !t || !t.id || !t.title || t.is_delete || t.is_stream_gated || t.is_unlisted || t.is_streamable === false ? null : { id: 'au-' + t.id, provider: 'audius', title: t.title, artist: t.user?.name || 'Unknown', albumId: '', albumTitle: '', duration: Number(t.duration) || 0, art: t.artwork?.['480x480'] || t.artwork?.['150x150'] || '', artBig: t.artwork?.['1000x1000'] || '', streamUrl: '', homeUrl: `${AUD}/tracks/${encodeURIComponent(t.id)}/stream?${APP}` };
    const list = async path => { for (const b of [AUD, BACK]) { const d = await window.HalcyonNet.jsonSmart(`${b}${path}${path.includes('?') ? '&' : '?'}${APP}`, 9000).catch(() => null); const l = (d?.data || []).map(aud).filter(Boolean); if (l.length) return l; } return []; };
    const top = async () => {
      const d = await window.HalcyonNet.jsonSmart('https://itunes.apple.com/us/rss/topsongs/limit=30/json', 9000).catch(() => null);
      return (d?.feed?.entry || []).map(e => { const l = [].concat(e.link || []).find(x => /audio/.test(x?.attributes?.type || '')), im = [].concat(e['im:image'] || []).pop(); return !l ? null : { id: 'ap-' + (e.id?.attributes?.['im:id'] || e.id?.label), provider: 'preview', title: e['im:name']?.label || '', artist: e['im:artist']?.label || '', albumId: '', albumTitle: '', duration: 30, art: String(im?.label || '').replace(/\/\d+x\d+bb/, '/400x400bb'), streamUrl: '', homeUrl: l.attributes.href }; }).filter(x => x && x.title);
    };
    const ROWS = [
      ['Trending now', () => list('/tracks/trending?limit=24')], ['Top songs', top, '30-second previews'], ['Underground', () => list('/tracks/trending/underground?limit=24')],
      ['Electronic', () => list('/tracks/trending?genre=Electronic&limit=24')], ['Hip-Hop', () => list('/tracks/trending?genre=' + encodeURIComponent('Hip-Hop/Rap') + '&limit=24')], ['Lo-fi', () => list('/tracks/trending?genre=Lo-Fi&limit=24')]
    ];
    const get = i => { const c = cache.get(i); if (c && Date.now() - c.at < KEEP) return c.p; const p = ROWS[i][1]().catch(() => []); cache.set(i, { at: Date.now(), p }); p.then(l => { if (!l.length) cache.delete(i); }); return p; };
    return { ROWS, get };
  })();

  // ---- Your songs: files you add are kept in this browser (IndexedDB). Logged in, they're also saved to your account, encrypted ----
  const Uploads = (() => {
    let dbP = null, cloudP = null, cloudAt = 0; const urls = new Map(), busy = new Map();
    const open = () => dbP || (dbP = window.HalcyonMoved('halcyon-music').then(() => new Promise((res, rej) => {
      const r = indexedDB.open('halcyon-music', 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('files')) r.result.createObjectStore('files', { keyPath: 'id' }); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    })));
    const tx = (mode, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error); }));
    const me = () => window.HalcyonAccount?.info().uid || '', A = () => window.__halcyonAcct?.songs;
    const mine = r => (r.owner || '') === me();
    const url = (k, blob) => { if (!blob) return ''; if (!urls.has(k)) urls.set(k, URL.createObjectURL(blob)); return urls.get(k); };
    const drop = id => { for (const k of [id, id + ':pic']) if (urls.has(k)) { const u = urls.get(k); urls.delete(k); setTimeout(() => URL.revokeObjectURL(u), 1500); } };
    const toTrack = r => ({ id: 'up-' + r.id, localId: r.id, title: r.title, artist: r.artist || 'Your upload', albumTitle: r.album || '', duration: r.duration || 0, art: url(r.id + ':pic', r.pic), size: r.size || 0, cloud: !!r.cloud, here: !!r.blob });
    const changed = () => window.HalcyonState.emit('music:uploads');

    // title, artist and picture from the file itself (ID3 in MP3s, the covr atom in M4As)
    async function tags(file) {
      const out = {};
      try {
        const h = new Uint8Array(await file.slice(0, 10).arrayBuffer());
        if (h[0] === 73 && h[1] === 68 && h[2] === 51) {
          const v = h[3], ss = (d, i) => (d[i] & 127) << 21 | (d[i + 1] & 127) << 14 | (d[i + 2] & 127) << 7 | d[i + 3] & 127, be = (d, i) => (d[i] << 24 | d[i + 1] << 16 | d[i + 2] << 8 | d[i + 3]) >>> 0;
          const d = new Uint8Array(await file.slice(10, 10 + Math.min(ss(h, 6), 12e6)).arrayBuffer()), L = n => ({ 0: 'latin1', 1: 'utf-16', 2: 'utf-16be', 3: 'utf-8' }[n] || 'latin1'), txt = (b, e) => new TextDecoder(L(e)).decode(b).split('\0')[0].trim();
          for (let i = 0; v >= 3 && i + 10 < d.length && d[i];) {
            const id = String.fromCharCode(...d.subarray(i, i + 4)), n = v === 4 ? ss(d, i + 4) : be(d, i + 4), b = d.subarray(i + 10, i + 10 + n); if (!n || i + 10 + n > d.length) break; i += 10 + n;
            if (id === 'TIT2') out.title = txt(b.subarray(1), b[0]); else if (id === 'TPE1') out.artist = txt(b.subarray(1), b[0]); else if (id === 'TALB') out.album = txt(b.subarray(1), b[0]);
            else if (id === 'APIC') { let p = 1; while (b[p]) p++; const type = String.fromCharCode(...b.subarray(1, p)); p += 2; if (b[0] === 1 || b[0] === 2) { while (p < b.length && (b[p] || b[p + 1])) p += 2; p += 2; } else { while (b[p]) p++; p++; } out.pic = new Blob([b.slice(p)], { type: /png/i.test(type) ? 'image/png' : 'image/jpeg' }); }
          }
        } else if (String.fromCharCode(...h.subarray(4, 8)) === 'ftyp') {
          const d = new Uint8Array(await file.slice(0, 6e6).arrayBuffer()), dv = new DataView(d.buffer), find = tag => { for (let i = 4; i < d.length - 24; i++) if (d[i] === tag[0] && d[i + 1] === tag[1] && d[i + 2] === tag[2] && d[i + 3] === tag[3] && d[i + 8] === 100 && d[i + 9] === 97 && d[i + 10] === 116 && d[i + 11] === 97) { const n = dv.getUint32(i + 4); return d.slice(i + 20, i + 4 + n); } return null; }, T = b => b ? new TextDecoder().decode(b).trim() : '';
          out.title = T(find([169, 110, 97, 109])); out.artist = T(find([169, 65, 82, 84])); out.album = T(find([169, 97, 108, 98])); const c = find([99, 111, 118, 114]); if (c?.length > 100) out.pic = new Blob([c], { type: c[0] === 137 ? 'image/png' : 'image/jpeg' });
        }
        if (out.pic) { const bmp = await createImageBitmap(out.pic), k = Math.min(1, 600 / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas'); cv.width = bmp.width * k; cv.height = bmp.height * k; cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); out.pic = await new Promise(r => cv.toBlob(r, 'image/jpeg', .88)); }
      } catch { delete out.pic; }
      return out;
    }
    const length = file => new Promise(r => { const a = new Audio(), u = URL.createObjectURL(file), fin = v => { URL.revokeObjectURL(u); r(v); }; a.preload = 'metadata'; a.onloadedmetadata = () => fin(Number.isFinite(a.duration) ? Math.round(a.duration) : 0); a.onerror = () => fin(0); setTimeout(() => fin(0), 5000); a.src = u; });
    const cloud = fresh => { if (!A()?.on()) return Promise.resolve([]); if (!fresh && cloudP && Date.now() - cloudAt < 60e3) return cloudP; cloudAt = Date.now(); const p = A().list().catch(() => { cloudAt = 0; return []; }); return (cloudP = p); };

    async function save(id) {   // put one song in the account
      if (busy.has(id)) return; const r = await tx('readonly', s => s.get(id)); if (!r?.blob || !mine(r) || r.cloud) return;
      busy.set(id, 0.01); changed();
      try {
        const c = await A().upload(r.blob, { lid: r.id, title: String(r.title).slice(0, 200), artist: String(r.artist || '').slice(0, 200), album: String(r.album || '').slice(0, 200), duration: r.duration || 0, type: r.type, size: r.size, at: r.at }, p => { busy.set(id, p); window.HalcyonState.emit('music:upload', { id, p }); });
        const now = await tx('readonly', s => s.get(id)); if (!now) await A().remove(c.slot); else await tx('readwrite', s => s.put({ ...now, cloud: c }));
      } finally { busy.delete(id); cloudAt = 0; changed(); }
    }
    return {
      progress: id => busy.get(id) || 0, save,
      canSave: () => !!A()?.on(), limits: () => ({ songs: A()?.MAX_SONGS || 0, bytes: A()?.MAX_SONG || 0 }),
      async add(file) {
        const t = await tags(file), rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), title: t.title || file.name.replace(/\.[^.]+$/, ''), artist: t.artist || '', album: t.album || '', pic: t.pic || null, name: file.name, type: file.type || 'audio/mpeg', size: file.size, at: Date.now(), blob: file, owner: me(), duration: await length(file) };
        try { await tx('readwrite', s => s.put(rec)); } catch { url(rec.id, file); return { ...toTrack(rec), unsaved: true }; }  // storage unavailable: still playable this session
        return toTrack(rec);
      },
      async list() {
        let here = []; try { here = ((await tx('readonly', s => s.getAll())) || []).filter(mine); } catch { }
        const have = new Set(here.map(r => r.id)), there = (await cloud()).filter(c => c.lid && !have.has(c.lid)).map(c => ({ ...c, id: c.lid, cloud: { slot: c.slot, f: c.f, n: c.n } }));
        return [...here, ...there].sort((a, b) => b.at - a.at).map(toTrack);
      },
      async get(id) { return (await this.list()).find(t => t.localId === id) || null; },
      // where to play it from: this browser, or the account (downloaded once, then kept here)
      async source(tr) {
        const id = tr.localId; if (urls.has(id)) return urls.get(id);
        let r = null; try { r = await tx('readonly', s => s.get(id)); } catch { }
        if (r?.blob && mine(r)) return url(id, r.blob);
        const c = (await cloud()).find(x => x.lid === id); if (!c) return '';
        engine.status = 'Getting your song\u2026'; window.HalcyonState.emit('music:change');
        const blob = await A().download(c.slot, c.f, c.n, c.type), t = await tags(blob); r = { id, title: c.title, artist: c.artist, album: c.album, duration: c.duration, type: c.type, size: blob.size, at: c.at, blob, pic: t.pic || null, owner: me(), cloud: { slot: c.slot, f: c.f, n: c.n } };
        await tx('readwrite', s => s.put(r)).catch(() => { }); if (r.pic) tr.art = url(id + ':pic', r.pic); changed(); return url(id, blob);
      },
      async remove(id) { let r = null; try { r = await tx('readonly', s => s.get(id)); } catch { } const c = r?.cloud || (await cloud()).find(x => x.lid === id); if (c) { await A()?.remove(c.slot); cloudAt = 0; } try { await tx('readwrite', s => s.delete(id)); } catch { } drop(id); changed(); },
      // what a guest added becomes the new account's when they sign up
      async claim() { const uid = me(); for (const r of (await tx('readonly', s => s.getAll())) || []) if (!r.owner) await tx('readwrite', s => s.put({ ...r, owner: uid })); changed(); },
      async localOnly() { try { return ((await tx('readonly', s => s.getAll())) || []).filter(r => mine(r) && !r.cloud).length; } catch { return 0; } },
      async forget(uid) { if (!uid) return; for (const r of (await tx('readonly', s => s.getAll())) || []) if (r.owner === uid) { await tx('readwrite', s => s.delete(r.id)); drop(r.id); } }
    };
  })();

  // take a track out of the queue (stops it first if it's the one playing)
  engine.removeAt = function (i) {
    if (i < 0 || i >= this.queue.length) return;
    if (i === this.idx) {
      this.seq++; this.loading = false; this.lyricsLoading = false; this.status = '';
      try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch { }
      this.idx = -1;
      this.syncTopbar();
    } else if (i < this.idx) this.idx--;
    this.queue.splice(i, 1);
    window.HalcyonState.emit('music:change', this.getState?.());
  };
  // remove an uploaded song everywhere: the library, the queue and every playlist
  async function deleteUpload(localId) {
    for (let i = engine.queue.length - 1; i >= 0; i--) if (engine.queue[i].localId === localId) engine.removeAt(i);
    let changed = false;
    engine.playlists.forEach(pl => { const n = pl.tracks.length; pl.tracks = pl.tracks.filter(t => t.localId !== localId); if (pl.tracks.length !== n) changed = true; });
    if (changed) engine.savePl();
    await Uploads.remove(localId);
    window.HalcyonState.emit('music:change');
  }

  window.HalcyonMusic = {
    audio,
    uploads: Uploads,
    deleteUpload,
    home: Home,
    fmtTime,
    play: (list, i) => engine.play(list, i),
    // after the song that's playing, or at the end
    enqueue(tr, nextUp) { const t = { ...tr }; if (nextUp && engine.idx >= 0) engine.queue.splice(engine.idx + 1, 0, t); else engine.queue.push(t); window.HalcyonState.emit('music:change'); },
    move(from, to) { const cur = engine.queue[engine.idx], [t] = engine.queue.splice(from, 1); if (!t) return; engine.queue.splice(to, 0, t); engine.idx = engine.queue.indexOf(cur); window.HalcyonState.emit('music:change'); },
    get playlists() { return engine.playlists; },
    setPlaylists(l) { engine.playlists = l; engine.savePl(); window.HalcyonState.emit('music:playlists'); },
    removeAt: i => engine.removeAt(i),
    getState() {
      const track = engine.queue[engine.idx] || null;
      return {
        track,
        idx: engine.idx,
        queue: engine.queue,
        albums: engine.albums,
        playing: !audio.paused && !audio.ended && !!track && !engine.loading,
        loading: !!engine.loading,
        lyricsLoading: !!engine.lyricsLoading,
        ready: !!track && !engine.loading && audio.readyState >= 2,
        buffering: !!track && !engine.loading && !audio.paused && audio.readyState < 3,
        currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
        duration: (Number.isFinite(audio.duration) && audio.duration > 0) ? audio.duration : (track?.duration || 0),
        volume: audio.volume,
        shuffle: engine.shuffle,
        loop: engine.repeat !== 'off',
        repeat: engine.repeat,
        status: engine.status,
        lyrics: engine.currentLyrics,
        clips: engine.currentClips,
        clipIdx: engine.clipIdx
      };
    },
    setClipIndex(i) {
      if (!engine.currentClips.length) return;
      engine.clipIdx = ((i % engine.currentClips.length) + engine.currentClips.length) % engine.currentClips.length;
      window.HalcyonState.emit('music:clips', { track: engine.queue[engine.idx], clips: engine.currentClips, clipIdx: engine.clipIdx });
    },
    dropClip(url) {   // a video that won't play makes way for the next one
      const i = engine.currentClips.findIndex(c => c.url === url); if (i < 0) return;
      const gone = engine.currentClips[i]; if (gone.kind === 'full') for (const [k, v] of fullCache) if (v === gone) fullCache.delete(k);
      engine.currentClips = engine.currentClips.filter(c => c !== gone); if (engine.clipIdx >= i) engine.clipIdx = Math.max(0, engine.clipIdx - (engine.clipIdx > i ? 1 : 0)); if (engine.clipIdx >= engine.currentClips.length) engine.clipIdx = 0;
      window.HalcyonState.emit('music:clips', { track: engine.queue[engine.idx], clips: engine.currentClips });
    },
    fetchMusicVideos,
    toggle: () => engine.toggle(),
    next: () => engine.next(),
    prev: () => engine.prev(),
    playIndex: i => engine.playIndex(i),
    seek: sec => engine.seek(sec),
    setVolume: v => engine.setVolume(v),
    reloadPlaylists: () => engine.reloadPlaylists(),
    toggleShuffle() { engine.shuffle = !engine.shuffle; engine.played = []; engine.savePrefs(); window.HalcyonState.emit('music:change'); },
    toggleLoop() { engine.repeat = { off: 'all', all: 'one', one: 'off' }[engine.repeat]; engine.savePrefs(); window.HalcyonState.emit('music:change'); },
    search: q => searchCatalog(q),   // finds songs; the queue only changes when one is played
    openAlbum: alb => engine.loadAlbum(alb),
    getLyrics: tr => fetchLyricsData(tr),
    getMeter: () => audioMeter.sample()
  };


  // media keys, headphones and the phone's lock screen
  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession, set = (a, f) => { try { ms.setActionHandler(a, f); } catch { } }; let shown = '';
    set('play', () => { if (audio.paused) engine.toggle(); }); set('pause', () => { if (!audio.paused) engine.toggle(); }); set('nexttrack', () => engine.next()); set('previoustrack', () => engine.prev()); set('seekto', e => engine.seek(e.seekTime)); set('seekforward', () => engine.seek(audio.currentTime + 10)); set('seekbackward', () => engine.seek(audio.currentTime - 10));
    window.HalcyonState.on('music:change', () => {
      const t = engine.queue[engine.idx], k = t ? t.id + t.title + t.art : ''; try { ms.playbackState = !t ? 'none' : audio.paused ? 'paused' : 'playing'; } catch { }
      if (k === shown) return; shown = k; ms.metadata = t ? new MediaMetadata({ title: t.title, artist: t.artist, album: t.albumTitle || '', artwork: t.art ? [{ src: t.art }] : [] }) : null;
    });
  }
})();
