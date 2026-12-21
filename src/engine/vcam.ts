import type { Clip, Keyframe, MediaItem, Project } from '../types';
import { getEntry } from './media';
import { clipEnd, EPS, splitClip } from './project';

/**
 * Virtual cameras: turns one locked-off shot into a multi-angle edit by punching in, offsetting
 * and tilting the frame per segment. All moves are clamped so the frame never shows an edge.
 */
export interface Shot {
  id: string;
  name: string;
  /** Zoom factor (1 = as shot). */
  zoom: number;
  /** Horizontal framing offset as a fraction of the frame, applied away from the focus point. */
  dx: number;
  dy: number;
  /** Dutch tilt, degrees. */
  rot: number;
}

export const SHOTS: Shot[] = [
  { id: 'wide', name: 'Wide', zoom: 1, dx: 0, dy: 0, rot: 0 },
  { id: 'medium', name: 'Medium', zoom: 1.3, dx: 0, dy: 0, rot: 0 },
  { id: 'close', name: 'Close-up', zoom: 1.75, dx: 0, dy: 0, rot: 0 },
  { id: 'left', name: 'Side left', zoom: 1.4, dx: 0.12, dy: 0, rot: -1.5 },
  { id: 'right', name: 'Side right', zoom: 1.4, dx: -0.12, dy: 0, rot: 1.5 },
  { id: 'low', name: 'Low angle', zoom: 1.35, dx: 0, dy: -0.1, rot: 0 },
  { id: 'dutch', name: 'Dutch tilt', zoom: 1.3, dx: 0, dy: 0, rot: 5 },
];

export type CutMode = 'interval' | 'beats' | 'markers';
export type Motion = 'none' | 'push' | 'drift';

export interface VcamOptions {
  shots: string[];
  mode: CutMode;
  /** Seconds between cuts (interval mode) or minimum spacing (beats). */
  every: number;
  order: 'cycle' | 'random';
  motion: Motion;
  /** 'cut' splits the clip into one clip per angle; 'smooth' keeps one clip and eases between angles. */
  style: 'cut' | 'smooth';
  /** Subject position in the frame, -0.5..0.5 (0,0 = center). */
  focusX: number;
  focusY: number;
}

export const DEFAULT_VCAM: VcamOptions = {
  shots: ['wide', 'medium', 'close', 'left', 'right'],
  mode: 'interval',
  every: 3,
  order: 'cycle',
  motion: 'push',
  style: 'cut',
  focusX: 0,
  focusY: -0.1,
};

interface Framing {
  scale: number;
  x: number;
  y: number;
  rotation: number;
}

/** Smallest zoom at which a frame rotated by `deg` still covers a W×H frame. */
function coverZoom(deg: number, W: number, H: number) {
  const r = (Math.abs(deg) * Math.PI) / 180;
  return Math.cos(r) + Math.max(W / H, H / W) * Math.sin(r);
}

/** Converts a shot into clip props for a clip whose content box is w0×h0 at 100% inside a W×H frame. */
export function framingFor(shot: Shot, o: Pick<VcamOptions, 'focusX' | 'focusY'>, W: number, H: number, w0: number, h0: number, extraZoom = 1): Framing {
  // Content that doesn't fill the frame (letterboxed) is first zoomed to cover it.
  const fill = Math.max(W / w0, H / h0, 1);
  const zoom = Math.max(shot.zoom * extraZoom, coverZoom(shot.rot, W, H)) * fill;
  const cw = w0 * zoom;
  const ch = h0 * zoom;
  // Centre the focus point, then shift for the shot's framing, and keep every edge covered.
  const tilt = coverZoom(shot.rot, W, H);
  const slackX = Math.max(0, (cw - W * tilt) / 2);
  const slackY = Math.max(0, (ch - H * tilt) / 2);
  const x = Math.max(-slackX, Math.min(slackX, -o.focusX * cw + shot.dx * W));
  const y = Math.max(-slackY, Math.min(slackY, -o.focusY * ch + shot.dy * H));
  return { scale: +(zoom * 100).toFixed(2), x: Math.round(x), y: Math.round(y), rotation: shot.rot };
}

