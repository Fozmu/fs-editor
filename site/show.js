// Scroll part three: eleven things the editor does, back to back, on real footage. A playhead wipes from one to the next.
import { createFx, createTitler, TITLES, EFFECTS, BLENDS, loadVideo } from './fx.js';
import { ALL } from './looks.js';
import { CLIPS, DAWN, GREEN } from './clips.js';
import { energy } from './music.js';

const $ = (id) => document.getElementById(id), clamp01 = (v) => Math.min(1, Math.max(0, v)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t), span = (p, a, b) => ease(clamp01((p - a) / (b - a)));
const root = $('show'), canvas = $('shView'), small = matchMedia('(max-width: 900px)').matches, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const by = Object.fromEntries([...CLIPS, DAWN, GREEN].map((c) => [c.id, c]));
let vids = {}; const vid = (id) => (vids[id] ??= Object.assign(loadVideo(small ? by[id].small : by[id].src), { loop: true }));
const RAW = [[0, 1, 1, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], dim = (e, s = 1) => [[e, 1, s, 0], ...RAW.slice(1)];
const part = (v, n) => { const x = clamp01(v) * n, i = Math.min(n - 1, Math.floor(x)); return [i, x - i]; };
let fx = null, titler, A = 1.78, time = 0;
const draw = (o) => fx.draw({ gA: RAW, gB: RAW, time, ...o });

/* keyframes of the flying clip: x, y, width, tilt */
const KF = [[.2, .72, .24, -.22], [.42, .4, .34, .12], [.7, .68, .28, -.1], [.8, .36, .4, .2], [.5, .55, .62, 0]];
const fly = (v) => { const n = KF.length - 1, [i, f] = part(v, n), a = KF[i], b = KF[i + 1], e = ease(f), y = Math.sin(e * Math.PI) * .08 * (i % 2 ? 1 : -1); return a.map((q, k) => lerp(q, b[k], e) + (k === 1 ? y : 0)); };
const SHOT = [[1, 0, 0, 0], [1.75, .1, .04, 0], [1.35, -.08, 0, 0], [1.3, 0, 0, .087], [1.9, -.16, -.05, 0], [1.4, .12, 0, -.026]];
const RATIO = [['16:9', 16 / 9], ['9:16', 9 / 16], ['1:1', 1], ['4:5', .8], ['2.39:1', 2.39]];
const WORDS = ['Good morning', 'Open all night', 'Cappadocia', 'and then the wind came', 'Day 3, 5:40 am', 'Signal lost', 'Up we go', 'The end'];
const BG = ['clouds', 'river', 'camel', 'dawn'], STACK = ['town', 'potter', 'river', 'clouds', 'bazaar'], FXS = ['Pixelate', 'Gaussian Blur', 'Glow', 'RGB Split', 'Posterize', 'Scanlines'];

/* every scene: how long it is, which clips it needs, and what to draw at v (0..1). It may return texts for its caption. */
const SC = [
  { len: 1.5, use: () => ['dawn'], draw(v, cut) {                  // one picture zooms out into a wall of looks, then the wall shuffles
    const s = lerp(5, 1, span(v, .04, .55)) / 5, N = Math.floor(clamp01((v - .55) / .42) * 14), look = (c, r) => ALL[(((c - 2) * 7 + (r - 2) * 17 + 560) + N * 5) % ALL.length], g = s > .99 ? 0 : .003; if (g) fx.clear(cut); let hold = false;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) { const x = .5 + (c - 2.5) * s, y = .5 + (r - 2.5) * s; if (x >= 1 || y >= 1 || x + s <= 0 || y + s <= 0) continue; const l = look(c, r); draw({ a: vid('dawn'), hold, gA: c === 2 && r === 2 && v < .03 ? RAW : l.v, rect: [x + g, y + g * A, s - g * 2, s - g * 2 * A], cut }); hold = true; }
    return { b: v < .03 ? 'Original' : look(2, 2).n }; } },
  { len: 1.3, use: () => ['town', 'morning'], el: 'shPath', draw(v, cut) { const [x, y, w, r] = fly(v), m = A < 1 ? 1.65 : 1; draw({ a: vid('town'), gA: dim(-.9, .7), mA: [1.05 + v * .08, 0, 0, 0], cut, pip: { src: vid('morning'), x, y: 1 - y, w: Math.min(.92, w * m), rot: -r, border: .006, round: .1, shadow: 1.3 } });
    dots.forEach((d, i) => d.classList.toggle('on', v * (KF.length - 1) >= i - .02)); return { b: `X ${Math.round(x * 1920)}  Y ${Math.round(y * 1080)}  ${Math.round(r * 57.3)}\u00b0` }; } },
  { len: 1.4, use: (v) => ['green', BG[part((v - .3) / .7, 4)[0]]], draw(v, cut) { const k = span(v, .08, .3), [i, f] = part((v - .3) / .7, 4); draw({ a: vid('green'), bg: vid(BG[i]), key: [k * .1, .8, .15, k * .045], mA: [1 + v * .12, 0, 0, 0], cut }); return { b: v < .3 ? `Similarity ${Math.round(k * 20)}%` : `Background ${i + 1} of 4` }; } },
  { len: 1.4, use: () => ['bazaar', 'morning'], draw(v, cut) {     // the inset changes its shape, then takes over the screen
    const [i, f] = part(v / .72, 3), g = span(v, .74, .97), full = Math.max(1, 16 / 9 / A), m = A < 1 ? .74 : .4, pop = v < .72 ? 1 + .16 * Math.exp(-f * 9) * Math.sin(f * 26) - .9 * Math.exp(-f * 22) : 1, sh = v < .72 ? [1, 2, 3][i] : 0;
    draw({ a: vid('bazaar'), gA: dim(-.35), mA: [1.05, 0, 0, 0], cut, pip: { src: vid('morning'), x: lerp(.68, .5, Math.max(g, A < 1 ? 1 : 0)), y: lerp(.56, .5, g), w: lerp(m, full * 1.01, g) * pop, shape: sh, border: .008 * (1 - g), round: .14 * (1 - g), shadow: 1.2 * (1 - g), rot: (1 - g) * Math.sin(v * 9) * .06 } }); return { b: sh ? ['', 'Circle', 'Heart', 'Star'][sh] : 'Rounded' }; } },
  { len: 1.2, use: () => STACK, draw(v, cut) {                      // tracks drop in on top of each other
    draw({ a: vid('town'), gA: dim(-1.1, .6), eA: [.25, 0, 0, 0], cut }); const w = A < 1 ? .62 : .42, h = w * A * 9 / 16; let n = 0;
    STACK.forEach((id, i) => { const k = span(v, .04 + i * .13, .2 + i * .13); if (k <= 0) return; n++; const x = .5 - w / 2 + (i - 2) * (A < 1 ? .075 : .115), y = lerp(1.05, .55 - h / 2 + (2 - i) * (A < 1 ? .1 : .085), k), e = .004; draw({ a: vid(id), hold: false, gA: dim(-9), rect: [x - e, y - e * A, w + e * 2, h + e * 2 * A], cut }); draw({ a: vid(id), hold: true, rect: [x, y, w, h], cut }); });
    return { b: n + (n === 1 ? ' track' : ' tracks') }; } },
  { len: 1.5, use: () => ['potter', 'dawn'], draw(v, cut) { const [i, f] = part(v, 8); draw({ a: vid('potter'), mA: [1.04 + v * .1, 0, 0, 0], pip: { src: vid('dawn') }, blend: i + 1, amount: span(f, 0, .3), cut }); return { h: BLENDS[i + 1] }; } },
  { len: 1.4, use: () => ['river'], draw(v, cut) { const [i, f] = part(v, FXS.length), [e, l] = EFFECTS[FXS[i]](Math.sin(Math.PI * clamp01(f * 1.02)) ** .7 * .9); draw({ a: vid('river'), eA: e, gA: [...RAW.slice(0, 3), l], cut }); return { h: FXS[i] }; } },
  { len: 1.7, use: () => ['clouds'], draw(v, cut) { const [i, f] = part(v, 8), T = f * 2.4; titler.draw({ text: WORDS[i], style: TITLES[i], s: 0, d: 6 }, T); draw({ a: vid('clouds'), gA: dim(-.55, .9), mA: [1.04 + v * .08, 0, 0, 0], text: titler.canvas, over: T > .02 ? 1 : 0, cut }); return { b: TITLES[i] }; } },
  { len: 1.4, use: () => ['camel'], el: 'shWave', draw(v, cut) { const x = v * 24, n = Math.floor(x), f = x - n, m = [...SHOT[Math.floor(n / 2) % 6]]; m[0] *= 1 + .09 * Math.exp(-f * 5) * (n % 2 ? .5 : 1); draw({ a: vid('camel'), mA: m, gA: dim(.35 * Math.exp(-f * 7)), cut }); waveHead.style.transform = `translateX(${v * 100}%)`; return { b: ['Wide', 'Close-up', 'Medium shot', 'Dutch tilt', 'Close-up', 'Side left'][Math.floor(n / 2) % 6] }; } },
  { len: 1.3, use: () => ['dawn'], draw(v, cut) { const [i, f] = part(v, 5), box = (r) => { const h = Math.min(.74, .86 * A / r); return [h * r / A / 2, h / 2]; }, a = i ? box(RATIO[i - 1][1]) : [.5, .5], b = box(RATIO[i][1]), e = span(f, 0, .42); draw({ a: vid('dawn'), mA: [1.02, 0, 0, 0], crop: [lerp(a[0], b[0], e), lerp(a[1], b[1], e), i ? 1 : e, 1], cut }); return { h: RATIO[i][0] }; } },
  { len: 1.6, use: () => ['dawn'], draw(v, cut) {                   // undo runs through everything above, backwards
    const N = 26, [i] = part(v / .84, N), left = Math.round(200 * (1 - clamp01(v / .84))); if (v >= .84) draw({ a: vid('dawn'), mA: [lerp(1.12, 1, span(v, .84, 1)), 0, 0, 0], cut }); else { const q = 1 - i / N, at = q * 9.99, k = Math.min(9, Math.floor(at)); SC[k].draw(clamp01(at - k), cut); }
    return { b: left ? `${left} steps left` : 'Back at the start' }; } },
];
const total = SC.reduce((s, c) => s + c.len, 0), caps = [...root.querySelectorAll('.fl-cap')], path = $('shPath'), wave = $('shWave'), waveHead = $('shWaveHead'), line = $('shHead'), extra = [path, wave];
root.style.setProperty('--len', `${Math.round(total * (small ? 95 : 105)) + 100}svh`);
let dots = [], ready = false, was = -1;
function init() {
  if (ready) return; ready = true; fx = createFx(canvas); titler = createTitler(); if (!fx) return;
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'polyline'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); p.setAttribute('points', Array.from({ length: 121 }, (_, i) => { const [x, y] = fly(i / 120); return `${x * 100},${y * 100}`; }).join(' ')); svg.append(p); path.append(svg);
  dots = KF.map(([x, y]) => { const d = document.createElement('i'); d.className = 'tr-key'; d.style.left = x * 100 + '%'; d.style.top = y * 100 + '%'; path.append(d); return d; });
  for (let i = 0; i < 96; i++) { const b = document.createElement('i'); b.style.height = Math.min(100, 14 + energy(1, i) * 74 * (.75 + .25 * Math.sin(i * 7.3))) + '%'; wave.insertBefore(b, waveHead); }
}
const set = (el, s) => { if (el && el.textContent !== s) el.textContent = s; };
export function update(sy, vh) {
  const top = root.offsetTop, h = root.offsetHeight, near = sy > top - vh * 2 && sy < top + h + vh; if (!near) { if (ready && Object.keys(vids).length && (sy < top - vh * 6 || sy > top + h + vh * 5)) { for (const k in vids) { vids[k].pause(); vids[k].removeAttribute('src'); vids[k].load(); } vids = {}; } else for (const k in vids) if (!vids[k].paused) vids[k].pause(); return; }    // far away: give the video decoders back
  init(); if (!fx) return; let x = clamp01((sy - top) / (h - vh)) * total, i = 0; while (i < SC.length - 1 && x > SC[i].len) x -= SC[i++].len;
  const u = clamp01(x / SC[i].len), last = i === SC.length - 1, W = .1, v = last ? u : clamp01(u / (1 - W)), k = last ? 0 : span(u, 1 - W, 1), nx = SC[i + 1], seen = sy > top - vh && sy < top + h;
  const need = new Set([...SC[i].use(v), ...(nx && u > .35 ? nx.use(0) : [])]); if (seen || sy > top - vh * 2) need.forEach(vid); const live = new Set([...SC[i].use(v), ...(k > 0 ? nx.use(0) : [])]);
  for (const id in vids) { const q = vids[id], on = seen && !reduce && live.has(id); if (on && q.paused) q.play().catch(() => {}); else if (!on && !q.paused) q.pause(); } if (!seen) return;
  const w = Math.round(Math.min(1920, canvas.clientWidth * Math.min(devicePixelRatio || 1, small ? 1.5 : 1.25))), hh = Math.round(w * canvas.clientHeight / canvas.clientWidth); if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; } A = w / hh; time = performance.now() / 1000 % 60;
  for (const id of live) if (vids[id].readyState < 2 && !vids[id].error) return;                              // keep the last picture until the clip is there
  const t = SC[i].draw(v, k > 0 ? [k, 1] : undefined), t2 = k > 0 ? nx.draw(0, [0, k]) : null, n = k > .5 ? i + 1 : i, cap = caps[n], tx = n === i ? t : t2;
  line.style.opacity = k > 0 && k < 1 ? 1 : 0; line.style.transform = `translateX(${k * 100}%)`;
  if (n !== was) { caps.forEach((c, q) => c.classList.toggle('on', q === n)); was = n; } if (tx?.h) set(cap.querySelector('h3'), tx.h); if (tx?.b) set(cap.querySelector('b'), tx.b);
  extra.forEach((e) => e.classList.toggle('on', SC[i].el === e.id && k < .15));
}
