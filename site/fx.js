// Small GPU compositor shared by the playbox and the feature tabs: two video frames, a transition between them,
// a colour grade per clip, a green-screen key and one overlay (titles). Plain WebGL, no library.
import { GRADE_SRC } from './looks.js';

export const TRANS = ['None', 'Cross Dissolve', 'Dip to Black', 'Whip Pan Left', 'Zoom Blur', 'Iris Round', 'Clock Wipe', 'Glitch', 'Pixelate', 'Slide Up', 'Blinds', 'Light Leak', 'Swirl', 'Barn Doors', 'Diagonal Wipe', 'Squeeze', 'Diamond'];
const VS = 'attribute vec2 p; varying vec2 u; void main(){ u = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';
const FS = `precision highp float;
uniform sampler2D tA, tB, tT, tG; uniform vec4 mA, mB; uniform vec2 aA, aB, aG, res; uniform vec4 gA[4], gB[4]; uniform int kind; uniform float k, time, over, wipe; uniform vec4 key, eA, eB, pip, pip2, pkey, crop; uniform vec2 aP, aT; uniform int blend; varying vec2 u;     // e: blur, pixelate, glow, posterize
float n1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
int side; // which clip look() reads
vec2 place(vec2 p, vec4 m, vec2 fit){ p -= .5; p.x *= res.x / res.y; float c = cos(m.w), s = sin(m.w); p = mat2(c, -s, s, c) * p; p.x *= res.y / res.x; p = (p - m.yz) / m.x; return p * fit + .5; }
vec2 mir(vec2 p){ return 1. - abs(1. - mod(p, 2.)); }
vec3 A(vec2 p){ return texture2D(tA, mir(place(p, mA, aA))).rgb; }
vec3 B(vec2 p){ return texture2D(tB, mir(place(p, mB, aB))).rgb; }
vec3 tap(vec2 p){ vec4 e = side == 0 ? eA : eB; if (e.y > 0.) { vec2 g = vec2(res.x / res.y, 1.) * mix(150., 9., sqrt(e.y)); p = (floor(p * g) + .5) / g; } return side == 0 ? A(p) : B(p); }
vec3 raw(vec2 p){
  vec4 e = side == 0 ? eA : eB; vec3 c = tap(p);
  if (e.x + e.z > 0.) {                                         // blur and glow share one spiral of samples
    vec3 s = vec3(0.), h = vec3(0.); float R = max(e.x * .075, e.z * .05), j = n1(p * 91.7) * 6.283;
    for (int i = 0; i < 28; i++) { float f = (float(i) + .5) / 28., a = float(i) * 2.39996 + j; vec3 q = tap(p + vec2(cos(a) * res.y / res.x, sin(a)) * sqrt(f) * R); s += q; h += max(q - .42, 0.) * (1.15 - f); }
    if (e.x > 0.) c = s / 28.; c += h / 28. * e.z * 5.;
  }
  if (e.w > 0.) { float n = mix(9., 2.5, e.w); c = floor(c * n + .5) / n; }
  return c;
}
vec3 look(vec2 p){
  float e = k * k * (3. - 2. * k), s = side == 0 ? 0. : 1., o = side == 0 ? k : 1. - k;
  if (kind == 3) { vec3 c = vec3(0.); float w = sin(k * 3.1416) * .22; float j = n1(p + time) - .5; for (int i = 0; i < 18; i++) { c += tap(vec2(p.x + (side == 0 ? e : e - 1.) * 1.6 + ((float(i) + j) / 17. - .5) * w, p.y)); } return c / 18.; }
  if (kind == 4) { vec3 c = vec3(0.); float w = o * o * .6, j = n1(p + time); for (int i = 0; i < 16; i++) { float f = .6 + (float(i) + j) / 26., z = side == 0 ? 1. - w * f : 1. + w * f; c += tap((p - .5) * z + .5); } return c / 16.; }
  if (kind == 7) { float h = sin(k * 3.1416), b = floor(p.y * 14. + floor(time * 18.) * 3.); vec2 q = p + vec2((n1(vec2(b, floor(time * 22.))) - .5) * .22 * h * step(.45, n1(vec2(b, 4.))), 0.); return vec3(raw(q + vec2(.018 * h, 0.)).r, raw(q).g, raw(q - vec2(.018 * h, 0.)).b); }
  if (kind == 8) { float h = sin(k * 3.1416), s2 = mix(400., 14., sqrt(h)); vec2 g = vec2(s2 * res.x / res.y, s2); return raw((floor(p * g) + .5) / g); }
  if (kind == 9) return raw(vec2(p.x, p.y - e + s));
  if (kind == 12) { vec2 q = p - .5; q.x *= res.x / res.y; float r = length(q), a = o * 5. * smoothstep(.9, 0., r); q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; q.x *= res.y / res.x; return raw(q + .5); }
  if (kind == 15) { float w = side == 0 ? 1. - e : e, x0 = side == 0 ? 0. : 1. - e; return raw(vec2((p.x - x0) / max(w, .001), p.y)); }
  return raw(p);
}
${GRADE_SRC}
float mask(){
  float e = k * k * (3. - 2. * k); vec2 q = u - .5; q.x *= res.x / res.y; float f = 2. / res.y;
  if (kind == 1 || kind == 11 || kind == 12) return e;
  if (kind == 2 || kind == 7 || kind == 8 || kind == 4) return smoothstep(.42, .58, k);
  if (kind == 3) return step(1. - e * 1.6 + .3 * (1. - e), u.x);
  if (kind == 5) return smoothstep(f, -f, length(q) - e * 1.05);
  if (kind == 6) return smoothstep(.004, -.004, fract(atan(q.x, q.y) / 6.28318 + 1.) - e * 1.01 + .003);
  if (kind == 9) return step(u.y, e);
  if (kind == 10) return step(fract(u.y * 9.), e);
  if (kind == 13) return step(abs(u.x - .5), e * .5);
  if (kind == 14) return smoothstep(.01, -.01, (u.x + 1. - u.y) * .5 - e * 1.02 + .01);
  if (kind == 15) return step(1. - e, u.x);
  if (kind == 16) return smoothstep(f, -f, abs(q.x) + abs(q.y) - e * 1.45);
  return step(.5, k);
}
float heart(vec2 p){ p.x = abs(p.x); if (p.y + p.x > 1.) return length(p - vec2(.25, .75)) - .35355; vec2 a = p - vec2(0., 1.), b = p - .5 * max(p.x + p.y, 0.); return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y); }
float star(vec2 p, float r){ vec2 k1 = vec2(.809017, -.587785), k2 = vec2(-k1.x, k1.y); p.x = abs(p.x); p -= 2. * max(dot(k1, p), 0.) * k1; p -= 2. * max(dot(k2, p), 0.) * k2; p.x = abs(p.x); p.y -= r; vec2 ba = .45 * vec2(-k1.y, k1.x) - vec2(0., 1.); float h = clamp(dot(p, ba) / dot(ba, ba), 0., r); return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y); }
vec2 chroma(vec3 s){ return vec2(dot(s, vec3(-.169, -.331, .5)), dot(s, vec3(.5, -.419, -.081))); }
vec4 over_(vec2 p){                                             // second track: a picture with a shape, border, key and tilt. pip = x, y, width, shape; pip2 = tilt, border, corner, shadow
  vec2 q = p - pip.xy; q.x *= res.x / res.y; float cs = cos(pip2.x), sn = sin(pip2.x); q = mat2(cs, -sn, sn, cs) * q; float w = pip.z * .5 * res.x / res.y, f = 1.6 / res.y, d; vec2 h = vec2(w, pip.w < .5 || pip.w > 3.5 ? w * .5625 : w);
  if (pip.w < .5) { float r = pip2.z * h.y; vec2 z = abs(q) - h + r; d = length(max(z, 0.)) + min(max(z.x, z.y), 0.) - r; }
  else if (pip.w < 1.5) d = length(q) - w; else if (pip.w < 2.5) d = heart(q / (w * 1.66) + vec2(0., .56)) * w * 1.66; else if (pip.w < 3.5) d = star(q, w * 1.08); else d = max(abs(q.x) - h.x, abs(q.y) - h.y);
  float sh = pip2.w > 0. && d > 0. ? pip2.w * .6 * smoothstep(.09, 0., d) : 0.; vec2 t = q / (2. * h) * aP + .5; vec3 s = texture2D(tG, clamp(t, 0., 1.)).rgb; float a = smoothstep(f, -f, d);
  if (pkey.x > 0.) { a *= smoothstep(pkey.x, pkey.x + pkey.w + .001, distance(chroma(s), chroma(vec3(0., pkey.y, pkey.z)))); s.g = min(s.g, max(s.r, s.b)); }
  if (pip2.y > 0.) s = mix(s, vec3(.165, 1., .596), smoothstep(-pip2.y - f, -pip2.y + f, d));
  return vec4(s * a, max(a, sh));
}
vec3 mixin(vec3 c, vec3 s){
  if (blend == 1) return c * s; if (blend == 2) return 1. - (1. - c) * (1. - s); if (blend == 3) return mix(2. * c * s, 1. - 2. * (1. - c) * (1. - s), step(.5, c));
  if (blend == 4) return abs(c - s); if (blend == 5) return mix(c * (s + .5), sqrt(max(c, 0.)) * (.35 + s * .85), step(.5, s)); if (blend == 6) return min(vec3(1.), c / max(1. - s, .02)); if (blend == 7) return c + s - 2. * c * s; if (blend == 8) return max(c, s); return s;
}
void main(){
  float m = kind == 0 ? step(.5, k) : mask(); vec3 a = vec3(0.), b = vec3(0.);
  if (m < 1.) { side = 0; a = grade(gA[0], gA[1], gA[2], gA[3], u, res, time); if (u.x < wipe) a = A(u); }
  if (m > 0.) { side = 1; b = grade(gB[0], gB[1], gB[2], gB[3], u, res, time); }
  vec3 c = mix(a, b, m);
  if (key.x > 0.) {                                             // chroma key: distance to green in colour space, soft edge, green spill removed
    vec3 s = A(u); vec2 uv = vec2(dot(s, vec3(-.169, -.331, .5)), dot(s, vec3(.5, -.419, -.081))), g = vec2(dot(vec3(0., key.y, key.z), vec3(-.169, -.331, .5)), dot(vec3(0., key.y, key.z), vec3(.5, -.419, -.081)));
    float al = smoothstep(key.x, key.x + key.w + .001, distance(uv, g)); s.g = min(s.g, mix(s.g, max(s.r, s.b), .9)); c = mix(texture2D(tG, mir((u - .5) * aG + .5)).rgb, s, al);
  }
  if (kind == 2) c *= smoothstep(0., .42, abs(k - .5) );
  if (kind == 11) c += vec3(1., .48, .16) * sin(k * 3.1416) * smoothstep(1.1, 0., distance(u, vec2(k * 1.6 - .3, .7))) * 1.3;
  if (blend > 0) c = mix(c, mixin(clamp(c, 0., 1.), texture2D(tG, mir((u - .5) * aG + .5)).rgb), pip2.y);
  else if (pip.z > 0.) { vec4 o = over_(u); c = c * (1. - o.a) + o.rgb; }
  vec4 t = texture2D(tT, (u - .5) * aT + .5); c = mix(c, t.rgb / max(t.a, .001), t.a * over);
  if (crop.z > 0.) { vec2 q = abs(u - .5) - crop.xy; float px = 1.5 / res.y, e = max(q.x * res.x / res.y, q.y); c = mix(c, vec3(.022, .028, .032), smoothstep(-px, px, e) * crop.z); c = mix(c, vec3(.165, 1., .596), smoothstep(px * 2.5, px, abs(e)) * crop.z * crop.w); }
  gl_FragColor = vec4(c, 1.);
}`;

