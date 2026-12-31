// F.S. Editor site: one low-poly "shot" that gets cut, graded, animated, layered and exported while you scroll.
import * as THREE from './vendor/three-0.160.0.min.js';

const boot = window.__boot;
const mobileQ = matchMedia('(max-width: 900px)');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01 = (v) => Math.min(1, Math.max(0, v)), lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t), span = (p, a, b) => ease(clamp01((p - a) / (b - a)));
const back = (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const V = (x, y, z) => new THREE.Vector3(x, y, z), $ = (id) => document.getElementById(id);
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;   // seeded, so the world is the same on every visit

/* ---------- renderer ---------- */
boot.to(18, 'Loading the engine');
const canvas = $('gl');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch (e) { boot.flat(); throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.setClearColor(new THREE.Color(0x10181f).convertSRGBToLinear(), 1);   // not scene.background: that would clear between the slice passes
renderer.autoClear = false;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x07090b, 60, 150);
const camera = new THREE.PerspectiveCamera(32, 1, 1, 500);

const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, flatShading: true, side: THREE.DoubleSide, ...o });
const glow = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
function add(parent, geo, m, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = shadow; parent.add(o); return o;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const G = 0x2aff98, G2 = 0x13d47c;

const hemi = new THREE.HemisphereLight(0x9fc4ff, 0x1d3328, 1.1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffb070, 3.4); sun.position.set(-30, 20, 18); sun.castShadow = true;
sun.shadow.mapSize.setScalar(mobileQ.matches ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 22, bottom: -20, near: 5, far: 90 });
sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; scene.add(sun);
const rim = new THREE.DirectionalLight(0x5f8cff, 1.1); rim.position.set(20, 14, -30); scene.add(rim);

/* ---------- the shot: a 16:9 block of land ---------- */
const W = 32, D = 18, BOTTOM = -2.6;
const world = new THREE.Group(); scene.add(world);
const gLand = new THREE.Group(), gTown = new THREE.Group(), gSky = new THREE.Group(), gTitle = new THREE.Group();
world.add(gLand, gTown, gSky, gTitle);

