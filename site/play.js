// The playbox: a small, real editor. Clips, cuts, trims, looks, moves, titles, transitions and a video export, all in the browser.
import { createFx, createTitler, TITLES, TRANS, MOVES, EFFECTS, loadVideo } from './fx.js';
import { ALL, CATS, PLAIN } from './looks.js';
import { CLIPS, GREEN } from './clips.js';
import { SONGS, beat, energy, createPlayer } from './music.js';

const $ = (id) => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const root = $('play'), canvas = $('pbView'), lane = $('pbLane'), tlEl = $('pbTimeline');
const small = matchMedia('(max-width: 900px)').matches;
const src = Object.fromEntries([...CLIPS, GREEN].map((c) => [c.id, c]));
const FMT = [['16:9', 1280, 720], ['9:16', 720, 1280], ['1:1', 900, 900], ['4:5', 800, 1000], ['2.39:1', 1280, 536]], SHAPES = ['Rounded', 'Circle', 'Heart', 'Star'], music = createPlayer();
function size() { const [, w, h] = FMT[P.fmt || 0], k = small ? .75 : 1, W = Math.round(w * k / 2) * 2, H = Math.round(h * k / 2) * 2; if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; dirty = true; } }

/* ---------- project ---------- */
let cat = 'Cinematic', uid = 0, P, undo = [], sel = null, t = 0, playing = false, exporting = false, ranging = false, tab = 'cut';
const clip = (id, a = 0, b = src[id].dur, o = {}) => ({ k: ++uid, id, a, b, speed: 1, look: 0, amt: [0, 1, 1, 0], move: 'None', ef: 'None', ea: .5, tr: 0, ...o });
function fresh() { P = { clips: [clip('balloons', 0, 5.1), clip('morning', 0, 3.6), clip('camel', 0, 3.2), clip('clouds', 0, 3.6)], title: null, over: null, music: null, fmt: 0 }; }
const save = () => { undo.push(JSON.stringify(P)); if (undo.length > 80) undo.shift(); };
const len = (c) => (c.b - c.a) / c.speed;
function layout() { let s = 0; for (const c of P.clips) { c.s = s; s += len(c); } return s; }
const total = () => P.clips.reduce((s, c) => s + len(c), 0);
const at = (x) => { layout(); return P.clips.findIndex((c, i) => x < c.s + len(c) - 1e-4 || i === P.clips.length - 1); };
const cur = () => P.clips.find((c) => c.k === sel) || P.clips[at(t)];

/* ---------- video decks: one element per clip in use, the next clip waits already seeked ---------- */
const blobs = {}, decks = new Map(); let decking = 0;
function blob(id) { return (blobs[id] ??= fetch(small ? src[id].small : src[id].src).then((r) => (r.ok ? r.blob() : Promise.reject(r.status))).then((b) => URL.createObjectURL(b))); }
function deck(c) {
  let d = decks.get(c.k);
  if (!d || d.id !== c.id) { const v = loadVideo(''); v.removeAttribute('src'); d = { id: c.id, v, used: 0 }; decks.set(c.k, d); blob(c.id).then((u) => { v.src = u; v.load(); }).catch(() => fail()); }
  d.used = ++decking;
  if (decks.size > 5) { const [k, o] = [...decks].sort((p, q) => p[1].used - q[1].used)[0]; o.v.pause(); o.v.removeAttribute('src'); o.v.load(); decks.delete(k); }
  return d.v;
}
function fail() { $('pbMsg').textContent = 'The test clips could not load. Check your connection and reload the page.'; $('pbMsg').hidden = false; }
const want = (c, x) => clamp(c.a + (x - c.s) * c.speed, 0, src[c.id].dur - .05);
function sync(c, x, run) {
  const v = deck(c), w = want(c, x); if (v.readyState < 1) return v;
  const held = c.a + (x - c.s) * c.speed > src[c.id].dur - .06 || c.a + (x - c.s) * c.speed < 0;
  if (run && !held) { const r = clamp(c.speed, .0625, 16); if (v.playbackRate !== r) v.playbackRate = r; if (Math.abs(v.currentTime - w) > .16 * Math.max(1, r) && !v.seeking) v.currentTime = w; if (v.paused) v.play().catch(() => {}); }
  else { if (!v.paused) v.pause(); if (!v.seeking && Math.abs(v.currentTime - w) > .012) v.currentTime = w; }
  return v;
}