export function createFx(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); if (!gl) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {}, un = (n) => (U[n] ??= gl.getUniformLocation(pr, n));
  const tex = {}; ['tA', 'tB', 'tT', 'tG'].forEach((n, i) => { const t = tex[n] = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([10, 13, 15, i === 2 ? 0 : 255])); gl.uniform1i(un(n), i); });
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const Z = [0, 0, 0, 0], size = {}, ok = (v) => v && (v.readyState === undefined || v.readyState >= 2) && (v.videoWidth || v.naturalWidth || v.width);
  function put(n, src) { if (!ok(src)) return; gl.activeTexture(gl.TEXTURE0 + ['tA', 'tB', 'tT', 'tG'].indexOf(n)); if (n === 'tT') gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch { /* frame not ready */ } if (n === 'tT') gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); size[n] = (src.videoWidth || src.naturalWidth || src.width) / (src.videoHeight || src.naturalHeight || src.height); }
  const cover = (n, to) => { const r = (size[n] || 1.7778) / to; return r > 1 ? [1 / r, 1] : [1, r]; };      // fill the frame, crop the rest
  return {
    clear(cut) { gl.clearColor(.016, .02, .024, 1); if (cut) { gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.round(cut[0] * canvas.width), 0, Math.max(0, Math.round((cut[1] - cut[0]) * canvas.width)), canvas.height); } else gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); },
    gl, put,
    draw({ a, b, bg, text, mA = [1, 0, 0, 0], mB = [1, 0, 0, 0], gA, gB, kind = 0, k = 0, time = 0, over = 0, wipe = -1, key = Z, eA = Z, eB = Z, pip, blend = 0, amount = 1, crop = Z, rect, cut, hold }) {     // rect = part of the canvas to draw into, cut = columns to touch, both 0..1
      if (a && !hold) put('tA', a); if (b) put('tB', b); if (bg) put('tG', bg); if (text) put('tT', text);
      if (pip?.src) put('tG', pip.src); const W = canvas.width, H = canvas.height, R = rect ? [Math.round(rect[0] * W), Math.round(rect[1] * H), Math.round((rect[0] + rect[2]) * W) - Math.round(rect[0] * W), Math.round((rect[1] + rect[3]) * H) - Math.round(rect[1] * H)] : [0, 0, W, H], fit = (n) => cover(n, R[2] / R[3]);
      gl.viewport(...R); if (cut) { gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.round(cut[0] * W), 0, Math.max(0, Math.round((cut[1] - cut[0]) * W)), H); } else gl.disable(gl.SCISSOR_TEST); gl.uniform2f(un('res'), R[2], R[3]);
      gl.uniform4f(un('eA'), ...eA); gl.uniform4f(un('eB'), ...eB); gl.uniform4f(un('crop'), ...crop); gl.uniform1i(un('blend'), blend); const ta = R[2] / R[3] / (16 / 9); gl.uniform2f(un('aT'), ta > 1 ? ta : 1, ta > 1 ? 1 : 1 / ta);
      const S = pip ? pip.shape || 0 : 0; gl.uniform4f(un('pip'), ...(pip ? [pip.x, pip.y, pip.w, S] : Z)); gl.uniform4f(un('pip2'), ...(blend ? [0, amount, 0, 0] : pip ? [pip.rot || 0, pip.border || 0, pip.round ?? .06, pip.shadow || 0] : Z)); gl.uniform4f(un('pkey'), ...(pip?.key || Z)); if (pip) gl.uniform2f(un('aP'), ...cover('tG', S > 0 && S < 4 ? 1 : 16 / 9));
      gl.uniform2f(un('aA'), ...fit('tA')); gl.uniform2f(un('aB'), ...fit('tB')); gl.uniform2f(un('aG'), ...fit('tG')); gl.uniform4f(un('mA'), ...mA); gl.uniform4f(un('mB'), ...mB);
      gl.uniform4fv(un('gA'), gA.flat()); gl.uniform4fv(un('gB'), (gB || gA).flat()); gl.uniform1i(un('kind'), kind); gl.uniform1f(un('k'), k); gl.uniform1f(un('time'), time % 10); gl.uniform1f(un('over'), over); gl.uniform1f(un('wipe'), wipe); gl.uniform4f(un('key'), ...key);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