const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = ease(x - i), v = ease(z - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
const peaks = [[-8.5, -5.2, 7.6, 5.6], [-2.5, -6.6, 5.4, 4.6], [-13.8, -6.4, 4.6, 4.4], [4.5, -7.6, 3.4, 4], [11.5, -7, 4.6, 5]];
const TRACK = { x: .6, z: 2.6, rx: 13.4, rz: 4.9 }, LAKE = { x: 7.2, z: 2.9, rx: 4.7, rz: 2.7 };
const ell = (e, x, z) => Math.hypot((x - e.x) / e.rx, (z - e.z) / e.rz);
function height(x, z) {
  let h = .45 + noise(x * .35 + 9, z * .35) * .5;
  for (const [px, pz, ph, pr] of peaks) {
    const d = Math.hypot(x - px, z - pz) / pr;
    if (d < 1) h += ph * Math.pow(1 - d, 1.25) * (.72 + noise(x * 1.1, z * 1.1) * .5);
  }
  const t = Math.abs(ell(TRACK, x, z) - 1) * 5;                    // level ground along the railway
  h = lerp(.5, h, ease(clamp01((t - .45) / 1.1)));
  const l = ell(LAKE, x, z);
  if (l < 1.25) h = lerp(-1.1, h, ease(clamp01((l - .7) / .5)));
  return h;
}
{
  const nx = 76, nz = 42, g = new THREE.PlaneGeometry(W, D, nx, nz).rotateX(-Math.PI / 2).toNonIndexed(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  const col = new Float32Array(p.count * 3), c = new THREE.Color(), A = V(), B = V(), C = V(), n = V();
  for (let i = 0; i < p.count; i += 3) {
    A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2);
    const y = (A.y + B.y + C.y) / 3, x = (A.x + B.x + C.x) / 3, z = (A.z + B.z + C.z) / 3;
    const steep = 1 - n.copy(B).sub(A).cross(C.clone().sub(A)).normalize().y;
    if (y < .12) c.set(0xd8bd86); else if (y > 4.3) c.set(0xf4f7ff); else if (y > 2.6 || steep > .42) c.set(0x6d7683); else c.set(0x4f9a5c);
    c.offsetHSL(0, 0, (hash(x * 3, z * 3) - .5) * .06);
    for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  add(gLand, g, mat(0xffffff, { vertexColors: true }));
}
// A vertical cross-section of the land: used for the four sides and for the cut faces.
function sectionGeo(at, along) {
  const len = along === 'z' ? D : W, n = along === 'z' ? 42 : 76, pos = [], col = [], c = new THREE.Color();
  const bands = [[0, .16, 0x3f7f4c], [.16, .5, 0x8a5a3a], [.5, 1, 0x4a3a3c]];
  for (let i = 0; i < n; i++) {
    const a = -len / 2 + len * i / n, b = -len / 2 + len * (i + 1) / n;
    const ha = along === 'z' ? height(at, a) : height(a, at), hb = along === 'z' ? height(at, b) : height(b, at);
    for (const [t0, t1, hex] of bands) {
      c.set(hex); const y = (h, t) => lerp(h, BOTTOM, t), P = (s, yy) => along === 'z' ? [at, yy, s] : [s, yy, at];
      const q = [P(a, y(ha, t0)), P(b, y(hb, t0)), P(a, y(ha, t1)), P(b, y(hb, t0)), P(b, y(hb, t1)), P(a, y(ha, t1))];
      for (const v of q) { pos.push(...v); col.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}
const soil = mat(0xffffff, { vertexColors: true });
for (const [at, along] of [[-W / 2, 'z'], [W / 2, 'z'], [-D / 2, 'x'], [D / 2, 'x']]) add(gLand, sectionGeo(at, along), soil);
add(gLand, box(W, .1, D), mat(0x2b2326), 0, BOTTOM, 0);
const waterM = mat(0x2f86b8, { roughness: .25, metalness: .1, transparent: true, opacity: .86 });
const water = add(gLand, new THREE.CircleGeometry(1.12, 40).rotateX(-Math.PI / 2).scale(LAKE.rx, 1, LAKE.rz), waterM, LAKE.x, 0, LAKE.z);
water.castShadow = false;

const CUT = [-6.6, 2.1];   // where the range cut goes through
const caps = new THREE.Group(); world.add(caps);
for (const c of CUT) for (const s of [-1, 1]) add(caps, sectionGeo(c + s * .012, 'z'), soil, 0, 0, 0, false);

/* ---------- railway ---------- */
const trackAt = (a, y = .5) => V(TRACK.x + Math.cos(a) * TRACK.rx, y, TRACK.z + Math.sin(a) * TRACK.rz);
{
  const pts = Array.from({ length: 90 }, (_, i) => trackAt(i / 90 * Math.PI * 2, .56));
  const curve = new THREE.CatmullRomCurve3(pts, true);
  add(gLand, new THREE.TubeGeometry(curve, 160, .3, 4, true).scale(1, .18, 1).translate(0, .46, 0), mat(0x6c6258));
  const sl = new THREE.InstancedMesh(box(.16, .06, .75), mat(0x3d2c22), 150), o = new THREE.Object3D();
  for (let i = 0; i < 150; i++) { const u = i / 150; o.position.copy(curve.getPointAt(u)); o.position.y = .63; o.lookAt(curve.getPointAt((u + .002) % 1).setY(.63)); o.rotateY(Math.PI / 2); o.updateMatrix(); sl.setMatrixAt(i, o.matrix); }
  sl.receiveShadow = true; gLand.add(sl);
}
const lit = glow(0xffd48a), wagons = [];
for (let i = 0; i < 5; i++) {
  const g = new THREE.Group(), loco = i === 0;
  add(g, box(.62, .56, 1.5), mat(loco ? G2 : 0xe9ece8), 0, .48, 0);
  add(g, box(.66, .1, 1.54), mat(loco ? 0x0d5f3c : G2), 0, .8, 0);
  add(g, box(.64, .2, loco ? .3 : 1.1), lit, 0, .56, loco ? .3 : 0, false);
  if (loco) { add(g, box(.4, .14, .05), glow(0xfff3c8), 0, .36, .77, false); }
  gTown.add(g); wagons.push(g);
}

/* ---------- village, trees, landmarks ---------- */
const spots = [[-9.3, 1.4], [-8.2, 3.2], [-9.5, 4.6], [-7.6, 5], [-5.4, 1.1], [-5.3, 3.1], [-5.5, 5.2], [-3.6, 2], [-3.4, 4.3], [-1.7, 1.2], [-1.6, 3.1], [-1.5, 5.3], [.2, 4.5], [.3, 1.6]];
const wallC = [0xf0e6d2, 0xe2d2bd, 0xf4efe6, 0xd9c5a8], roofC = [0xc4553d, 0xa8432f, 0x3f5f78, 0xb8683a];
const winM = glow(0xffc873);
const roofG = (w, d, h) => { const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2); };
spots.forEach(([x, z], i) => {
  const g = new THREE.Group(), w = .95 + rnd() * .35, d = 1.1 + rnd() * .4, h = .8 + rnd() * .5;
  add(g, box(w, h + .4, d), mat(wallC[i % 4]), 0, h / 2 - .2, 0);
  add(g, roofG(w + .24, d + .24, .62), mat(roofC[(i * 3) % 4]), 0, h, 0);
  add(g, box(.16, .5, .16), mat(0x7a5648), w * .25, h + .45, d * .2);
  for (const s of [-1, 1]) { add(g, box(.2, .24, .03), winM, s * w * .24, h * .55, d / 2 + .01, false); add(g, box(.03, .24, .2), winM, s * (w / 2 + .01), h * .55, s * .2, false); }
  g.position.set(x, height(x, z), z); g.rotation.y = (rnd() - .5) * .9; gTown.add(g);
});
// church
{ const g = new THREE.Group(); add(g, box(.95, 2.3, .95), mat(0xf4efe6), 0, 1, 0); add(g, new THREE.ConeGeometry(.8, 1.7, 4).rotateY(Math.PI / 4), mat(0x2f4a5c), 0, 3, 0); add(g, box(.22, .4, .03), winM, 0, 1.6, .49, false);
  g.position.set(-7, height(-7, 1.6) - .05, 1.5); gTown.add(g); g.position.x = -7.4; }
// windmill
const mill = new THREE.Group();
{ const x = -14.2, z = 6.9; add(mill, new THREE.CylinderGeometry(.5, .85, 2.6, 8), mat(0xf2ece0), 0, 1.2, 0); add(mill, new THREE.ConeGeometry(.66, .7, 8), mat(0xa8432f), 0, 2.85, 0);
  mill.position.set(x, height(x, z), z); mill.rotation.y = .5; gTown.add(mill); }
const sails = new THREE.Group(); sails.position.set(0, 2.45, .72); mill.add(sails);
for (let i = 0; i < 4; i++) { const b = add(sails, box(.3, 1.7, .05), mat(0xe8dcc4), 0, 0, 0); b.geometry = b.geometry.clone().translate(0, .95, 0); b.rotation.z = i * Math.PI / 2; }
// lighthouse with a turning beam
const lh = new THREE.Group();
{ const x = 11.5, z = 1.1;
  for (let i = 0; i < 4; i++) add(lh, new THREE.CylinderGeometry(.46 - i * .05, .51 - i * .05, .8, 10), mat(i % 2 ? 0xd9473c : 0xf6f2ea), 0, .4 + i * .8, 0);
  add(lh, new THREE.CylinderGeometry(.24, .24, .4, 8), glow(0xfff0b8), 0, 3.4, 0, false); add(lh, new THREE.ConeGeometry(.42, .42, 10), mat(0xd9473c), 0, 3.8, 0);
  lh.position.set(x, Math.max(.2, height(x, z)) - .1, z); gTown.add(lh); }
const beamM = glow(0xffe9a8, { transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const beam = new THREE.Group(); beam.position.y = 3.4; lh.add(beam);
add(beam, new THREE.ConeGeometry(1.1, 9, 16, 1, true).rotateZ(Math.PI / 2).translate(4.5, 0, 0), beamM, 0, 0, 0, false);
// sailing boat
const boat = new THREE.Group(); gTown.add(boat);
add(boat, new THREE.ConeGeometry(.34, 1.5, 4).rotateZ(Math.PI / 2).scale(1, .5, 1), mat(0x9a5b34), 0, .08, 0);
add(boat, new THREE.ConeGeometry(.55, 1.5, 3).scale(1, 1, .12), mat(0xffffff), 0, .95, 0);
// trees
{
  const N = 250, trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.06, .09, .4, 5), mat(0x5a3d2a), N), crown = new THREE.InstancedMesh(new THREE.ConeGeometry(.42, 1.35, 6), mat(0xffffff), N);
  const o = new THREE.Object3D(), c = new THREE.Color(); let n = 0;
  for (let tries = 0; n < N && tries < 9000; tries++) {
    const x = (rnd() - .5) * (W - 1.4), z = (rnd() - .5) * (D - 1.4), h = height(x, z);
    if (h < .35 || h > 3 || Math.abs(ell(TRACK, x, z) - 1) < .15 || ell(LAKE, x, z) < 1.2 || CUT.some((k) => Math.abs(x - k) < .5)) continue;
    if (spots.some(([a, b]) => Math.hypot(a - x, b - z) < 1.15) || Math.hypot(x + 14.2, z - 6.9) < 1.5 || Math.hypot(x + 7.4, z - 1.5) < 1.1 || Math.hypot(x - 11.5, z - 1.1) < 1) continue;
    if (noise(x * .5 + 3, z * .5) < (ell(TRACK, x, z) < 1 ? .66 : .4)) continue;
    const s = .7 + rnd() * .75; o.scale.setScalar(s); o.rotation.y = rnd() * 6; o.position.set(x, h + .15 * s, z); o.updateMatrix(); trunk.setMatrixAt(n, o.matrix);
    o.position.y = h + .95 * s; o.updateMatrix(); crown.setMatrixAt(n, o.matrix);
    crown.setColorAt(n, c.set([0x2f7a4d, 0x3b8a52, 0x25664a, 0xc98a3c][rnd() < .09 ? 3 : Math.floor(rnd() * 3)])); n++;
  }
  trunk.count = crown.count = n; crown.castShadow = trunk.castShadow = crown.receiveShadow = true; gTown.add(trunk, crown);
}
// villagers
const folk = Array.from({ length: 12 }, (_, i) => {
  const g = new THREE.Group(); add(g, new THREE.ConeGeometry(.13, .4, 6), mat([G, 0xffc300, 0xff7a59, 0x8fb4ff][i % 4]), 0, .2, 0); add(g, new THREE.SphereGeometry(.09, 7, 6), mat(0xf0c8a0), 0, .46, 0); gTown.add(g);
  const pick = () => { let x, z, n = 0; do { x = -9.5 + rnd() * 10; z = .9 + rnd() * 5; } while (spots.some(([a, b]) => Math.hypot(a - x, b - z) < 1) && ++n < 30); return [x, z]; };
  const [x, z] = pick(), [tx, tz] = pick(); return { g, x, z, tx, tz, wait: rnd() * 3, sp: .35 + rnd() * .3, pick };
});

/* ---------- sky layer ---------- */
function textTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const cloudM = mat(0xffffff, { roughness: 1 }), clouds = [];
for (let i = 0; i < 6; i++) {
  const g = new THREE.Group(); for (let k = 0; k < 4; k++) add(g, new THREE.IcosahedronGeometry(.55 + rnd() * .5, 0), cloudM, (k - 1.5) * .8, rnd() * .35, (rnd() - .5) * .7);
  g.scale.y = .62; g.position.set(-14 + i * 5.2, 8.2 + rnd() * 1.6, -6.5 + rnd() * 5); gSky.add(g); clouds.push(g);
}
const birds = Array.from({ length: 7 }, (_, i) => {
  const g = new THREE.Group(), m = mat(0xf2f5f3), wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .12, 0, 0, -.12, .5, 0, 0], 3)); wing.computeVertexNormals();
  const a = new THREE.Mesh(wing, m), b = new THREE.Mesh(wing, m); b.scale.x = -1; g.add(a, b); gSky.add(g); return { g, a, b, i };
});
const balloon = new THREE.Group(); gSky.add(balloon);
{
  const cv = textTex(1024, 512, (x, w, h) => {
    for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? '#f4f7f5' : '#13d47c'; x.fillRect(i * w / 12, 0, w / 12 + 1, h); }
    x.fillStyle = '#0b1210'; x.fillRect(0, h * .4, w, h * .24);
    for (let k = 0; k < 4; k++) { x.save(); x.translate(k * w / 4 + 74, h * .425); x.scale(.066, .066); x.translate(-195, -301); x.fillStyle = '#2aff98'; x.fill(new Path2D('M467 301H1735L1393 617H195Z')); x.fillStyle = '#13d47c'; x.fill(new Path2D('M417 734H1386L1136 1028H542V1352L199 1620V1002Z')); x.restore(); }
  });
  const pts = [[.02, -1.75], [.42, -1.6], [.95, -.95], [1.32, -.1], [1.36, .55], [1.05, 1.2], [.55, 1.55], [.01, 1.66]].map(([a, b]) => new THREE.Vector2(a, b));
  add(balloon, new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(18), 24), new THREE.MeshStandardMaterial({ map: cv, roughness: .7, side: THREE.DoubleSide }), 0, 2.2, 0);
  add(balloon, box(.55, .42, .55), mat(0x9a6a3c), 0, -.2, 0);
  for (const a of [-1, 1]) for (const b of [-1, 1]) add(balloon, new THREE.CylinderGeometry(.015, .015, .75, 4), mat(0x33281f), a * .22, .3, b * .22);
}
// banner the balloon unrolls in the cost section
const banner = new THREE.Group(); banner.visible = false; balloon.add(banner);
const bannerGeo = new THREE.PlaneGeometry(9.6, 2.4, 32, 1), bannerX = bannerGeo.attributes.position.clone();
const bannerMesh = new THREE.Mesh(bannerGeo, glow(0xffffff, { side: THREE.DoubleSide, fog: false })); bannerMesh.position.y = -2.3; banner.add(bannerMesh);
for (const s of [-1, 1]) { const l = add(banner, new THREE.CylinderGeometry(.02, .02, 4.55, 4), glow(0xdfe8e3), s * 2.3, -.72, 0, false); l.rotation.z = s * 1.36; }
// flight path with keyframes
const keyPts = [V(-11.5, 6.2, 5.5), V(-5, 9.4, 3.4), V(1.5, 6.4, 5.8), V(7.4, 9.6, 1.6), V(12.4, 7.4, 4.8)];
const flight = new THREE.CatmullRomCurve3(keyPts);
const gPath = new THREE.Group(); gSky.add(gPath);
const pathMs = [glow(0x4a5a54), glow(G)];
const pathGeo = new THREE.TubeGeometry(flight, 200, .045, 6), pathDone = new THREE.TubeGeometry(flight, 200, .07, 6);
gPath.add(new THREE.Mesh(pathGeo, pathMs[0])); const doneLine = new THREE.Mesh(pathDone, pathMs[1]); gPath.add(doneLine);
const diamonds = keyPts.map((p) => { const m = add(gPath, new THREE.OctahedronGeometry(.42), glow(0xdfe8e3), p.x, p.y, p.z, false); return m; });

