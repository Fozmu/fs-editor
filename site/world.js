// F.S. Editor site: one realistic miniature landscape that gets cut, graded, animated, layered and exported while you scroll.
import * as THREE from './vendor/three-0.160.0.min.js';
import { clamp01, lerp, ease, span, back, V, rnd, noise, textTex, LOOKS, PLAIN, createPost } from './gfx.js';
import { buildLand, trackAt, W, D, BOTTOM, CUT, LAKE } from './land.js';
import * as film from './film.js';
import * as show from './show.js';
import { SONGS, beat, createPlayer } from './music.js';

const boot = window.__boot, $ = (id) => document.getElementById(id);
const mobileQ = matchMedia('(max-width: 900px)'), small = mobileQ.matches;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const G = 0x2aff98, G2 = 0x13d47c;
const pause = () => new Promise((r) => setTimeout(r));      // lets the loader paint between the heavy steps

/* ---------- renderer ---------- */
boot.to(18, 'Loading the engine');
const canvas = $('gl');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); if (!renderer.capabilities.isWebGL2) throw new Error('WebGL 2 needed'); }
catch (e) { boot.flat(); throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.setClearColor(0x000000, 1);
renderer.autoClear = false;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x07090b, 60, 150);
const camera = new THREE.PerspectiveCamera(32, 1, 4, 420);

const hemi = new THREE.HemisphereLight(0x9fc4ff, 0x2a2a20, .5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffb070, 5); sun.position.set(-31, 18, 5); sun.castShadow = true;
sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 17, bottom: -13, near: 8, far: 66 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 1.6; scene.add(sun);
const rim = new THREE.DirectionalLight(0x86a8ff, .9); rim.position.set(18, 16, 26); scene.add(rim);

// sky: dusk gradient with a glow around the sun; also the source of the ambient reflections
const skyU = { zen: { value: new THREE.Color(0x05070d) }, hor: { value: new THREE.Color(0x1b2a3a) }, glo: { value: new THREE.Color(0xff8a40) }, sd: { value: V(-1, .5, -.2) }, k: { value: 1 } };
const skyM = (gain) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...skyU, g: { value: gain } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'uniform vec3 zen, hor, glo, sd; uniform float g; varying vec3 d; void main(){ vec3 v = normalize(d); float h = clamp(v.y, 0., 1.); vec3 c = mix(hor, zen, pow(h, .5)); float s = max(0., dot(normalize(vec3(v.x, v.y * 1.6, v.z)), normalize(vec3(sd.x, .12, sd.z)))); c += glo * (pow(s, 5.) * .16 + pow(s, 40.) * .3) * (1. - h); gl_FragColor = vec4(c * g, 1.); }' });
const sky = new THREE.Mesh(new THREE.SphereGeometry(330, 32, 16), skyM(1)); sky.renderOrder = -10; scene.add(sky);
await pause();
boot.to(30, 'Raising the mountains');
await pause();
const land = buildLand({ mobile: small, scene, renderer });
const { U, all, gLand, gTown, gSky, caps, slices, balloon, flame, beam, beamM, sails, boats, wagons, birds, winM, pbr, glow, add, box } = land;
const world = new THREE.Group(), gTitle = new THREE.Group(); world.add(gLand, gTown, gSky, gTitle, caps); scene.add(world);
{ // image-based ambient light from a brighter version of the same sky
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), m = skyM(1); m.uniforms = { zen: { value: new THREE.Color(0x3c5f96) }, hor: { value: new THREE.Color(0xc9b8a6) }, glo: { value: new THREE.Color(0xffa860) }, sd: { value: sun.position }, g: { value: 1 } };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), m)); const fl = new THREE.Mesh(new THREE.CircleGeometry(49, 24).rotateX(-Math.PI / 2).translate(0, -3, 0), new THREE.MeshBasicMaterial({ color: 0x1c2420 })); s.add(fl); const ac = renderer.autoClear; renderer.autoClear = true; scene.environment = pm.fromScene(s, .02).texture; renderer.autoClear = ac; }

/* ---------- flight path with keyframes ---------- */
const keyPts = [V(-11.5, 5.6, 5.5), V(-5, 8.9, 3.4), V(1.5, 6, 5.8), V(7.4, 9.2, 1.6), V(12.4, 7, 4.8)], flight = new THREE.CatmullRomCurve3(keyPts), gPath = new THREE.Group(); gSky.add(gPath);
gPath.add(new THREE.Mesh(new THREE.TubeGeometry(flight, 200, .03, 6), glow(0x4a5a54))); const doneLine = new THREE.Mesh(new THREE.TubeGeometry(flight, 200, .05, 6), glow(G, 1.6)); gPath.add(doneLine);
const diamonds = keyPts.map((p) => add(gPath, new THREE.OctahedronGeometry(.36), glow(0xdfe8e3), p.x, p.y, p.z, false));
// banner the balloon unrolls in the cost section
const banner = new THREE.Group(); banner.visible = false; balloon.add(banner);
const bannerGeo = new THREE.PlaneGeometry(9.2, 2.3, 32, 1), bannerX = bannerGeo.attributes.position.clone();
const bannerMesh = new THREE.Mesh(bannerGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false })); bannerMesh.position.y = -2.1; banner.add(bannerMesh);
for (const s of [-1, 1]) { const l = add(banner, new THREE.CylinderGeometry(.014, .014, 4.6, 4), glow(0xdfe8e3), s * 2.3, -.56, 0, false); l.rotation.z = s * 1.37; }

