// Halcyon Stage, part 1: light around the edge of the screen that follows the music. © Itsuki's Chat Hub.
// Four thin strips are drawn along the edges, never the whole screen. Each look is a few lines of shader below; the small shapes come from one sheet of pictures.
window.HalcyonLights = (() => {
  'use strict';
  const LOOKS = [
    ['comet', 'Comet', 'One light racing around', 150], ['duo', 'Duo', 'Two lights passing each other', 150], ['breathe', 'Breathe', 'Swells with the beat', 170], ['molten', 'Molten', 'Slow liquid edge', 150], ['waves', 'Waves', 'A ring for every beat', 230],
    ['beads', 'Beads', 'A string of small lamps', 60], ['caption', 'Caption', 'The lyrics run around the screen', 70], ['aurora', 'Aurora', 'Curtains of colour', 260], ['drift', 'Drift', 'Big soft patches of light', 300], ['haze', 'Haze', 'Coloured smoke', 260],
    ['flames', 'Flames', 'Fire from every side', 210], ['storm', 'Storm', 'Lightning on the beat', 170], ['rain', 'Rain', 'Falling streaks', 190], ['glow', 'Fireflies', 'Wandering sparks', 60],
    ['hearts', 'Hearts', 'Float in from the edge', 90], ['bubbles', 'Bubbles', 'Rise and fade', 90], ['stars', 'Stars', 'Twinkle inwards', 90], ['notes', 'Notes', 'Little music notes', 90], ['wings', 'Butterflies', 'Flutter by', 90], ['petals', 'Petals', 'Fall down the sides', 90], ['confetti', 'Confetti', 'A party', 90], ['snow', 'Snow', 'Quiet snowfall', 90], ['fireworks', 'Fireworks', 'Bursts on the beat', 90]
  ].map(([id, name, sub, reach]) => ({ id, name, sub, reach }));
  const PLACES = [['all', 'All around'], ['bottom', 'Bottom'], ['top', 'Top'], ['corners', 'Corners']].map(([id, name]) => ({ id, name }));
  const byId = id => LOOKS.find(l => l.id === id) || LOOKS[0];

  const HEAD = `precision highp float;
uniform vec2 R; uniform float T, K, G, B, E, P, A, S, Q; uniform vec3 X, Y; uniform vec4 H; uniform sampler2D W;
float h1(float n){ return fract(sin(n * 91.345) * 47453.545); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.13); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float cloud(vec2 p){ return ns(p) * .55 + ns(p * 2.1 + 7.) * .3 + ns(p * 4.3 + 19.) * .15; }
float where(vec2 p){ if (Q < .5) return 1.; if (Q < 1.5) return smoothstep(.55, .8, p.y / R.y); if (Q < 2.5) return smoothstep(.45, .2, p.y / R.y); vec2 c = min(p, R - p); return smoothstep(460., 160., length(c)); }
`;
  const VS = 'attribute vec2 a; uniform vec2 R; varying vec2 p; void main(){ p = a; gl_Position = vec4(a.x / R.x * 2. - 1., 1. - a.y / R.y * 2., 0, 1); }';
  // d: how far in from the edge. s: how far along it, clockwise from the top left. L: all the way round.
  const EDGE = `varying vec2 p; float d, s, L;
void edge(){ float r = 40.; vec2 c = p - R * .5, h = R * .5 - r, q = abs(c) - h; float arc = 1.5708 * r, w = 2. * h.x, v = 2. * h.y; L = 2. * (w + v) + 4. * arc;
  d = max(0., r - length(max(q, 0.)) - min(max(q.x, q.y), 0.)); bool cx = q.x > 0., cy = q.y > 0.;
  if (cx && cy) { if (c.y < 0. && c.x > 0.) s = w + atan(c.x - h.x, -c.y - h.y) * r; else if (c.x > 0.) s = w + arc + v + atan(c.y - h.y, c.x - h.x) * r; else if (c.y > 0.) s = 2. * w + 2. * arc + v + atan(-c.x - h.x, c.y - h.y) * r; else s = 2. * w + 3. * arc + 2. * v + atan(-c.y - h.y, -c.x - h.x) * r; }
  else if (q.x > q.y) s = c.x > 0. ? w + arc + c.y + h.y : 2. * w + 3. * arc + v + h.y - c.y;
  else s = c.y < 0. ? c.x + h.x : w + 2. * arc + v + h.x - c.x; }
float line(float w){ return exp(-d * d / (w * w)) + G * .55 * exp(-d / (w * 2.6)); }
void main(){ edge(); vec3 c = X; float a = 0., w = K * (.75 + B * .7); LOOK
  a = clamp(a, 0., 1.4) * A * where(p); vec3 z9 = c * a; gl_FragColor = vec4(z9, clamp(max(z9.r, max(z9.g, z9.b)), 0., 1.)); }`;
  const BODY = {
    comet: 'float b = fract(P - s / L), q = exp((b - 1.) * L / 42.), t = max(exp(-b * 5.), q); a = line(w * (.55 + t)) * (t + .1); c = mix(mix(X, Y, smoothstep(0., .45, b) * (1. - q)), vec3(1), max(exp(-b * 60.), q * q) * .75);',
    duo: 'float b = fract(P - s / L), e = fract(P + s / L), i = exp((b - 1.) * L / 42.), j = exp((e - 1.) * L / 42.), t = max(exp(-b * 7.), i), u = max(exp(-e * 7.), j); a = line(w * (.55 + max(t, u))) * (t + u + .07); c = mix(X, Y, u / (t + u + .001)); c = mix(c, vec3(1), .8 * max(max(exp(-b * 70.), i * i), max(exp(-e * 70.), j * j)));',
    breathe: 'float o = .5 + .5 * sin(T * 1.3); a = line(w * (.7 + .5 * o + B)) * (.55 + .3 * o + .5 * B); c = mix(X, Y, .5 + .5 * sin(s / L * 12.566 + T * .4));',
    molten: 'float n = cloud(vec2(s / 95., T * .3)), z = w * (.35 + 2.1 * n); a = smoothstep(z, z * .45, d) + G * .5 * exp(-max(d - z, 0.) / 26.); c = mix(X, Y, smoothstep(.3, .7, cloud(vec2(s / 160. + 9., T * .2 - d / 60.)))); c += .3 * smoothstep(z, z * .2, d) * n;',
    waves: 'a = line(w * .5) * .5; vec4 z = (vec4(d) - H * 190.) / (9. + H * 14.); vec4 g = exp(-z * z) * exp(-H * 2.4) * step(vec4(0.), H); a += dot(g, vec4(1)); c = mix(X, Y, clamp(d / 130., 0., 1.));',
    beads: 'float n = floor(L / 24.), z = L / n, i = floor(s / z); vec2 q = vec2(s - (i + .5) * z, d - 11.); float on = .25 + .75 * smoothstep(.35, .8, ns(vec2(i * .22 - T * 2.4, T * .5)) + B * .3); float l = length(q); a = (smoothstep(6.5, 4., l) + G * .8 * exp(-l / 8.)) * on; c = mix(X, Y, .5 + .5 * sin(i * .35 - T)); c = mix(c, vec3(1), smoothstep(4., 0., l) * .55 * on);',
    caption: 'float z = 34., v = (d - 6.) / z; vec4 m = v > 0. && v < 1. ? texture2D(W, vec2(fract((s - T * 52.) / 2048.), v)) : vec4(0); a = m.a * 1.2 + line(w * .5) * .35; c = mix(X, Y, .5 + .5 * sin(s / L * 12.566)); c = mix(c, vec3(1), m.a * .7);',
    aurora: 'float n = cloud(vec2(s / 210. + T * .06, T * .12)), z = 60. + 190. * n * (.7 + .5 * E); float ray = .55 + .45 * ns(vec2(s / 17. + n * 6., T * .5)); a = exp(-d / z * 2.2) * ray * (.55 + .5 * n + .3 * B) + line(w * .3) * .3; c = mix(X, Y, clamp(d / z + n * .5 - .1, 0., 1.));',
    drift: 'float f = 0., g = 0.; for (int i = 0; i < 5; i++) { float k = float(i), q = fract(h1(k + 3.) + T * (.012 + .01 * h1(k)) * (h1(k + 8.) > .5 ? 1. : -1.)) * L, u = abs(s - q); u = min(u, L - u); float z = 170. + 130. * h1(k + 5.), b = exp(-(u * u) / (z * z) - d * d / (z * z * .32)); f += b; g += b * h1(k + 11.); } a = f * (.6 + .35 * B); c = mix(X, Y, clamp(g / max(f, .001), 0., 1.));',
    haze: 'float n = cloud(p / 150. + vec2(T * .09, -T * .05) + cloud(p / 260. - T * .04)); a = smoothstep(.28, .85, n) * exp(-d / 95.) * (1.25 + .6 * B); c = mix(X, Y, smoothstep(.35, .7, cloud(p / 210. + 5. - T * .03)));',
    flames: 'float n = cloud(vec2(s / 44., d / 62. - T * 1.5)), z = 46. + 58. * E + 40. * B, f = n * 1.15 - d / z; a = smoothstep(.0, .5, f) * .9; c = mix(Y, X, smoothstep(.0, .4, f)); c = mix(c, vec3(1., .96, .88), smoothstep(.45, .95, f));',
    storm: 'a = line(w * .4) * .22; for (int i = 0; i < 4; i++) { float t = i == 0 ? H.x : i == 1 ? H.y : i == 2 ? H.z : H.w; if (t < 0. || t > .7) continue; float k = floor((T - t) * 7.) + float(i) * 31., m = h1(k) * L, u = abs(s - m); u = min(u, L - u); float o = 16. + 86. * cloud(vec2(s / 34. + k, k)) + 16. * ns(vec2(s / 6., k)), z = abs(d - o), f = exp(-t * 7.) * (.6 + .4 * sin(t * 90.)) * smoothstep(420., 120., u); a += (exp(-z / 1.7) * 1.5 + G * exp(-z / 15.) * .6) * f; } c = mix(X, vec3(1), clamp(a - .35, 0., .85));',
    rain: 'float n = floor(p.x / 9.), u = h1(n), y = fract(p.y / (150. + 160. * u) - T * (.8 + 1.1 * u) + u * 9.); a = pow(y, 7.) * smoothstep(1., .97, y) * smoothstep(1.3, .2, abs(fract(p.x / 9.) * 9. - 4.5)) * exp(-d / 80.) * 1.5 + line(w * .35) * .3; c = mix(X, Y, u);',
    glow: 'a = line(w * .4) * .28; c = X;'
  };
  for (const l of LOOKS) if (!BODY[l.id]) BODY[l.id] = 'a = line(w * .45) * .42; c = mix(X, Y, .5 + .5 * sin(s / L * 6.283 + T * .3));';

  // small pictures. mode 0 comes in from the edge, 1 falls down, 2 bursts, 3 wanders along the edge
  const SHAPE = { dot: 0, hearts: 1, bubbles: 2, stars: 3, notes: 4, wings: 5, petals: 6, confetti: 7 }, KIND = { hearts: [1, 0, 54, 34], bubbles: [2, 0, 58, 36], stars: [3, 0, 60, 30], notes: [4, 0, 50, 34], wings: [5, 0, 34, 40], petals: [6, 1, 90, 26], confetti: [7, 1, 130, 17], snow: [0, 1, 190, 17], fireworks: [0, 2, 220, 15], glow: [0, 3, 80, 26] };
  const PV = HEAD + `attribute vec4 a; attribute float n; uniform float M, Z, F; varying float al, ro, fl; varying vec3 co;
void main(){ float life = fract(T * (.05 + .07 * a.y) + a.z), t = 0.; vec2 q; al = sin(life * 3.1416);
  if (M < .5) { float e = a.x * (R.x + R.y) * 2., i = 6. + life * (70. + 90. * a.w); vec2 v; if (e < R.x) { q = vec2(e, i); } else if (e < R.x + R.y) { q = vec2(R.x - i, e - R.x); } else if (e < 2. * R.x + R.y) { q = vec2(2. * R.x + R.y - e, R.y - i); } else { q = vec2(i, 2. * (R.x + R.y) - e); } q += vec2(sin(T * (.7 + a.y) + a.z * 40.), cos(T * (.6 + a.w) + a.x * 40.)) * 11.; }
  else if (M < 1.5) { float y = fract(T * (.035 + .06 * a.y) + a.z); q = vec2(a.x * R.x + sin(T * (.5 + a.y) + a.w * 30.) * 26., y * (R.y + 60.) - 30.); vec2 m = min(q, R - q); al = exp(-max(min(m.x, q.y), 0.) / 90.) * 1.1; }
  else if (M < 2.5) { float g = mod(n, 4.); t = g < .5 ? H.x : g < 1.5 ? H.y : g < 2.5 ? H.z : H.w; float k = floor((T - t) * 5. + .5) + g * 17.; vec2 c = vec2(h1(k) * R.x, mix(60., 150., h1(k + 2.))); if (h1(k + 4.) > .55) c.y = R.y - c.y - 60.; float w = a.x * 6.2832, u = 40. + 110. * a.y; q = c + vec2(cos(w), sin(w)) * u * (1. - exp(-t * 3.2)) + vec2(0., 60. * t * t); al = t < 0. || t > 2. ? 0. : exp(-t * 1.9) * 1.3; }
  else { float e = fract(a.x + T * (.006 + .01 * a.y) * (a.w > .5 ? 1. : -1.)) * 2. * (R.x + R.y), i = 20. + 34. * (.5 + .5 * sin(T * (.6 + a.z) + a.w * 20.)); if (e < R.x) q = vec2(e, i); else if (e < R.x + R.y) q = vec2(R.x - i, e - R.x); else if (e < 2. * R.x + R.y) q = vec2(2. * R.x + R.y - e, R.y - i); else q = vec2(i, 2. * (R.x + R.y) - e); al = .25 + .75 * pow(.5 + .5 * sin(T * (1.4 + 2. * a.y) + a.z * 50.), 3.); }
  al *= A * where(q) * (1.15 + .4 * B); co = mix(X, Y, a.w); if (F > 6.5) co = mix(co, vec3(h1(n), h1(n + 1.), h1(n + 2.)), .45); co = mix(co, vec3(1), F < .5 ? .45 : .28);
  ro = F < .5 || (F > 1.5 && F < 2.5) ? 0. : sin(T * (.6 + a.y) + a.z * 30.) * (M > .5 ? 3. : .5); fl = F > 4.5 && F < 5.5 ? .35 + .65 * abs(sin(T * 7. + a.z * 20.)) : F > 6.5 ? cos(T * (2. + 3. * a.y) + a.x * 20.) : 1.;
  gl_PointSize = Z * (.55 + .75 * a.y) * S * (1. + B * .15) * 1.42; gl_Position = vec4(q.x / R.x * 2. - 1., 1. - q.y / R.y * 2., 0, 1); }`;
  const PF = `precision highp float; uniform sampler2D W; uniform float F; varying float al, ro, fl; varying vec3 co;
void main(){ vec2 q = (gl_PointCoord - .5) * 1.42; float c = cos(ro), s = sin(ro); q = mat2(c, -s, s, c) * q; q.x /= abs(fl) < .12 ? .12 : abs(fl); if (max(abs(q.x), abs(q.y)) > .5) discard; float m = min(1., texture2D(W, vec2((F + q.x + .5) / 8., q.y + .5)).a * al); gl_FragColor = vec4(co * m, F < .5 ? m * .3 : m); }`;
  function sheet() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d'), at = (i, f) => { g.save(); g.translate(i * 64 + 32, 32); f(); g.restore(); }; g.fillStyle = g.strokeStyle = '#fff';
    at(0, () => { const r = g.createRadialGradient(0, 0, 0, 0, 0, 30); r.addColorStop(0, '#fff'); r.addColorStop(.25, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-32, -32, 64, 64); });
    at(1, () => { g.beginPath(); g.moveTo(0, 24); g.bezierCurveTo(-34, 2, -26, -24, -11, -22); g.bezierCurveTo(-4, -21, 0, -14, 0, -10); g.bezierCurveTo(0, -14, 4, -21, 11, -22); g.bezierCurveTo(26, -24, 34, 2, 0, 24); g.fill(); });
    at(2, () => { g.globalAlpha = .22; g.beginPath(); g.arc(0, 0, 25, 0, 7); g.fill(); g.globalAlpha = 1; g.lineWidth = 2.6; g.beginPath(); g.arc(0, 0, 25, 0, 7); g.stroke(); g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 17, 3.6, 4.5); g.stroke(); });
    at(3, () => { g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 8 : 28, w = i * Math.PI / 4; g.lineTo(Math.sin(w) * r, -Math.cos(w) * r); } g.fill(); });
    at(4, () => { g.beginPath(); g.ellipse(-9, 17, 10, 7.5, -.35, 0, 7); g.fill(); g.fillRect(-3, -24, 4.500, 41); g.beginPath(); g.moveTo(-3, -26); g.quadraticCurveTo(6, -12, 18, -8); g.quadraticCurveTo(14, 2, 14, 6); g.quadraticCurveTo(14, -4, 1, -9); g.fill(); });
    at(5, () => { for (const k of [-1, 1]) { g.save(); g.scale(k, 1); g.beginPath(); g.moveTo(2, 0); g.bezierCurveTo(8, -30, 32, -28, 28, -10); g.bezierCurveTo(26, 0, 10, 2, 2, 2); g.fill(); g.globalAlpha = .75; g.beginPath(); g.moveTo(2, 3); g.bezierCurveTo(14, 2, 24, 8, 19, 18); g.bezierCurveTo(14, 26, 4, 14, 2, 6); g.fill(); g.restore(); } g.fillRect(-1.500, -10, 3, 26); });
    at(6, () => { g.rotate(.5); g.beginPath(); g.moveTo(0, -26); g.bezierCurveTo(22, -12, 16, 18, 0, 26); g.bezierCurveTo(-16, 18, -22, -12, 0, -26); g.fill(); });
    at(7, () => { g.fillRect(-13, -22, 26, 44); });
    return c;
  }

  // finds the beat in the bass: a hit is a jump over what the last second was like
  class Beat {
    constructor() { this.kick = 0; this.avg = 1; this.last = -9; this.hits = [-9, -9, -9, -9]; this.level = 0; this.phase = 0; }
    step(now, dt, m, sens, react, smooth) {
      const x = m.punch || 0; this.avg += (x - this.avg) * Math.min(1, dt * 1.2); this.level += (Math.max(0, Math.min(1, (m.decibels + 46) / 40)) - this.level) * Math.min(1, dt * 7);
      if (x > this.avg * (1.75 - sens * .75) && x > .5 && now - this.last > .23) { this.last = now; this.kick = 1; this.hits.unshift(now); this.hits.length = 4; }
      this.kick *= Math.exp(-dt / (.1 + smooth * .2)); this.phase = (this.phase + dt * (.05 + (this.level * .09 + this.kick * .22) * react)) % 1; return this.kick * react;
    }
  }

  // the two strongest colours of a cover that are clearly different from each other
  function palette(px) {
    const bins = Array.from({ length: 24 }, () => [0, 0, 0, 0]); let gray = [0, 0, 0, 0];
    for (let i = 0; i < px.length; i += 4) { const r = px[i], g = px[i + 1], b = px[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b), c = hi - lo; gray[0] += r; gray[1] += g; gray[2] += b; gray[3]++; if (c < 24 || hi < 40) continue; const h = hi === r ? ((g - b) / c + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4, w = (c / hi) * (c / 255) * hi, q = bins[Math.floor(h * 4) % 24]; q[0] += r * w; q[1] += g * w; q[2] += b * w; q[3] += w; }
    const order = bins.map((q, i) => [q[3], i]).sort((a, b) => b[0] - a[0]), vivid = ([r, g, b]) => { const hi = Math.max(r, g, b, 1), k = Math.max(1, 215 / hi), v = [r * k, g * k, b * k], lo = Math.min(...v), want = Math.max(...v) * .55; return v.map(x => Math.round(x - Math.max(0, lo - want) * (1 - (x - lo) / (Math.max(...v) - lo + 1)))); };
    if (order[0][0] < 40) { const m = gray.slice(0, 3).reduce((a, b) => a + b, 0) / 3 / (gray[3] || 1), v = Math.round(170 + m * .3); return [[v, v, Math.min(255, v + 10)], [Math.round(v * .72), Math.round(v * .76), Math.round(v * .9)]]; }
    const pick = i => vivid(bins[i].slice(0, 3).map(v => v / bins[i][3])), first = order[0][1], other = order.find(([w, i]) => { const d = Math.abs(i - first); return w > order[0][0] * .06 && Math.min(d, 24 - d) >= 3; }), a = pick(first);
    return [a, other ? pick(other[1]) : [a[2], a[0], a[1]].map((v, i) => Math.round(v * .55 + a[i] * .45))];
  }

  class Lights {
    constructor(canvas) { this.c = canvas; this.gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' }); this.ok = !!this.gl; this.beat = new Beat(); this.on = 0; this.made = {}; this.text = ''; this.t = 0; if (this.ok) this.start(); }
    start() { const g = this.gl; this.quads = g.createBuffer(); this.seeds = g.createBuffer(); const d = new Float32Array(260 * 5); for (let i = 0; i < 260; i++) { for (let k = 0; k < 4; k++) d[i * 5 + k] = Math.random(); d[i * 5 + 4] = i; } g.bindBuffer(g.ARRAY_BUFFER, this.seeds); g.bufferData(g.ARRAY_BUFFER, d, g.STATIC_DRAW); this.pics = this.tex(sheet(), false); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); }
    tex(src, wrap) { const g = this.gl, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, wrap ? g.REPEAT : g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return t; }
    program(name, vs, fs) {
      if (name in this.made) return this.made[name]; const g = this.gl, p = g.createProgram(); for (const [k, src] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) { const s = g.createShader(k); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) { console.warn('[stage light]', name, g.getShaderInfoLog(s)); return (this.made[name] = null); } g.attachShader(p, s); }
      g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) { console.warn('[stage light]', name, g.getProgramInfoLog(p)); return (this.made[name] = null); } const u = {}; for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i < n; i++) { const x = g.getActiveUniform(p, i).name; u[x] = g.getUniformLocation(p, x); } return (this.made[name] = { p, u });
    }
    say(text) { this.text = text || ''; }
    words() { if (this.shown === this.text) return; this.shown = this.text; const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 2048; c.height = 64; g.font = '700 38px Inter, system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; const one = this.text + '   \u2022   ', w = Math.max(1, g.measureText(one).width), n = Math.max(1, Math.round(2048 / w)), k = 2048 / (w * n); g.scale(k, 1); for (let i = 0; i < n; i++) g.fillText(one, i * w, 34); if (this.wt) this.gl.deleteTexture(this.wt); this.wt = this.tex(c, true); }
    // o: { look, place, thickness, glow, sparks, sensitivity, reaction, smooth, motion, c1, c2, eco }
    draw(dt, on, meter, o) {
      if (!this.ok || this.gl.isContextLost()) return; const g = this.gl, W = innerWidth, H = innerHeight, S = (o.eco ? .7 : 1) * Math.min(devicePixelRatio || 1, 1.25), look = byId(o.look), w = Math.round(W * S), h = Math.round(H * S);
      if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; } g.viewport(0, 0, w, h); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
      this.on += ((on ? 1 : 0) - this.on) * Math.min(1, dt * (on ? 3 : 9)); if (this.on < .01) return; if (o.motion !== 'still') this.t += dt;
      const kick = o.motion === 'music' ? this.beat.step(this.t, dt, meter, o.sensitivity, o.reaction, o.smooth) : 0; if (o.motion === 'flow') { this.beat.phase = (this.beat.phase + dt * .08) % 1; if (this.t - this.beat.hits[0] > 1.1) { this.beat.hits.unshift(this.t); this.beat.hits.length = 4; } }
      const ages = this.beat.hits.map(x => this.t - x), rgb = c => c.map(v => v / 255);
      const set = (u) => { g.uniform2f(u.R, W, H); const f = { T: this.t, K: 9 + o.thickness * 46, G: o.glow, B: kick, E: o.motion === 'music' ? this.beat.level : .5, P: this.beat.phase, A: this.on, S, Q: Math.max(0, PLACES.findIndex(x => x.id === o.place)) }; for (const k in f) if (u[k]) g.uniform1f(u[k], f[k]); if (u.X) g.uniform3fv(u.X, rgb(o.c1)); if (u.Y) g.uniform3fv(u.Y, rgb(o.c2)); if (u.H) g.uniform4fv(u.H, ages); if (u.W) g.uniform1i(u.W, 0); };
      const e = this.program(look.id, VS, HEAD + EDGE.replace('LOOK', BODY[look.id]));
      if (e) {
        g.useProgram(e.p); set(e.u); if (look.id === 'caption') { this.words(); g.bindTexture(g.TEXTURE_2D, this.wt); } const r = Math.min(look.reach + o.thickness * 60, W / 2, H / 2), q = (x, y, a, b) => [x, y, a, y, x, b, a, y, a, b, x, b]; g.bindBuffer(g.ARRAY_BUFFER, this.quads); g.bufferData(g.ARRAY_BUFFER, new Float32Array([...q(0, 0, W, r), ...q(0, H - r, W, H), ...q(0, r, r, H - r), ...q(W - r, r, W, H - r)]), g.DYNAMIC_DRAW);
        const a = g.getAttribLocation(e.p, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLES, 0, 24);
      }
      const kind = KIND[look.id]; if (kind) this.bits(set, ...kind, o.eco); if (o.sparks > .02 && !kind) this.bits(set, 0, 0, Math.round(o.sparks * 80), 12, o.eco);
    }
    bits(set, shape, mode, n, size, eco) { const g = this.gl, e = this.program('bits', PV, PF); if (!e) return; g.useProgram(e.p); set(e.u); g.uniform1f(e.u.M, mode); g.uniform1f(e.u.F, shape); g.uniform1f(e.u.Z, size); g.bindTexture(g.TEXTURE_2D, this.pics); g.bindBuffer(g.ARRAY_BUFFER, this.seeds); const a = g.getAttribLocation(e.p, 'a'), b = g.getAttribLocation(e.p, 'n'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 4, g.FLOAT, false, 20, 0); g.enableVertexAttribArray(b); g.vertexAttribPointer(b, 1, g.FLOAT, false, 20, 16); g.drawArrays(g.POINTS, 0, Math.min(260, Math.round(n * (eco ? .75 : 1)))); g.disableVertexAttribArray(b); }
    clear() { if (this.ok) { this.on = 0; this.gl.clearColor(0, 0, 0, 0); this.gl.clear(this.gl.COLOR_BUFFER_BIT); } }
  }
  return { LOOKS, PLACES, byId, palette, Lights };
})();
