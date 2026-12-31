// The playbox: a small, real editor. Clips, cuts, trims, looks, moves, titles, transitions and a video export, all in the browser.
import { createFx, createTitler, TITLES, TRANS, MOVES, loadVideo } from './fx.js';
import { LOOKS, PLAIN } from './looks.js';
import { CLIPS } from './clips.js';

const $ = (id) => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const root = $('play'), canvas = $('pbView'), lane = $('pbLane'), tlEl = $('pbTimeline');
const small = matchMedia('(max-width: 900px)').matches;
const src = Object.fromEntries(CLIPS.map((c) => [c.id, c]));
canvas.width = small ? 960 : 1280; canvas.height = small ? 540 : 720;

/* ---------- project ---------- */
let uid = 0, P, undo = [], sel = null, t = 0, playing = false, exporting = false, ranging = false, tab = 'cut';
const clip = (id, a = 0, b = src[id].dur, o = {}) => ({ k: ++uid, id, a, b, speed: 1, look: 0, amt: [0, 1, 1, 0], move: 'None', tr: 0, ...o });
function fresh() { P = { clips: [clip('balloons', 0, 5.1), clip('morning', 0, 3.6), clip('camel', 0, 3.2), clip('clouds', 0, 3.6)], title: null }; }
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
const grade = (c) => { const l = c.look ? LOOKS[c.look - 1].v : PLAIN, m = l.map((v) => [...v]); m[0][0] += c.amt[0]; m[0][1] *= c.amt[1]; m[0][2] *= c.amt[2]; m[0][3] += c.amt[3]; if (!c.look) { m[0] = [c.amt[0], c.amt[1], c.amt[2], c.amt[3]]; m[3] = [0, 0, 0, 0]; } return m; };
const move = (c, x) => (MOVES[c.move] || MOVES.None)(clamp((x - c.s) / len(c), 0, 1), Math.max(0, x - c.s));
let waiting = 0;
function draw(run) {
  if (!fx || !P.clips.length) return true;
  const i = at(t), c = P.clips[i]; let a = c, b = null, kind = 0, k = 0;
  for (const j of [i, i + 1]) { const n = P.clips[j], o = P.clips[j - 1]; if (n && o && n.tr) { const d = Math.min(.9, len(n), len(o)); if (Math.abs(t - n.s) < d / 2) { a = o; b = n; kind = n.tr; k = (t - n.s) / d + .5; } } }
  const va = sync(a, t, run), vb = b && sync(b, t, run), nx = P.clips[i + 1];
  if (nx && nx !== b) sync(nx, nx.s - (nx.tr ? .45 : 0), false);
  for (const [q, d] of decks) if (q !== a.k && !(b && q === b.k) && !d.v.paused) d.v.pause();
  if (va.readyState < 2 || (vb && vb.readyState < 2)) return false;
  const T = P.title, on = T && t >= T.s && t < T.s + T.d; if (on) drawTitle(T, t);
  fx.draw({ a: va, b: vb, text: on ? txt : null, over: on ? 1 : 0, mA: move(a, t), mB: b ? move(b, t) : undefined, gA: grade(a), gB: b && grade(b), kind, k, time: t });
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
    const n = el('span', 'pb-name', s.name); d.append(n); if (c.speed !== 1) d.append(el('span', 'pb-tag', `${Math.round(c.speed * 100)}%`)); if (c.look) { const q = el('i', 'pb-dot'); q.style.background = `linear-gradient(135deg,${LOOKS[c.look - 1].s})`; d.append(q); }
    d.append(el('b', 'pb-h l'), el('b', 'pb-h r')); lane.append(d);
    if (i && c.tr) { const x = el('button', 'pb-tr'); x.type = 'button'; x.title = TRANS[c.tr]; x.setAttribute('aria-label', TRANS[c.tr] + ' transition'); x.style.left = c.s * pps + 'px'; x.onclick = () => { sel = c.k; t = Math.max(0, c.s - .8); play(true); open('trans'); build(); }; lane.append(x); }
  });
  const tl = $('pbTitles'); tl.textContent = ''; if (P.title) { const d = el('div', 'pb-title', P.title.text || 'Title'); d.style.left = P.title.s * pps + 'px'; d.style.width = P.title.d * pps + 'px'; tl.append(d); }
  const ru = $('pbRuler'); ru.textContent = ''; const st = pps > 46 ? 1 : pps > 20 ? 2 : 5; for (let x = 0; x <= T + .01; x += st) { const m = el('span', '', `${x}s`); m.style.left = x * pps + 'px'; ru.append(m); }
  head(); $('pbUndo').disabled = !undo.length; $('pbDel').disabled = sel == null || P.clips.length < 2; $('pbRange').setAttribute('aria-pressed', ranging);
  tlEl.classList.toggle('ranging', ranging);
}
function head() { $('pbHead').style.transform = `translateX(${t * pps}px)`; const s = small ? fmt(t) : `${fmt(t)} / ${fmt(total())}`; if ($('pbTc').textContent !== s) $('pbTc').textContent = s; }
function play(on) { if (on && t >= total() - .05) t = 0; playing = on; $('pbPlay').classList.toggle('on', on); $('pbPlay').setAttribute('aria-label', on ? 'Pause' : 'Play'); if (!on) decks.forEach((d) => d.v.pause()); }
function seek(x) { t = clamp(x, 0, total() - .001); head(); dirty = true; }