/** Base (100%) content size of a clip in project pixels, matching the renderer's fit modes. */
function baseSize(p: Project, c: Clip, m?: MediaItem): [number, number] {
  const sw = m?.width || p.width;
  const sh = m?.height || p.height;
  if (c.fit === 'stretch') return [p.width, p.height];
  if (c.fit === 'none') return [sw, sh];
  const s = c.fit === 'fill' ? Math.max(p.width / sw, p.height / sh) : Math.min(p.width / sw, p.height / sh);
  return [sw * s, sh * s];
}

/* ---------------- beat detection ---------------- */

/** Onset times (timeline seconds) from the audio under [t0,t1): music tracks first, else the clip's own sound. */
export function findBeats(p: Project, clip: Clip, t0: number, t1: number, minGap: number): number[] {
  const audioTracks = new Set(p.tracks.filter((t) => t.type === 'audio').map((t) => t.id));
  const music = p.clips.filter((c) => audioTracks.has(c.trackId) && c.start < t1 && clipEnd(c) > t0 && getEntry(c.mediaId)?.peaks);
  const sources = music.length ? music : [clip];
  const rate = 50;
  const n = Math.max(1, Math.ceil((t1 - t0) * rate));
  const env = new Float32Array(n);
  for (const c of sources) {
    const e = getEntry(c.mediaId);
    if (!e?.peaks || !e.peaksPerSec) continue;
    for (let i = 0; i < n; i++) {
      const t = t0 + i / rate;
      if (t < c.start || t >= clipEnd(c)) continue;
      const src = c.in + (t - c.start) * c.speed;
      const a = Math.floor(src * e.peaksPerSec);
      const b = Math.max(a + 1, Math.floor((src + 1 / rate) * e.peaksPerSec));
      let mx = 0;
      for (let k = a; k < b && k < e.peaks.length; k++) mx = Math.max(mx, e.peaks[k]);
      env[i] = Math.max(env[i], mx);
    }
  }
  // Onset = rise in energy above the local average.
  const flux = new Float32Array(n);
  for (let i = 1; i < n; i++) flux[i] = Math.max(0, env[i] - env[i - 1]);
  const win = Math.round(rate * 0.75);
  const out: number[] = [];
  for (let i = 1; i < n - 1; i++) {
    let sum = 0;
    let cnt = 0;
    for (let k = Math.max(0, i - win); k < Math.min(n, i + win); k++) {
      sum += flux[k];
      cnt++;
    }
    const thr = (sum / cnt) * 1.8 + 0.01;
    if (flux[i] > thr && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1]) {
      const t = t0 + i / rate;
      if (!out.length || t - out[out.length - 1] >= minGap) out.push(t);
    }
  }
  return out;
}

/* ---------------- planning ---------------- */

function cutTimes(p: Project, c: Clip, o: VcamOptions): number[] {
  const t0 = c.start;
  const t1 = clipEnd(c);
  const minLen = 0.5;
  let ts: number[] = [];
  if (o.mode === 'interval') for (let t = t0 + o.every; t < t1 - minLen; t += o.every) ts.push(t);
  else if (o.mode === 'markers') ts = p.markers.map((m) => m.t);
  else ts = findBeats(p, c, t0, t1, Math.max(0.4, o.every));
  const fps = p.fps;
  return ts
    .map((t) => Math.round(t * fps) / fps)
    .filter((t) => t > t0 + minLen - EPS && t < t1 - minLen + EPS)
    .sort((a, b) => a - b);
}

