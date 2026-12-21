import type { Clip } from '../types';
import { propAt } from './props';

/**
 * Color grading & stylize effects in one WebGL2 pass over a layer: exposure, vibrance,
 * shadows/highlights, fade, split toning, color pop, duotone, glow, sharpen, chromatic
 * aberration, grain, scanlines and posterize. Without WebGL2 the pass is skipped.
 */
export const GRADE_KEYS = [
  'exposure', 'vibrance', 'shadows', 'highlights', 'fade',
  'splitShHue', 'splitShAmt', 'splitHiHue', 'splitHiAmt',
  'popAmt', 'popHue', 'popRange', 'duoAmt', 'duoDarkHue', 'duoLightHue',
  'glow', 'sharpen', 'chroma', 'grain', 'scanlines', 'posterize',
];

/** Props that switch the pass on when non-zero (the hue/range props only shape the others). */
const ACTIVE = ['exposure', 'vibrance', 'shadows', 'highlights', 'fade', 'splitShAmt', 'splitHiAmt', 'popAmt', 'duoAmt', 'glow', 'sharpen', 'chroma', 'grain', 'scanlines', 'posterize'];

export function hasGrade(c: Clip, lt: number) {
  return ACTIVE.some((k) => (c.props[k] !== undefined || c.keys[k]) && propAt(c, k, lt) !== 0);
}

/** Fully saturated color of a hue (degrees) as 0..1 RGB. */
function hueRgb(h: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return 0.5 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

const VS = `#version 300 es
in vec2 p;
out vec2 uv;
void main() {
  uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D tex;
uniform vec2 res;
uniform float time;
uniform float exposure, vibrance, shadows, highlights, fade;
uniform vec3 splitSh, splitHi;
uniform float splitShAmt, splitHiAmt;
uniform float popAmt, popHue, popRange;
uniform float duoAmt;
uniform vec3 duoDark, duoLight;
uniform float glow, sharpen, chroma, grain, scan, posterize;
in vec2 uv;
out vec4 o;

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec4 at(vec2 q) { return texture(tex, q); }
float hash(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
float hueOf(vec3 c) {
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = mx - mn;
  if (d < 1e-5) return -1.0;
  float h = mx == c.r ? mod((c.g - c.b) / d, 6.0) : mx == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0;
  return h * 60.0;
}

void main() {
  vec2 px = 1.0 / res;
  vec4 base = at(uv);
  vec3 c = base.rgb;
  float a = base.a;

  if (chroma > 0.0) {
    vec2 dir = (uv - 0.5) * 2.0 * chroma * px;
    c.r = at(uv + dir).r;
    c.b = at(uv - dir).b;
  }
  if (sharpen > 0.0) {
    vec3 n = at(uv + vec2(px.x, 0.0)).rgb + at(uv - vec2(px.x, 0.0)).rgb + at(uv + vec2(0.0, px.y)).rgb + at(uv - vec2(0.0, px.y)).rgb;
    c += (c * 4.0 - n) * sharpen * 0.6;
  }
  if (glow > 0.0) {
    vec3 acc = vec3(0.0);
    float r = 6.0 + glow * 0.18 * min(res.x, res.y) / 100.0;
    for (int i = 0; i < 16; i++) {
      float ang = float(i) * 0.3927;
      float rr = r * (0.35 + 0.65 * fract(float(i) * 0.618));
      vec3 s = at(uv + vec2(cos(ang), sin(ang)) * rr * px).rgb;
      acc += max(s - 0.55, 0.0);
    }
    c += acc / 16.0 * glow * 2.2;
  }

  c *= exp2(exposure);
  float l = luma(c);
  c += shadows * 0.45 * pow(1.0 - clamp(l, 0.0, 1.0), 2.0);
  c += highlights * 0.4 * pow(clamp(l, 0.0, 1.0), 2.0);

  if (vibrance != 0.0) {
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float amt = vibrance * (1.0 - clamp(mx - mn, 0.0, 1.0));
    c = mix(vec3(luma(c)), c, 1.0 + amt);
  }

  l = clamp(luma(c), 0.0, 1.0);
  c += (splitSh - 0.5) * splitShAmt * 0.6 * pow(1.0 - l, 2.0);
  c += (splitHi - 0.5) * splitHiAmt * 0.6 * pow(l, 2.0);

  if (popAmt > 0.0) {
    float h = hueOf(c);
    float d = h < 0.0 ? 180.0 : abs(mod(h - popHue + 540.0, 360.0) - 180.0);
    float keep = 1.0 - smoothstep(popRange, popRange + 15.0, d);
    c = mix(c, mix(vec3(luma(c)), c, keep), popAmt);
  }
  if (duoAmt > 0.0) c = mix(c, mix(duoDark, duoLight, clamp(luma(c), 0.0, 1.0)), duoAmt);

  c = c * (1.0 - fade * 0.3) + fade * 0.1;

  if (posterize >= 2.0) c = floor(clamp(c, 0.0, 1.0) * (posterize - 1.0) + 0.5) / (posterize - 1.0);
  if (scan > 0.0) c *= 1.0 - scan * 0.4 * (0.5 + 0.5 * sin(uv.y * res.y * 2.0944));
  if (grain > 0.0) c += (hash(floor(uv * res) + fract(time) * 97.0) - 0.5) * grain * 0.35;

  c = clamp(c, 0.0, 1.0);
  o = vec4(c * a, a);
}`;

const UNIFORMS = ['res', 'time', 'exposure', 'vibrance', 'shadows', 'highlights', 'fade', 'splitSh', 'splitHi', 'splitShAmt', 'splitHiAmt', 'popAmt', 'popHue', 'popRange', 'duoAmt', 'duoDark', 'duoLight', 'glow', 'sharpen', 'chroma', 'grain', 'scan', 'posterize'] as const;

interface GL {
  canvas: OffscreenCanvas;
  gl: WebGL2RenderingContext;
  u: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
}

let glState: GL | null | undefined;

function initGL(): GL | null {
  try {
    const canvas = new OffscreenCanvas(2, 2);
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
    if (!gl) return null;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const u = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(prog, n)])) as GL['u'];
    canvas.addEventListener('contextlost', () => (glState = undefined));
    return { canvas, gl, u };
  } catch (e) {
    console.warn('Color grading: WebGL2 unavailable, grading skipped', e);
    return null;
  }
}