function splitAt(x) { layout(); const i = P.clips.findIndex((c) => x > c.s + .06 && x < c.s + len(c) - .06); if (i < 0) return false; const c = P.clips[i], m = c.a + (x - c.s) * c.speed, n = { ...c, amt: [...c.amt], k: ++uid, a: m, tr: 0 }; c.b = m; P.clips.splice(i + 1, 0, n); layout(); return true; }
function doSplit() { save(); if (splitAt(t)) { sel = P.clips[at(t)].k; say('Split. Now pick the half you want to change.'); } else { undo.pop(); say('Move the playhead inside a clip first.'); } changed(); }
function del() { if (sel == null || P.clips.length < 2) return; save(); const i = P.clips.findIndex((c) => c.k === sel); if (i < 0) { undo.pop(); return; } const g = P.clips[i]; P.clips.splice(i, 1); sel = null; t = clamp(t, 0, total() - .01); if (t > g.s) t = Math.max(0, g.s - .6); say('Gone, and the gap closed by itself.'); changed(); }
function back() { if (!undo.length) return; P = JSON.parse(undo.pop()); if (!P.clips.some((c) => c.k === sel)) sel = null; t = clamp(t, 0, total() - .01); say('Undone.'); changed(); }
const say = (s) => { $('pbSay').textContent = s; };
let dirty = true;
function changed() { layout(); dirty = true; build(); panel(); check(); }