function pickShots(o: VcamOptions, count: number, seed: number): Shot[] {
  const pool = SHOTS.filter((s) => o.shots.includes(s.id));
  if (!pool.length) return Array(count).fill(SHOTS[0]);
  const out: Shot[] = [];
  let r = seed || 1;
  const rand = () => ((r = (r * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < count; i++) {
    if (o.order === 'cycle' || pool.length === 1) out.push(pool[i % pool.length]);
    else {
      let s: Shot;
      do s = pool[Math.floor(rand() * pool.length)];
      while (out.length && s.id === out[out.length - 1].id);
      out.push(s);
    }
  }
  return out;
}

const TRANSFORM_KEYS = ['scale', 'x', 'y', 'rotation'] as const;

function setFraming(c: Clip, f: Framing, motion: Motion, W: number) {
  for (const k of TRANSFORM_KEYS) delete c.keys[k];
  c.props.scale = f.scale;
  c.props.x = f.x;
  c.props.y = f.y;
  c.props.rotation = f.rotation;
  if (motion === 'push') {
    c.keys.scale = [
      { t: 0, v: f.scale, ease: 'linear' },
      { t: c.dur, v: +(f.scale * 1.06).toFixed(2), ease: 'linear' },
    ];
  } else if (motion === 'drift') {
    // Drift stays inside the slack that the extra 6% zoom provides.
    const z = +(f.scale * 1.06).toFixed(2);
    const d = Math.round(W * 0.025);
    c.props.scale = z;
    c.keys.x = [
      { t: 0, v: f.x - d, ease: 'easeInOut' },
      { t: c.dur, v: f.x + d, ease: 'linear' },
    ];
  }
}

/**
 * Applies virtual cameras to one clip (mutates the project). Returns the number of angles.
 * 'cut' splits the clip at each cut; 'smooth' keeps one clip with eased transform keyframes.
 */
export function applyVirtualCams(p: Project, clipId: string, o: VcamOptions): number {
  const c = p.clips.find((x) => x.id === clipId);
  if (!c || (c.kind !== 'video' && c.kind !== 'image')) return 0;
  const m = p.media.find((x) => x.id === c.mediaId);
  const [w0, h0] = baseSize(p, c, m);
  const W = p.width;
  const H = p.height;
  const cuts = cutTimes(p, c, o);
  const shots = pickShots(o, cuts.length + 1, Math.round(c.start * 1000) + cuts.length);
  const frame = (s: Shot) => framingFor(s, o, W, H, w0, h0);

  if (o.style === 'smooth') {
    const keys: Record<(typeof TRANSFORM_KEYS)[number], Keyframe[]> = { scale: [], x: [], y: [], rotation: [] };
    const bounds = [c.start, ...cuts];
    const ramp = Math.min(0.6, o.every / 3);
    bounds.forEach((b, i) => {
      const f = frame(shots[i]);
      const lt = b - c.start;
      // Hold the previous angle until just before the cut, then ease into the next one.
      const tIn = i === 0 ? 0 : Math.max(0, lt - ramp / 2);
      const tSet = i === 0 ? 0 : Math.min(c.dur, lt + ramp / 2);
      for (const k of TRANSFORM_KEYS) {
        const v = k === 'scale' ? f.scale : k === 'x' ? f.x : k === 'y' ? f.y : f.rotation;
        const ks = keys[k];
        if (i > 0) ks.push({ t: tIn, v: ks[ks.length - 1].v, ease: 'easeInOut' });
        ks.push({ t: tSet, v, ease: 'linear' });
      }
    });
    for (const k of TRANSFORM_KEYS) {
      c.keys[k] = keys[k];
      delete c.props[k];
    }
    c.label = 'Multi-cam';
    return bounds.length;
  }

  // Hard cuts: keep splitting the remaining tail, so the first piece keeps the original id.
  const pieces: Clip[] = [c];
  for (const t of cuts) {
    const last = pieces[pieces.length - 1];
    const r = splitClip(last, t);
    if (r) {
      p.clips.push(r);
      pieces.push(r);
    }
  }
  pieces.forEach((piece, i) => {
    setFraming(piece, frame(shots[i]), o.motion, W);
    piece.label = shots[i].name;
  });
  return pieces.length;
}

/** One static angle on a clip (Inspector quick buttons). */
export function applyShot(p: Project, clipId: string, shotId: string, o: Pick<VcamOptions, 'focusX' | 'focusY'> = DEFAULT_VCAM) {
  const c = p.clips.find((x) => x.id === clipId);
  const s = SHOTS.find((x) => x.id === shotId);
  if (!c || !s) return;
  const [w0, h0] = baseSize(p, c, p.media.find((x) => x.id === c.mediaId));
  setFraming(c, framingFor(s, o, p.width, p.height, w0, h0), 'none', p.width);
  c.label = s.name;
}
