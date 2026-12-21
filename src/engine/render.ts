import type { Clip, MaskShape, Project, TextStyle, TransitionType } from '../types';
import { chromaKey } from './chroma';
import { applyGrade } from './grade';
import { easeInOut, propAt } from './props';
import { visualLayersAt, type ActiveLayer } from './project';

export type Source = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | OffscreenCanvas | ImageBitmap;

export interface SourceProvider {
  /** Returns drawable for a media clip at clip-local time, or null if not ready. */
  get(clip: Clip, lt: number, tail: boolean): Source | null;
}

/** Box of a clip in project pixel space (uncropped), for the viewer overlay. */
export interface ClipRect {
  cx: number;
  cy: number;
  w: number;
  h: number;
  rot: number;
}

type Canvas2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function srcSize(s: Source): [number, number] {
  if (s instanceof HTMLVideoElement) return [s.videoWidth, s.videoHeight];
  if (s instanceof HTMLImageElement) return [s.naturalWidth, s.naturalHeight];
  return [s.width, s.height];
}

let layerCanvas: OffscreenCanvas | null = null;
function getLayer(w: number, h: number) {
  if (!layerCanvas) layerCanvas = new OffscreenCanvas(w, h);
  if (layerCanvas.width !== w || layerCanvas.height !== h) {
    layerCanvas.width = w;
    layerCanvas.height = h;
  }
  return layerCanvas;
}

let mosaicCanvas: OffscreenCanvas | null = null;

/** Mosaic: shrink the layer to one pixel per block, then blow it back up without smoothing. */
function pixelate(L: OffscreenCanvasRenderingContext2D, W: number, H: number, block: number) {
  if (block < 1.5) return;
  const sw = Math.max(1, Math.ceil(W / block));
  const sh = Math.max(1, Math.ceil(H / block));
  if (!mosaicCanvas) mosaicCanvas = new OffscreenCanvas(sw, sh);
  if (mosaicCanvas.width !== sw || mosaicCanvas.height !== sh) {
    mosaicCanvas.width = sw;
    mosaicCanvas.height = sh;
  }
  const m = mosaicCanvas.getContext('2d')!;
  m.clearRect(0, 0, sw, sh);
  m.imageSmoothingEnabled = true;
  m.imageSmoothingQuality = 'medium';
  m.drawImage(L.canvas, 0, 0, sw, sh);
  L.save();
  L.setTransform(1, 0, 0, 1, 0, 0);
  L.globalCompositeOperation = 'copy';
  L.imageSmoothingEnabled = false;
  L.drawImage(mosaicCanvas, 0, 0, sw, sh, 0, 0, sw * block, sh * block);
  L.restore();
}

/* ---------------- text ---------------- */

const textCache = new Map<string, OffscreenCanvas>();

export function fontString(s: TextStyle) {
  return `${s.italic ? 'italic ' : ''}${s.weight} ${s.size}px "${s.font}", Inter, sans-serif`;
}