/* ---------- drawing ---------- */
const fx = createFx(canvas), { canvas: txt, draw: drawTitle } = createTitler();
const grade = (c) => { const l = c.look ? ALL[c.look - 1].v : PLAIN, m = l.map((v) => [...v]); m[0][0] += c.amt[0]; m[0][1] *= c.amt[1]; m[0][2] *= c.amt[2]; m[0][3] += c.amt[3]; if (!c.look) { m[0] = [c.amt[0], c.amt[1], c.amt[2], c.amt[3]]; m[3] = [0, 0, 0, 0]; } EFFECTS[c.ef](c.ea)[1].forEach((v, i) => { m[3][i] += v; }); return m; };
const fxOf = (c) => EFFECTS[c.ef](c.ea)[0];
const move = (c, x) => (MOVES[c.move] || MOVES.None)(clamp((x - c.s) / len(c), 0, 1), Math.max(0, x - c.s));
let waiting = 0, ov = null;
function overlay(run) {                                          // the clip on the second track: loops under the whole edit
  const o = P.over; if (!o) { if (ov && !ov.v.paused) ov.v.pause(); return null; }
  if (!ov || ov.id !== o.id) { ov?.v.pause(); const v = loadVideo(''); v.removeAttribute('src'); v.loop = true; ov = { id: o.id, v }; blob(o.id).then((u) => { v.src = u; }).catch(() => {}); v.onseeked = v.onloadeddata = () => { dirty = true; }; }
  const v = ov.v; if (v.readyState < 2) return null; const w = t % (src[o.id].dur - .08);
  if (run) { if (v.paused) v.play().catch(() => {}); } else { if (!v.paused) v.pause(); if (!v.seeking && Math.abs(v.currentTime - w) > .05) v.currentTime = w; }
  return { src: v, x: o.x, y: o.y, w: o.w, shape: o.id === 'green' ? 4 : o.shape, border: o.id === 'green' ? 0 : .008, round: .14, shadow: o.id === 'green' ? 0 : 1, key: o.id === 'green' ? [.1, .8, .15, .045] : null };
}
function draw(run) {
  if (!fx || !P.clips.length) return true;
  const i = at(t), c = P.clips[i]; let a = c, b = null, kind = 0, k = 0;
  for (const j of [i, i + 1]) { const n = P.clips[j], o = P.clips[j - 1]; if (n && o && n.tr) { const d = Math.min(.9, len(n), len(o)); if (Math.abs(t - n.s) < d / 2) { a = o; b = n; kind = n.tr; k = (t - n.s) / d + .5; } } }
  const va = sync(a, t, run), vb = b && sync(b, t, run), nx = P.clips[i + 1];
  if (nx && nx !== b) sync(nx, nx.s - (nx.tr ? .45 : 0), false);
  for (const [q, d] of decks) if (q !== a.k && !(b && q === b.k) && !d.v.paused) d.v.pause();
  if (va.readyState < 2 || (vb && vb.readyState < 2)) return false;
  const T = P.title, on = T && t >= T.s && t < T.s + T.d; if (on) drawTitle(T, t);
  fx.draw({ a: va, b: vb, text: on ? txt : null, over: on ? 1 : 0, pip: overlay(run), eA: fxOf(a), eB: b ? fxOf(b) : undefined, mA: move(a, t), mB: b ? move(b, t) : undefined, gA: grade(a), gB: b && grade(b), kind, k, time: t });
  $('pbLoad').hidden = true; return true;
}