/* ---------- title + track frames for the layers part ---------- */
const frames = [];
function trackFrame(y, label, on) {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: on, transparent: true });
  for (const [w, d, x, z] of [[W + 1.4, .1, 0, D / 2 + .7], [W + 1.4, .1, 0, -D / 2 - .7], [.1, D + 1.4, W / 2 + .7, 0], [.1, D + 1.4, -W / 2 - .7, 0]]) add(g, box(w, .1, d), m, x, 0, z, false);
  const t = textTex(256, 128, (x, w, h) => { x.fillStyle = '#13d47c'; x.beginPath(); x.roundRect(8, 14, w - 16, h - 28, 22); x.fill(); x.fillStyle = '#04140c'; x.font = '700 68px "Space Grotesk",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, w / 2, h / 2 + 4); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, fog: false })); s.scale.set(3.4, 1.7, 1); s.position.set(-W / 2 - .7, .2, D / 2 + .7); g.add(s);
  g.position.y = y; world.add(g); frames.push({ g, m, s }); return g;
}

/* ---------- selection box around the shot, like in the viewer ---------- */
const sel = new THREE.Group(); scene.add(sel);
{ const x = W / 2 + .9, z = D / 2 + .9, y = BOTTOM - .1, m = glow(G), hm = glow(0xffffff);
  for (const [w, d, a, b] of [[2 * x, .09, 0, z], [2 * x, .09, 0, -z], [.09, 2 * z, x, 0], [.09, 2 * z, -x, 0]]) add(sel, box(w, .09, d), m, a, y, b, false);
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) add(sel, box(.6, .3, .6), hm, a * x, y, b * z, false); }

/* ---------- the giant timeline underneath ---------- */
const floor = new THREE.Group(); scene.add(floor);
const LANES = [-25, -19.5, -14, -8.5, -3, 2.5, 8, 13.5, 19, 24.5], LEN = 170, clips = [], FY = -7;
add(floor, box(260, .2, 90), pbr(0x090c0f, { roughness: .5 }), 0, FY - .35, 0);
LANES.forEach((z, l) => { let x = 0; while (x < LEN - 4) { const w = Math.min(6 + rnd() * 17, LEN - x - .4); clips.push({ x, w, z, wave: l % 3 === 1, c: rnd() }); x += w + .4 + (rnd() < .2 ? 5 : 0); } });
const clipMesh = new THREE.InstancedMesh(box(1, .5, 4.6), pbr(0xffffff, { roughness: .34, metalness: .15 }), clips.length); clipMesh.receiveShadow = true; clipMesh.frustumCulled = false; floor.add(clipMesh);
{ const c = new THREE.Color(); clips.forEach((k, i) => clipMesh.setColorAt(i, c.set(k.wave ? 0x123247 : k.c < .1 ? 0x13b06a : k.c < .5 ? 0x174a35 : 0x1d3a30))); }
const NB = 520, bars = new THREE.InstancedMesh(box(.16, .12, 1), glow(0x3d9fd6, 1.15), NB); bars.frustumCulled = false; floor.add(bars);
const waveLanes = LANES.filter((_, l) => l % 3 === 1), PER = Math.floor(NB / waveLanes.length);
add(floor, box(.16, .1, 70), glow(0xff4d5e, 1.7), 0, FY + .5, 0, false);
const dummy = new THREE.Object3D();
function layFloor(off, t) {
  const wrap = (x) => ((x - off) % LEN + LEN) % LEN - LEN / 2;
  clips.forEach((k, i) => { dummy.position.set(wrap(k.x + k.w / 2), FY, k.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(k.w, 1, 1); dummy.updateMatrix(); clipMesh.setMatrixAt(i, dummy.matrix); });
  clipMesh.instanceMatrix.needsUpdate = true;
  waveLanes.forEach((z, l) => { for (let i = 0; i < PER; i++) {
    const u = i * LEN / PER, x = wrap(u), hit = Math.exp(-x * x * .02);    // louder right at the playhead
    const a = .5 + noise(i * .4, l * 9) * 2.6 + hit * Math.abs(Math.sin(t * 7 + i)) * 1.1;
    dummy.position.set(x, FY + .3, z); dummy.scale.set(1, 1, a); dummy.updateMatrix(); bars.setMatrixAt(l * PER + i, dummy.matrix);
  } });
  bars.instanceMatrix.needsUpdate = true;
}
// equalizer for the sound part, a wall of light behind the land
const NE = 45, eqH = new Float32Array(NE), eq = new THREE.InstancedMesh(box(.92, 1, .35), new THREE.ShaderMaterial({ vertexShader: 'varying vec3 c; varying float y; varying float top; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); c = instanceColor; y = w.y; top = (modelMatrix * instanceMatrix * vec4(0., .5, 0., 1.)).y; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: 'varying vec3 c; varying float y, top; void main(){ float s = fract((y + 7.) / .85); if (s > .74) discard; float k = smoothstep(-7., 16., y); gl_FragColor = vec4(c * (.1 + .55 * k * k + 1.5 * smoothstep(1.7, 0., top - y)), 1.); }' }), NE); eq.frustumCulled = false; eq.visible = false; scene.add(eq);
{ const a = new THREE.Color(G), b = new THREE.Color(0x3d9fd6), c = new THREE.Color(); for (let i = 0; i < NE; i++) eq.setColorAt(i, c.copy(a).lerp(b, Math.abs(i / (NE - 1) * 2 - 1)).multiplyScalar(1.25)); }
// name, then what changes against the section's own shot: angle, height, distance, look target, tilt
const CUTS = [['Wide', 0, 0, 1, V(0, 0, 0), 0], ['Close-up', .5, -.02, .42, V(9, -1.6, 2), 0], ['Side left', -.75, .02, .78, V(0, 0, 0), 0], ['Low angle', .16, -.12, .6, V(-3, 1.5, 0), 0], ['Dutch tilt', .3, .14, .66, V(-5, -1.5, 0), .13], ['Side right', .8, .05, .74, V(2, 0, 0), 0]];
const snd = createPlayer(), sndBtn = $('sndBtn'); let songT = 0;
sndBtn.onclick = () => { if (snd.on) snd.stop(); else snd.start(1, songT); sndBtn.textContent = snd.on ? 'Turn the sound off' : 'Turn the sound on'; };
let stars;
{ const n = 500, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const r = 150 + rnd() * 90, th = rnd() * 6.283, y = 8 + rnd() * 130; a.set([Math.cos(th) * r, y, Math.sin(th) * r], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xaebfd0, size: 1.6, sizeAttenuation: false, fog: false })); scene.add(stars); }

/* ---------- cutting blades ---------- */
const bladeTex = textTex(4, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
const blades = CUT.map((x) => { const g = new THREE.Group(); scene.add(g);
  const m = new THREE.MeshBasicMaterial({ color: G, transparent: true, opacity: .5, alphaMap: bladeTex, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  add(g, new THREE.PlaneGeometry(D + 3, 13).rotateY(Math.PI / 2).translate(0, 6.5, 0), m, 0, 0, 0, false); add(g, box(.1, .1, D + 3), glow(0xb8ffdc, 4), 0, 0, 0, false); g.position.x = x; g.visible = false; return g; });

/* ---------- virtual camera screens ---------- */
const SC = [['Wide', -12.2, 23, V(0, 2.5, 0), 0], ['Close-up', 0, 8.5, V(10.4, 2.4, 1.5), 0], ['Dutch', 12.2, 15, V(-6, 2, 2), .24]].map(([name, x, fov, look, roll]) => {
  const rt = new THREE.WebGLRenderTarget(small ? 384 : 640, small ? 216 : 360, { type: THREE.HalfFloatType });
  const cam = new THREE.PerspectiveCamera(fov, 16 / 9, 1, 200); cam.position.set(5, 15, 48); cam.lookAt(look); cam.rotateZ(roll);
  const g = new THREE.Group(); g.position.set(x, 13.4, -5); g.rotation.y = -x * .022; scene.add(g);
  const border = add(g, box(11.5, 6.7, .3), glow(0x2a343b), 0, 0, -.18, false);
  add(g, new THREE.PlaneGeometry(11.1, 11.1 * 9 / 16), new THREE.MeshBasicMaterial({ map: rt.texture, fog: false }), 0, 0, 0, false);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(3.6, .9), new THREE.MeshBasicMaterial({ transparent: true, fog: false })); lab.position.set(-3.75, 3.95, 0); g.add(lab); g.visible = false;
  return { name, rt, cam, g, border, lab };
});

/* ---------- the real app ---------- */
const appG = new THREE.Group(); scene.add(appG); appG.visible = false;
function windowPanel(url, w, ratio) {
  const g = new THREE.Group(), h = w / ratio, m = new THREE.MeshBasicMaterial({ color: 0x11161a, fog: false });
  add(g, box(w + .3, h + .3, .3), new THREE.MeshBasicMaterial({ color: 0x35424b, fog: false }), 0, 0, -.17, false); g.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), m));
  const ready = new THREE.TextureLoader().loadAsync(url).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); m.map = t; m.color.setScalar(1.25); m.needsUpdate = true; }).catch(() => {});
  appG.add(g); return { g, ready };
}
const main = windowPanel('/img/app-main-2.webp', 27, 16 / 10), pop = windowPanel('/img/app-popout-2.webp', 14.5, 16 / 10);