export function renderText(s: TextStyle, frac = 1, words = false): OffscreenCanvas {
  const key = JSON.stringify(s) + '|' + frac.toFixed(3) + (words ? 'w' : '');
  const hit = textCache.get(key);
  if (hit) return hit;
  const content = s.uppercase ? s.content.toUpperCase() : s.content;
  const lines = content.split('\n');
  const meas = new OffscreenCanvas(4, 4).getContext('2d')!;
  meas.font = fontString(s);
  if ('letterSpacing' in meas) (meas as unknown as { letterSpacing: string }).letterSpacing = `${s.letterSpacing}px`;
  const widths = lines.map((l) => meas.measureText(l || ' ').width);
  const lineH = s.size * s.lineHeight;
  const textW = Math.max(1, ...widths);
  const textH = lineH * lines.length;
  const pad = s.boxEnabled ? s.boxPadding : 0;
  const margin = Math.ceil(s.strokeWidth + (s.shadowBlur ? s.shadowBlur * 2 + Math.max(Math.abs(s.shadowX), Math.abs(s.shadowY)) : 0) + 4);
  const W = Math.ceil(textW + pad * 2 + margin * 2);
  const H = Math.ceil(textH + pad * 2 + margin * 2);
  const c = new OffscreenCanvas(W, H);
  const ctx = c.getContext('2d')!;
  ctx.font = fontString(s);
  if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${s.letterSpacing}px`;
  if (s.boxEnabled) {
    ctx.fillStyle = s.boxColor;
    ctx.beginPath();
    ctx.roundRect(margin, margin, textW + pad * 2, textH + pad * 2, s.boxRadius);
    ctx.fill();
  }
  const total = content.replace(/\n/g, '').length;
  let remaining = Math.round(total * frac);
  if (words && frac < 1) {
    // Snap to whole words: show the first ⌊frac × wordCount⌋ words.
    const flat = content.replace(/\n/g, '');
    const ends = [...flat.matchAll(/\S+/g)].map((m) => m.index! + m[0].length);
    const n = Math.floor(ends.length * frac);
    remaining = n > 0 ? ends[n - 1] : 0;
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  lines.forEach((line, i) => {
    if (remaining <= 0) return;
    const shown = line.slice(0, remaining);
    remaining -= line.length;
    const lw = widths[i];
    let x = margin + pad;
    if (s.align === 'center') x += (textW - lw) / 2;
    else if (s.align === 'right') x += textW - lw;
    const y = margin + pad + lineH * i + lineH / 2;
    if (s.shadowBlur > 0 || s.shadowX || s.shadowY) {
      ctx.shadowColor = s.shadowColor;
      ctx.shadowBlur = s.shadowBlur;
      ctx.shadowOffsetX = s.shadowX;
      ctx.shadowOffsetY = s.shadowY;
    }
    if (s.strokeWidth > 0) {
      ctx.strokeStyle = s.strokeColor;
      ctx.lineWidth = s.strokeWidth * 2;
      ctx.strokeText(shown, x, y);
      ctx.shadowColor = 'transparent';
    }
    ctx.fillStyle = s.color;
    ctx.fillText(shown, x, y);
    ctx.shadowColor = 'transparent';
  });
  if (textCache.size > 300) textCache.clear();
  textCache.set(key, c);
  return c;
}

/* ---------------- transitions ---------------- */

interface TrState {
  alpha: number;
  dx: number;
  dy: number;
  scale: number;
  rot: number;
  blur: number;
  chars: number;
  /** Reveal text word by word instead of letter by letter. */
  words: boolean;
  /** Extra letter spacing (px) for tracking animations. */
  track: number;
  /** Non-uniform scale for flips and squeezes. */
  sx: number;
  sy: number;
  /** Mosaic block size as a fraction of the shorter frame side. */
  pix: number;
  clip: ((ctx: Canvas2D) => void) | null;
  overlay: { color: string; a: number } | null;
}

/** Transitions driven by raw (linear) progress because they shape their own curve. */
const LINEAR_TRANSITIONS = new Set<TransitionType>(['typewriter', 'wordByWord', 'bounce', 'dropIn', 'elastic', 'shake', 'glitch', 'flicker']);

const backOut = (t: number) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
const elasticOut = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1);
function bounceOut(t: number) {
  const n = 7.5625;
  const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
}
/** Deterministic 0..1 noise per step, so a frame always renders the same (preview = export). */
const stepRand = (p: number, steps: number) => {
  const x = Math.sin(Math.floor(p * steps) * 12.9898 + 7.233) * 43758.5453;
  return x - Math.floor(x);
};

function applyTransition(type: TransitionType, p: number, dir: 'in' | 'out', s: TrState, W: number, H: number) {
  const q = 1 - p; // amount remaining
  const sign = dir === 'in' ? 1 : -1;
  switch (type) {
    case 'fade':
    case 'crossDissolve':
      s.alpha *= p;
      break;
    case 'dipBlack':
    case 'dipWhite':
      s.overlay = { color: type === 'dipBlack' ? '#000' : '#fff', a: q };
      break;
    case 'slideLeft':
    case 'pushLeft':
      s.dx += sign * q * W;
      break;
    case 'slideRight':
      s.dx -= sign * q * W;
      break;
    case 'slideUp':
      s.dy += sign * q * H;
      break;
    case 'slideDown':
      s.dy -= sign * q * H;
      break;
    case 'zoomIn':
      s.scale *= dir === 'in' ? 0.3 + 0.7 * p : 1 + 0.6 * q;
      s.alpha *= p;
      break;
    case 'zoomOut':
      s.scale *= dir === 'in' ? 1 + 0.6 * q : 0.3 + 0.7 * p;
      s.alpha *= p;
      break;
    case 'wipeLeft':
      s.clip = (c) => c.rect(dir === 'in' ? W * q : 0, 0, W * p, H);
      break;
    case 'wipeRight':
      s.clip = (c) => c.rect(dir === 'in' ? 0 : W * q, 0, W * p, H);
      break;
    case 'wipeUp':
      s.clip = (c) => c.rect(0, dir === 'in' ? H * q : 0, W, H * p);
      break;
    case 'wipeDown':
      s.clip = (c) => c.rect(0, dir === 'in' ? 0 : H * q, W, H * p);
      break;
    case 'iris':
      s.clip = (c) => c.arc(W / 2, H / 2, Math.hypot(W, H) * 0.5 * p, 0, Math.PI * 2);
      break;
    case 'blur':
      s.blur += q * 40;
      s.alpha *= p;
      break;
    case 'spin':
      s.rot += sign * q * 360;
      s.scale *= p;
      break;
    case 'whipLeft':
    case 'whipRight':
      s.dx += (type === 'whipLeft' ? sign : -sign) * Math.pow(q, 2) * W * 1.1;
      s.blur += q * 28;
      break;
    case 'zoomBlur':
      s.scale *= 1 + 1.4 * q;
      s.blur += q * 30;
      s.alpha *= p;
      break;
    case 'swirl':
      s.rot += sign * q * 540;
      s.scale *= 0.15 + 0.85 * p;
      s.blur += q * 8;
      s.alpha *= p;
      break;
    case 'flipX':
      s.sx *= Math.max(0.001, p);
      break;
    case 'flipY':
      s.sy *= Math.max(0.001, p);
      break;
    case 'rotateIn':
      s.rot += sign * q * 90;
      s.scale *= 0.75 + 0.25 * p;
      s.alpha *= p;
      break;
    case 'squeezeH':
      s.sx *= Math.max(0.001, p);
      s.sy *= 1 + 0.25 * q;
      s.alpha *= Math.min(1, p * 2);
      break;
    case 'squeezeV':
      s.sy *= Math.max(0.001, p);
      s.sx *= 1 + 0.25 * q;
      s.alpha *= Math.min(1, p * 2);
      break;
    case 'stretch':
      s.sx *= 1 + 2 * q;
      s.sy *= 1 / (1 + 0.6 * q);
      s.blur += q * 10;
      s.alpha *= p;
      break;
    case 'bounce':
      s.dy -= (1 - bounceOut(p)) * H * 0.9;
      break;
    case 'dropIn':
      s.dy -= (1 - backOut(p)) * H * 0.35;
      s.alpha *= Math.min(1, p * 2.5);
      break;
    case 'elastic':
      s.scale *= Math.max(0, elasticOut(p));
      break;
    case 'shake':
      s.dx += Math.sin(p * 70) * q * W * 0.035;
      s.dy += Math.cos(p * 53) * q * H * 0.025;
      s.alpha *= Math.min(1, p * 4);
      break;
    case 'clockWipe':
      s.clip = (c) => {
        const R = Math.hypot(W, H);
        c.moveTo(W / 2, H / 2);
        c.arc(W / 2, H / 2, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
        c.closePath();
      };
      break;
    case 'barnDoor':
      s.clip = (c) => c.rect((W * q) / 2, 0, W * p, H);
      break;
    case 'barnDoorV':
      s.clip = (c) => c.rect(0, (H * q) / 2, W, H * p);
      break;
    case 'diamond':
      s.clip = (c) => {
        const R = (W + H) * 0.5 * p;
        c.moveTo(W / 2, H / 2 - R);
        c.lineTo(W / 2 + R, H / 2);
        c.lineTo(W / 2, H / 2 + R);
        c.lineTo(W / 2 - R, H / 2);
        c.closePath();
      };
      break;
    case 'blinds':
      s.clip = (c) => {
        const n = 8;
        for (let i = 0; i < n; i++) c.rect(0, (i * H) / n, W, (H / n) * p);
      };
      break;
    case 'wipeDiag':
      s.clip = (c) => {
        const d = (W + H) * p;
        c.moveTo(0, 0);
        c.lineTo(d, 0);
        c.lineTo(0, d);
        c.closePath();
      };
      break;
    case 'circleCorner':
      s.clip = (c) => c.arc(0, H, Math.hypot(W, H) * p, 0, Math.PI * 2);
      break;
    case 'flash':
      s.overlay = { color: '#fff', a: Math.pow(q, 1.6) };
      break;
    case 'lightLeak':
      s.overlay = { color: '#ffa24d', a: q * 0.85 };
      s.alpha *= Math.min(1, p * 2);
      break;
    case 'glitch':
      if (q > 0.02) {
        s.dx += (stepRand(p, 24) - 0.5) * q * W * 0.12;
        s.dy += (stepRand(p + 0.37, 24) - 0.5) * q * H * 0.04;
        s.alpha *= stepRand(p + 0.71, 24) > 0.35 * q ? 1 : 0.2;
        s.sx *= 1 + (stepRand(p + 0.13, 24) - 0.5) * q * 0.2;
      }
      break;
    case 'pixelate':
      s.pix = Math.max(s.pix, q * 0.08);
      s.alpha *= Math.min(1, p * 1.5);
      break;
    case 'typewriter':
      s.chars = Math.min(s.chars, p);
      break;
    case 'wordByWord':
      s.chars = Math.min(s.chars, p);
      s.words = true;
      break;
    case 'rise':
      s.dy += sign * q * H * 0.05;
      s.alpha *= p;
      break;
    case 'tracking':
      s.track += q * 60;
      s.alpha *= p;
      break;
    case 'flicker':
      if (p < 1) s.alpha *= (stepRand(p, 16) > 0.45 ? 1 : 0.12) * Math.min(1, 0.3 + p);
      break;
  }
}

function transitionState(c: Clip, lt: number, tail: boolean, W: number, H: number): TrState {
  const s: TrState = { alpha: 1, dx: 0, dy: 0, scale: 1, rot: 0, blur: 0, chars: 1, words: false, track: 0, sx: 1, sy: 1, pix: 0, clip: null, overlay: null };
  if (tail) return s;
  const ti = c.transIn;
  if (ti.type !== 'none' && ti.dur > 0 && lt < ti.dur) {
    const p = LINEAR_TRANSITIONS.has(ti.type) ? lt / ti.dur : easeInOut(lt / ti.dur);
    applyTransition(ti.type, p, 'in', s, W, H);
  }
  const to = c.transOut;
  const rem = c.dur - lt;
  if (to.type !== 'none' && to.dur > 0 && rem < to.dur) {
    const p = LINEAR_TRANSITIONS.has(to.type) ? rem / to.dur : easeInOut(rem / to.dur);
    applyTransition(to.type === 'crossDissolve' ? 'fade' : to.type, p, 'out', s, W, H);
  }
  return s;
}

/* ---------------- filters ---------------- */

function colorFilter(c: Clip, lt: number, extraBlur: number, scaleToOutput: number): string {
  const parts: string[] = [];
  const b = propAt(c, 'brightness', lt);
  const co = propAt(c, 'contrast', lt);
  const sa = propAt(c, 'saturation', lt);
  const hu = propAt(c, 'hue', lt);
  const gr = propAt(c, 'grayscale', lt);
  const se = propAt(c, 'sepia', lt);
  const iv = propAt(c, 'invert', lt);
  const bl = propAt(c, 'blur', lt) + extraBlur;
  if (b !== 100) parts.push(`brightness(${b}%)`);
  if (co !== 100) parts.push(`contrast(${co}%)`);
  if (sa !== 100) parts.push(`saturate(${sa}%)`);
  if (hu !== 0) parts.push(`hue-rotate(${hu}deg)`);
  if (gr > 0) parts.push(`grayscale(${gr}%)`);
  if (se > 0) parts.push(`sepia(${se}%)`);
  if (iv > 0) parts.push(`invert(${iv}%)`);
  if (bl > 0) parts.push(`blur(${bl * scaleToOutput}px)`);
  return parts.length ? parts.join(' ') : 'none';
}

function tintAndVignette(L: OffscreenCanvasRenderingContext2D, c: Clip, lt: number, W: number, H: number, cx: number, cy: number, w: number, h: number) {
  const temp = propAt(c, 'temperature', lt);
  const tint = propAt(c, 'tint', lt);
  const vig = propAt(c, 'vignette', lt);
  if (!temp && !tint && !vig) return;
  L.save();
  L.globalCompositeOperation = 'source-atop';
  if (temp) {
    L.fillStyle = temp > 0 ? `rgba(255,150,40,${(temp / 100) * 0.28})` : `rgba(40,130,255,${(-temp / 100) * 0.28})`;
    L.fillRect(0, 0, W, H);
  }
  if (tint) {
    L.fillStyle = tint > 0 ? `rgba(220,40,220,${(tint / 100) * 0.2})` : `rgba(40,220,80,${(-tint / 100) * 0.2})`;
    L.fillRect(0, 0, W, H);
  }
  if (vig) {
    const r = Math.hypot(w, h) / 2;
    const g = L.createRadialGradient(cx, cy, r * (1 - (vig / 100) * 0.7) * 0.6, cx, cy, r);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${Math.min(1, vig / 100 + 0.15)})`);
    L.fillStyle = g;
    L.fillRect(0, 0, W, H);
  }
  L.restore();
}