/* ---------- timeline ---------- */
let pps = 60;
const fmt = (x) => { const f = Math.round(x * 30), p = (n) => String(n).padStart(2, '0'); return `${p(Math.floor(f / 1800))}:${p(Math.floor(f / 30) % 60)}:${p(f % 30)}`; };
function build() {
  const T = layout(), w = lane.clientWidth; pps = (w - 4) / Math.max(T, 6); lane.textContent = '';
  P.clips.forEach((c, i) => {
    const d = el('div', 'pb-clip' + (c.k === sel ? ' on' : '')), s = src[c.id], W = len(c) * pps, full = s.dur / c.speed * pps; d.style.left = c.s * pps + 'px'; d.style.width = Math.max(3, W - 2) + 'px'; d.dataset.k = c.k;
    const f = el('div', 'pb-film'), tw = lane.clientHeight * 16 / 9; f.style.width = full + 'px'; f.style.transform = `translateX(${-c.a / c.speed * pps}px)`; for (let x = 0; x < full; x += tw) { const q = el('i'); q.style.cssText = `left:${x}px;width:${tw + 1}px;background-image:url(${s.strip});background-size:1400% 100%;background-position:${Math.min(13, Math.floor((x + tw * .4) / full * 14)) / 13 * 100}% 0`; f.append(q); } d.append(f);
    const n = el('span', 'pb-name', s.name); d.append(n); if (c.speed !== 1) d.append(el('span', 'pb-tag', `${Math.round(c.speed * 100)}%`)); if (c.look) { const q = el('i', 'pb-dot'); q.style.background = `linear-gradient(135deg,${ALL[c.look - 1].s})`; d.append(q); }
    d.append(el('b', 'pb-h l'), el('b', 'pb-h r')); lane.append(d);
    if (i && c.tr) { const x = el('button', 'pb-tr'); x.type = 'button'; x.title = TRANS[c.tr]; x.setAttribute('aria-label', TRANS[c.tr] + ' transition'); x.style.left = c.s * pps + 'px'; x.onclick = () => { sel = c.k; t = Math.max(0, c.s - .8); play(true); open('trans'); build(); }; lane.append(x); }
  });
  const tl = $('pbTitles'); tl.textContent = ''; if (P.title) { const d = el('div', 'pb-title t', P.title.text || 'Title'); d.style.left = P.title.s * pps + 'px'; d.style.width = P.title.d * pps + 'px'; tl.append(d); }
  if (P.over) { const d = el('div', 'pb-title o' + (P.title ? ' low' : ''), src[P.over.id].name + ' on top'); d.style.left = 0; d.style.width = T * pps - 2 + 'px'; tl.prepend(d); }
  drawMusic(T);
  const ru = $('pbRuler'); ru.textContent = ''; const st = pps > 46 ? 1 : pps > 20 ? 2 : 5; for (let x = 0; x <= T + .01; x += st) { const m = el('span', '', `${x}s`); m.style.left = x * pps + 'px'; ru.append(m); }
  head(); $('pbUndo').disabled = !undo.length; $('pbDel').disabled = sel == null || P.clips.length < 2; $('pbRange').setAttribute('aria-pressed', ranging);
  tlEl.classList.toggle('ranging', ranging);
}
function head() { $('pbHead').style.transform = `translateX(${t * pps}px)`; const s = small ? fmt(t) : `${fmt(t)} / ${fmt(total())}`; if ($('pbTc').textContent !== s) $('pbTc').textContent = s; }
function drawMusic(T) {
  const c = $('pbMusic'); c.hidden = P.music == null; if (c.hidden) return; const w = c.width = Math.max(1, Math.round(T * pps - 2)), h = c.height = 30, g = c.getContext('2d'), L = beat(P.music) / 4; c.style.width = w + 'px';
  g.fillStyle = '#123247'; g.fillRect(0, 0, w, h); for (let n = 0; n * L < T; n++) { const x = n * L * pps, a = energy(P.music, n) * h * .62; g.fillStyle = n % 4 ? '#3d9fd6' : '#8fd4ff'; g.fillRect(x + 1, (h - a) / 2, Math.max(1.5, L * pps - 2), a); }
}
function play(on) { if (on && t >= total() - .05) t = 0; playing = on; if (on && P.music != null) music.start(P.music, t); else music.stop(); $('pbPlay').classList.toggle('on', on); $('pbPlay').setAttribute('aria-label', on ? 'Pause' : 'Play'); if (!on) decks.forEach((d) => d.v.pause()); }
function seek(x) { t = clamp(x, 0, total() - .001); head(); dirty = true; if (playing && P.music != null) music.start(P.music, t); }

function splitAt(x) { layout(); const i = P.clips.findIndex((c) => x > c.s + .06 && x < c.s + len(c) - .06); if (i < 0) return false; const c = P.clips[i], m = c.a + (x - c.s) * c.speed, n = { ...c, amt: [...c.amt], k: ++uid, a: m, tr: 0 }; c.b = m; P.clips.splice(i + 1, 0, n); layout(); return true; }
function doSplit() { save(); if (splitAt(t)) { sel = P.clips[at(t)].k; say('Split. Now pick the half you want to change.'); } else { undo.pop(); say('Move the playhead inside a clip first.'); } changed(); }
function del() { if (sel == null || P.clips.length < 2) return; save(); const i = P.clips.findIndex((c) => c.k === sel); if (i < 0) { undo.pop(); return; } const g = P.clips[i]; P.clips.splice(i, 1); sel = null; t = clamp(t, 0, total() - .01); if (t > g.s) t = Math.max(0, g.s - .6); say('Gone, and the gap closed by itself.'); changed('cut'); }
function back() { if (!undo.length) return; P = JSON.parse(undo.pop()); if (!P.clips.some((c) => c.k === sel)) sel = null; t = clamp(t, 0, total() - .01); if (playing) play(false); size(); say('Undone.'); changed(); }
const say = (s) => { $('pbSay').textContent = s; };
let dirty = true;
function changed(k) { layout(); dirty = true; build(); panel(); check(k); }