/* ---------- export ---------- */
const expG = new THREE.Group(); scene.add(expG);
add(expG, box(W, .34, .7), pbr(0x232c32, { roughness: .4 }), 0, BOTTOM + .1, D / 2 + 3, false);
const expFill = add(expG, box(1, .4, .76), glow(G), 0, BOTTOM + .1, D / 2 + 3, false);
const scan = add(expG, new THREE.PlaneGeometry(D + 2, 11).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: G, transparent: true, opacity: .28, alphaMap: bladeTex, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, 2.8, 0, false);
const NC = 260, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(.4, .24), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }), NC); conf.frustumCulled = false; conf.visible = false; scene.add(conf);
const confP = Array.from({ length: NC }, (_, i) => { conf.setColorAt(i, new THREE.Color([G, 0xffffff, 0xffc300, 0x8fb4ff, 0xff7a59][i % 5])); return { x: (rnd() - .5) * 20, z: (rnd() - .5) * 10, vx: (rnd() - .5) * 16, vy: 13 + rnd() * 14, vz: (rnd() - .5) * 14, r: rnd() * 6 }; });
let confT = -1;

/* ---------- post-processing ---------- */
const post = createPost(renderer, sun, land.nT, small), F = post.final.uniforms;

/* ---------- sections and camera shots ---------- */
// angle, elevation, distance, look target, drift of the angle while the section is pinned
const secs = [
  ['top', .46, .33, 53, V(0, 1.2, 0), .2], ['cut', -.3, .36, 60, V(0, 2, 0), .3], ['color', .36, .27, 48, V(0, 2, 0), -.4], ['keys', -.12, .17, 58, V(0, 4.6, 2), .24],
  ['layers', .52, .27, 84, V(0, 9.4, 0), -.18], ['cams', -.06, .14, 70, V(0, mobileQ.matches ? 13 : 8.8, 0), .14], ['speed', .34, .2, 47, V(1.5, 2.6, 1), .55], ['sound', -.04, .2, 66, V(0, mobileQ.matches ? 7 : 4.6, 0), .3],
  ['app', .2, .02, 56, V(0, 15.5, 9), -.24], ['cost', -.1, .16, 56, V(0, 6.5, 2), .3], ['get', -.42, .36, 66, V(0, 1, 1), .7],
  ['again', .46, .33, 53, V(0, 1.2, 0), .2],      // same picture as the intro: from here the page wraps back to the top
].map(([id, ang, elv, dist, look, drift]) => ({ id, el: $(id), ang, elv, dist, look, drift, side: $(id).classList.contains('r') ? -1 : 1, top: 0, h: 1, p: 0, v0: 0 }));
const S = Object.fromEntries(secs.map((s) => [s.id, s]));
const all_ = [...document.querySelectorAll('main > section')].filter((e) => e.id !== 'again').map((el) => ({ id: el.id, el, top: 0, h: 1 }));     // every section, including the flat ones
const covers = all_.filter((n) => !S[n.id]), reel = all_.slice(0, all_.findIndex((n) => n.id === 'play'));     // reel: the first scroll scene, the only part with the timeline bar
let vw = 1, vh = 1, pageH = 1, tripH = 1, mobile = false, dpr = 1;
const head = $('head'), lane = $('lane');
reel.forEach((s) => { const a = document.createElement('a'); a.href = '#' + s.id; a.textContent = s.el.dataset.name; a.setAttribute('aria-label', s.el.dataset.name); a.dataset.go = s.id; lane.insertBefore(a, head); s.link = a; });
function goTo(id, at = id === 'top' || !S[id] ? 0 : id === 'get' ? .97 : .5) { const s = S[id] || all_.find((n) => n.id === id), ed = { play: 'pbEd', tour: 'trTrack' }[id]; if (ed) { const r = $(ed).getBoundingClientRect(); return scrollTo({ top: Math.min(scrollY + r.top - 76, Math.max(s.top, scrollY + r.bottom - innerHeight + 14)), behavior: 'auto' }); } scrollTo({ top: s.top + (s.h - vh) * at, behavior: reduce || Math.abs(s.top - scrollY) > vh * 14 ? 'auto' : 'smooth' }); }
document.addEventListener('click', (e) => { const a = e.target.closest('[data-go]'); if (a) { e.preventDefault(); goTo(a.dataset.go); } });
document.querySelector('.skip').addEventListener('click', (e) => { e.preventDefault(); goTo('get'); S.get.el.querySelector('.btn').focus({ preventScroll: true }); });
// Tabbing into a pinned card lands at the start of its section, before anything has happened, so go to its middle.
secs.forEach((s) => s.el.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible') && (scrollY < s.top - 5 || scrollY > s.top + s.h - vh + 5)) goTo(s.id); }));
const looksEl = $('looks');
LOOKS.forEach((l, i) => { const b = document.createElement('button'), sw = document.createElement('i'); b.type = 'button'; sw.style.background = `linear-gradient(135deg,${l.s})`; b.append(sw, l.n); b.onclick = () => goTo('color', (i + .8) / 7); looksEl.append(b); l.b = b; });

function places() {
  mobile = mobileQ.matches; vw = innerWidth; vh = S.top.el.querySelector('.pin').offsetHeight; tripH = 0;
  all_.forEach((n) => { n.top = n.el.offsetTop; n.h = n.el.offsetHeight; if (n.link) n.link.style.flex = String(Math.sqrt(n.h)); });
  secs.forEach((s) => { s.top = s.el.offsetTop; s.h = s.el.offsetHeight; s.v0 = tripH; if (!['again', 'speed', 'sound'].includes(s.id)) tripH += s.h; });
  if (reduce) S.again.top = S.get.top + S.get.h + vh;     // hidden with reduced motion, which doesn't loop
  pageH = reduce ? S.get.top + S.get.h : S.again.top;
}
function measure() {
  places();
  const ch = canvas.clientHeight; dpr = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.25) * quality;
  renderer.setPixelRatio(dpr); renderer.setSize(vw, ch, false);
  post.setSize(Math.round(vw * dpr), Math.round(ch * dpr)); U.px.value = ch * dpr * .5;
  camera.aspect = vw / ch; camera.fov = camera.aspect < 1 ? 46 : 32;
}
let quality = 1;