/* ---------------- masks ---------------- */

/** Outline of the visible frame: rounded rect, or a shape centered in the box at its short side. */
function shapePath(mask: MaskShape, x: number, y: number, w: number, h: number, radius: number): Path2D {
  const p = new Path2D();
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = Math.min(w, h) / 2;
  switch (mask) {
    case 'circle':
      p.arc(cx, cy, r, 0, Math.PI * 2);
      break;
    case 'heart':
      p.moveTo(cx, cy + r * 0.9);
      p.bezierCurveTo(cx - r * 1.35, cy + r * 0.05, cx - r * 0.95, cy - r * 1.1, cx, cy - r * 0.5);
      p.bezierCurveTo(cx + r * 0.95, cy - r * 1.1, cx + r * 1.35, cy + r * 0.05, cx, cy + r * 0.9);
      p.closePath();
      break;
    case 'star': {
      const oy = cy + r * 0.1;
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? r * 0.45 : r;
        if (i) p.lineTo(cx + Math.cos(a) * rr, oy + Math.sin(a) * rr);
        else p.moveTo(cx + Math.cos(a) * rr, oy + Math.sin(a) * rr);
      }
      p.closePath();
      break;
    }
    default:
      p.roundRect(x, y, w, h, Math.min(radius, w / 2, h / 2));
  }
  return p;
}