/* ---------- moves, as [scale, x, y, rotation] at 0..1 of the clip ---------- */
const ez = (t) => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const MOVES = {
  None: () => [1, 0, 0, 0],
  'Zoom In': (p) => [1 + .35 * ez(p), 0, 0, 0],
  'Zoom Out': (p) => [1.35 - .35 * ez(p), 0, 0, 0],
  'Pan Left': (p) => [1.22, .1 - .2 * ez(p), 0, 0],
  'Pop In': (p, t) => { const a = Math.min(1, t / .45) - 1; return [1 + (1 + 2.7 * a * a * a + 1.7 * a * a - 1) * .55 + .0001, 0, 0, 0].map((v, i) => (i ? v : Math.max(1, 1.55 - (1 + 2.7 * a * a * a + 1.7 * a * a) * .55))); },
  'Medium shot': () => [1.3, 0, 0, 0],
  'Close-up': () => [1.9, .06, -.05, 0],
  'Dutch tilt': () => [1.35, 0, 0, .09],
  'Handheld': (p, t) => [1.12, Math.sin(t * 1.7) * .018 + Math.sin(t * 3.1) * .008, Math.cos(t * 2.1) * .016, Math.sin(t * 1.3) * .012],
  Shake: (p, t) => [1.08, Math.sin(t * 41) * .012, Math.cos(t * 53) * .014, Math.sin(t * 37) * .009],
};

