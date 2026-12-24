"""Adds the loading screen to index.html (idempotent): inline styles + script in <head>, markup at the top of <body>,
a progress marker after every local script, onload markers on local stylesheets, and an asset list with real byte sizes."""
import os, re, json, sys, hashlib
ROOT = sys.argv[1]
P = os.path.join(ROOT, 'index.html')
s = open(P, encoding='utf-8').read()
open(os.path.join(ROOT, 'js/25-chathub-page.js'), 'w', encoding='utf-8').write('// Made by build_loader.py from chathub.html. Do not edit.\nwindow.__CHATHUB_PAGE = ' + json.dumps(open(os.path.join(ROOT, 'chathub.html'), encoding='utf-8').read()).replace('</', '<\\/') + ';\n')
# strip a previous run
s = re.sub(r'\n?<script>window\.__HAL_BUILD = "\w*";</script>', '', s)
s = re.sub(r'\n?<!-- halcyon-loader:start -->.*?<!-- halcyon-loader:end -->', '', s, flags=re.S)
s = re.sub(r'<script>__SL\.done\([^)]*\)</script>', '', s)
s = re.sub(r' onload="__SL\.done\(this\.getAttribute\(\'href\'\)\)"', '', s)

LABELS = {
  '01-proxy-runtime': 'Proxy runtime', '02-standalone-net': 'Network engine', '03-net': 'Network', '04-ai': 'Halcyon AI',
  '05-icons': 'Icons', '06-ascii': 'ASCII clock', '06-moved': 'Settings', '07-wallpaper': 'Background renderer', '08-state': 'Settings',
  '10-linux': 'Linux bridge', '11-controlcenter': 'Control Center', '12-wm': 'Window manager',
  '13-stage-lights': 'Stage lights', '14-stage-lyrics': 'Lyrics', '16-stage': 'Stage',
  '17-app-chat': 'AI Chat', '18-app-terminal': 'Terminal', '19-app-wavecode': 'Code editor', '20-browserhtml': 'Browser',
  '22-app-games': 'Games', '23-music': 'Music', '23-music-app': 'Music', '24-app-stage': 'Stage settings',
  '25-chathub-page': 'Chat Hub', '25-halcyon-link': 'Chat Hub link', '26-chathub': 'Chat Hub', '27-fs': 'Files', '28-app-notes': 'Notes', '29-app-settings': 'Settings app',
  '30-desktop-boot': 'Desktop', '31-browser-data': 'Browser engine data', '32-ui': 'Interface',
  '33-shell': 'Launcher and widgets', '34-apps': 'Apps', '36-wallpapers': 'Wallpapers', '37-topbar': 'Top bar',
  '38-account': 'Accounts', '39-legal': 'License agreement', '40-account-ui': 'Accounts', '41-update': 'Updates'
}
GROUP = lambda f: ('styles' if f.startswith('css/') else
                   'engine' if re.search(r'js/(01|02|20|31)-', f) else
                   'system' if re.search(r'js/(03|05|06|07|08|09|10|11|12)-', f) else 'apps')
assets = []
for m in re.finditer(r'<link rel="stylesheet" href="(css/[^"]+)">|<script src="(js/[^"]+)"></script>', s):
    f = m.group(1) or m.group(2)
    stem = os.path.splitext(os.path.basename(f))[0]
    assets.append({'f': f, 'b': os.path.getsize(os.path.join(ROOT, f)),
                   'l': 'Styles' if f.startswith('css/') else LABELS.get(stem, stem), 'g': GROUP(f)})
font = 'fonts/BigShouldersDisplay-clock.woff2'
FONT_B = os.path.getsize(os.path.join(ROOT, font)) if os.path.exists(os.path.join(ROOT, font)) else 40000