/* pointer: click the ruler to seek, drag a clip to move it, drag its edge to trim, Shift-drag to select a range */
tlEl.addEventListener('pointerdown', (e) => {
  if (e.button || exporting || e.target.closest('.pb-tr')) return; const r = lane.getBoundingClientRect(), X = (ev) => (ev.clientX - r.left) / pps, x0 = X(e), hit = e.target.closest('.pb-clip'), c = hit && P.clips.find((q) => q.k === +hit.dataset.k), T = e.target.closest('.pb-title.t');
  layout(); const on = (mv, up) => { tlEl.setPointerCapture(e.pointerId); const m = (ev) => mv(ev), u = (ev) => { tlEl.removeEventListener('pointermove', m); tlEl.removeEventListener('pointerup', u); tlEl.removeEventListener('pointercancel', u); up && up(ev); }; tlEl.addEventListener('pointermove', m); tlEl.addEventListener('pointerup', u); tlEl.addEventListener('pointercancel', u); };
  if (hit && (e.shiftKey || ranging)) {
    e.preventDefault(); play(false); const g = $('pbSel'); let a = x0, b = x0; g.hidden = false; const put = () => { g.style.left = Math.min(a, b) * pps + 'px'; g.style.width = Math.abs(b - a) * pps + 'px'; }; put();
    on((ev) => { b = clamp(X(ev), 0, total()); put(); seek(b); }, () => { g.hidden = true; const [p, q] = [Math.min(a, b), Math.max(a, b)]; if (q - p < .12) { ranging = false; return build(); } save(); splitAt(p); splitAt(q); layout(); const m = P.clips[at((p + q) / 2)]; sel = m.k; ranging = false; say('That piece is selected. ' + (small ? 'Tap' : 'Press') + ' Delete to remove it.'); seek(p); changed(); });
  } else if (T) { const s0 = P.title.s; save(); on((ev) => { P.title.s = clamp(s0 + X(ev) - x0, 0, Math.max(0, total() - .5)); T.style.left = P.title.s * pps + 'px'; dirty = true; }, () => { open('title'); build(); });
  } else if (e.target.classList.contains('pb-h')) {
    const L = e.target.classList.contains('l'), a0 = c.a, b0 = c.b, s = src[c.id]; let did = false; play(false); sel = c.k;
    on((ev) => { if (!did) { save(); did = true; } const d = (X(ev) - x0) * c.speed; if (L) c.a = clamp(a0 + d, 0, c.b - .3); else c.b = clamp(b0 + d, c.a + .3, s.dur); layout(); hit.style.width = Math.max(3, len(c) * pps - 2) + 'px'; if (L) hit.querySelector('.pb-film').style.transform = `translateX(${-c.a / c.speed * pps}px)`; t = L ? c.s + .001 : c.s + len(c) - .03; head(); dirty = true; }, () => { if (did) say('Trimmed. The clips after it moved along.'); changed('cut'); });
  } else if (c) {
    let moved = false; const i0 = P.clips.indexOf(c); sel = c.k; const el0 = hit; lane.querySelectorAll('.on').forEach((n) => n.classList.remove('on')); el0.classList.add('on');
    on((ev) => { const d = (X(ev) - x0) * pps; if (!moved && Math.abs(d) < 7) return; moved = true; el0.classList.add('drag'); el0.style.transform = `translateX(${d}px)`; }, (ev) => {
      if (!moved) { seek(x0); return changed(); }
      const x = X(ev); let to = 0; P.clips.forEach((q) => { if (q !== c && x > q.s + len(q) / 2) to++; }); if (to !== i0) { save(); P.clips.splice(i0, 1); P.clips.splice(to, 0, c); P.clips[0].tr = 0; say('Moved.'); } layout(); t = c.s + .01; changed(); });
  } else { play(false); seek(x0); on((ev) => seek(X(ev))); }
});