/* ---------- frame ---------- */
const cur = { ang: 1.25, elv: .16, dist: 24, look: V(0, 1.5, 0), sx: 0, sy: 0 }, mouse = { x: 0, y: 0, sx: 0, sy: 0 };
if (!mobileQ.matches) addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; }, { passive: true });
let last = 0, sy = 0, floorOff = 0, lastSy = 0, frameNo = 0, slow = 0, live = false, tick = 0;
const setText = (el, s) => { if (el.textContent !== s) el.textContent = s; };
const steps = (list, n) => { for (let i = 0; i < list.length; i++) list[i].classList.toggle('on', i === n); };
const cutLis = $('cutSteps').children, layLis = $('layerSteps').children;
// late afternoon, sunset, moonlight, then morning for the export
const day = [
  { t: 0, sun: 0xffc48c, i: 7.6, sky: 0xa8c6f0, a: 1.15, n: .15, hor: 0x1a2a38, zen: 0x05070c, g: .5, m: .03 },
  { t: .3, sun: 0xffa865, i: 7.2, sky: 0x9fb8ee, a: 1, n: .35, hor: 0x2a2a38, zen: 0x06070d, g: .7, m: .05 },
  { t: .5, sun: 0xff8250, i: 5.2, sky: 0x8c9cf0, a: .85, n: .75, hor: 0x2c2234, zen: 0x06060e, g: .7, m: .08 },
  { t: .68, sun: 0x9db8ff, i: 3.8, sky: 0x7c98ea, a: .95, n: 1, hor: 0x0e1828, zen: 0x03050b, g: .12, m: .1 },
  { t: .86, sun: 0xb4c4ff, i: 4.2, sky: 0x88a4f2, a: 1.05, n: .9, hor: 0x14202f, zen: 0x04060c, g: .15, m: .1 },
  { t: .955, sun: 0xffd3a0, i: 7.6, sky: 0xb4d0f6, a: 1.15, n: .3, hor: 0x24384a, zen: 0x070a10, g: .5, m: .06 },
  { t: 1, sun: 0xffc48c, i: 7.6, sky: 0xa8c6f0, a: 1.15, n: .15, hor: 0x1a2a38, zen: 0x05070c, g: .5, m: .03 },
];
let env = -1;
const cA = new THREE.Color(), cB = new THREE.Color(), tmp = V(), planes = { l: new THREE.Plane(V(-1, 0, 0), CUT[0]), m1: new THREE.Plane(V(1, 0, 0), -CUT[0]), m2: new THREE.Plane(V(-1, 0, 0), CUT[1]), r: new THREE.Plane(V(1, 0, 0), -CUT[1]) };