HEAD = r'''<!-- halcyon-loader:start -->
  <link rel="preload" href="%(font)s" as="font" type="font/woff2" crossorigin />
  <style>
    #halcyon-loader { position: fixed; inset: 0; z-index: 2147483000; overflow: hidden; display: grid; place-items: center; background: #0a0b0e; color: #fff; font-family: Inter, -apple-system, "Segoe UI", system-ui, sans-serif; }
    .sl-bg { position: absolute; inset: -6%%; background: center/cover no-repeat; opacity: 0; filter: blur(38px) brightness(.5) saturate(1.2); transform: scale(1.12); transition: opacity .8s ease, filter .7s ease-out, transform .9s cubic-bezier(.22,1,.36,1); }
    .sl-bg.on { opacity: 1; }
    .sl-box { position: relative; display: flex; flex-direction: column; align-items: center; animation: slIn .9s cubic-bezier(.22,1,.36,1) both; }
    @keyframes slIn { from { opacity: 0; transform: scale(.86); } }
    .sl-logo { position: relative; width: 132px; height: 132px; } .sl-logo { filter: drop-shadow(0 0 30px color-mix(in srgb, var(--sl, #fff) 55%%, transparent)); } .sl-logo svg { position: absolute; inset: 0; width: 100%%; height: 100%%; }
    .sl-logo svg:first-child { color: rgba(255,255,255,.17); } .sl-fill { color: var(--sl, #fff); clip-path: inset(100%% 0 0 0); transition: clip-path .5s cubic-bezier(.22,1,.36,1); }
    .sl-title { margin-top: 10px; font-size: 34px; font-weight: 700; letter-spacing: -.035em; line-height: 1.1; }
    .sl-now { display: flex; gap: 10px; margin-top: 12px; font-size: 13px; color: rgba(255,255,255,.72); font-variant-numeric: tabular-nums; }
    #sl-pct { min-width: 4ch; text-align: right; color: #fff; font-weight: 600; }
    #halcyon-loader.sl-out { pointer-events: none; background: transparent; animation: slOut .75s .1s ease both; } @keyframes slOut { 45%% { opacity: 1; } to { opacity: 0; } }
    .sl-out .sl-bg { filter: none; transform: scale(.893); transition-duration: .5s; }
    .sl-out .sl-box { animation: none; transform: scale(1.7); opacity: 0; transition: transform .6s cubic-bezier(.5,0,.75,0), opacity .4s .1s ease; }
    @media (prefers-reduced-motion: reduce) { .sl-box, .sl-bg, .sl-fill { animation: none !important; transition: none !important; } .sl-out .sl-box { transform: none; } }
  </style>
  <script>
  (function () {
    'use strict';
    var A = %(assets)s, FONT_B = %(fontb)d;
    var total = FONT_B + 60000, got = 0, seen = {}, gb = {}, gd = {}, el = {}, started = Date.now(), finished = false;
    A.forEach(function (a) { total += a.b; gb[a.g] = (gb[a.g] || 0) + a.b; gd[a.g] = 0; });
    document.documentElement.className += ' sl-loading';
    // the loading screen sits on the wallpaper you use; a new visitor gets a random one, which is the one the picker opens on
    var WPS = %(wps)s, wp = null, ids = Object.keys(WPS);
    try { var sk = 'hal.state.v5'; if (!localStorage.getItem(sk)) for (var i = 0; i < localStorage.length; i++) if (/os\.state\.v5$/.test(localStorage.key(i))) sk = localStorage.key(i); var sv = JSON.parse(localStorage.getItem(sk) || '{}'); wp = sv.wallpaper; } catch (e) { }
    if (wp !== 'custom' && !WPS[wp]) { wp = ids[Math.floor(Math.random() * ids.length)]; window.__HAL_WP = wp; }
    window.__SL_bg = function () {
      var b = document.getElementById('sl-bg'), l = document.getElementById('halcyon-loader'), w = WPS[wp]; if (!b || !w) return;
      l.style.setProperty('--sl', w[0]); b.style.backgroundPosition = w[1];
      var im = new Image(); im.onload = function () { b.style.backgroundImage = 'url("' + im.src + '")'; b.className = 'sl-bg on'; }; im.src = 'wallpapers/' + wp + '/poster.webp';
    };
    var state = { fonts: 0, wallpaper: 0, desktop: 0 };
    function $(id) { return document.getElementById(id); }
    function render(nowText) {
      if (!el.bar) { el.bar = $('sl-fill'); el.now = $('sl-now'); el.pct = $('sl-pct'); el.bg = $('sl-bg'); }
      if (!el.bar) return;
      var pct = Math.min(100, Math.round(got / total * 100));
      el.bar.style.clipPath = 'inset(' + (88 - pct * .76) + '%% 0 0 0)';   // the bird fills 14%% to 86%% of its box
      el.pct.textContent = pct + '%%';
      if (!finished) el.bg.style.filter = 'blur(' + Math.round(38 - pct * .22) + 'px) brightness(' + (.5 + pct * .002).toFixed(2) + ') saturate(1.2)';
      if (nowText) el.now.textContent = nowText;
    }
    var byFile = {};
    A.forEach(function (a) { byFile[a.f] = a; });
    function next(f) { for (var i = 0; i < A.length; i++) if (!seen[A[i].f] && A[i].f !== f) return A[i]; return null; }
    window.__SL = {
      done: function (f) {
        f = String(f || '').replace(/^.*?((css|js)\/[^?#]+).*$/, '$1');
        var a = byFile[f]; if (!a || seen[f]) return;
        seen[f] = 1; got += a.b; gd[a.g] += a.b;
        var n = next(f);
        render(n ? n.l : 'Finishing up');
      },
      set: function (k) { if (state[k] === 1) return; state[k] = 1; if (k === 'fonts') got += FONT_B; if (k === 'wallpaper') got += 60000; render(); maybeFinish(); },
      finish: finish
    };
    // downloads finish (in parallel) well before the scripts run: count each one as it lands, so the bar moves during the wait
    try {
      new PerformanceObserver(function (list) {
        list.getEntries().forEach(function (e) { var m = /\/((css|js)\/[^?#]+)/.exec(e.name); if (m) __SL.done(m[1]); });
      }).observe({ type: 'resource', buffered: true });
    } catch (e) { }
    function maybeFinish() { if (state.fonts && state.wallpaper && window.__SL_dcl) finish(); }
    function finish() {
      if (finished) return; finished = true;
      state.desktop = 1; got = total; render('Ready');
      // let the bar reach the end, then two frames so the desktop is drawn underneath before the loader fades
      setTimeout(function () { requestAnimationFrame(function () { requestAnimationFrame(function () {
        var root = document.documentElement;
        root.className = root.className.replace(/\bsl-loading\b/, '').trim() + ' sl-enter';
        var l = $('halcyon-loader'); if (l) { el.bg.style.filter = ''; l.classList.add('sl-out'); setTimeout(function () { l.remove(); }, 900); }
        setTimeout(function () { root.className = root.className.replace(/\bsl-enter\b/, '').trim(); }, 1400);
      }); }); }, 260);
    }
    document.addEventListener('DOMContentLoaded', function () {
      window.__SL_dcl = 1;
      render('Starting desktop');
      var fonts = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('200 100px "Halcyon Clock"'), document.fonts.ready]) : Promise.resolve();
      Promise.race([fonts, new Promise(function (r) { setTimeout(r, 2500); })]).then(function () { __SL.set('fonts'); });
      setTimeout(function () { __SL.set('wallpaper'); }, 2500);   // a background that can't draw (no WebGL) never blocks the desktop
      if (window.__HALCYON_WP_READY) __SL.set('wallpaper');
    });
    setTimeout(finish, 20000);   // never stuck behind the loader
  })();
  </script>
<!-- halcyon-loader:end -->'''
BODY = r'''<!-- halcyon-loader:start -->
  <div id="halcyon-loader" role="progressbar" aria-label="Loading Halcyon">
    <div class="sl-bg" id="sl-bg"></div>
    <div class="sl-box"><div class="sl-logo"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M2.500 8.400 10.100 6.700C11.200 4.700 13.200 3.500 15.500 3.500c3.300 0 5.900 2.600 5.900 5.900 0 5.500-4.700 8.700-9.600 11.300.6-2.600.4-4.600-.6-6.300-.9-1.600-1.400-3-1.200-4.400L2.500 8.400ZM15.600 6.700a1.150 1.150 0 1 0 0 2.300 1.150 1.150 0 0 0 0-2.300Z"/></svg><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class="sl-fill" id="sl-fill"><path fill-rule="evenodd" d="M2.500 8.400 10.100 6.700C11.200 4.700 13.200 3.500 15.500 3.500c3.300 0 5.900 2.600 5.900 5.900 0 5.500-4.700 8.700-9.600 11.300.6-2.600.4-4.600-.6-6.300-.9-1.600-1.400-3-1.200-4.400L2.500 8.400ZM15.600 6.700a1.150 1.150 0 1 0 0 2.300 1.150 1.150 0 0 0 0-2.300Z"/></svg></div><div class="sl-title">Halcyon</div><div class="sl-now"><span id="sl-now">Loading</span><span id="sl-pct">0%</span></div></div>
  </div>
  <script>__SL_bg(); document.querySelectorAll('link[rel=stylesheet][href^="css/"]').forEach(function (l) { if (l.sheet) __SL.done(l.getAttribute('href')); });</script>
<!-- halcyon-loader:end -->'''