/* ---------- the tutorial: each tab is one step with its own controls ---------- */
const done = new Set();
const STEPS = [
  ['cut', 'Cut', 'Take the test card out', () => (small ? 'Somebody left a colour test card in the balloon clip. Tap Select range, swipe across it on the timeline, then tap Delete.' : 'Somebody left a colour test card in the balloon clip. Hold Shift and drag across it on the timeline, then press Delete.')],
  ['look', 'Look', 'Grade a clip', () => 'Pick a clip on the timeline and choose a look. Then push the sliders until you like it.'],
  ['move', 'Motion', 'Make it move', () => 'Give the selected clip a camera move, or change how fast it plays.'],
  ['fx', 'Effects', 'Mess with the picture', () => 'Put an effect on the selected clip and set how strong it is.'],
  ['trans', 'Transition', 'Join two clips', () => 'Choose how the selected clip comes in. It plays right away so you can compare.'],
  ['over', 'Overlay', 'Add a second track', () => 'Pick a clip to put on top, then drag it around in the picture. The balloon comes with its green screen already removed.'],
  ['title', 'Title', 'Put your name on it', () => 'Type something. You can drag the title along its track.'],
  ['music', 'Music', 'Cut it to a beat', () => 'Choose a song, then let the cuts land on the beat.'],
  ['format', 'Format', 'Pick a screen', () => 'Same edit, different shape. Overlays and titles stay where you can see them.'],
  ['export', 'Export', 'Keep your video', () => 'Your edit gets rendered right here and saved as a video file. Nothing is uploaded.'],
];
const hasCard = () => P.clips.some((c) => src[c.id].card && Math.min(c.b, src[c.id].card[1]) - Math.max(c.a, src[c.id].card[0]) > .2);
function check(k) { if (!k || done.has(k) || (k === 'cut' && hasCard())) return; done.add(k); marks(); }
function marks() { STEPS.forEach(([k]) => { const b = $('pbt-' + k), d = done.has(k); b.classList.toggle('done', d); b.querySelector('i').setAttribute('aria-label', d ? 'done' : ''); }); $('pbCount').textContent = done.size === STEPS.length ? 'All ten done. You can edit now.' : `${done.size} of ${STEPS.length} done`; root.classList.toggle('alldone', done.size === STEPS.length); }
/* music helpers: both only move cuts, like the real ones */
function snap() { save(); const B = beat(P.music); P.clips.forEach((c) => { const most = (src[c.id].dur - c.a) / c.speed; let n = Math.max(1, Math.round(len(c) / B)); while (n > 1 && n * B > most) n--; c.b = Math.min(src[c.id].dur, c.a + n * B * c.speed); }); t = 0; play(true); say('Every cut sits on a beat now.'); changed('music'); }
function beatCams() { save(); const B = beat(P.music) * 2, T = total(); if (P.clips.length < 14) for (let x = B; x < T - .2; x += B) splitAt(x); const M = ['None', 'Close-up', 'Medium shot', 'Dutch tilt']; P.clips.forEach((c, i) => { c.move = M[i % 4]; if (len(c) < .5) c.tr = 0; }); t = 0; play(true); say('One take per clip, four cameras.'); changed('music'); }
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function surprise() {
  save(); P.music = Math.floor(Math.random() * SONGS.length); const B = beat(P.music), ids = CLIPS.map((c) => c.id).sort(() => Math.random() - .5).slice(0, 5), M = Object.keys(MOVES), E = Object.keys(EFFECTS), look = 1 + Math.floor(Math.random() * ALL.length);
  P.clips = ids.map((id, i) => { const a = id === 'balloons' ? 2.85 : 0, n = Math.max(2, Math.min(pick([4, 5, 6]), Math.floor((src[id].dur - a) / B))); return clip(id, a, Math.min(src[id].dur, a + n * B), { look: Math.random() < .7 ? look : 1 + Math.floor(Math.random() * ALL.length), move: pick(M), tr: i ? 1 + Math.floor(Math.random() * (TRANS.length - 1)) : 0, ef: Math.random() < .3 ? pick(E) : 'None', ea: .3 }); });
  P.title = { text: pick(['Seven in the morning', 'Do not look down', 'Hot air', 'Stone and sky', 'Best seat in the house', 'We woke up for this']), style: pick(TITLES), s: .3, d: 3 }; P.over = Math.random() < .35 ? { id: 'green', x: .76, y: .6, w: .75, shape: 1 } : null;
  sel = null; layout(); t = 0; play(true); say('Rolled the dice. Undo brings your own edit back.'); changed();
}
$('pbLuck').onclick = () => { if (exporting) return; surprise(); $('pbEd').scrollIntoView({ block: 'center', behavior: 'smooth' }); };
$('pbReset').onclick = () => { if (exporting) return; save(); play(false); fresh(); sel = null; t = 0; size(); say('Back to the start.'); changed(); };
const tabs = $('pbTabs');
STEPS.forEach(([k, n], i) => { const b = el('button', 'pb-tab'); b.type = 'button'; b.id = 'pbt-' + k; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'pbPanel'); b.append(el('i', ''), n); b.onclick = () => open(k); b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); const q = STEPS[(i + d + STEPS.length) % STEPS.length][0]; open(q); $('pbt-' + q).focus(); } }; tabs.append(b); });
function open(k) { tab = k; STEPS.forEach(([q]) => { const b = $('pbt-' + q), o = q === k; b.classList.toggle('on', o); b.setAttribute('aria-selected', o); b.tabIndex = o ? 0 : -1; }); const b = $('pbt-' + k); tabs.scrollTo({ left: b.offsetLeft - 20, behavior: 'smooth' }); if (small) say(STEPS.find((s) => s[0] === k)[3]()); panel(); }
const chips = (list, on, pick) => { const g = el('div', 'pb-chips'); list.forEach((n, i) => { const b = el('button', i === on ? 'on' : '', n); b.type = 'button'; b.setAttribute('aria-pressed', i === on); b.onclick = () => pick(i, n); g.append(b); }); return g; };
const slider = (key, name, v, a, b, st, show, set) => { const l = el('label', 'pb-sl'), o = el('output', 'mono', show(v)), r = el('input'); r.type = 'range'; r.min = a; r.max = b; r.step = st; r.value = v; l.append(el('span', '', name), o, r); let s = false; r.oninput = () => { if (!s) { save(); s = true; } set(+r.value); o.textContent = show(+r.value); dirty = true; layout(); }; r.onchange = () => { s = false; dirty = true; build(); check(key); }; return l; };
function panel() {
  const p = $('pbPanel'), st = STEPS.find((s) => s[0] === tab), c = cur(), keep = p.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type === 'text'; if (keep && tab === 'title') return;
  p.textContent = ''; p.setAttribute('aria-labelledby', 'pbt-' + tab); p.append(el('h3', '', st[2]), el('p', '', st[3]())); if (!c) return;
  const who = () => p.append(el('p', 'pb-who mono', src[c.id].name));
  if (tab === 'cut') { p.append(el('p', 'pb-keys', '')); p.lastChild.innerHTML = '<kbd>Space</kbd> play <kbd>S</kbd> split <kbd>Del</kbd> delete <kbd>Ctrl</kbd> <kbd>Z</kbd> undo'; p.append(el('p', '', 'Drag a clip to move it, or drag its edges to trim.')); const g = el('div', 'pb-bin'); CLIPS.forEach((s) => { const b = el('button', ''); b.type = 'button'; b.style.backgroundImage = `url(${s.thumb})`; b.append(el('span', '', s.name)); b.setAttribute('aria-label', 'Add ' + s.name); b.onclick = () => { if (P.clips.length > 11) return say('That is enough clips for a demo.'); save(); const n = clip(s.id, 0, Math.min(3, s.dur)); P.clips.push(n); sel = n.k; layout(); t = n.s + .01; say(s.name + ' added to the end.'); changed(); }; g.append(b); }); p.append(el('p', 'pb-lab', 'Add a clip'), g); }
  if (tab === 'look') { who(); const g = el('div', 'looks'); if (c.look) cat = ALL[c.look - 1].c; const show = () => { g.textContent = ''; [[0, { n: 'None', s: '#4a6,#36a' }], ...ALL.map((l, i) => [i + 1, l]).filter(([, l]) => l.c === cat)].forEach(([i, l]) => { const b = el('button', c.look === i ? 'on' : ''), s = el('i'); b.type = 'button'; s.style.background = `linear-gradient(135deg,${l.s})`; b.append(s, l.n); b.setAttribute('aria-pressed', c.look === i); b.onclick = () => { save(); const y = p.scrollTop; c.look = i; sel = c.k; const k = cat; changed('look'); if (!i) cat = k; p.scrollTop = y; }; g.append(b); }); };
    const sl = el('select', 'pb-text pb-select'); sl.setAttribute('aria-label', 'Look category'); CATS.forEach((n) => { const o = el('option', '', `${n} (${ALL.filter((l) => l.c === n).length})`); o.value = n; sl.append(o); }); sl.value = cat; sl.onchange = () => { cat = sl.value; show(); }; show(); p.append(sl, g);
    const pc = (v) => Math.round(v * 100) + '%', sg = (v) => (v > 0 ? '+' : '') + v.toFixed(2); p.append(slider('look', 'Exposure', c.amt[0], -1, 1, .02, sg, (v) => { c.amt[0] = v; }), slider('look', 'Contrast', c.amt[1], .5, 1.6, .01, pc, (v) => { c.amt[1] = v; }), slider('look', 'Saturation', c.amt[2], 0, 2, .01, pc, (v) => { c.amt[2] = v; }), slider('look', 'Warmth', c.amt[3], -1, 1, .02, sg, (v) => { c.amt[3] = v; })); }
  if (tab === 'move') { who(); const m = Object.keys(MOVES); p.append(chips(m, m.indexOf(c.move), (i, n) => { save(); c.move = n; sel = c.k; layout(); t = c.s + .01; play(true); changed('move'); })); p.append(el('p', 'pb-lab', 'Speed')); const sp = [.25, .5, 1, 2, 4]; p.append(chips(sp.map((v) => v * 100 + '%'), sp.indexOf(c.speed), (i) => { save(); c.speed = sp[i]; sel = c.k; layout(); t = c.s + .01; play(true); changed('move'); })); }
  if (tab === 'trans') { let n = c; if (P.clips.indexOf(c) === 0) n = P.clips[1]; if (!n) return; const o = P.clips[P.clips.indexOf(n) - 1]; p.append(el('p', 'pb-who mono', `${src[o.id].name} / ${src[n.id].name}`)); p.append(chips(TRANS, n.tr, (i) => { save(); n.tr = i; sel = n.k; layout(); t = Math.max(0, n.s - .9); play(true); changed('trans'); })); }
  if (tab === 'title') { const T = P.title, inp = el('input', 'pb-text'); inp.type = 'text'; inp.maxLength = 28; inp.value = T ? T.text : ''; inp.placeholder = 'Your title'; inp.setAttribute('aria-label', 'Title text'); const put = (s, txt2) => { if (!P.title) { save(); P.title = { text: txt2, style: s, s: clamp(t, 0, Math.max(0, total() - 3)), d: 3 }; } else { P.title.style = s; P.title.text = txt2; } }; inp.oninput = () => { put(P.title ? P.title.style : 'Title', inp.value); if (!playing) t = P.title.s + 1.4; dirty = true; build(); check('title'); };
    p.append(inp, chips(TITLES, T ? TITLES.indexOf(T.style) : -1, (i, n) => { if (P.title) save(); put(n, inp.value || 'My first edit'); t = P.title.s; play(true); inp.blur(); changed('title'); })); if (T) { const b = el('button', 'linkbtn', 'Remove title'); b.type = 'button'; b.onclick = () => { save(); P.title = null; changed(); }; p.append(b); } }
  if (tab === 'fx') { who(); const n = Object.keys(EFFECTS), pc = (v) => Math.round(v * 100) + '%'; p.append(chips(n, n.indexOf(c.ef), (i) => { save(); c.ef = n[i]; sel = c.k; if (at(t) !== P.clips.indexOf(c)) t = c.s + .05; changed('fx'); })); if (c.ef !== 'None') p.append(slider('fx', 'Strength', c.ea, .05, 1, .01, pc, (v) => { c.ea = v; })); p.append(el('p', '', 'In the editor you can stack these, keyframe them, or put them on an adjustment layer above everything.')); }
  if (tab === 'over') { const o = P.over, g = el('div', 'pb-bin'); [GREEN, ...CLIPS.slice(1)].forEach((s) => { const b = el('button', o && o.id === s.id ? 'on' : ''); b.type = 'button'; b.style.backgroundImage = `url(${s.thumb})`; b.append(el('span', '', s.name)); b.setAttribute('aria-label', 'Put ' + s.name + ' on top'); b.onclick = () => { save(); P.over = { x: .74, y: .66, w: s.id === 'green' ? .7 : .34, shape: 1, ...(P.over || {}), id: s.id }; if (s.id === 'green') P.over.w = Math.max(.6, P.over.w); else if (P.over.w > .58) P.over.w = .34; say('Drag it around in the picture.'); changed('over'); }; g.append(b); }); p.append(g);
    if (o) { if (o.id !== 'green') p.append(chips(SHAPES, o.shape, (i) => { save(); o.shape = i; changed('over'); })); p.append(slider('over', 'Size', o.w, .15, 1.2, .01, (v) => Math.round(v * 100) + '%', (v) => { o.w = v; })); const b = el('button', 'linkbtn', 'Remove overlay'); b.type = 'button'; b.onclick = () => { save(); P.over = null; changed(); }; p.append(b); } }
  if (tab === 'music') { const names = ['No music', ...SONGS.map((s) => s.name)]; p.append(chips(names, P.music == null ? 0 : P.music + 1, (i) => { save(); P.music = i ? i - 1 : null; if (i) { t = 0; play(true); } else play(false); changed(i ? 'music' : ''); }));
    if (P.music != null) { p.append(el('p', 'pb-who mono', `${SONGS[P.music].bpm} beats per minute`)); const b = (n, f) => { const q = el('button', 'pb-wide', n); q.type = 'button'; q.onclick = f; p.append(q); }; b('Snap every cut to the beat', snap); b('Switch cameras on the beat', beatCams); p.append(el('p', '', 'The editor finds the beats in your own music and can do both of these with it.')); } }
  if (tab === 'format') { p.append(chips(FMT.map((f) => f[0]), P.fmt, (i) => { save(); P.fmt = i; size(); changed('format'); })); p.append(el('p', '', 'The editor has presets up to 4K, vertical, square, portrait and cinema, from 23.976 to 60 frames per second.')); }
  if (tab === 'export') { const can = canvas.captureStream && window.MediaRecorder; const b = el('button', 'btn', exporting ? 'Rendering' : 'Export my video'); b.type = 'button'; b.disabled = exporting || !can; b.onclick = exportIt; const bar = el('div', 'bar'); bar.append(el('i')); bar.firstChild.id = 'pbBar'; p.append(el('p', 'pb-who mono', `my-first-edit, ${canvas.width} × ${canvas.height}, ${total().toFixed(1)} s`), bar, b); if (!can) p.append(el('p', '', 'This browser cannot record video, so the export only works in the real editor.')); p.append(el('p', '', 'The real editor exports up to 4K as MP4, H.265, ProRes or GIF, and faster than real time.')); }
}