function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000; last = now;
  const dt = Math.min(.1, raw || .016), t = now / 1000, k = (r) => (reduce ? 1 : 1 - Math.pow(1 - r, dt * 60)), idle = reduce ? 0 : dt;
  /* speed: a day in two seconds, then almost standing still */
  const ps = S.speed.p, fast = span(ps, .06, .2) - span(ps, .5, .6), crawl = span(ps, .62, .7) - span(ps, .92, .99), rate = Math.exp(Math.log(16) * fast + Math.log(.05) * crawl), turn = ps <= 0 || ps >= 1 ? 0 : span(ps, .08, .58) * 2;
  tick += idle * rate; setText($('spV'), Math.round(rate * 100) + '%'); $('spBar').style.transform = `scaleX(${clamp01(Math.log(rate / .05) / Math.log(320)).toFixed(3)})`;
  // Drop resolution one step if this GPU can't keep up.
  if (live && raw > .036 && raw < .2) { if (++slow > 80 && quality > .9) { quality -= .2; slow = 0; measure(); } } else slow = Math.max(0, slow - 1);

  // The page never ends: the last section shows the same picture as the first, so jumping back by one lap is invisible.
  if (live && !reduce && scrollY >= pageH + 2) { scrollTo({ top: scrollY - pageH, behavior: 'instant' }); sy -= pageH; lastSy -= pageH; }
  sy = lerp(sy, scrollY, k(.16)); if (Math.abs(sy - scrollY) < .3 || Math.abs(sy - scrollY) > vh * 9) sy = scrollY;
  const vel = sy - lastSy; lastSy = sy;
  const covered = covers.some((n) => sy >= n.top && sy + canvas.clientHeight <= n.top + n.h) || covers.some((n, q) => covers[q + 1] && covers[q + 1].top - n.top - n.h < 2 && sy >= n.top && sy + canvas.clientHeight <= covers[q + 1].top + covers[q + 1].h);
  film.update(sy, vh, vel); show.update(sy, vh);
  for (const s of secs) s.p = clamp01((sy - s.top) / Math.max(1, s.h - vh));

  /* cut */
  const pc = S.cut.p, down1 = span(pc, .06, .2), down2 = span(pc, .22, .36), backIn = 1 - span(pc, .8, .94);
  const g1 = span(pc, .18, .24) * .35, g2 = span(pc, .34, .4) * .35, apart = span(pc, .42, .6) * backIn;
  const off = [V(-(g1 * backIn + apart * 3.4), 0, 0), V(0, apart * 6.5, apart * 1.5), V(g2 * backIn + apart * 3.4, 0, 0)];
  const cutting = pc > .17 && pc < .95, apartAmt = clamp01(apart * 3 + g1 * 2) * backIn;
  caps.visible = cutting;
  [down1, down2].forEach((d, i) => { const b = blades[i]; b.visible = d > .01 && pc < (i ? .46 : .3); b.position.y = lerp(11, BOTTOM, d); });
  steps(cutLis, pc < .2 ? 0 : pc < .42 ? 1 : pc < .8 ? 2 : 3);

  /* color: each look wipes in over the previous one, the last wipe goes back to the original */
  const seg = S.color.p * 7, i = Math.min(6, Math.floor(seg)), w = S.color.p <= 0 || S.color.p >= 1 ? 0 : span(seg - i, .08, .62);
  const get = (n) => (n < 0 || n > 5 ? PLAIN : LOOKS[n].v), la = S.color.p >= 1 ? PLAIN : get(i - 1), lb = S.color.p >= 1 ? PLAIN : get(i);
  la.forEach((a, n) => F.A.value[n].fromArray(a)); lb.forEach((a, n) => F.B.value[n].fromArray(a));
  F.wipe.value = w >= 1 ? 1.1 : w <= 0 ? -.1 : w; F.line.value = w > 0 && w < 1 ? 1 : 0; F.time.value = reduce ? 0 : t % 10;
  const on = S.color.p > 0 && S.color.p < 1 ? (w > .5 ? i : i - 1) : -1; LOOKS.forEach((l, n) => l.b.classList.toggle('on', n === on));

  /* animate: eased between keyframes, exactly like the editor's ease interpolation */
  const pk = clamp01((S.keys.p - .06) / .86), kn = Math.min(3, Math.floor(pk * 4)), u = (kn + ease(pk * 4 - kn)) / 4 * (sy > S.cost.top + vh * .2 ? 0 : 1);      // back to the start while it hides in the cost shot
  const pos = flight.getPoint(u), nextP = flight.getPoint(Math.min(1, u + .01)), prevP = flight.getPoint(Math.max(0, u - .01));
  const vis = span(S.keys.p, 0, .05) * (1 - span(S.keys.p, .95, 1));
  gPath.visible = vis > .01; doneLine.geometry.setDrawRange(0, Math.floor(u * 200 / 1) * 36);
  diamonds.forEach((d, n) => { const hit = pk * 4 >= n - .02; d.material.color.set(hit ? G : 0xdfe8e3); d.rotation.y = tick; d.scale.setScalar(Math.max(.001, back(clamp01(vis * 1.6 - n * .12)) * (hit ? 1.15 : .85))); });
  balloon.position.copy(pos); balloon.position.y += Math.sin(tick * .9) * .12; 
  const roll = (prevP.x - nextP.x) * (vis > 0 ? .9 : 0) * Math.sin(ease(pk * 4 - kn) * Math.PI);
  balloon.rotation.set(0, tick * .15 + u * 5, roll);
  setText($('kx'), Math.round(960 + pos.x * 60).toString()); setText($('ky'), Math.round(1080 - pos.y * 72).toString()); setText($('kr'), (roll * -57.3).toFixed(1) + '°');

  /* cost: the balloon drifts to the middle and unrolls its banner */
  const co = span(sy, S.cost.top - vh * .6, S.cost.top + vh * .1) * (1 - span(sy, S.get.top - vh * .7, S.get.top - vh * .1)), un = back(clamp01(co * 2 - 1));
  balloon.position.lerp(tmp.set(0, 10.2 + Math.sin(tick * .9) * .15, 6), co); balloon.scale.setScalar(1 + co * .55); balloon.rotation.y = lerp(balloon.rotation.y, 0, co);
  banner.visible = un > .01; banner.scale.set(Math.max(.001, un), 1, 1);
  if (banner.visible) { const p = bannerGeo.attributes.position; for (let n = 0; n < p.count; n++) p.setZ(n, Math.sin(bannerX.getX(n) * .9 + tick * 2.2) * .16); p.needsUpdate = true; }

  /* layers */
  const pl = S.layers.p, out = 1 - span(pl, .86, .98), L = [0, span(pl, .1, .28) * out, span(pl, .28, .46) * out, span(pl, .46, .64) * out];
  gTown.position.y = L[1] * 6.2; gSky.position.y = L[2] * 8.6;
  const titleIn = L[3]; gTitle.visible = titleIn > .01; gTitle.position.y = 24; gTitle.scale.setScalar(Math.max(.001, back(titleIn)));
  frames.forEach((f, n) => { const a = n ? L[n] : span(pl, .02, .1) * out; f.g.visible = a > .02; f.m.opacity = a; f.s.material.opacity = a; f.g.position.y = [BOTTOM - .1, L[1] * 6.2 + .2, L[2] * 8.6 + 5.2, 21.4][n]; });
  sel.visible = !(pl > .02 && pl < .97) && !cutting;
  steps(layLis, pl < .12 ? 0 : pl < .3 ? 1 : pl < .48 ? 2 : 3);

  /* cameras */
  const pm = S.cams.p, act = pm > .24 && pm < .9 ? Math.floor(((pm - .24) * 9) % 3) : -1;
  SC.forEach((c, n) => { const a = back(span(pm, .04 + n * .05, .2 + n * .05)) * (1 - span(pm, .9, 1)); c.g.visible = a > .01; c.g.scale.setScalar(Math.max(.001, a)); c.border.material.color.set(n === act ? G : 0x2a343b);
    c.g.position.set(mobile ? 0 : SC_X[n], mobile ? 11 + n * 8.6 : 15.4, -5); });

  /* the app: rises behind the shot like a cinema screen, then the second window pulls out of it */
  const pa = S.app.p, near = clamp01((sy - (S.app.top - vh * .9)) / (vh * .9)) , rise = ease(near) * (1 - span(sy, S.cost.top - vh * .75, S.cost.top - vh * .1));
  appG.visible = rise > .01; appG.position.set(0, lerp(-13, 15.5, rise), lerp(-16, 9, rise));
  const pull = span(pa, .34, .62) * (1 - span(pa, .94, 1));
  pop.g.visible = pull > .01; pop.g.scale.setScalar(lerp(.35, 1, pull)); pop.g.position.set(lerp(0, mobile ? 4 : 7.6, pull), lerp(-4, mobile ? -9.5 : -5.6, pull), .4 + pull * 5); pop.g.rotation.y = -.16 * pull; main.g.rotation.y = .05 * pull;

  /* export */
  const pe = S.get.p, ex = span(pe, .08, .8), exV = span(sy, S.get.top - vh * .4, S.get.top) * (1 - span(sy, S.again.top - vh * .9, S.again.top - vh * .4));
  expG.visible = exV > .01; expFill.scale.x = Math.max(.001, ex * W); expFill.position.x = -W / 2 + ex * W / 2; scan.visible = ex > 0 && ex < 1; scan.position.x = -W / 2 + ex * W;
  $('expBar').style.transform = `scaleX(${ex})`; setText($('expPct'), ex >= 1 ? 'Done' : Math.round(ex * 100) + '%');
  if (ex >= 1 && confT < 0 && !reduce) confT = 0; if (ex < .5) confT = -1;
  conf.visible = confT >= 0 && confT < 6 && sy < S.again.top - vh * .3;
  if (conf.visible) { confT += dt; confP.forEach((c, n) => { const a = confT, drag = 1 - Math.exp(-a * 1.1); dummy.position.set(c.x + c.vx * drag, 2 + c.vy * drag * 1.15 - 2.1 * a * a, c.z + c.vz * drag); dummy.rotation.set(c.r + a * 5, c.r * 2 + a * 3, a * 2); dummy.scale.setScalar(1); dummy.updateMatrix(); conf.setMatrixAt(n, dummy.matrix); }); conf.instanceMatrix.needsUpdate = true; }

  /* the shot keeps living */
  wagons.forEach((g, n) => { const a = tick * .13 - n * .083; const P = trackAt(a, .56), Q = trackAt(a + .02, .56); g.position.copy(P); g.lookAt(world.localToWorld(tmp.copy(Q).add(gTown.position))); });
  sails.rotation.z = tick * .7 + sy * .004; beam.rotation.y = tick * .6; U.time.value = tick;
  boats.forEach((b, n) => { const a = tick * (n ? -.07 : .09) + n * 2.4, r = n ? .5 : .62; b.position.set(LAKE.x + Math.cos(a) * LAKE.rx * r * .8, .0 + Math.sin(tick * 1.4 + n) * .012, LAKE.z + Math.sin(a) * LAKE.rz * r * .7); b.rotation.y = -a - (n ? -1 : 1) * Math.PI / 2; b.rotation.z = Math.sin(tick + n) * .05; });
  birds.forEach((b) => { const a = tick * .16 + b.i * .09, r = 8.5 + (b.i % 3) * .7; b.g.position.set(Math.cos(a) * r, 6.6 + Math.sin(tick * .5 + b.i) * .4 + b.i % 2 * .4, Math.sin(a) * r * .5 + .5); b.g.rotation.y = -a; const f = Math.sin(tick * 8 + b.i * 2) * .55 * (.4 + .6 * Math.max(0, Math.sin(tick * .7 + b.i))); b.a.rotation.z = f; b.b.rotation.z = -f; });
  floorOff += idle * 1.6 * rate + vel * .012; layFloor(floorOff, tick);

  /* sound: an equalizer grows out of the timeline and the picture switches cameras on the beat */
  const pq = S.sound.p, up = span(pq, .03, .2) * (1 - span(pq, .92, 1)); eq.visible = up > .01; let shotN = -1;
  if (eq.visible) {
    if (snd.on) { songT += dt; snd.tick(songT); } else songT += idle; const L = beat(1) / 4, x = songT / L, n = Math.floor(x), f = x - n, D = SONGS[1], hit = (tr, q) => (D[tr][((n - q) % 16 + 16) % 16] === 'x' ? Math.exp(-(f + q) * .62) : 0), low = hit('k', 0) + hit('k', 1) + hit('k', 2), mid = hit('s', 0) + hit('s', 1) + hit('s', 2), hi = hit('h', 0) + hit('h', 1);
    for (let i = 0; i < NE; i++) { const u = Math.abs(i / (NE - 1) * 2 - 1), a = (i / (NE - 1) - .5) * 2.7, h = (14.5 - u * u * 6 + low * 9.5 * Math.exp(-u * u * 9) + mid * 7.5 * Math.exp(-((u - .48) ** 2) * 22) + hi * 6 * Math.exp(-((u - .88) ** 2) * 30) + (.5 + .5 * Math.sin(i * 1.7 + n * 1.3)) * 3.2) * up; eqH[i] = Math.max(h, eqH[i] - dt * 18); dummy.position.set(Math.sin(a) * 25, FY + .1 + eqH[i] / 2, 1 - Math.cos(a) * 19); dummy.rotation.set(0, -a, 0); dummy.scale.set(1, eqH[i], 1); dummy.updateMatrix(); eq.setMatrixAt(i, dummy.matrix); }
    eq.instanceMatrix.needsUpdate = true; if (!reduce && pq > .3 && pq < .88) shotN = Math.floor(n / 8) % CUTS.length;
  } else if (snd.on) sndBtn.click();
  setText($('sndCam'), shotN < 0 ? 'Wide' : CUTS[shotN][0]);

  /* time of day follows the scroll */
  let a0 = 0; secs.forEach((s, n) => { if (sy >= s.top) a0 = n; });
  let pg = a0 === secs.length - 1 ? 1 : clamp01((secs[a0].v0 + Math.min(secs[a0].h, sy - secs[a0].top) * (['speed', 'sound'].includes(secs[a0].id) ? 0 : 1)) / tripH); if (turn) pg = (pg + turn) % 1;
  const sa = turn * Math.PI * 2; sun.position.set(-31 * Math.cos(sa) - 5 * Math.sin(sa), 18, 5 * Math.cos(sa) - 31 * Math.sin(sa));
  let di = 0; while (di < day.length - 2 && pg > day[di + 1].t) di++;
  const d0 = day[di], d1 = day[di + 1], df = clamp01((pg - d0.t) / (d1.t - d0.t)), mix = (to, a, b) => to.copy(cA.set(a)).lerp(cB.set(b), df), num = (k) => lerp(d0[k], d1[k], df), night = num('n');
  mix(sun.color, d0.sun, d1.sun); sun.intensity = num('i'); mix(hemi.color, d0.sky, d1.sky); hemi.intensity = num('a') * .5; rim.intensity = num('a') * .75; mix(rim.color, d0.sky, d1.sky);
  if (Math.abs(env - num('a')) > .004) { env = num('a'); all.forEach((m) => { m.envMapIntensity = env * .62; }); }
  U.night.value = night; U.sunC.value.copy(sun.color).multiplyScalar(sun.intensity * .32); U.amb.value.copy(hemi.color).multiplyScalar(num('a') * .27); U.sunD.value.copy(sun.position).normalize(); U.shade.value = 1 - L[1];
  mix(skyU.hor.value, d0.hor, d1.hor); mix(skyU.zen.value, d0.zen, d1.zen); mix(skyU.glo.value, d0.sun, d1.sun).multiplyScalar(num('g')); skyU.sd.value.copy(sun.position); scene.fog.color.copy(skyU.hor.value);
  winM.color.set(0xffa650).multiplyScalar(.55 + night * 3.2); beamM.uniforms.k.value = .05 + night * .5; flame.color.set(0xff9a3a).multiplyScalar(1.5 + (Math.sin(tick * 23) + Math.sin(tick * 37)) * .4 + (Math.sin(tick * .8) > .2 ? 7 : 0)); balloon.userData.fabric.emissiveIntensity = night * .3 * (Math.sin(tick * .8) > .2 ? 1.4 : .7);
  post.vol.sunC.value.copy(sun.color).multiplyScalar(sun.intensity * .11); post.vol.amb.value.copy(hemi.color).multiplyScalar(num('a') * .035); post.vol.time.value = tick; post.vol.mist.value = .10 + num('m'); post.vol.amt.value = (cutting ? 1 - apartAmt : 1) * (1 - L[1]);

  /* camera: hold each shot while its card is pinned, travel in the gap between cards */
  const A = secs[a0], B = secs[Math.min(secs.length - 1, a0 + 1)], f = A === B ? 0 : ease(clamp01((sy - (A.top + A.h - vh)) / vh)), swoop = Math.sin(f * Math.PI);
  const angA = A.ang + A.drift * (A.p - .5), angB = B.ang - B.drift * .5;
  mouse.sx = lerp(mouse.sx, mouse.x, k(.05)); mouse.sy = lerp(mouse.sy, mouse.y, k(.05));
  const portrait = camera.aspect < 1, far = portrait ? 1.42 / Math.max(.42, Math.min(.75, camera.aspect)) * .5 : Math.max(1, 1.75 / camera.aspect);
  const s = live ? k(.12) : k(.035);
  cur.ang = lerp(cur.ang, lerp(angA, angB, f) + mouse.sx * .12, s); cur.elv = lerp(cur.elv, lerp(A.elv, B.elv, f) + swoop * .1 + mouse.sy * .05, s);
  cur.dist = lerp(cur.dist, (lerp(A.dist, B.dist, f) + swoop * 7) * far, s); cur.look.lerp(tmp.copy(A.look).lerp(B.look, f), s);
  cur.sx = lerp(cur.sx, portrait ? 0 : lerp(A.side, B.side, f) * .155, s); cur.sy = lerp(cur.sy, portrait ? .2 : .02, s);
  const cs = shotN < 0 ? CUTS[0] : CUTS[shotN], ca = cur.ang + cs[1], ce = cur.elv + cs[2], cd = cur.dist * cs[3], cl = tmp.copy(cur.look).add(cs[4]);
  camera.position.set(cl.x + Math.sin(ca) * Math.cos(ce) * cd, cl.y + Math.sin(ce) * cd, cl.z + Math.cos(ca) * Math.cos(ce) * cd);
  camera.lookAt(cl); if (cs[5]) camera.rotateZ(cs[5]); sky.position.copy(camera.position);
  const ch = canvas.clientHeight; camera.setViewOffset(vw, ch, -cur.sx * vw, cur.sy * ch, vw, ch);
  scene.fog.near = cur.dist * .95; scene.fog.far = cur.dist * 2.1;

  /* page UI */
  document.body.classList.toggle('onsolid', ['play', 'tour'].some((i) => { const n = all_.find((q) => q.id === i); return sy > n.top - 60 && sy < n.top + n.h - 60; }));
  document.body.classList.toggle('scrolled', sy > vh * .7 && sy < pageH - vh * .4);
  // The bar slides away after the first scene and returns with the last section, which already is the start of the next lap.
  const reelEnd = reel[reel.length - 1].top + reel[reel.length - 1].h, home = sy > pageH - vh * .5, ry = home ? Math.max(0, sy - pageH) : Math.min(sy, reelEnd);
  document.body.classList.toggle('nobar', !home && sy > reelEnd - vh * .9);
  let n = 0; reel.forEach((q, m) => { if (ry >= q.top) n = m; }); const c = reel[n]; reel.forEach((q, m) => q.link.classList.toggle('on', m === n));
  head.style.transform = `translateX(${c.link.offsetLeft + clamp01((ry - c.top) / c.h) * c.link.offsetWidth}px)`;
  const fr = Math.round(ry / reelEnd * 1350), two = (v) => String(v).padStart(2, '0'); setText($('tc'), `00:${two(Math.floor(fr / 1800))}:${two(Math.floor(fr / 30) % 60)}:${two(fr % 30)}`);

  /* render, unless a flat section covers the whole screen */
  if (covered && live) return;
  renderer.shadowMap.needsUpdate = frameNo++ % (cutting ? 6 : 3) === 0;
  if (frameNo % 2 && SC.some((c) => c.g.visible)) {          // one virtual camera per frame is enough
    const c = SC[(frameNo >> 1) % 3], v = SC.map((q) => q.g.visible), fog = scene.fog; SC.forEach((q) => { q.g.visible = false; }); scene.fog = null;
    renderer.setRenderTarget(c.rt); renderer.clear(); renderer.render(scene, c.cam); SC.forEach((q, n) => { q.g.visible = v[n]; }); scene.fog = fog;
  }
  renderer.setRenderTarget(post.target); renderer.clear();
  if (!cutting) renderer.render(scene, camera);
  else {
    // Draw the shot three times, each time clipped to one piece. Moving the camera instead of the land keeps clip planes and shadows valid. Always two planes, so the shaders stay the same; all trees join the pass that refreshes the shadows.
    // samples = 0 puts off smoothing the edges to the last pass; once per frame is enough.
    const fresh = renderer.shadowMap.needsUpdate, ms = post.target.samples; renderer.shadowMap.needsUpdate = false; post.target.samples = 0; world.visible = false; renderer.render(scene, camera); world.visible = true; renderer.shadowMap.needsUpdate = fresh;
    const others = [sky, stars, floor, sel, expG, conf, appG, ...blades, ...SC.map((c) => c.g)], v = others.map((o) => o.visible); others.forEach((o) => { o.visible = false; });
    [[planes.l, planes.l], [planes.m1, planes.m2], [planes.r, planes.r]].forEach((pl2, n) => { renderer.clippingPlanes = pl2; slices.forEach((g, q) => { g.visible = q === n || (fresh && n === 0); }); land.part(n); post.target.samples = n === 2 || (fresh && n === 0) ? ms : 0; camera.position.sub(off[n]); renderer.render(scene, camera); camera.position.add(off[n]); });
    land.part(-1); renderer.clippingPlanes = []; slices.forEach((g) => { g.visible = true; }); others.forEach((o, n) => { o.visible = v[n]; });
  }
  camera.updateMatrixWorld(); post.render(camera);
}
const SC_X = [-12.2, 0, 12.2];