/* ---------------- main ---------------- */

export interface RenderOptions {
  /** Output canvas size may differ from project size (preview scaling). */
  outW: number;
  outH: number;
  rects?: Map<string, ClipRect>;
}

/**
 * Draws the composited frame at time t. All geometry is defined in project pixels and
 * scaled to the output canvas.
 */
export function renderFrame(ctx: Canvas2D, p: Project, t: number, src: SourceProvider, opts: RenderOptions) {
  const { outW, outH } = opts;
  const k = outW / p.width;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, outW, outH);
  ctx.restore();
  const layers = visualLayersAt(p, t);
  for (const layer of layers) drawLayer(ctx, p, layer, src, outW, outH, k, opts.rects);
}

function drawLayer(ctx: Canvas2D, p: Project, layer: ActiveLayer, src: SourceProvider, W: number, H: number, k: number, rects?: Map<string, ClipRect>) {
  const { clip: c, tail } = layer;
  const lt = layer.lt;
  const tr = transitionState(c, lt, !!tail, W, H);
  const opacity = (propAt(c, 'opacity', lt) / 100) * tr.alpha;
  const L = getLayer(W, H).getContext('2d')!;
  L.setTransform(1, 0, 0, 1, 0, 0);
  L.globalCompositeOperation = 'source-over';
  L.globalAlpha = 1;
  L.filter = 'none';
  L.clearRect(0, 0, W, H);

  let cx = W / 2;
  let cy = H / 2;
  let bw = W;
  let bh = H;

  if (c.kind === 'adjust') {
    L.filter = colorFilter(c, lt, tr.blur, k);
    L.drawImage(ctx.canvas as CanvasImageSource, 0, 0);
    L.filter = 'none';
    pixelate(L, W, H, Math.max(propAt(c, 'pixelate', lt) * k, tr.pix * Math.min(W, H)));
    applyGrade(L, c, lt, k);
    tintAndVignette(L, c, lt, W, H, cx, cy, bw, bh);
  } else {
    let source: Source | null = null;
    let sw = p.width;
    let sh = p.height;
    if (c.kind === 'text' && c.text) {
      source = renderText(tr.track ? { ...c.text, letterSpacing: c.text.letterSpacing + tr.track } : c.text, tr.chars, tr.words);
      sw = source.width;
      sh = source.height;
    } else if (c.kind === 'video' || c.kind === 'image') {
      source = src.get(c, lt, !!tail);
      if (!source) return;
      [sw, sh] = srcSize(source);
      if (!sw || !sh) return;
    }
    // base size in project px
    let w: number;
    let h: number;
    switch (c.kind === 'solid' ? 'stretch' : c.fit) {
      case 'fill': {
        const s = Math.max(p.width / sw, p.height / sh);
        w = sw * s;
        h = sh * s;
        break;
      }
      case 'stretch':
        w = p.width;
        h = p.height;
        break;
      case 'none':
        w = sw;
        h = sh;
        break;
      default: {
        const s = Math.min(p.width / sw, p.height / sh);
        w = sw * s;
        h = sh * s;
      }
    }
    const sc = propAt(c, 'scale', lt) / 100;
    w *= sc * (propAt(c, 'scaleX', lt) / 100);
    h *= sc * (propAt(c, 'scaleY', lt) / 100);
    const x = propAt(c, 'x', lt);
    const y = propAt(c, 'y', lt);
    const rot = propAt(c, 'rotation', lt);
    if (rects && !tail) rects.set(c.id, { cx: p.width / 2 + x, cy: p.height / 2 + y, w, h, rot });

    cx = (p.width / 2 + x) * k + tr.dx;
    cy = (p.height / 2 + y) * k + tr.dy;
    bw = w * k * tr.scale * tr.sx;
    bh = h * k * tr.scale * tr.sy;

    const cl = propAt(c, 'cropL', lt) / 100;
    const cr = propAt(c, 'cropR', lt) / 100;
    const ct = propAt(c, 'cropT', lt) / 100;
    const cb = propAt(c, 'cropB', lt) / 100;
    const cw = 1 - cl - cr;
    const ch = 1 - ct - cb;
    if (cw <= 0 || ch <= 0) return;

    L.translate(cx, cy);
    L.rotate(((rot + tr.rot) * Math.PI) / 180);
    L.scale(c.flipH ? -1 : 1, c.flipV ? -1 : 1);
    const x0 = -bw / 2 + cl * bw;
    const y0 = -bh / 2 + ct * bh;
    const dw = bw * cw;
    const dh = bh * ch;
    const radius = propAt(c, 'radius', lt) * k * tr.scale;
    const border = propAt(c, 'border', lt) * k * tr.scale;
    const mask = c.mask ?? 'none';
    const shape = mask !== 'none' || radius > 0 || border > 0 ? shapePath(mask, x0, y0, dw, dh, radius) : null;
    if (shape) L.clip(shape);
    L.filter = colorFilter(c, lt, tr.blur, k);
    if (c.kind === 'solid') {
      L.fillStyle = c.color || '#000';
      L.fillRect(x0, y0, dw, dh);
    } else if (source) {
      if (c.keyColor && (c.kind === 'video' || c.kind === 'image')) {
        // Key at no more than the drawn size: cheaper for small previews, same result on export.
        const kw = Math.max(1, Math.min(sw, Math.round(Math.abs(bw))));
        const kh = Math.max(1, Math.min(sh, Math.round(Math.abs(bh))));
        source = chromaKey(source, kw, kh, {
          color: c.keyColor,
          similarity: propAt(c, 'keySim', lt),
          smoothness: propAt(c, 'keySmooth', lt),
          spill: propAt(c, 'keySpill', lt),
        });
        sw = kw;
        sh = kh;
      }
      L.drawImage(source as CanvasImageSource, cl * sw, ct * sh, cw * sw, ch * sh, x0, y0, dw, dh);
    }
    L.filter = 'none';
    if (shape && border > 0) {
      // Stroke is clipped to the shape, so the border grows inward like InShot's PiP outline.
      L.strokeStyle = c.borderColor || '#ffffff';
      L.lineWidth = border * 2;
      L.lineJoin = 'round';
      L.stroke(shape);
    }
    L.setTransform(1, 0, 0, 1, 0, 0);
    pixelate(L, W, H, Math.max(propAt(c, 'pixelate', lt) * k, tr.pix * Math.min(W, H)));
    applyGrade(L, c, lt, k);
    tintAndVignette(L, c, lt, W, H, cx, cy, bw, bh);
  }

  // composite
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
  ctx.globalCompositeOperation = c.kind === 'adjust' ? 'source-over' : c.blend;
  if (tr.clip) {
    ctx.beginPath();
    tr.clip(ctx);
    ctx.clip();
  }
  const shadow = propAt(c, 'shadow', lt);
  if (shadow > 0 && c.kind !== 'adjust') {
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = shadow * k;
    ctx.shadowOffsetY = (shadow / 3) * k;
  }
  ctx.drawImage(L.canvas, 0, 0);
  ctx.restore();
  if (tr.overlay && tr.overlay.a > 0) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = tr.overlay.a;
    ctx.fillStyle = tr.overlay.color;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}