/* ---------- title + track frames for the layers part ---------- */
const frames = [];
function trackFrame(y, label, on) {
  const g = new THREE.Group(), m = glow(on, { transparent: true });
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
add(floor, box(260, .2, 90), mat(0x0b0f12), 0, FY - .35, 0);
LANES.forEach((z, l) => { let x = 0; while (x < LEN - 4) { const w = Math.min(6 + rnd() * 17, LEN - x - .4); clips.push({ x, w, z, wave: l % 3 === 1, c: rnd() }); x += w + .4 + (rnd() < .2 ? 5 : 0); } });
const clipMesh = new THREE.InstancedMesh(box(1, .5, 4.6), mat(0xffffff, { roughness: .6 }), clips.length); clipMesh.receiveShadow = true; clipMesh.frustumCulled = false; floor.add(clipMesh);
{ const c = new THREE.Color(); clips.forEach((k, i) => clipMesh.setColorAt(i, c.set(k.wave ? 0x123247 : k.c < .1 ? 0x13b06a : k.c < .5 ? 0x174a35 : 0x1d3a30))); }
const NB = 520, bars = new THREE.InstancedMesh(box(.16, .12, 1), glow(0x3d9fd6), NB); bars.frustumCulled = false; floor.add(bars);
const waveLanes = LANES.filter((_, l) => l % 3 === 1), PER = Math.floor(NB / waveLanes.length);
add(floor, box(.16, .1, 70), glow(0xff4d5e), 0, FY + .5, 0, false);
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
{ const n = 500, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const r = 150 + rnd() * 90, th = rnd() * 6.283, y = 8 + rnd() * 130; a.set([Math.cos(th) * r, y, Math.sin(th) * r], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xaebfd0, size: 1.6, sizeAttenuation: false, fog: false }))); }