/* ---------- start ---------- */
boot.to(45, 'Loading fonts');
await Promise.race([Promise.all(['700 68px "Space Grotesk"', '500 40px "JetBrains Mono"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 3000))]);
boot.to(60, 'Planting the forest');
trackFrame(BOTTOM, 'V1', G2); trackFrame(0, 'V2', G2); trackFrame(0, 'V3', G2); trackFrame(0, 'T1', G2);
SC.forEach((c) => { c.lab.material.map = textTex(512, 128, (x, w, h) => { x.fillStyle = '#f2f5f3'; x.font = '600 84px "Space Grotesk",sans-serif'; x.textBaseline = 'middle'; x.fillText(c.name, 0, h / 2); }); });
{ const t = textTex(2048, 512, (x, w, h) => { x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 300px "Space Grotesk",sans-serif'; x.letterSpacing = '-10px'; x.fillStyle = '#fff'; x.fillText('Lakeside', w / 2, h / 2 + 10); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -.5; gTitle.add(m); }
bannerMesh.material.map = textTex(1536, 384, (x, w, h) => { x.fillStyle = '#2aff98'; x.fillRect(0, 0, w, h); x.fillStyle = '#04140c'; x.font = '700 210px "Space Grotesk",sans-serif'; x.letterSpacing = '-8px'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Currently free', w / 2, h / 2 + 12); });
measure();
boot.to(78, 'Loading the app preview');
await Promise.race([Promise.all([main.ready, pop.ready]), new Promise((r) => setTimeout(r, 5000))]);
boot.to(90, 'Rendering the first frame');
sy = lastSy = scrollY;
land.bakeProbe([floor, sel, gPath, appG, expG, conf, gTitle, sky.visible ? caps : caps, ...frames.map((f) => f.g), ...SC.map((c) => c.g), ...blades]);
renderer.compile(scene, camera);
requestAnimationFrame((n) => { last = n - 16; frame(n); window.__started = true; boot.to(100); });
boot.whenDone(() => { document.documentElement.classList.add('ready'); if (reduce) live = true; else setTimeout(() => { live = true; }, 1800);
  if (location.hash.length > 1 && all_.some((n) => n.id === location.hash.slice(1))) goTo(location.hash.slice(1)); });
let rw = innerWidth, rh = innerHeight;
addEventListener('resize', () => { if (innerWidth === rw && mobileQ.matches && Math.abs(innerHeight - rh) < 140) return; rw = innerWidth; rh = innerHeight; measure(); });   // ignore the phone address bar sliding away
document.fonts.ready.then(measure);
new ResizeObserver(() => { if (innerWidth === rw) places(); }).observe(document.querySelector('main'));      // the mini editor grows and shrinks with its open panel