/* ---------- export: play it once and record the canvas ---------- */
let rec = null;
function exportIt() {
  const A = P.music != null && music.stream, type = (A ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'] : ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']).find((m) => MediaRecorder.isTypeSupported(m)); if (!type) return;
  const parts = [], stream = canvas.captureStream(30); if (A) stream.addTrack(A.getAudioTracks()[0]); rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 9e6 });
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  rec.onstop = () => { const ok = rec.ok; rec = null; exporting = false; root.classList.remove('exporting'); play(false); if (ok) { const a = el('a'), u = URL.createObjectURL(new Blob(parts, { type })); a.href = u; a.download = 'my-first-edit.' + (type.includes('mp4') ? 'mp4' : 'webm'); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); done.add('export'); marks(); say('Saved to your downloads. That was a complete edit.'); } else say('Export stopped, because the editor was out of view.'); panel(); };
  exporting = true; root.classList.add('exporting'); t = 0; play(true); panel(); say('Rendering. Keep this part of the page in view.'); rec.pending = true;
}

/* ---------- loop ---------- */
let last = 0, seen = false, started = false;
function tick(now) {
  if (!seen) return; requestAnimationFrame(tick); const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
  if (!playing && !dirty && ![...decks.values()].some((d) => d.v.seeking)) { if (now - waiting < 400) draw(false); return; }
  waiting = now; const ok = draw(playing); if (ok) dirty = false;
  if (rec && rec.pending && ok) { rec.pending = false; rec.start(500); }
  if (playing && ok) { t += dt; music.tick(t); const T = total(); if (t >= T) { if (exporting) { t = T - .001; rec.ok = true; rec.stop(); } else { t = 0; if (!hold) play(false); } } head(); if (exporting && $('pbBar')) $('pbBar').style.transform = `scaleX(${t / T})`; }
}
let hold = false;
function start() { if (started) return; started = true; fresh(); size(); layout(); open('cut'); build(); marks(); if (!fx) return fail(); CLIPS.slice(0, 4).reduce((q, c) => q.then(() => blob(c.id)).catch(() => {}), Promise.resolve()); }
new IntersectionObserver(([e]) => { if (e.isIntersecting) start(); }, { rootMargin: '150% 0px' }).observe(root);
new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) { start(); dirty = true; last = performance.now(); requestAnimationFrame(tick); } if (!seen && was) { play(false); if (rec && rec.state !== 'inactive') rec.stop(); } }, { threshold: 0 }).observe($('pbEd'));
new ResizeObserver(() => { if (started) build(); }).observe(lane);