/* ---------- cutting blades ---------- */
const bladeTex = textTex(4, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
const blades = CUT.map((x) => { const g = new THREE.Group(); scene.add(g);
  const m = glow(G, { transparent: true, opacity: .5, alphaMap: bladeTex, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  add(g, new THREE.PlaneGeometry(D + 3, 13).rotateY(Math.PI / 2).translate(0, 6.5, 0), m, 0, 0, 0, false); add(g, box(.1, .1, D + 3), glow(0xd8ffec), 0, 0, 0, false); g.position.x = x; g.visible = false; return g; });

/* ---------- virtual camera screens ---------- */
const SC = [['Wide', -12.2, 23, V(0, 2.5, 0), 0], ['Close-up', 0, 8.5, V(10.4, 2.4, 1.5), 0], ['Dutch', 12.2, 15, V(-6, 2, 2), .24]].map(([name, x, fov, look, roll]) => {
  const rt = new THREE.WebGLRenderTarget(mobileQ.matches ? 384 : 640, mobileQ.matches ? 216 : 360, { type: THREE.HalfFloatType });
  const cam = new THREE.PerspectiveCamera(fov, 16 / 9, 1, 200); cam.position.set(5, 15, 48); cam.lookAt(look); cam.rotateZ(roll);
  const g = new THREE.Group(); g.position.set(x, 13.4, -5); g.rotation.y = -x * .022; scene.add(g);
  const border = add(g, box(11.5, 6.7, .3), glow(0x2a343b), 0, 0, -.18, false);
  add(g, new THREE.PlaneGeometry(11.1, 11.1 * 9 / 16), new THREE.MeshBasicMaterial({ map: rt.texture, fog: false }), 0, 0, 0, false);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(3.6, .9), glow(0xffffff, { transparent: true, fog: false })); lab.position.set(-3.75, 3.95, 0); g.add(lab); g.visible = false;
  return { name, rt, cam, g, border, lab };
});

/* ---------- the real app ---------- */
const appG = new THREE.Group(); scene.add(appG); appG.visible = false;
function windowPanel(url, w, ratio) {
  const g = new THREE.Group(), h = w / ratio, m = new THREE.MeshBasicMaterial({ color: 0x11161a, fog: false });
  add(g, box(w + .3, h + .3, .3), glow(0x35424b, { fog: false }), 0, 0, -.17, false); g.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), m));
  const ready = new THREE.TextureLoader().loadAsync(url).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); m.map = t; m.color.setScalar(1.25); m.needsUpdate = true; }).catch(() => {});
  appG.add(g); return { g, ready };
}
const main = windowPanel('/img/app-main-1.webp', 27, 16 / 10), pop = windowPanel('/img/app-popout-1.webp', 14.5, 16 / 10);

/* ---------- export ---------- */
const expG = new THREE.Group(); scene.add(expG);
add(expG, box(W, .34, .7), mat(0x232c32), 0, BOTTOM + .1, D / 2 + 3, false);
const expFill = add(expG, box(1, .4, .76), glow(G), 0, BOTTOM + .1, D / 2 + 3, false);
const scan = add(expG, new THREE.PlaneGeometry(D + 2, 11).rotateY(Math.PI / 2), glow(G, { transparent: true, opacity: .28, alphaMap: bladeTex, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, 2.8, 0, false);
const NC = 260, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(.4, .24), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }), NC); conf.frustumCulled = false; conf.visible = false; scene.add(conf);
const confP = Array.from({ length: NC }, (_, i) => { conf.setColorAt(i, new THREE.Color([G, 0xffffff, 0xffc300, 0x8fb4ff, 0xff7a59][i % 5])); return { x: (rnd() - .5) * 20, z: (rnd() - .5) * 10, vx: (rnd() - .5) * 16, vy: 13 + rnd() * 14, vz: (rnd() - .5) * 14, r: rnd() * 6 }; });
let confT = -1;