/**
 * Grades the layer canvas in place. `k` scales pixel-sized params (chromatic offset) from project
 * to output pixels so preview and export match.
 */
export function applyGrade(L: OffscreenCanvasRenderingContext2D, c: Clip, lt: number, k: number) {
  if (!hasGrade(c, lt)) return;
  if (glState === undefined) glState = initGL();
  if (!glState) return;
  const { canvas, gl, u } = glState;
  const W = L.canvas.width;
  const H = L.canvas.height;
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const v = (key: string) => propAt(c, key, lt);
  gl.viewport(0, 0, W, H);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, L.canvas);
  gl.uniform2f(u.res, W, H);
  gl.uniform1f(u.time, lt);
  gl.uniform1f(u.exposure, v('exposure'));
  gl.uniform1f(u.vibrance, v('vibrance') / 100);
  gl.uniform1f(u.shadows, v('shadows') / 100);
  gl.uniform1f(u.highlights, v('highlights') / 100);
  gl.uniform1f(u.fade, v('fade') / 100);
  gl.uniform3fv(u.splitSh, hueRgb(v('splitShHue')));
  gl.uniform3fv(u.splitHi, hueRgb(v('splitHiHue')));
  gl.uniform1f(u.splitShAmt, v('splitShAmt') / 100);
  gl.uniform1f(u.splitHiAmt, v('splitHiAmt') / 100);
  gl.uniform1f(u.popAmt, v('popAmt') / 100);
  gl.uniform1f(u.popHue, ((v('popHue') % 360) + 360) % 360);
  gl.uniform1f(u.popRange, v('popRange'));
  gl.uniform1f(u.duoAmt, v('duoAmt') / 100);
  // Duotone ends are darkened / lightened versions of their hues.
  const dark = hueRgb(v('duoDarkHue')).map((x) => x * 0.35) as [number, number, number];
  const light = hueRgb(v('duoLightHue')).map((x) => 0.55 + x * 0.45) as [number, number, number];
  gl.uniform3fv(u.duoDark, dark);
  gl.uniform3fv(u.duoLight, light);
  gl.uniform1f(u.glow, v('glow') / 100);
  gl.uniform1f(u.sharpen, v('sharpen') / 100);
  gl.uniform1f(u.chroma, v('chroma') * k);
  gl.uniform1f(u.grain, v('grain') / 100);
  gl.uniform1f(u.scan, v('scanlines') / 100);
  gl.uniform1f(u.posterize, Math.round(v('posterize')));
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  L.save();
  L.setTransform(1, 0, 0, 1, 0, 0);
  L.globalCompositeOperation = 'copy';
  L.drawImage(canvas, 0, 0);
  L.restore();
}