wps = {m[0]: [m[1], m[2]] for m in re.findall(r"id: '([\w-]+)'.*?kind: 'video', acc: '(#\w+)'.*?pos: '([^']+)'", open(os.path.join(ROOT, 'js/07-wallpaper.js'), encoding='utf-8').read())}
head = HEAD % {'wps': json.dumps(wps, separators=(',', ':')), 'font': font, 'assets': json.dumps(assets, separators=(',', ':')), 'fontb': FONT_B}
s = s.replace('  <link rel="stylesheet" href="css/00-fonts.css">', head + '\n  <link rel="stylesheet" href="css/00-fonts.css">', 1)
s = s.replace('<body>', '<body>\n' + BODY, 1)
s = re.sub(r'<link rel="stylesheet" href="(css/[^"]+)">', lambda m: '<link rel="stylesheet" href="%s" onload="__SL.done(this.getAttribute(\'href\'))">' % m.group(1), s)
s = re.sub(r'(<script src="(js/[^"]+)"></script>)', lambda m: m.group(1) + "<script>__SL.done('%s')</script>" % m.group(2), s)
# Google Fonts must never hold the page (or the loader) up: load it without blocking
# version.json: a hash of every file the page uses. js/41-update.js compares its id with the copy online to notice an update.
files = {}
for d, dirs, names in os.walk(ROOT):
    dirs[:] = [x for x in dirs if x not in ('firebase', 'licenses') and not x.startswith('.')]
    for n in names:
        f = os.path.relpath(os.path.join(d, n), ROOT).replace(os.sep, '/')
        if f in ('index.html', 'version.json') or n.startswith('.') or re.search(r'\.(md|txt|py)$', n, re.I): continue
        b = open(os.path.join(d, n), 'rb').read(); files[f] = [hashlib.sha256(b).hexdigest()[:32], len(b)]
build = hashlib.sha256((s + json.dumps(files, sort_keys=True)).encode()).hexdigest()[:16]
s = s.replace('<head>', '<head>\n<script>window.__HAL_BUILD = "%s";</script>' % build, 1)
files['index.html'] = [hashlib.sha256(s.encode()).hexdigest()[:32], len(s.encode())]
version = re.search(r"const VERSION = '([^']+)'", open(os.path.join(ROOT, 'js/33-shell.js'), encoding='utf-8').read()).group(1)
json.dump({'id': build, 'version': version, 'files': dict(sorted(files.items()))}, open(os.path.join(ROOT, 'version.json'), 'w', encoding='utf-8', newline='\n'), separators=(',', ':'))
open(P, 'w', encoding='utf-8', newline='\n').write(s)
print(len(assets), 'assets,', sum(a['b'] for a in assets) // 1024, 'KB')