/* ---------- colour grading pass ---------- */
// [exposure, contrast, saturation, warmth] [shadow tint amount, hue, highlight tint amount, hue] [duotone, dark hue, light hue, b&w] [grain, scanlines, rgb split, vignette]
// Values follow the looks of the same name in the editor.
const LOOKS = [
  { n: 'Golden Hour', s: '#ffb347,#ff6f3c', v: [[.15, 1, 1.12, .55], [0, 0, .4, 35], [0, 0, 0, 0], [0, 0, 0, 0]] },
  { n: 'Teal & Orange', s: '#12737a,#ff8a3d', v: [[0, 1.12, 1.12, 0], [.5, 190, .4, 30], [0, 0, 0, 0], [0, 0, 0, 0]] },
  { n: 'Cyberpunk', s: '#ff00c8,#00f0ff', v: [[.05, 1.2, 1.3, 0], [.62, 285, .55, 185], [0, 0, 0, 0], [0, 0, 0, .2]] },
  { n: 'Duotone Fire', s: '#5c0011,#ffd166', v: [[.1, 1.15, 1, 0], [0, 0, 0, 0], [1, 350, 50, 0], [0, 0, 0, 0]] },
  { n: 'Noir', s: '#777,#000', v: [[.15, 1.45, 1, 0], [0, 0, 0, 0], [0, 0, 0, 1], [.25, 0, 0, .6]] },
  { n: 'Retro VHS', s: '#ff004c,#00c3ff', v: [[.05, .95, 1.2, .05], [0, 0, 0, 0], [0, 0, 0, 0], [.4, .5, 1, .15]] },
];
const PLAIN = [[0, 1, 1, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, .12]];
const v4 = (a) => a.map((x) => new THREE.Vector4(...x));
const post = new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { t: { value: null }, A: { value: v4(PLAIN) }, B: { value: v4(PLAIN) }, wipe: { value: 0 }, line: { value: 0 }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    uniform sampler2D t; uniform vec4 A[4], B[4]; uniform float wipe, line, time; uniform vec2 res; varying vec2 u;
    vec3 hue(float h){ return clamp(abs(mod(h / 60. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); }
    vec3 look(vec2 p){ return linearToOutputTexel(vec4(toneMapping(texture2D(t, p).rgb), 1.)).rgb; }
    vec3 grade(vec4 a, vec4 b, vec4 c, vec4 d){
      vec2 o = vec2(d.z * .0035, 0.);
      vec3 x = d.z > 0. ? vec3(look(u - o).r, look(u).g, look(u + o).b) : look(u);
      x *= exp2(a.x); x *= vec3(1. + a.w * .28, 1. + a.w * .06, 1. - a.w * .3);
      float l = dot(x, vec3(.299, .587, .114));
      x = mix(vec3(l), x, a.z * (1. - c.w)); x = (x - .42) * a.y + .42;
      l = clamp(dot(x, vec3(.299, .587, .114)), 0., 1.);
      x = mix(x, x * .55 + hue(b.y) * .3, b.x * (1. - smoothstep(0., .55, l)));
      x = mix(x, l * 1.15 * mix(vec3(1.), hue(b.w), .55) + x * .15, b.z * smoothstep(.35, .95, l));
      x = mix(x, mix(hue(c.y) * .26, mix(hue(c.z), vec3(1.), .3), smoothstep(.02, .85, l)), c.x);
      x += (fract(sin(dot(u * res + time * 60., vec2(12.9898, 78.233))) * 43758.5453) - .5) * d.x * .22;
      x *= 1. - d.y * .35 * step(.5, fract(u.y * res.y / 5.));
      vec2 q = u - .5; x *= 1. - d.w * smoothstep(.12, .62, dot(q, q) * 1.6);
      return x;
    }
    void main(){
      bool nw = u.x < wipe;
      vec3 x = nw ? grade(B[0], B[1], B[2], B[3]) : grade(A[0], A[1], A[2], A[3]);
      float e = abs(u.x - wipe) * res.x;
      x = mix(x, vec3(.17, 1., .6), line * (1. - smoothstep(1.2, 2.4, e)));
      gl_FragColor = vec4(x, 1.);
    }`,
});
const postScene = new THREE.Scene(), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
{ const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post); q.frustumCulled = false; postScene.add(q); }
const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
post.uniforms.t.value = target.texture;

/* ---------- sections and camera shots ---------- */
// angle, elevation, distance, look target, drift of the angle while the section is pinned
const secs = [
  ['top', .5, .42, 60, V(0, 1.5, 0), .16], ['cut', -.3, .4, 64, V(0, 2, 0), .3], ['color', .36, .33, 54, V(0, 2, 0), -.4], ['keys', -.12, .18, 61, V(0, 4.6, 2), .24],
  ['layers', .52, .27, 84, V(0, 9.4, 0), -.18], ['cams', -.06, .14, 70, V(0, mobileQ.matches ? 13 : 8.8, 0), .14], ['app', .2, .02, 56, V(0, 15.5, 9), -.24], ['cost', -.1, .16, 56, V(0, 6.5, 2), .3], ['get', -.42, .36, 66, V(0, 1, 1), .7],
].map(([id, ang, elv, dist, look, drift]) => ({ id, el: $(id), ang, elv, dist, look, drift, side: $(id).classList.contains('r') ? -1 : 1, top: 0, h: 1, p: 0 }));
const S = Object.fromEntries(secs.map((s) => [s.id, s]));
let vw = 1, vh = 1, pageH = 1, mobile = false, dpr = 1;
const head = $('head'), lane = $('lane');
secs.forEach((s) => { const a = document.createElement('a'); a.href = '#' + s.id; a.textContent = s.el.dataset.name; a.setAttribute('aria-label', s.el.dataset.name); a.dataset.go = s.id; lane.insertBefore(a, head); s.link = a; });
function goTo(id, at = id === 'top' ? 0 : id === 'get' ? .97 : .5) { const s = S[id]; scrollTo({ top: s.top + (s.h - vh) * at, behavior: reduce ? 'auto' : 'smooth' }); }
document.addEventListener('click', (e) => { const a = e.target.closest('[data-go]'); if (a) { e.preventDefault(); goTo(a.dataset.go); } });
document.querySelector('.skip').addEventListener('click', (e) => { e.preventDefault(); goTo('get'); S.get.el.querySelector('.btn').focus({ preventScroll: true }); });
// Tabbing into a pinned card lands at the start of its section, before anything has happened, so go to its middle.
secs.forEach((s) => s.el.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible') && (scrollY < s.top - 5 || scrollY > s.top + s.h - vh + 5)) goTo(s.id); }));
const looksEl = $('looks');
LOOKS.forEach((l, i) => { const b = document.createElement('button'), sw = document.createElement('i'); b.type = 'button'; sw.style.background = `linear-gradient(135deg,${l.s})`; b.append(sw, l.n); b.onclick = () => goTo('color', (i + .8) / 7); looksEl.append(b); l.b = b; });

function measure() {
  mobile = mobileQ.matches; vw = innerWidth; vh = S.top.el.querySelector('.pin').offsetHeight; pageH = 0;
  secs.forEach((s) => { s.top = s.el.offsetTop; s.h = s.el.offsetHeight; pageH = s.top + s.h - vh; });
  secs.forEach((s) => { s.link.style.flex = String(s.h); });
  const ch = canvas.clientHeight; dpr = Math.min(devicePixelRatio || 1, 1.5) * quality;
  renderer.setPixelRatio(dpr); renderer.setSize(vw, ch, false);
  target.setSize(Math.round(vw * dpr), Math.round(ch * dpr)); post.uniforms.res.value.set(vw * dpr, ch * dpr);
  camera.aspect = vw / ch; camera.fov = camera.aspect < 1 ? 46 : 32;
}
let quality = 1;

/* ---------- frame ---------- */
const cur = { ang: 1.4, elv: .7, dist: 120, look: V(0, 1.5, 0), sx: 0, sy: 0 }, mouse = { x: 0, y: 0, sx: 0, sy: 0 };
if (!mobileQ.matches) addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; }, { passive: true });
let last = 0, sy = 0, floorOff = 0, lastSy = 0, frameNo = 0, slow = 0, live = false, tick = 0;
const setText = (el, s) => { if (el.textContent !== s) el.textContent = s; };
const steps = (list, n) => { for (let i = 0; i < list.length; i++) list[i].classList.toggle('on', i === n); };
const cutLis = $('cutSteps').children, layLis = $('layerSteps').children;
const day = [[0, 0xffb070, 3.4, 0x9fc4ff, 1.1], [.45, 0xff8a5c, 2.6, 0x8aa6ff, .95], [.72, 0x8fa9ff, 2.4, 0x6f8de0, 1.15], [1, 0xffc38a, 3.6, 0xa9ccff, 1.2]];
const cA = new THREE.Color(), cB = new THREE.Color(), tmp = V(), planes = { l: new THREE.Plane(V(-1, 0, 0), CUT[0]), m1: new THREE.Plane(V(1, 0, 0), -CUT[0]), m2: new THREE.Plane(V(-1, 0, 0), CUT[1]), r: new THREE.Plane(V(1, 0, 0), -CUT[1]) };

function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000; last = now;
  const dt = Math.min(.1, raw || .016), t = now / 1000, k = (r) => (reduce ? 1 : 1 - Math.pow(1 - r, dt * 60)), idle = reduce ? 0 : dt;
  tick += idle;
  // Drop resolution one step if this GPU can't keep up.
  if (live && raw > .036 && raw < .2) { if (++slow > 80 && quality > .9) { quality -= .2; slow = 0; measure(); } } else slow = Math.max(0, slow - 1);

  sy = lerp(sy, scrollY, k(.16)); if (Math.abs(sy - scrollY) < .3) sy = scrollY;
  const vel = sy - lastSy; lastSy = sy;
  for (const s of secs) s.p = clamp01((sy - s.top) / Math.max(1, s.h - vh));

  /* cut */
  const pc = S.cut.p, down1 = span(pc, .06, .2), down2 = span(pc, .22, .36), backIn = 1 - span(pc, .8, .94);
  const g1 = span(pc, .18, .24) * .35, g2 = span(pc, .34, .4) * .35, apart = span(pc, .42, .6) * backIn;
  const off = [V(-(g1 * backIn + apart * 3.4), 0, 0), V(0, apart * 6.5, apart * 1.5), V(g2 * backIn + apart * 3.4, 0, 0)];
  const cutting = pc > .17 && pc < .95;
  caps.visible = cutting;
  [down1, down2].forEach((d, i) => { const b = blades[i]; b.visible = d > .01 && pc < (i ? .46 : .3); b.position.y = lerp(11, BOTTOM, d); });
  steps(cutLis, pc < .2 ? 0 : pc < .42 ? 1 : pc < .8 ? 2 : 3);

  /* color: each look wipes in over the previous one, the last wipe goes back to the original */
  const seg = S.color.p * 7, i = Math.min(6, Math.floor(seg)), w = S.color.p <= 0 || S.color.p >= 1 ? 0 : span(seg - i, .08, .62);
  const get = (n) => (n < 0 || n > 5 ? PLAIN : LOOKS[n].v), la = S.color.p >= 1 ? PLAIN : get(i - 1), lb = S.color.p >= 1 ? PLAIN : get(i);
  la.forEach((a, n) => post.uniforms.A.value[n].fromArray(a)); lb.forEach((a, n) => post.uniforms.B.value[n].fromArray(a));
  post.uniforms.wipe.value = w >= 1 ? 1.1 : w <= 0 ? -.1 : w; post.uniforms.line.value = w > 0 && w < 1 ? 1 : 0; post.uniforms.time.value = reduce ? 0 : t % 10;
  const on = S.color.p > 0 && S.color.p < 1 ? (w > .5 ? i : i - 1) : -1; LOOKS.forEach((l, n) => l.b.classList.toggle('on', n === on));

  /* animate: eased between keyframes, exactly like the editor's ease interpolation */
  const pk = clamp01((S.keys.p - .06) / .86), kn = Math.min(3, Math.floor(pk * 4)), u = (kn + ease(pk * 4 - kn)) / 4;
  const pos = flight.getPoint(u), nextP = flight.getPoint(Math.min(1, u + .01)), prevP = flight.getPoint(Math.max(0, u - .01));
  const vis = span(S.keys.p, 0, .05) * (1 - span(S.keys.p, .95, 1));
  gPath.visible = vis > .01; doneLine.geometry.setDrawRange(0, Math.floor(u * 200 / 1) * 36);
  diamonds.forEach((d, n) => { const hit = pk * 4 >= n - .02; d.material.color.set(hit ? G : 0xdfe8e3); d.rotation.y = tick; d.scale.setScalar(Math.max(.001, back(clamp01(vis * 1.6 - n * .12)) * (hit ? 1.15 : .85))); });
  balloon.position.copy(pos); balloon.position.y += Math.sin(tick * .9) * .12; balloon.position.addScaledVector(V(0, -.6, 0), 1);
  const roll = (prevP.x - nextP.x) * (vis > 0 ? .9 : 0) * Math.sin(ease(pk * 4 - kn) * Math.PI);
  balloon.rotation.set(0, tick * .15 + u * 5, roll);
  setText($('kx'), Math.round(960 + pos.x * 60).toString()); setText($('ky'), Math.round(1080 - pos.y * 72).toString()); setText($('kr'), (roll * -57.3).toFixed(1) + '°');

  /* cost: the balloon drifts to the middle and unrolls its banner */
  const co = span(sy, S.cost.top - vh * .6, S.cost.top + vh * .1) * (1 - span(sy, S.get.top - vh * .7, S.get.top - vh * .1)), un = back(clamp01(co * 2 - 1));
  balloon.position.lerp(tmp.set(0, 10.6 + Math.sin(tick * .9) * .15, 6), co); balloon.scale.setScalar(1 + co * .55); balloon.rotation.y = lerp(balloon.rotation.y, 0, co);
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
  const pe = S.get.p, ex = span(pe, .08, .8), exV = span(sy, S.get.top - vh * .4, S.get.top);
  expG.visible = exV > .01; expFill.scale.x = Math.max(.001, ex * W); expFill.position.x = -W / 2 + ex * W / 2; scan.visible = ex > 0 && ex < 1; scan.position.x = -W / 2 + ex * W;
  $('expBar').style.transform = `scaleX(${ex})`; setText($('expPct'), ex >= 1 ? 'Done' : Math.round(ex * 100) + '%');
  if (ex >= 1 && confT < 0 && !reduce) confT = 0; if (ex < .5) confT = -1;
  conf.visible = confT >= 0 && confT < 6;
  if (conf.visible) { confT += dt; confP.forEach((c, n) => { const a = confT, drag = 1 - Math.exp(-a * 1.1); dummy.position.set(c.x + c.vx * drag, 2 + c.vy * drag * 1.15 - 2.1 * a * a, c.z + c.vz * drag); dummy.rotation.set(c.r + a * 5, c.r * 2 + a * 3, a * 2); dummy.scale.setScalar(1); dummy.updateMatrix(); conf.setMatrixAt(n, dummy.matrix); }); conf.instanceMatrix.needsUpdate = true; }

  /* the shot keeps living */
  wagons.forEach((g, n) => { const a = tick * .16 - n * .125 * (1 + .0) ; const P = trackAt(a, .56), Q = trackAt(a + .02, .56); g.position.copy(P); g.lookAt(world.localToWorld(tmp.copy(Q).add(gTown.position))); });
  sails.rotation.z = tick * .8 + sy * .004; beam.rotation.y = tick * .7; boat.position.set(LAKE.x + Math.cos(tick * .13) * 2.6, .03 + Math.sin(tick * 1.4) * .03, LAKE.z + Math.sin(tick * .13) * 1.2); boat.rotation.y = -tick * .13 - Math.PI / 2; boat.rotation.z = Math.sin(tick) * .05;
  clouds.forEach((c, n) => { c.position.x += idle * (.16 + n * .03); if (c.position.x > 15) c.position.x = -15; const e = clamp01((15 - Math.abs(c.position.x)) / 2); c.scale.set(e + .001, .62 * e + .001, e + .001); });
  birds.forEach((b) => { const a = tick * .22 + b.i * .13, r = 9 + (b.i % 3) * .8; b.g.position.set(Math.cos(a) * r, 7.4 + Math.sin(tick * .6 + b.i) * .4, Math.sin(a) * r * .5 - 1); b.g.rotation.y = -a; const f = Math.sin(tick * 9 + b.i * 2) * .6; b.a.rotation.z = f; b.b.rotation.z = -f; });
  folk.forEach((f) => { if (f.wait > 0) { f.wait -= idle; return; } const dx = f.tx - f.x, dz = f.tz - f.z, d = Math.hypot(dx, dz); if (d < .1) { f.wait = 1 + Math.random() * 3; [f.tx, f.tz] = f.pick(); return; } f.x += dx / d * f.sp * idle; f.z += dz / d * f.sp * idle; f.g.position.set(f.x, height(f.x, f.z) + Math.abs(Math.sin(tick * 9)) * .05, f.z); });
  floorOff += idle * 1.6 + vel * .012; layFloor(floorOff, tick);

  /* time of day follows the scroll */
  const pg = clamp01(sy / pageH); let di = 0; while (di < day.length - 2 && pg > day[di + 1][0]) di++;
  const [d0, d1] = [day[di], day[di + 1]], df = clamp01((pg - d0[0]) / (d1[0] - d0[0]));
  sun.color.copy(cA.set(d0[1])).lerp(cB.set(d1[1]), df); sun.intensity = lerp(d0[2], d1[2], df); hemi.color.copy(cA.set(d0[3])).lerp(cB.set(d1[3]), df); hemi.intensity = lerp(d0[4], d1[4], df);
  const night = Math.exp(-Math.pow((pg - .72) / .16, 2)); winM.color.set(0xffc873).multiplyScalar(1 + night * 1.6); lit.color.set(0xffd48a).multiplyScalar(1 + night * 1.4); beamM.opacity = .035 + night * .06;

  /* camera: hold each shot while its card is pinned, travel in the gap between cards */
  let a0 = 0; secs.forEach((s, n) => { if (sy >= s.top) a0 = n; });
  const A = secs[a0], B = secs[Math.min(secs.length - 1, a0 + 1)], f = A === B ? 0 : ease(clamp01((sy - (A.top + A.h - vh)) / vh)), swoop = Math.sin(f * Math.PI);
  const angA = A.ang + A.drift * (A.p - .5), angB = B.ang - B.drift * .5;
  mouse.sx = lerp(mouse.sx, mouse.x, k(.05)); mouse.sy = lerp(mouse.sy, mouse.y, k(.05));
  const portrait = camera.aspect < 1, far = portrait ? 1.42 / Math.max(.42, Math.min(.75, camera.aspect)) * .5 : Math.max(1, 1.75 / camera.aspect);
  const s = live ? k(.12) : k(.035);
  cur.ang = lerp(cur.ang, lerp(angA, angB, f) + mouse.sx * .12, s); cur.elv = lerp(cur.elv, lerp(A.elv, B.elv, f) + swoop * .1 + mouse.sy * .05, s);
  cur.dist = lerp(cur.dist, (lerp(A.dist, B.dist, f) + swoop * 7) * far, s); cur.look.lerp(tmp.copy(A.look).lerp(B.look, f), s);
  cur.sx = lerp(cur.sx, portrait ? 0 : lerp(A.side, B.side, f) * .155, s); cur.sy = lerp(cur.sy, portrait ? .2 : .02, s);
  camera.position.set(cur.look.x + Math.sin(cur.ang) * Math.cos(cur.elv) * cur.dist, cur.look.y + Math.sin(cur.elv) * cur.dist, cur.look.z + Math.cos(cur.ang) * Math.cos(cur.elv) * cur.dist);
  camera.lookAt(cur.look);
  const ch = canvas.clientHeight; camera.setViewOffset(vw, ch, -cur.sx * vw, cur.sy * ch, vw, ch);
  scene.fog.near = cur.dist * .95; scene.fog.far = cur.dist * 2.1;

  /* page UI */
  document.body.classList.toggle('scrolled', sy > vh * .7);
  const x = clamp01(sy / pageH); let hx = 0; { const n = a0, el = secs[n].link; const q = n === secs.length - 1 ? secs[n].p : clamp01((sy - secs[n].top) / secs[n].h); hx = el.offsetLeft + q * el.offsetWidth; }
  head.style.transform = `translateX(${hx}px)`; secs.forEach((q, n) => q.link.classList.toggle('on', n === a0));
  const fr = Math.round(x * 1800), two = (n) => String(n).padStart(2, '0'); setText($('tc'), `00:${two(Math.floor(fr / 1800))}:${two(Math.floor(fr / 30) % 60)}:${two(fr % 30)}`);

  /* render */
  renderer.shadowMap.needsUpdate = frameNo++ % 2 === 0;
  if (SC.some((c) => c.g.visible)) {          // one virtual camera per frame is enough
    const c = SC[frameNo % 3], v = SC.map((q) => q.g.visible), fog = scene.fog; SC.forEach((q) => { q.g.visible = false; }); scene.fog = null;
    renderer.setRenderTarget(c.rt); renderer.clear(); renderer.render(scene, c.cam); SC.forEach((q, n) => { q.g.visible = v[n]; }); scene.fog = fog;
  }
  renderer.setRenderTarget(target); renderer.clear();
  if (!cutting) renderer.render(scene, camera);
  else {
    // Draw the shot three times, each time clipped to one piece. Moving the camera instead of the land keeps clip planes and shadows valid.
    world.visible = false; renderer.render(scene, camera); world.visible = true; renderer.shadowMap.needsUpdate = true;
    const others = [floor, sel, expG, conf, appG, ...blades, ...SC.map((c) => c.g)], v = others.map((o) => o.visible); others.forEach((o) => { o.visible = false; });
    [[planes.l], [planes.m1, planes.m2], [planes.r]].forEach((pl2, n) => { renderer.clippingPlanes = pl2; camera.position.sub(off[n]); renderer.render(scene, camera); camera.position.add(off[n]); });
    renderer.clippingPlanes = []; others.forEach((o, n) => { o.visible = v[n]; });
  }
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}
const SC_X = [-12.2, 0, 12.2];

/* ---------- merge static meshes: hundreds of draw calls become a few dozen, which integrated GPUs need ---------- */
const bakedM = mat(0xffffff, { vertexColors: true });
function bake(group, skip = []) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert(), buckets = new Map(), c = new THREE.Color(), m4 = new THREE.Matrix4();
  (function walk(o) {
    if (skip.includes(o)) return;
    [...o.children].forEach(walk);
    const m = o.material;
    if (!o.isMesh || o.isInstancedMesh || m.map || m.transparent || (m.isMeshStandardMaterial && m.roughness !== .85)) return;
    const std = m.isMeshStandardMaterial, key = std ? bakedM : m, b = buckets.get(key) || { pos: [], col: [] };
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld)), p = g.attributes.position, vc = m.vertexColors && g.attributes.color;
    for (let i = 0; i < p.count; i++) { b.pos.push(p.getX(i), p.getY(i), p.getZ(i)); if (std) { c.copy(m.color); if (vc) c.fromBufferAttribute(vc, i); b.col.push(c.r, c.g, c.b); } }
    buckets.set(key, b); o.removeFromParent();
  })(group);
  buckets.forEach((b, m) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); if (b.col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.computeVertexNormals(); add(group, g, m, 0, 0, 0, m === bakedM);
  });
}
bake(gLand); bake(sails); bake(boat); wagons.forEach((g) => bake(g)); folk.forEach((f) => bake(f.g)); clouds.forEach((g) => bake(g)); bake(balloon, [banner]);
bake(gTown, [sails, boat, beam, ...wagons, ...folk.map((f) => f.g)]);
bake(sel);

/* ---------- start ---------- */
boot.to(45, 'Loading fonts');
await Promise.race([Promise.all(['700 68px "Space Grotesk"', '500 40px "JetBrains Mono"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 3000))]);
boot.to(60, 'Building the shot');
trackFrame(BOTTOM, 'V1', G2); trackFrame(0, 'V2', G2); trackFrame(0, 'V3', G2); trackFrame(0, 'T1', G2);
SC.forEach((c) => { c.lab.material.map = textTex(512, 128, (x, w, h) => { x.fillStyle = '#f2f5f3'; x.font = '600 84px "Space Grotesk",sans-serif'; x.textBaseline = 'middle'; x.fillText(c.name, 0, h / 2); }); });
{ const t = textTex(2048, 512, (x, w, h) => { x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 300px "Space Grotesk",sans-serif'; x.letterSpacing = '-10px'; x.fillStyle = '#fff'; x.fillText('Lakeside', w / 2, h / 2 + 10); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5), glow(0xffffff, { map: t, transparent: true, fog: false, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -.5; gTitle.add(m); }
bannerMesh.material.map = textTex(1536, 384, (x, w, h) => { x.fillStyle = '#2aff98'; x.fillRect(0, 0, w, h); x.fillStyle = '#04140c'; x.font = '700 210px "Space Grotesk",sans-serif'; x.letterSpacing = '-8px'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Currently free', w / 2, h / 2 + 12); });
folk.forEach((f) => f.g.position.set(f.x, height(f.x, f.z), f.z));
measure();
boot.to(78, 'Loading the app preview');
await Promise.race([Promise.all([main.ready, pop.ready]), new Promise((r) => setTimeout(r, 5000))]);
boot.to(90, 'Rendering the first frame');
sy = lastSy = scrollY;
renderer.compile(scene, camera);
requestAnimationFrame((n) => { last = n - 16; frame(n); window.__started = true; boot.to(100); });
boot.whenDone(() => { document.documentElement.classList.add('ready'); if (reduce) live = true; else setTimeout(() => { live = true; }, 1800);
  if (location.hash.length > 1 && S[location.hash.slice(1)]) goTo(location.hash.slice(1)); });
let rw = innerWidth, rh = innerHeight;
addEventListener('resize', () => { if (innerWidth === rw && mobileQ.matches && Math.abs(innerHeight - rh) < 140) return; rw = innerWidth; rh = innerHeight; measure(); });   // ignore the phone address bar sliding away
document.fonts.ready.then(measure);