/* pointer: click the ruler to seek, drag a clip to move it, drag its edge to trim, Shift-drag to select a range */
tlEl.addEventListener('pointerdown', (e) => {
  if (e.button || exporting || e.target.closest('.pb-tr')) return; const r = lane.getBoundingClientRect(), X = (ev) => (ev.clientX - r.left) / pps, x0 = X(e), hit = e.target.closest('.pb-clip'), c = hit && P.clips.find((q) => q.k === +hit.dataset.k), T = e.target.closest('.pb-title');
  layout(); const on = (mv, up) => { tlEl.setPointerCapture(e.pointerId); const m = (ev) => mv(ev), u = (ev) => { tlEl.removeEventListener('pointermove', m); tlEl.removeEventListener('pointerup', u); tlEl.removeEventListener('pointercancel', u); up && up(ev); }; tlEl.addEventListener('pointermove', m); tlEl.addEventListener('pointerup', u); tlEl.addEventListener('pointercancel', u); };
  if (hit && (e.shiftKey || ranging)) {
    e.preventDefault(); play(false); const g = $('pbSel'); let a = x0, b = x0; g.hidden = false; const put = () => { g.style.left = Math.min(a, b) * pps + 'px'; g.style.width = Math.abs(b - a) * pps + 'px'; }; put();
    on((ev) => { b = clamp(X(ev), 0, total()); put(); seek(b); }, () => { g.hidden = true; const [p, q] = [Math.min(a, b), Math.max(a, b)]; if (q - p < .12) { ranging = false; return build(); } save(); splitAt(p); splitAt(q); layout(); const m = P.clips[at((p + q) / 2)]; sel = m.k; ranging = false; say('That piece is selected. ' + (small ? 'Tap' : 'Press') + ' Delete to remove it.'); seek(p); changed(); });
  } else if (T) { const s0 = P.title.s; save(); on((ev) => { P.title.s = clamp(s0 + X(ev) - x0, 0, Math.max(0, total() - .5)); T.style.left = P.title.s * pps + 'px'; dirty = true; }, () => { open('title'); build(); });
  } else if (e.target.classList.contains('pb-h')) {
    const L = e.target.classList.contains('l'), a0 = c.a, b0 = c.b, s = src[c.id]; let did = false; play(false); sel = c.k;
    on((ev) => { if (!did) { save(); did = true; } const d = (X(ev) - x0) * c.speed; if (L) c.a = clamp(a0 + d, 0, c.b - .3); else c.b = clamp(b0 + d, c.a + .3, s.dur); layout(); hit.style.width = Math.max(3, len(c) * pps - 2) + 'px'; if (L) hit.querySelector('.pb-film').style.transform = `translateX(${-c.a / c.speed * pps}px)`; t = L ? c.s + .001 : c.s + len(c) - .03; head(); dirty = true; }, () => { if (did) say('Trimmed. The clips after it moved along.'); changed(); });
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
  ['trans', 'Transition', 'Join two clips', () => 'Choose how the selected clip comes in. It plays right away so you can compare.'],
  ['title', 'Title', 'Put your name on it', () => 'Type something. You can drag the title along its track.'],
  ['export', 'Export', 'Keep your video', () => 'Your edit gets rendered right here and saved as a video file. Nothing is uploaded.'],
];
const hasCard = () => P.clips.some((c) => src[c.id].card && Math.min(c.b, src[c.id].card[1]) - Math.max(c.a, src[c.id].card[0]) > .2);
function check() {
  const was = done.size;
  if (!hasCard()) done.add('cut'); if (P.clips.some((c) => c.look)) done.add('look'); if (P.clips.some((c) => c.move !== 'None' || c.speed !== 1)) done.add('move'); if (P.clips.some((c) => c.tr)) done.add('trans'); if (P.title) done.add('title');
  if (done.size !== was || !was) marks();
}
function marks() { STEPS.forEach(([k]) => { const b = $('pbt-' + k), d = done.has(k); b.classList.toggle('done', d); b.querySelector('i').setAttribute('aria-label', d ? 'done' : ''); }); $('pbCount').textContent = done.size === 6 ? 'All six done. You can edit now.' : `${done.size} of 6 done`; root.classList.toggle('alldone', done.size === 6); }
const tabs = $('pbTabs');
STEPS.forEach(([k, n], i) => { const b = el('button', 'pb-tab'); b.type = 'button'; b.id = 'pbt-' + k; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'pbPanel'); b.append(el('i', ''), n); b.onclick = () => open(k); b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); const q = STEPS[(i + d + 6) % 6][0]; open(q); $('pbt-' + q).focus(); } }; tabs.append(b); });
function open(k) { tab = k; STEPS.forEach(([q]) => { const b = $('pbt-' + q), o = q === k; b.classList.toggle('on', o); b.setAttribute('aria-selected', o); b.tabIndex = o ? 0 : -1; }); const b = $('pbt-' + k); tabs.scrollTo({ left: b.offsetLeft - 20, behavior: 'smooth' }); if (small) say(STEPS.find((s) => s[0] === k)[3]()); panel(); }
const chips = (list, on, pick) => { const g = el('div', 'pb-chips'); list.forEach((n, i) => { const b = el('button', i === on ? 'on' : '', n); b.type = 'button'; b.setAttribute('aria-pressed', i === on); b.onclick = () => pick(i, n); g.append(b); }); return g; };
const slider = (name, v, a, b, st, show, set) => { const l = el('label', 'pb-sl'), o = el('output', 'mono', show(v)), r = el('input'); r.type = 'range'; r.min = a; r.max = b; r.step = st; r.value = v; l.append(el('span', '', name), o, r); let s = false; r.oninput = () => { if (!s) { save(); s = true; } set(+r.value); o.textContent = show(+r.value); dirty = true; layout(); }; r.onchange = () => { s = false; dirty = true; build(); check(); }; return l; };
function panel() {
  const p = $('pbPanel'), st = STEPS.find((s) => s[0] === tab), c = cur(), keep = p.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type === 'text'; if (keep && tab === 'title') return;
  p.textContent = ''; p.setAttribute('aria-labelledby', 'pbt-' + tab); p.append(el('h3', '', st[2]), el('p', '', st[3]())); if (!c) return;
  const who = () => p.append(el('p', 'pb-who mono', src[c.id].name));
  if (tab === 'cut') { p.append(el('p', 'pb-keys', '')); p.lastChild.innerHTML = '<kbd>Space</kbd> play <kbd>S</kbd> split <kbd>Del</kbd> delete <kbd>Ctrl</kbd> <kbd>Z</kbd> undo'; p.append(el('p', '', 'Drag a clip to move it, or drag its edges to trim.')); const g = el('div', 'pb-bin'); CLIPS.forEach((s) => { const b = el('button', ''); b.type = 'button'; b.style.backgroundImage = `url(${s.thumb})`; b.append(el('span', '', s.name)); b.setAttribute('aria-label', 'Add ' + s.name); b.onclick = () => { if (P.clips.length > 11) return say('That is enough clips for a demo.'); save(); const n = clip(s.id, 0, Math.min(3, s.dur)); P.clips.push(n); sel = n.k; layout(); t = n.s + .01; say(s.name + ' added to the end.'); changed(); }; g.append(b); }); p.append(el('p', 'pb-lab', 'Add a clip'), g); }
  if (tab === 'look') { who(); const g = el('div', 'looks'); [{ n: 'None', s: '#4a6,#36a' }, ...LOOKS].forEach((l, i) => { const b = el('button', c.look === i ? 'on' : ''), s = el('i'); b.type = 'button'; s.style.background = `linear-gradient(135deg,${l.s})`; b.append(s, l.n); b.setAttribute('aria-pressed', c.look === i); b.onclick = () => { save(); c.look = i; sel = c.k; changed(); }; g.append(b); }); p.append(g);
    const pc = (v) => Math.round(v * 100) + '%', sg = (v) => (v > 0 ? '+' : '') + v.toFixed(2); p.append(slider('Exposure', c.amt[0], -1, 1, .02, sg, (v) => { c.amt[0] = v; }), slider('Contrast', c.amt[1], .5, 1.6, .01, pc, (v) => { c.amt[1] = v; }), slider('Saturation', c.amt[2], 0, 2, .01, pc, (v) => { c.amt[2] = v; }), slider('Warmth', c.amt[3], -1, 1, .02, sg, (v) => { c.amt[3] = v; })); }
  if (tab === 'move') { who(); const m = Object.keys(MOVES); p.append(chips(m, m.indexOf(c.move), (i, n) => { save(); c.move = n; sel = c.k; layout(); t = c.s + .01; play(true); changed(); })); p.append(el('p', 'pb-lab', 'Speed')); const sp = [.25, .5, 1, 2, 4]; p.append(chips(sp.map((v) => v * 100 + '%'), sp.indexOf(c.speed), (i) => { save(); c.speed = sp[i]; sel = c.k; layout(); t = c.s + .01; play(true); changed(); })); }
  if (tab === 'trans') { let n = c; if (P.clips.indexOf(c) === 0) n = P.clips[1]; if (!n) return; const o = P.clips[P.clips.indexOf(n) - 1]; p.append(el('p', 'pb-who mono', `${src[o.id].name} / ${src[n.id].name}`)); p.append(chips(TRANS, n.tr, (i) => { save(); n.tr = i; sel = n.k; layout(); t = Math.max(0, n.s - .9); play(true); changed(); })); }
  if (tab === 'title') { const T = P.title, inp = el('input', 'pb-text'); inp.type = 'text'; inp.maxLength = 28; inp.value = T ? T.text : ''; inp.placeholder = 'Your title'; inp.setAttribute('aria-label', 'Title text'); const put = (s, txt2) => { if (!P.title) { save(); P.title = { text: txt2, style: s, s: clamp(t, 0, Math.max(0, total() - 3)), d: 3 }; } else { P.title.style = s; P.title.text = txt2; } }; inp.oninput = () => { put(P.title ? P.title.style : 'Title', inp.value); if (!playing) t = P.title.s + 1.4; dirty = true; build(); check(); };
    p.append(inp, chips(TITLES, T ? TITLES.indexOf(T.style) : -1, (i, n) => { if (P.title) save(); put(n, inp.value || 'My first edit'); t = P.title.s; play(true); inp.blur(); changed(); })); if (T) { const b = el('button', 'linkbtn', 'Remove title'); b.type = 'button'; b.onclick = () => { save(); P.title = null; changed(); }; p.append(b); } }
  if (tab === 'export') { const can = canvas.captureStream && window.MediaRecorder; const b = el('button', 'btn', exporting ? 'Rendering' : 'Export my video'); b.type = 'button'; b.disabled = exporting || !can; b.onclick = exportIt; const bar = el('div', 'bar'); bar.append(el('i')); bar.firstChild.id = 'pbBar'; p.append(el('p', 'pb-who mono', `my-first-edit, ${canvas.width} × ${canvas.height}, ${total().toFixed(1)} s`), bar, b); if (!can) p.append(el('p', '', 'This browser cannot record video, so the export only works in the real editor.')); p.append(el('p', '', 'The real editor exports up to 4K as MP4, H.265, ProRes or GIF, and faster than real time.')); }
}