/* ---------- effects: strength 0..1 to [blur, pixelate, glow, posterize] and [grain, scanlines, rgb split, vignette] ---------- */
export const EFFECTS = {
  None: () => [[0, 0, 0, 0], [0, 0, 0, 0]],
  'Gaussian Blur': (a) => [[a * .8, 0, 0, 0], [0, 0, 0, 0]], Pixelate: (a) => [[0, a, 0, 0], [0, 0, 0, 0]], Glow: (a) => [[0, 0, a, 0], [0, 0, 0, 0]], Posterize: (a) => [[0, 0, 0, a], [0, 0, 0, 0]],
  'RGB Split': (a) => [[0, 0, 0, 0], [0, 0, a * 6, 0]], Grain: (a) => [[0, 0, 0, 0], [a * 1.6, 0, 0, 0]], Scanlines: (a) => [[0, 0, 0, 0], [0, a * 1.4, 0, 0]], Vignette: (a) => [[0, 0, 0, 0], [0, 0, 0, a * 1.5]],
};
export const BLENDS = ['Normal', 'Multiply', 'Screen', 'Overlay', 'Difference', 'Soft Light', 'Color Dodge', 'Exclusion', 'Lighten'];

/* ---------- titles: the editor's presets, redrawn on a canvas ---------- */
export const TITLES = ['Title', 'Neon', 'Outline', 'Caption', 'Typewriter', 'Glitch Title', 'Bounce Title', 'Tracking In'];
export function createTitler() {
  const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720; const tx = canvas.getContext('2d');
  return { canvas, draw(T, x) {
  const p = x - T.s, e = T.s + T.d - x, q = clamp(p / .5, 0, 1), o = clamp(e / .35, 0, 1), g = tx, s = T.style; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 1280, 720); g.shadowBlur = 0; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '0px';
  let str = T.text || ' ', size = 130, y = 360; const F = (w, z, f = 'Space Grotesk') => { let k = z; g.font = `${w} ${k}px "${f}",sans-serif`; while (g.measureText(str).width > 1140 && k > 30) { k -= 6; g.font = `${w} ${k}px "${f}",sans-serif`; } return k; };
  g.globalAlpha = Math.min(1, q * 1.6) * o; g.translate(640, y);
  if (s === 'Neon') { F(700, 140); const fl = p < .7 && Math.sin(p * 70) > .2 ? .35 : 1; g.globalAlpha *= fl; g.shadowColor = '#ff2bd6'; g.shadowBlur = 46; g.fillStyle = '#ffd6f7'; for (let i = 0; i < 3; i++) g.fillText(str, 0, 0); }
  else if (s === 'Outline') { F(700, 160); g.lineWidth = 5; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.strokeText(str, 0, 0); g.save(); g.beginPath(); g.rect(-640, -120, 1280 * clamp((p - .4) / .8, 0, 1), 240); g.clip(); g.fillStyle = '#fff'; g.fillText(str, 0, 0); g.restore(); }
  else if (s === 'Caption') { const k = F(600, 54), w = g.measureText(str).width; g.translate(0, 236 + (1 - q) * 30); g.fillStyle = 'rgba(0,0,0,.72)'; g.beginPath(); g.roundRect(-w / 2 - 28, -k * .85, w + 56, k * 1.7, 14); g.fill(); g.fillStyle = '#fff'; g.fillText(str, 0, 2); }
  else if (s === 'Typewriter') { F(500, 82, 'JetBrains Mono'); const w = g.measureText(str).width, n = Math.floor(p * 16); g.globalAlpha = o; g.textAlign = 'left'; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 18; g.fillText(str.slice(0, n) + (p % .8 < .45 ? '_' : ''), -w / 2, 0); }
  else if (s === 'Glitch Title') { F(700, 130, 'JetBrains Mono'); const j = Math.sin(p * 31) > .55 || p < .4 ? 14 : 3; g.globalCompositeOperation = 'lighter'; for (const [c, d] of [['#ff0044', -j], ['#00ff9f', 0], ['#2266ff', j]]) { g.fillStyle = c; g.fillText(str, d, Math.sin(p * 90 + d) * j * .2); } g.globalCompositeOperation = 'source-over'; }
  else if (s === 'Bounce Title') { const a = q - 1, b = 1 + 2.9 * a * a * a + 1.9 * a * a; g.scale(b, b); g.rotate((1 - q) * -.12); F(700, 180); g.lineWidth = 16; g.lineJoin = 'round'; g.strokeStyle = '#10151a'; g.strokeText(str, 0, 0); g.fillStyle = '#ffe14d'; g.fillText(str, 0, 0); }
  else if (s === 'Tracking In') { g.letterSpacing = (4 + 46 * (1 - Math.min(1, p / 1.4)) ** 2) + 'px'; F(500, 104); g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 24; g.fillText(str, 0, 0); }
  else { F(700, 150); g.translate(0, (1 - q) * 24); g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 30; g.fillText(str, 0, 0); }
} };
}

export const loadVideo = (src) => { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = src; return v; };
