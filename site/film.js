// Scroll part two: real footage fills the screen and gets edited by the scroll wheel.
import { createFx, TRANS, loadVideo } from './fx.js';

import { CLIPS, DAWN, CAVE, WALL } from './clips.js';

const $ = (id) => document.getElementById(id), clamp01 = (v) => Math.min(1, Math.max(0, v)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t), span = (p, a, b) => ease(clamp01((p - a) / (b - a)));
const root = $('film'), box = $('flBox'), canvas = $('flView'), small = matchMedia('(max-width: 900px)').matches, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const by = Object.fromEntries([...CLIPS, DAWN].map((c) => [c.id, c])), url = (id) => (small ? by[id].small : by[id].src);
// clip, the transition that brings it in, and the line shown over it
const RUN = [['dawn', 'None'], ['morning', 'Whip Pan Left'], ['clouds', 'Iris Round'], ['bazaar', 'Clock Wipe'], ['camel', 'Zoom Blur']].map(([id, n]) => [id, TRANS.indexOf(n)]);
const vids = {}, vid = (id) => (vids[id] ??= Object.assign(loadVideo(url(id)), { loop: true }));
const RAW = [[0, 1, 1, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
const fx = createFx(canvas), caps = [...root.querySelectorAll('.fl-cap')], strips = [...root.querySelectorAll('.fl-strip')];
let ready = false, sv = null, sw = 0, rows = [];
function init() {
  if (ready) return; ready = true; RUN.forEach(([id]) => vid(id)); sv = loadVideo(CAVE.thumb); sv.removeAttribute('src');
  fetch(small ? CAVE.small : CAVE.src).then((q) => q.blob()).then((b) => { sv.src = URL.createObjectURL(b); }).catch(() => {});       // fully in memory, so every seek is instant
  strips.forEach((s, i) => { const v = loadVideo(url(['potter', 'town', 'river'][i])); v.loop = true; s.append(v); });
  const wall = $('flWall'); for (let r = 0; r < (small ? 7 : 4); r++) { const d = document.createElement('div'); d.className = 'fl-row'; for (let i = 0; i < 8; i++) { const im = document.createElement('img'); im.src = WALL[(r * 5 + i) % WALL.length]; im.alt = ''; im.decoding = 'async'; d.append(im); } wall.append(d); rows.push(d); }
}
const A = { grow: [0, .1], run: [.1, .56], strips: [.57, .73], scrub: [.73, .87], wall: [.87, 1] };
const drive = (v, on) => { if (!v) return; if (on) { if (v.paused) v.play().catch(() => {}); } else if (!v.paused) v.pause(); };
let frame = 0;
export function update(sy, vh, vel) {
  const top = root.offsetTop, h = root.offsetHeight, p = clamp01((sy - top) / (h - vh)), near = sy > top - vh * 2.5 && sy < top + h + vh; if (near) init(); if (!ready) return;
  const seen = sy > top - vh && sy < top + h; if (!seen) { RUN.forEach(([id]) => drive(vids[id], false)); strips.forEach((s) => drive(s.firstElementChild, false)); return; }
  const w = Math.round(Math.min(1920, box.clientWidth * Math.min(devicePixelRatio || 1, small ? 1.5 : 1.25))), hh = Math.round(w * box.clientHeight / box.clientWidth); if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }

  /* a small clip in the bin grows until it is the whole screen, and at the end shrinks back into a wall of shots */
  const g = span(p, ...A.grow), e = span(p, A.wall[0], A.wall[0] + .07), ix = lerp(small ? 12 : 30, 0, g) + e * (small ? 17 : 37.5), iy = lerp(small ? 30 : 24, 0, g) + e * 37.5;
  box.style.clipPath = `inset(${iy}% ${ix}% ${iy}% ${ix}% round ${Math.max(1 - g, e) * 18}px)`; box.style.opacity = 1 - span(p, A.wall[0] + .055, A.wall[0] + .08);

  /* the run: clips joined by transitions, both driven by the scroll position */
  const q = clamp01((p - A.run[0]) / (A.run[1] - A.run[0])) * RUN.length - .15, i = Math.min(RUN.length - 1, Math.max(0, Math.floor(q))), f = q - i, k = i < RUN.length - 1 ? clamp01((f - .52) / .42) : 0, scrub = p > A.scrub[0] - .015;
  const a = vids[RUN[i][0]], b = vids[RUN[Math.min(RUN.length - 1, i + 1)][0]];
  RUN.forEach(([id], n) => drive(vids[id], !scrub && (n === i || (n === i + 1 && k > 0)) && !reduce));
  if (scrub && sv.readyState > 0) {                             // the wheel is the jog dial here
    const s = clamp01((p - A.scrub[0]) / (A.wall[1] - A.scrub[0])), to = .05 + s * (sv.duration - .15); if (!sv.seeking && Math.abs(sv.currentTime - to) > .02) sv.currentTime = to;
    sw = lerp(sw, Math.abs(vel) / Math.max(1, vh) * 60 * 1.9, .12); const pc = Math.round(clamp01(sw / 16) * 1595 + 5); if (frame % 3 === 0) $('flSpeed').textContent = (vel < -1 ? '-' : '') + Math.min(1600, pc) + '%';
  }
  if (fx && (p < A.strips[0] + .1 || scrub)) {
    const sm = Math.min(.5, Math.abs(vel) / vh * 1.2);
    if (scrub && sv.readyState > 1) fx.draw({ a: sv, gA: RAW, time: 0 }); else fx.draw({ a, b: k > 0 ? b : null, gA: RAW, gB: RAW, kind: RUN[Math.min(RUN.length - 1, i + 1)][1], k, time: performance.now() / 1000, mA: [1.02 + sm * .05, 0, 0, 0], mB: [1.02, 0, 0, 0] });
  }

  /* three strips slide over the last clip, one after another */
  strips.forEach((s, n) => { const y = 1 - span(p, A.strips[0] + n * .02, A.strips[0] + .045 + n * .02), out = span(p, A.strips[1] - .035 + n * .008, A.strips[1] - .005 + n * .008), v = s.firstElementChild, on = y < 1 && out < 1; s.style.visibility = on ? 'visible' : 'hidden'; s.style.transform = `translateY(${((n % 2 ? -1 : 1) * (y - out)) * 101}%)`; drive(v, on && !reduce); });

  /* wall */
  $('flWall').style.opacity = e; $('flWall').style.visibility = e > 0 ? 'visible' : 'hidden'; const u = clamp01((p - A.wall[0]) / (1 - A.wall[0])); if (e > 0) rows.forEach((r, n) => { r.style.transform = `translateX(${(n % 2 ? -1 : 1) * (u * 26 - 13) - 8}%)`; });

  const now = p < A.run[0] * .9 ? 0 : p < A.strips[0] + .02 ? 1 + i + (k > .12 ? 1 : 0) : p < A.scrub[0] ? 1 + RUN.length : p < A.wall[0] + .02 ? 2 + RUN.length : 3 + RUN.length;
  if (frame++ % 2 === 0) caps.forEach((c, n) => c.classList.toggle('on', n === now));
}