/* ---------- export: play it once and record the canvas ---------- */
let rec = null;
function exportIt() {
  const type = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((m) => MediaRecorder.isTypeSupported(m)); if (!type) return;
  const parts = []; rec = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 9e6 });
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
  if (playing && ok) { t += dt; const T = total(); if (t >= T) { if (exporting) { t = T - .001; rec.ok = true; rec.stop(); } else { t = 0; if (!hold) play(false); } } head(); if (exporting && $('pbBar')) $('pbBar').style.transform = `scaleX(${t / T})`; }
}
let hold = false;
function start() { if (started) return; started = true; fresh(); layout(); open('cut'); build(); marks(); if (!fx) return fail(); CLIPS.slice(0, 4).reduce((q, c) => q.then(() => blob(c.id)).catch(() => {}), Promise.resolve()); }
new IntersectionObserver(([e]) => { if (e.isIntersecting) start(); }, { rootMargin: '150% 0px' }).observe(root);
new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) { start(); dirty = true; last = performance.now(); requestAnimationFrame(tick); } if (!seen && was) { play(false); if (rec && rec.state !== 'inactive') rec.stop(); } }, { threshold: 0 }).observe($('pbEd'));
new ResizeObserver(() => { if (started) build(); }).observe(lane);

$('pbPlay').onclick = () => play(!playing); $('pbSplit').onclick = doSplit; $('pbDel').onclick = del; $('pbUndo').onclick = back; $('pbRange').onclick = () => { ranging = !ranging; if (ranging) say('Now drag across the part you want to cut.'); build(); }; canvas.onclick = () => !exporting && play(!playing);
root.addEventListener('click', (e) => { const b = e.target.closest('.pb-bar button'); if (b && e.detail) b.blur(); });
document.addEventListener('keydown', (e) => {
  if (!seen || exporting || e.altKey || e.target.matches('input[type=text]')) return; const r = $('pbEd').getBoundingClientRect(); if (r.top > innerHeight * .6 || r.bottom < innerHeight * .4) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); back(); } else if (e.ctrlKey || e.metaKey) return;
  else if (k === ' ' && !e.target.closest('button,a,input')) { e.preventDefault(); play(!playing); } else if (k === 's') { e.preventDefault(); doSplit(); } else if ((k === 'delete' || k === 'backspace') && sel != null) { e.preventDefault(); del(); } else if ((k === 'arrowleft' || k === 'arrowright') && !e.target.closest('input,[role=tab]')) { e.preventDefault(); play(false); seek(t + (k === 'arrowleft' ? -1 : 1) / (e.shiftKey ? 3 : 30)); }
});