$('pbPlay').onclick = () => play(!playing); $('pbSplit').onclick = doSplit; $('pbDel').onclick = del; $('pbUndo').onclick = back; $('pbRange').onclick = () => { ranging = !ranging; if (ranging) say('Now drag across the part you want to cut.'); build(); }; 
/* the picture: click to play, drag the overlay to move it */
canvas.addEventListener('pointerdown', (e) => {
  if (e.button || exporting) return; const r = canvas.getBoundingClientRect(), k = Math.min(r.width / canvas.width, r.height / canvas.height), w = canvas.width * k, h = canvas.height * k, X = (ev) => (ev.clientX - r.left - (r.width - w) / 2) / w, Y = (ev) => 1 - (ev.clientY - r.top - (r.height - h) / 2) / h, o = P.over, x0 = X(e), y0 = Y(e);
  const hw = o ? o.w / 2 * (o.id === 'green' ? .45 : 1) : 0, hit = o && Math.abs(x0 - o.x) < hw && Math.abs(y0 - o.y) < (o.shape && o.id !== 'green' ? o.w : o.w * .5625) / 2 * w / h, ox = o?.x, oy = o?.y; let moved = false; if (hit) { e.preventDefault(); canvas.setPointerCapture(e.pointerId); }
  const m = (ev) => { if (!hit || (!moved && Math.hypot(X(ev) - x0, Y(ev) - y0) < .008)) return; if (!moved) { save(); moved = true; } o.x = clamp(ox + X(ev) - x0, 0, 1); o.y = clamp(oy + Y(ev) - y0, 0, 1); dirty = true; };
  const u = () => { canvas.removeEventListener('pointermove', m); canvas.removeEventListener('pointercancel', u); canvas.removeEventListener('pointerup', up); if (moved) { check('over'); build(); } }, up = () => { u(); if (!moved) play(!playing); };
  canvas.addEventListener('pointermove', m); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', u);
});
canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || !P) return; canvas.style.cursor = P.over ? 'grab' : 'pointer'; });
canvas.addEventListener('touchmove', (e) => { if (P?.over && tab === 'over') e.preventDefault(); }, { passive: false });
root.addEventListener('click', (e) => { const b = e.target.closest('.pb-bar button'); if (b && e.detail) b.blur(); });
document.addEventListener('keydown', (e) => {
  if (!seen || exporting || e.altKey || e.target.matches('input[type=text]')) return; const r = $('pbEd').getBoundingClientRect(); if (r.top > innerHeight * .6 || r.bottom < innerHeight * .4) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); back(); } else if (e.ctrlKey || e.metaKey) return;
  else if (k === ' ' && !e.target.closest('button,a,input')) { e.preventDefault(); play(!playing); } else if (k === 's') { e.preventDefault(); doSplit(); } else if ((k === 'delete' || k === 'backspace') && sel != null) { e.preventDefault(); del(); } else if ((k === 'arrowleft' || k === 'arrowright') && !e.target.closest('input,[role=tab]')) { e.preventDefault(); play(false); seek(t + (k === 'arrowleft' ? -1 : 1) / (e.shiftKey ? 3 : 30)); }
});
