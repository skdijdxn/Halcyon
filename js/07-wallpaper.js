
window.HalcyonWallpaper = (() => {
  'use strict';

  // kind 'video': wallpapers/<id>/ holds 720.mp4 up to its max (a few go to 2160.mp4, which is 4K), a poster, a thumbnail and a short preview. js/36-wallpapers.js plays them.
  // light: a mostly white picture, so it's darkened a little to keep the clock and icons readable
  // acc + tint: the colours used when the colour setting is "Match wallpaper"
  const PRESETS = [
    { id: 'neon-m4', name: 'Neon M4', kind: 'video', acc: '#35dba6', tint: '#081214', pos: '44% 50%', max: 1440, preview: 'url(wallpapers/neon-m4/thumb.webp) center/cover' },
    { id: 'city-rain', name: 'City Rain', kind: 'video', acc: '#8fb4e0', tint: '#0b0f16', pos: '50% 50%', max: 1080, preview: 'url(wallpapers/city-rain/thumb.webp) center/cover' },
    { id: 'the-void', name: 'The Void', kind: 'video', acc: '#9c8bff', tint: '#0c0a1b', pos: '62% 40%', max: 1440, preview: 'url(wallpapers/the-void/thumb.webp) center/cover' },
    { id: 'crystal-crown', name: 'Crystal Crown', kind: 'video', acc: '#a9d3e6', tint: '#0d1013', pos: '54% 50%', max: 1440, preview: 'url(wallpapers/crystal-crown/thumb.webp) center/cover' },
    { id: 'silent-blade', name: 'Silent Blade', kind: 'video', acc: '#ececec', tint: '#0b0b0c', pos: '66% 40%', max: 1440, preview: 'url(wallpapers/silent-blade/thumb.webp) center/cover' },
    { id: 'royal-blue', name: 'Royal Blue', kind: 'video', acc: '#7fa4ff', tint: '#0f121b', pos: '68% 40%', max: 1440, preview: 'url(wallpapers/royal-blue/thumb.webp) center/cover' },
    { id: 'midnight-alley', name: 'Midnight Alley', kind: 'video', acc: '#ff74b1', tint: '#140d14', pos: '60% 30%', max: 1440, preview: 'url(wallpapers/midnight-alley/thumb.webp) center/cover' },
    { id: 'sunset-beach', name: 'Sunset Beach', kind: 'video', acc: '#ff93b9', tint: '#1b1020', pos: '58% 30%', max: 1440, preview: 'url(wallpapers/sunset-beach/thumb.webp) center/cover' },
    { id: 'clockwork-nightmare', name: 'Clockwork Nightmare', kind: 'video', acc: '#e9bd68', tint: '#170d08', pos: '68% 30%', max: 1080, preview: 'url(wallpapers/clockwork-nightmare/thumb.webp) center/cover' },
    { id: 'hold-on', name: 'Hold On', kind: 'video', acc: '#f6d25c', tint: '#0d1320', pos: '46% 40%', max: 2160, preview: 'url(wallpapers/hold-on/thumb.webp) center/cover' },
    { id: 'moon-goddess', name: 'Moon Goddess', kind: 'video', acc: '#dccfc2', tint: '#0d0b0b', pos: '55% 40%', max: 1080, preview: 'url(wallpapers/moon-goddess/thumb.webp) center/cover' },
    { id: 'sweet-dango', name: 'Sweet Dango', kind: 'video', acc: '#6fd8c2', tint: '#0f151c', pos: '42% 30%', max: 2160, preview: 'url(wallpapers/sweet-dango/thumb.webp) center/cover' },
    { id: 'phoenix', name: 'Phoenix', kind: 'video', acc: '#ff8d60', tint: '#0f151b', pos: '42% 30%', max: 1440, preview: 'url(wallpapers/phoenix/thumb.webp) center/cover' },
    { id: 'claret', name: 'Claret', kind: 'video', acc: '#ff6152', tint: '#170909', pos: '46% 35%', max: 1080, preview: 'url(wallpapers/claret/thumb.webp) center/cover' },
    { id: 'crash-fever', name: 'Crash Fever', kind: 'video', acc: '#b8a0ff', tint: '#131120', pos: '57% 30%', max: 1080, light: true, preview: 'url(wallpapers/crash-fever/thumb.webp) center/cover' },
  ];

  const VERT = `attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;

  const FRAG = `
    precision highp float;
    uniform vec2 u_res;
    uniform float u_time;
    uniform int u_mode;
    uniform vec2 u_mouse;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }

    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0, a = 0.52;
      mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
      for (int i = 0; i < 4; i++) { v += a * noise(p); p = rot * p * 2.02; a *= 0.5; }
      return v;
    }

    mat2 rot2(float a) {
      float c = cos(a), s = sin(a);
      return mat2(c, -s, s, c);
    }

    float sdRoundBox(vec2 p, vec2 b, float r) {
      vec2 q = abs(p) - b + r;
      return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    }

    float sdRing(vec2 p, float r, float th) {
      return abs(length(p) - r) - th;
    }

    float sdCapsule(vec2 p, vec2 a, vec2 b, float r) {
      vec2 pa = p - a, ba = b - a;
      float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
      return length(pa - ba * h) - r;
    }

    vec3 renderKineticShapes(vec2 p, float t) {
      // Deep luminous obsidian studio backdrop
      vec3 col = mix(vec3(0.025, 0.032, 0.052), vec3(0.058, 0.072, 0.112), smoothstep(-0.85, 0.9, p.y * 0.65 - p.x * 0.35));

      // Subtle atmospheric aurora wash behind the shapes
      vec2 w1 = vec2(sin(t * 0.28) * 0.42, cos(t * 0.22) * 0.26);
      vec2 w2 = vec2(cos(t * 0.24 + 2.1) * 0.48, sin(t * 0.31 + 1.4) * 0.28);
      col += vec3(0.11, 0.16, 0.29) * exp(-dot(p - w1, p - w1) * 2.4) * 0.62;
      col += vec3(0.16, 0.11, 0.26) * exp(-dot(p - w2, p - w2) * 2.1) * 0.48;

      float px = 1.5 / min(u_res.x, u_res.y);

      // Shape 1: Large floating frosted glass sphere (back-left)
      vec2 c1 = vec2(-0.46 + sin(t * 0.36) * 0.14, 0.14 + cos(t * 0.29) * 0.11);
      float d1 = length(p - c1) - 0.30;
      float fill1 = smoothstep(px * 3.0, -px * 3.0, d1);
      float rim1 = exp(-abs(d1) * 26.0);
      vec2 n1 = normalize(p - c1 + 1e-4);
      float spec1 = pow(max(dot(n1, normalize(vec2(-0.55, 0.72))), 0.0), 6.0);
      vec3 s1Col = mix(vec3(0.08, 0.11, 0.19), vec3(0.26, 0.34, 0.52), 0.35 + 0.65 * spec1);
      col = mix(col, s1Col, fill1 * 0.58) + vec3(0.52, 0.64, 0.88) * rim1 * 0.26;

      // Shape 2: Rotating beveled rounded prism (right-center)
      vec2 c2 = vec2(0.38 + cos(t * 0.31) * 0.13, -0.06 + sin(t * 0.27) * 0.12);
      vec2 p2 = rot2(t * 0.19 + 0.4) * (p - c2);
      float d2 = sdRoundBox(p2, vec2(0.24, 0.17), 0.062);
      float fill2 = smoothstep(px * 2.2, -px * 2.2, d2);
      float rim2 = exp(-abs(d2) * 42.0);
      float grad2 = clamp(0.5 + p2.y * 2.1 - p2.x * 0.8, 0.0, 1.0);
      vec3 s2Col = mix(vec3(0.07, 0.085, 0.135), vec3(0.24, 0.29, 0.42), grad2);
      col = mix(col, s2Col, fill2 * 0.66) + vec3(0.75, 0.82, 0.96) * rim2 * 0.34;
      col += vec3(0.25, 0.38, 0.65) * exp(-max(d2, 0.0) * 7.5) * 0.22;

      // Shape 3: Crisp luminous orbital ring sweeping across center
      vec2 c3 = vec2(sin(t * 0.22 + 1.0) * 0.18, cos(t * 0.25) * 0.12);
      vec2 p3 = rot2(-t * 0.14) * (p - c3);
      p3.y *= 1.45;
      float d3 = sdRing(p3, 0.44, 0.0085);
      float ringFill = smoothstep(px * 2.5, -px * 1.5, d3);
      float ringGlow = exp(-max(d3, 0.0) * 28.0);
      col += vec3(0.72, 0.79, 0.94) * ringFill * 0.42 + vec3(0.36, 0.48, 0.76) * ringGlow * 0.22;

      // Shape 4: Floating glass capsule pill (top-right / drifting)
      vec2 c4 = vec2(0.14 + sin(t * 0.42 + 2.4) * 0.22, 0.30 + cos(t * 0.35 + 0.6) * 0.09);
      vec2 p4 = rot2(-0.52 + sin(t * 0.25) * 0.25) * (p - c4);
      float d4 = sdCapsule(p4, vec2(-0.16, 0.0), vec2(0.16, 0.0), 0.052);
      float fill4 = smoothstep(px * 2.0, -px * 2.0, d4);
      float rim4 = exp(-abs(d4) * 52.0);
      vec3 s4Col = mix(vec3(0.10, 0.12, 0.20), vec3(0.32, 0.36, 0.50), clamp(0.5 + p4.y * 5.0, 0.0, 1.0));
      col = mix(col, s4Col, fill4 * 0.62) + vec3(0.84, 0.88, 0.98) * rim4 * 0.36;

      // Shape 5: Foreground dark glass orb with sharp specular crescent (bottom-left)
      vec2 c5 = vec2(-0.22 + cos(t * 0.38 + 3.1) * 0.16, -0.28 + sin(t * 0.33 + 1.2) * 0.10);
      float d5 = length(p - c5) - 0.165;
      float fill5 = smoothstep(px * 1.8, -px * 1.8, d5);
      float rim5 = exp(-abs(d5) * 58.0);
      vec2 n5 = normalize(p - c5 + 1e-4);
      float spec5 = pow(max(dot(n5, normalize(vec2(0.62, 0.78))), 0.0), 10.0);
      vec3 s5Col = mix(vec3(0.05, 0.06, 0.10), vec3(0.28, 0.33, 0.46), spec5 * 0.85);
      col = mix(col, s5Col, fill5 * 0.78) + vec3(0.88, 0.92, 1.0) * rim5 * (0.22 + 0.55 * spec5);

      // Shape 6: Small sharp drifting diamond prism
      vec2 c6 = vec2(-0.56 + sin(t * 0.47 + 4.0) * 0.10, -0.14 + cos(t * 0.41) * 0.14);
      vec2 p6 = rot2(0.785 + t * 0.35) * (p - c6);
      float d6 = sdRoundBox(p6, vec2(0.065, 0.065), 0.016);
      float fill6 = smoothstep(px * 2.0, -px * 2.0, d6);
      float rim6 = exp(-abs(d6) * 60.0);
      col = mix(col, vec3(0.18, 0.22, 0.32), fill6 * 0.55) + vec3(0.82, 0.86, 0.98) * rim6 * 0.42;

      return col;
    }

    vec3 renderAurora(vec2 p, float t) {
      // deep night sky, a touch lighter near the horizon
      vec3 col = mix(vec3(0.010, 0.014, 0.032), vec3(0.028, 0.036, 0.078), smoothstep(0.9, -0.9, p.y));
      float ts = t * 0.06;
      // three soft aurora ribbons with vertical "curtain" streaks
      for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float y0 = 0.26 - fi * 0.17 + 0.09 * sin(p.x * 1.25 + ts * 2.2 + fi * 1.9) + 0.10 * (fbm(vec2(p.x * 1.4 + fi * 3.1, ts + fi)) - 0.5);
        float d = p.y - y0;
        float core = exp(-d * d * (46.0 - fi * 9.0));
        float curtain = exp(-max(d, 0.0) * (3.2 + fi)) * smoothstep(-0.05, 0.02, d) * 0.55;
        float streak = 0.45 + 0.55 * fbm(vec2(p.x * 9.0 + fi * 5.0 + ts * 1.5, fi * 2.0));
        vec3 c = i == 0 ? vec3(0.16, 0.78, 0.70) : (i == 1 ? vec3(0.40, 0.36, 0.95) : vec3(0.92, 0.50, 0.30));
        col += c * (core * 0.42 + curtain * 0.30) * streak * (1.0 - fi * 0.22);
      }
      // twinkling stars, mostly in the upper sky
      vec2 sp = p * 24.0;
      vec2 cell = floor(sp);
      float h = hash(cell);
      if (h > 0.962) {
        vec2 o = vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5;
        float sd = length(fract(sp) - 0.5 - o * 0.6);
        float tw = 0.55 + 0.45 * sin(t * (0.8 + h * 2.6) + h * 50.0);
        col += vec3(0.82, 0.86, 1.0) * smoothstep(0.07, 0.0, sd) * tw * 0.65 * smoothstep(-0.35, 0.55, p.y);
      }
      // faint mist near the bottom
      col += vec3(0.05, 0.07, 0.13) * smoothstep(-0.2, -0.9, p.y) * (0.6 + 0.4 * fbm(p * 2.0 + ts));
      return col;
    }

    // amber street lamps in fog: one near lamp, two far ones, drifting haze, and a wet road that holds the light
    vec3 renderVapor(vec2 p, float t) {
      float ts = t * 0.05;
      float ar = u_res.x / min(u_res.x, u_res.y);
      vec3 amber = vec3(1.0, 0.62, 0.24);
      vec3 ember = vec3(0.78, 0.27, 0.09);
      vec3 col = mix(vec3(0.030, 0.023, 0.026), vec3(0.075, 0.046, 0.036), smoothstep(-0.55, 0.6, p.y));
      float fog = fbm(vec2(p.x * 1.15 - ts * 1.6, p.y * 1.7 + ts * 0.5));
      float fog2 = fbm(vec2(p.x * 2.3 + ts * 2.1, p.y * 3.2 - ts) + 7.3);
      vec2 lamp = vec2(ar * 0.205, 0.37);
      float d = length((p - lamp) * vec2(1.0, 1.12));
      float glow = exp(-d * 2.7);
      float cone = smoothstep(0.62, 0.0, abs(p.x - lamp.x) / (0.16 + max(lamp.y - p.y, 0.0) * 0.95)) * smoothstep(0.02, -0.12, p.y - lamp.y) * exp(-max(lamp.y - p.y, 0.0) * 1.7);
      col += mix(ember, amber, glow) * glow * (0.42 + 0.62 * fog);
      col += amber * cone * (0.10 + 0.34 * fog2);
      col += vec3(1.0, 0.80, 0.56) * exp(-d * d * 900.0) * 0.9 + amber * exp(-d * 19.0) * 0.5;
      for (int i = 0; i < 2; i++) {
        float fi = float(i);
        vec2 l2 = vec2(-ar * (0.16 + fi * 0.22), 0.13 - fi * 0.075);
        float e = length(p - l2);
        col += amber * (exp(-e * (8.0 + fi * 5.0)) * (0.20 - fi * 0.07) * (0.5 + fog) + exp(-e * e * (5000.0 + fi * 9000.0)) * 0.75);
      }
      // road: stretched reflections broken by slow ripples
      float road = smoothstep(-0.20, -0.30, p.y);
      float rip = noise(vec2(p.x * 7.0, p.y * 58.0 + t * 0.35)) * 0.6 + noise(vec2(p.x * 19.0 + 3.0, p.y * 120.0 - t * 0.5)) * 0.4;
      float rx = exp(-pow((p.x - lamp.x) * 3.1, 2.0)) + 0.42 * exp(-pow((p.x + ar * 0.16) * 7.0, 2.0)) + 0.22 * exp(-pow((p.x + ar * 0.38) * 9.0, 2.0));
      col = mix(col, col * 0.42, road);
      col += amber * road * rx * smoothstep(0.32, 0.95, rip + 0.22) * 0.34 * exp((p.y + 0.24) * 1.6);
      // keep the lamp's hue when it gets brighter than the screen can show
      float m = max(col.r, max(col.g, col.b)) + 1e-4;
      return col * (1.0 - exp(-m * 1.25)) / m;
    }

    // calm water at dusk: broad folded waves, warm at the top, each with a soft lit crest and its own shadow
    vec3 renderBay(vec2 p, float t) {
      float ts = t * 0.045;
      vec3 col = mix(vec3(0.90, 0.42, 0.36), vec3(0.98, 0.66, 0.42), smoothstep(0.12, 0.62, p.y + p.x * 0.12));
      col = mix(col, vec3(0.62, 0.34, 0.60), smoothstep(0.34, -0.02, p.y + p.x * 0.10) * 0.85);
      for (int i = 0; i < 6; i++) {
        float k = float(i);
        float y = 0.255 - k * 0.150
          + sin(p.x * (1.15 + k * 0.13) + k * 1.75 + ts * (1.3 + k * 0.22)) * (0.115 - k * 0.006)
          + sin(p.x * (2.30 - k * 0.11) - k * 0.90 - ts * 1.7) * 0.038 + p.x * (0.10 - k * 0.035);
        float d = y - p.y;
        col *= 1.0 - 0.34 * exp(-max(-d, 0.0) * 15.0) * step(d, 0.0);
        float u = k / 5.0;
        vec3 lit = mix(vec3(0.42, 0.44, 0.82), vec3(0.05, 0.24, 0.52), smoothstep(0.0, 0.8, u));
        vec3 deep = mix(vec3(0.16, 0.25, 0.62), vec3(0.015, 0.060, 0.170), smoothstep(0.0, 0.9, u));
        vec3 body = mix(lit, deep, smoothstep(0.0, 0.30, d));
        body += vec3(0.98, 0.62, 0.48) * exp(-max(d, 0.0) * 34.0) * (0.36 - 0.30 * u) * (0.55 + 0.45 * sin(p.x * 1.4 + k * 1.2 + ts));
        body += vec3(0.10, 0.42, 0.62) * exp(-max(d, 0.0) * 9.0) * 0.20;
        col = mix(col, body, smoothstep(-0.0022, 0.0022, d));
      }
      return col * 0.92;
    }

    vec3 renderContours(vec2 p, float t) {
      float h = fbm(p * 1.35 + vec2(t * 0.012, -t * 0.008)) + 0.5 * fbm(p * 0.7 - t * 0.006 + 4.0);
      float v = h * 15.0;
      float w = 0.055 + 0.02 * h;
      float f = abs(fract(v) - 0.5);
      float line = smoothstep(w + 0.05, w, 0.5 - f);
      float major = step(3.5, mod(floor(v + 0.5), 5.0));
      vec3 base = mix(vec3(0.022, 0.036, 0.040), vec3(0.060, 0.098, 0.096), smoothstep(0.35, 1.05, h));
      return base + vec3(0.36, 0.72, 0.64) * line * (0.09 + 0.20 * major);
    }

    vec3 renderNebula(vec2 p, float t) {
      float ts = t * 0.018;
      vec2 q = vec2(fbm(p * 1.1 + ts), fbm(p * 1.1 - ts + 5.2));
      float a = fbm(p * 1.5 + q * 1.7 + ts), b = fbm(p * 2.4 - q * 1.2 + 9.0);
      vec3 col = mix(vec3(0.012, 0.013, 0.032), vec3(0.09, 0.12, 0.34), smoothstep(0.25, 0.75, a));
      col += vec3(0.56, 0.16, 0.38) * pow(smoothstep(0.24, 0.80, b * a * 1.9), 1.5) * 0.60;
      col += vec3(0.95, 0.62, 0.40) * pow(smoothstep(0.48, 0.88, a), 2.2) * 0.40;
      for (int i = 0; i < 2; i++) {
        vec2 sp = p * (19.0 + float(i) * 21.0) + float(i) * 13.0;
        vec2 cell = floor(sp);
        float h = hash(cell);
        if (h > 0.94) {
          vec2 o = vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5;
          float sd = length(fract(sp) - 0.5 - o * 0.6);
          col += vec3(0.86, 0.88, 1.0) * smoothstep(0.075, 0.0, sd) * (0.6 + 0.4 * sin(t * (0.5 + h) + h * 60.0)) * 0.8;
        }
      }
      return col;
    }

    void main() {
      vec2 p = (gl_FragCoord.xy - 0.5 * u_res.xy) / min(u_res.x, u_res.y);
      float t = u_time;
      vec3 col = vec3(0.03);
      if (u_mode == 8) {
        col = renderBay(p, t);
      } else if (u_mode == 5) {
        col = renderVapor(p, t);
      } else if (u_mode == 6) {
        col = renderContours(p, t);
      } else if (u_mode == 7) {
        col = renderNebula(p, t);
      } else if (u_mode == 4) {
        col = renderAurora(p, t);
      } else if (u_mode == 3) {
        col = renderKineticShapes(p, t);
      } else if (u_mode == 0) {
        float ts = t * 0.16;
        vec2 q = vec2(fbm(p * 1.45 + vec2(ts * 0.6, -ts * 0.35)), fbm(p * 1.45 + vec2(-ts * 0.4, ts * 0.5) + 4.2));
        float f = fbm(p * 1.7 + 1.65 * q + vec2(ts * 0.22, -ts * 0.18));
        float ridge = smoothstep(0.32, 0.86, sin(f * 7.2 + p.x * 1.6 - ts * 0.8) * 0.5 + 0.5);
        col = mix(vec3(0.03, 0.035, 0.048), vec3(0.11, 0.145, 0.21), smoothstep(0.18, 0.78, f)) + vec3(0.36, 0.43, 0.55) * pow(ridge, 3.6) * 0.42;
      } else if (u_mode == 1) {
        float ts = t * 0.16;
        float acc = 0.0;
        for (int i = 0; i < 4; i++) {
          float fi = float(i), yOff = -0.22 + fi * 0.14;
          float w = sin(p.x * (2.2 + fi * 0.65) + ts * (1.1 - fi * 0.18) + fbm(vec2(p.x * 1.5, ts * 0.4 + fi)) * 1.8) * (0.09 - fi * 0.012);
          acc += smoothstep(0.018, -0.02, p.y - (yOff + w)) * (0.18 + fi * 0.05) + exp(-abs(p.y - (yOff + w)) * 38.0) * 0.11;
        }
        col = mix(vec3(0.04, 0.07, 0.11), vec3(0.02, 0.028, 0.042), smoothstep(-0.3, 0.7, p.y)) + vec3(0.09, 0.18, 0.27) * acc;
      } else {
        float ts = t * 0.16;
        vec2 q = vec2(fbm(p * 1.3 + ts * 0.35), fbm(p * 1.3 - ts * 0.28 + 2.7));
        float f = fbm(p * 1.9 + q * 1.5);
        float sheen = pow(sin((p.x * 2.4 + p.y * 1.1) + f * 6.0 - ts) * 0.5 + 0.5, 4.0);
        col = mix(vec3(0.028, 0.03, 0.036), vec3(0.135, 0.145, 0.165), smoothstep(0.2, 0.85, f)) + vec3(0.46, 0.49, 0.54) * sheen * 0.26;
      }
      // soft light that follows the cursor, and a gentle vignette
      vec2 m = (u_mouse - 0.5 * u_res.xy) / min(u_res.x, u_res.y);
      col += (u_mode == 5 ? vec3(0.95, 0.55, 0.25) : vec3(0.30, 0.40, 0.85)) * exp(-dot(p - m, p - m) * 9.0) * 0.055;
      col *= 1.0 - 0.38 * dot(p * 0.72, p * 0.72);
      float grain = (hash(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) / 170.0;
      gl_FragColor = vec4(max(col + grain, 0.0), 1.0);
    }
  `;

  let uMouse = null, mouseX = -9999, mouseY = -9999, mTargetX = -9999, mTargetY = -9999;
  window.addEventListener('pointermove', e => { mTargetX = e.clientX; mTargetY = e.clientY; if (mouseX < -9000) { mouseX = mTargetX; mouseY = mTargetY; } }, { passive: true });
  let gl = null, prog = null, uRes, uTime, uMode, glRaf = 0, glRunning = false, activeMode = 3, glBound = false;
  let pausedByOverlay = false, lastDrawMs = 0;
  const startTime = performance.now();

  function maxDpr() {
    const eco = window.HalcyonState?.get?.('stage')?.eco !== false;
    return Math.min(window.devicePixelRatio || 1, eco ? 1.0 : 1.5);
  }

  function resizeCanvas() {
    if (!gl) return;
    const dpr = maxDpr();
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (gl.canvas.width !== w || gl.canvas.height !== h) {
      gl.canvas.width = w;
      gl.canvas.height = h;
    }
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
  }

  function initWebGL(canvas) {
    if (gl) { resizeCanvas(); return true; }
    gl = canvas.getContext('webgl', { antialias: false, depth: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return false;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) { gl = null; return false; }
    prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    uRes = gl.getUniformLocation(prog, 'u_res');
    uTime = gl.getUniformLocation(prog, 'u_time');
    uMode = gl.getUniformLocation(prog, 'u_mode');
    uMouse = gl.getUniformLocation(prog, 'u_mouse');
    resizeCanvas();
    if (!glBound) { glBound = true; window.addEventListener('resize', resizeCanvas); }
    return true;
  }

  function glLoop(now) {
    if (!glRunning || !gl) return;
    glRaf = requestAnimationFrame(glLoop);
    if (document.hidden || pausedByOverlay || window.__programRunning || document.body.classList.contains('has-fullscreen-win')) return;

    const eco = window.HalcyonState?.get?.('stage')?.eco !== false;
    const minInterval = eco ? 32 : 16;
    if (now - lastDrawMs < minInterval) return;
    lastDrawMs = now;
    gl.uniform2f(uRes, gl.canvas.width, gl.canvas.height);
    gl.uniform1f(uTime, (now - startTime) * 0.001);
    gl.uniform1i(uMode, activeMode);
    mouseX += (mTargetX - mouseX) * 0.08; mouseY += (mTargetY - mouseY) * 0.08;
    const dpr = gl.canvas.width / Math.max(1, window.innerWidth);
    gl.uniform2f(uMouse, mouseX * dpr, (window.innerHeight - mouseY) * dpr);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!window.__HALCYON_WP_READY) { window.__HALCYON_WP_READY = 1; window.__SL?.set?.('wallpaper'); }
  }

  function startShader(canvas, mode) {
    activeMode = mode;
    if (!initWebGL(canvas)) return false;
    canvas.hidden = false;
    if (!glRunning) { glRunning = true; glRaf = requestAnimationFrame(glLoop); }
    return true;
  }

  function stopShader(canvas) {
    glRunning = false;
    if (glRaf) cancelAnimationFrame(glRaf);
    glRaf = 0;
    if (canvas) canvas.hidden = true;
  }

  function setPaused(p) {
    pausedByOverlay = !!p;
    window.HalcyonVideo?.sync();
  }

  // uploads live in IndexedDB (localStorage is far too small for photos and videos)
  const idb = () => window.HalcyonMoved('halcyon-wallpaper').then(() => new Promise((res, rej) => {
    const r = indexedDB.open('halcyon-wallpaper', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('f');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  async function storeUpload(blob) {
    const db = await idb();
    await new Promise((res, rej) => { const t = db.transaction('f', 'readwrite'); t.objectStore('f').put(blob, 'cur'); t.oncomplete = res; t.onerror = () => rej(t.error); });
    return 'idb:' + Date.now();
  }
  async function loadUpload() {
    const db = await idb();
    return new Promise((res, rej) => { const r = db.transaction('f').objectStore('f').get('cur'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  }

  // what glass shows: the wallpaper, already blurred. An upload gets one made here; a picture from another site can't be read, so it's plain tint.
  const setGlass = (img, pos) => { const r = document.documentElement.style; r.setProperty('--glass-wp', img || 'none'); r.setProperty('--glass-pos', pos || '50% 50%'); };
  async function glassFrom(blob) {
    try {
      let src; if (blob.type.startsWith('video/')) { src = document.createElement('video'); src.muted = true; src.src = URL.createObjectURL(blob); await new Promise((r, j) => { src.onloadeddata = r; src.onerror = j; }); } else src = await createImageBitmap(blob);
      const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d'), w = src.videoWidth || src.width, h = src.videoHeight || src.height, k = Math.max(360 / w, 220 / h); g.filter = 'blur(9px) saturate(1.4)'; g.drawImage(src, (320 - w * k) / 2, (180 - h * k) / 2, w * k, h * k); return `url(${c.toDataURL('image/jpeg', .7)})`;
    } catch { return ''; }
  }

  let customKey = '', customUrl = '';
  function apply(wallpaperId, customSrc) {
    const isCustom = wallpaperId === 'custom' && !!customSrc;
    if (isCustom && customKey === customSrc) return;   // already showing: don't restart a video because some other setting changed
    customKey = isCustom ? customSrc : '';
    if (customUrl) { URL.revokeObjectURL(customUrl); customUrl = ''; }
    if (isCustom && customSrc.startsWith('idb:')) {
      loadUpload().then(b => {
        if (customKey !== customSrc) return;
        if (!b) { paint(PRESETS[0].id); return; }
        customUrl = URL.createObjectURL(b); glassFrom(b).then(u => { if (customKey === customSrc) setGlass(u); });
        paint('custom', customUrl, b.type.startsWith('video/'));
      }).catch(() => paint(PRESETS[0].id));
      return;
    }
    paint(wallpaperId, customSrc);
  }

  function paint(wallpaperId, customSrc, forceVid) {
    const bgEl = document.getElementById('wallpaper-bg');
    const glCanvas = document.getElementById('wallpaper-canvas');
    const vidEl = document.getElementById('wallpaper-video');
    if (!bgEl || !glCanvas || !vidEl) return;

    const stopVideo = () => { vidEl.pause(); vidEl.hidden = true; vidEl.removeAttribute('src'); };

    if (wallpaperId === 'custom' && customSrc) {
      window.HalcyonVideo?.hide(); setGlass('');
      stopShader(glCanvas);
      bgEl.style.background = '';
      const isVid = forceVid !== undefined ? forceVid : /\.(mp4|webm|ogg)(\?|$)/i.test(customSrc) || customSrc.startsWith('data:video/') || customSrc.startsWith('blob:');
      if (isVid) {
        bgEl.style.backgroundImage = '';
        vidEl.src = customSrc; vidEl.hidden = false; vidEl.play().catch(() => { });
      } else {
        stopVideo();
        bgEl.style.backgroundImage = `url("${customSrc.replace(/"/g, '\\"')}")`;
      }
      window.__HALCYON_WP_READY = 1; window.__SL?.set?.('wallpaper');
      return;
    }

    const preset = PRESETS.find(p => p.id === wallpaperId) || PRESETS[0];
    stopVideo(); setGlass(preset.kind === 'video' ? `url("${new URL(`glass/${preset.id}.webp`, document.baseURI).href}")` : '', preset.pos);
    if (preset.kind === 'video' && window.HalcyonVideo) { stopShader(glCanvas); window.HalcyonVideo.show(preset); return; }
    window.HalcyonVideo?.hide();
    bgEl.style.background = '';
    if (preset.kind === 'still') { stopShader(glCanvas); bgEl.style.background = preset.preview; window.__HALCYON_WP_READY = 1; window.__SL?.set?.('wallpaper'); return; }
    if (!startShader(glCanvas, preset.shaderMode)) { bgEl.style.background = preset.preview; window.__HALCYON_WP_READY = 1; window.__SL?.set?.('wallpaper'); }
  }

  return { PRESETS, apply, setPaused, get covered() { return pausedByOverlay; }, resizeCanvas, storeUpload };
})();

