// The shot: a 32 x 18 block of alpine land. Everything here is generated in code, no models or photos.
import * as THREE from './vendor/three-0.160.0.min.js';
import { clamp01, lerp, ease, V, rnd, noise, fbm, noiseTexture, textTex } from './gfx.js';

export const W = 32, D = 18, BOTTOM = -2.6, CUT = [-6.6, 2.1];
export const TRACK = { x: .6, z: 2.6, rx: 13.4, rz: 4.9 }, LAKE = { x: 7.2, z: 2.9, rx: 4.5, rz: 2.5 };
const ell = (e, x, z) => Math.hypot((x - e.x) / e.rx, (z - e.z) / e.rz);
export const trackAt = (a, y = .56) => V(TRACK.x + Math.cos(a) * TRACK.rx, y, TRACK.z + Math.sin(a) * TRACK.rz);
const G2 = 0x13d47c;

export function buildLand({ mobile, scene, renderer }) {
  /* ---------- noise displacement + erosion ---------- */
  const NX = mobile ? 192 : 352, NZ = mobile ? 108 : 198, H = new Float32Array((NX + 1) * (NZ + 1)), idx = (i, j) => j * (NX + 1) + i;
  const peaks = [[-8.8, -5.4, 8.6, 6.4], [-2.2, -6.9, 6.2, 5.2], [-14, -6.8, 5.6, 5], [4.6, -8, 3.8, 4.4], [11.8, -7.6, 5.6, 5.6]];
  const rivers = [[[8.2, 4.6], [8.9, 6], [9.1, 7.4], [9.5, 9.4]], [[3.3, -5.4], [3.7, -3.6], [4.3, -1.6], [5.4, 1]]];
  const segD = (x, z, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1], t = clamp01(((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz)); return Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t); };
  const riverD = (x, z) => { let d = 99; for (const r of rivers) for (let i = 1; i < r.length; i++) d = Math.min(d, segD(x, z, r[i - 1], r[i])); return d + (noise(x * 1.7, z * 1.7) - .5) * .35; };
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = (i / NX - .5) * W, z = (j / NZ - .5) * D; let h = .42 + (fbm(x * .3 + 9, z * .3 + 40, 4) - .5) * 1.1, m = 0;
    const wx = x + (fbm(x * .45, z * .45 + 7, 3) - .5) * 2.4, wz = z + (fbm(x * .45 + 31, z * .45, 3) - .5) * 2.4;    // domain warp keeps the peaks from looking like cones
    for (const [px, pz, ph, pr] of peaks) { const d = Math.hypot(wx - px, wz - pz) / pr; if (d < 1) m = Math.max(m, ph * Math.pow(1 - d, 1.35)) + Math.min(m, ph * Math.pow(1 - d, 1.35)) * .25; }
    if (m > 0) { let r = 0, a = .55, f = .42; for (let o = 0; o < 6; o++) { const n = 1 - Math.abs(noise(x * f + 11 * o, z * f + 3 * o) * 2 - 1); r += n * n * a; a *= .5; f *= 2.05; } h += m * (.42 + r * .85); }
    H[idx(i, j)] = h;
  }
  { // droplets carve gullies into the mountains and drop sediment at their feet
    const n = mobile ? 9000 : 30000, cx = W / NX;
    for (let k = 0; k < n; k++) {
      let x = rnd() * (NX - 2) + .5, y = rnd() * (NZ * .55) + .5, dx = 0, dy = 0, sp = 1, wa = 1, sed = 0;
      for (let s = 0; s < 34; s++) {
        const i = x | 0, j = y | 0, u = x - i, v = y - j, a = H[idx(i, j)], b = H[idx(i + 1, j)], c = H[idx(i, j + 1)], d = H[idx(i + 1, j + 1)];
        const gx = (b - a) * (1 - v) + (d - c) * v, gy = (c - a) * (1 - u) + (d - b) * u, h0 = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
        dx = dx * .12 - gx * .88; dy = dy * .12 - gy * .88; const l = Math.hypot(dx, dy); if (l < 1e-5) break; dx /= l; dy /= l;
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= NX - 1 || ny >= NZ - 1) break;
        const p = nx | 0, q = ny | 0, e = nx - p, f = ny - q, h1 = H[idx(p, q)] * (1 - e) * (1 - f) + H[idx(p + 1, q)] * e * (1 - f) + H[idx(p, q + 1)] * (1 - e) * f + H[idx(p + 1, q + 1)] * e * f, dh = h1 - h0;
        const cap = Math.max(-dh, .008 * cx) * sp * wa * 5; let ch;
        if (sed > cap || dh > 0) { ch = dh > 0 ? Math.min(dh, sed) : (sed - cap) * .25; sed -= ch; } else { ch = -Math.min((cap - sed) * .22, -dh * .7); sed -= ch; }
        H[idx(i, j)] += ch * (1 - u) * (1 - v); H[idx(i + 1, j)] += ch * u * (1 - v); H[idx(i, j + 1)] += ch * (1 - u) * v; H[idx(i + 1, j + 1)] += ch * u * v;
        sp = Math.sqrt(Math.max(.02, sp * sp - dh * 3)); wa *= .97; x = nx; y = ny;
      }
    }
  }
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {            // man-made ground, lake and rivers go on top of the erosion
    const x = (i / NX - .5) * W, z = (j / NZ - .5) * D; let h = H[idx(i, j)] * .6 + (H[idx(Math.max(0, i - 1), j)] + H[idx(Math.min(NX, i + 1), j)] + H[idx(i, Math.max(0, j - 1))] + H[idx(i, Math.min(NZ, j + 1))]) * .1;
    if (h > 3.6) h = 3.6 + 3.4 * (1 - Math.exp((3.6 - h) / 3.4));             // round off needle peaks
    h = lerp(.5, h, ease(clamp01((Math.abs(ell(TRACK, x, z) - 1) * 5 - .3) / 1.2)));
    if (x > -11 && x < 2 && z > .3 && z < 6.4) h = lerp(h, .5 + (h - .5) * .35, .8);
    const l = ell(LAKE, x, z) + (fbm(x * .8, z * .8 + 3, 3) - .5) * .45; if (l < 1.3) h = lerp(-1.25, h, ease(clamp01((l - .55) / .72)));
    const r = riverD(x, z); if (r < 1.5) h = lerp(-.3, h, ease(clamp01((r - .22) / 1.15)));
    H[idx(i, j)] = h;
  }
  const height = (x, z) => { const u = clamp01(x / W + .5) * NX, v = clamp01(z / D + .5) * NZ, i = Math.min(NX - 1, u | 0), j = Math.min(NZ - 1, v | 0), e = u - i, f = v - j; return lerp(lerp(H[idx(i, j)], H[idx(i + 1, j)], e), lerp(H[idx(i, j + 1)], H[idx(i + 1, j + 1)], e), f); };
  const slope = (x, z) => Math.hypot(height(x + .12, z) - height(x - .12, z), height(x, z + .12) - height(x, z - .12)) / .24;

  /* ---------- shared uniforms and materials ---------- */
  const nT = noiseTexture(mobile ? 256 : 512);
  const U = { nT: { value: nT }, gT: { value: null }, hT: { value: null }, cube: { value: null }, time: { value: 0 }, night: { value: 0 }, sunD: { value: V(-.7, .5, -.2) }, sunC: { value: new THREE.Color(1, .7, .4) }, amb: { value: new THREE.Color(.2, .3, .4) }, shade: { value: 1 } };
  const all = [];
  const pbr = (c, o = {}) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: .85, ...o }); all.push(m); return m; };
  const glow = (c, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  // adds world-space detail to a standard material: `color` and `rough` are GLSL snippets that see p (position), n (normal) and N(uv)
  let progN = 0;
  function detail(m, { vert = '', head = '', color = '', emissive = '' }) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = 'varying vec3 vP, vG; uniform float time;\n' + head + '\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 q0 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          q0 = instanceMatrix * q0;
        #endif
        vP = q0.xyz; vG = normal; ${vert}`);
      s.fragmentShader = `varying vec3 vP, vG; uniform sampler2D nT, gT; uniform float time, night, shade; ${head.replace(/attribute[^;]*;/g, '')}
        #define N(q) texture2D(nT, q)\nfloat rough_ = -1.; vec3 emis_ = vec3(0.);\n` + s.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 p = vP, n = normalize(vG); vec3 c = diffuseColor.rgb; ${color} diffuseColor.rgb = c; }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough_ < 0. ? roughness : rough_;')
        .replace('#include <emissivemap_fragment>', `${emissive} totalEmissiveRadiance += emis_;`);
    };
    const key = `d${++progN}`; m.customProgramCacheKey = () => key;       // three would otherwise reuse the first detail shader for all of them
    return m;
  }

  /* ---------- ground map: roads, fields, tree shade ---------- */
  const GW = mobile ? 768 : 1536, GH = GW * 9 / 16, gc = document.createElement('canvas'); gc.width = GW; gc.height = GH; const g2 = gc.getContext('2d'), S = GW / W, gx = (x) => (x + W / 2) * S, gz = (z) => (z + D / 2) * S;
  g2.fillStyle = '#000'; g2.fillRect(0, 0, GW, GH); g2.globalCompositeOperation = 'lighter';
  const roads = [[[-11.2, 2.2], [-9, 3.2], [-6.5, 3.1], [-4, 3.5], [-1.5, 3.1], [.8, 3.4], [1.9, 5]], [[-7.8, 3.1], [-7.3, 1.2], [-6, .3]], [[-4, 3.5], [-3.7, 1.7], [-2.2, .4]], [[-4.4, 3.4], [-4.9, 5.2], [-3, 6.2]], [[-1.5, 3.1], [-.9, 5], [-1.6, 6.2]], [[1.9, 5], [3.4, 6], [3.2, 9]], [[-11.2, 2.2], [-14.4, 3.6], [-14.4, 6.8]]];
  g2.lineCap = g2.lineJoin = 'round';
  for (const [w, a] of [[.42, .25], [.26, .75]]) { g2.strokeStyle = `rgb(${a * 255},0,0)`; g2.lineWidth = w * S; for (const r of roads) { g2.beginPath(); r.forEach(([x, z], i) => { const j = (noise(x * 3, z * 3) - .5) * .3; i ? g2.lineTo(gx(x + j), gz(z)) : g2.moveTo(gx(x), gz(z)); }); g2.stroke(); } }
  const fields = [[-10.2, 8, 3.2, 1.5, .05, 90], [-6.4, 8.15, 3.4, 1.4, -.04, 170], [-2.4, 8.2, 3.6, 1.3, .02, 230], [1.2, 8.1, 2.6, 1.4, .06, 120], [-14.3, 1, 2, 2.6, .1, 200], [13.9, 7.7, 2.8, 1.8, -.12, 150], [6, 8.2, 2.8, 1.2, 0, 250]];
  for (const [x, z, w, d, r, v] of fields) { g2.save(); g2.translate(gx(x), gz(z)); g2.rotate(r); g2.fillStyle = `rgb(0,${v},0)`; g2.fillRect(-w / 2 * S, -d / 2 * S, w * S, d * S); g2.restore(); }
  const shadeAt = (x, z, r, a) => { const g = g2.createRadialGradient(gx(x), gz(z), 0, gx(x), gz(z), r * S); g.addColorStop(0, `rgba(0,0,255,${a})`); g.addColorStop(1, 'rgba(0,0,255,0)'); g2.fillStyle = g; g2.fillRect(gx(x) - r * S, gz(z) - r * S, r * 2 * S, r * 2 * S); };
  const inField = (x, z) => fields.some(([a, b, w, d]) => Math.abs(x - a) < w / 2 + .15 && Math.abs(z - b) < d / 2 + .1);
  const roadD = (x, z) => { let d = 99; for (const r of roads) for (let i = 1; i < r.length; i++) d = Math.min(d, segD(x, z, r[i - 1], r[i])); return d; };

  /* ---------- terrain ---------- */
  const gLand = new THREE.Group(), gTown = new THREE.Group(), gSky = new THREE.Group();
  const add = (parent, geo, m, x = 0, y = 0, z = 0, shadow = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = shadow; parent.add(o); return o; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  let part;
  {
    const g = new THREE.PlaneGeometry(W, D, NX, NZ).rotateX(-Math.PI / 2), p = g.attributes.position, ao = new Float32Array(p.count), dirs = Array.from({ length: 10 }, (_, k) => [Math.cos(k * .628), Math.sin(k * .628)]);
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const k = idx(i, j), h = H[k]; p.setY(k, h); let o = 0;                 // horizon-based ambient occlusion, baked per vertex
      for (const [dx, dz] of dirs) { let m = 0; for (const s of [2, 5, 10, 20]) { const a = Math.round(i + dx * s * NX / 352), b = Math.round(j + dz * s * NX / 352); if (a >= 0 && b >= 0 && a <= NX && b <= NZ) m = Math.max(m, (H[idx(a, b)] - h) / (s * W / 352)); } o += m / Math.sqrt(1 + m * m); }
      ao[k] = Math.pow(1 - o / 10, 1.5);
    }
    g.setAttribute('ao', new THREE.BufferAttribute(ao, 1)); g.computeVertexNormals();
    const m = detail(pbr(0xffffff), {
      head: 'attribute float ao; varying float vAo;', vert: 'vAo = ao;',
      color: `
        vec4 a = N(p.xz * .06), b = N(p.xz * .33), f = N(p.xz * 1.9), m = texture2D(gT, vec2(p.x / 32. + .5, .5 - p.z / 18.));
        vec3 w = abs(n); w /= w.x + w.y + w.z; vec4 r = N(p.zy * .42) * w.x + N(p.xz * .42) * w.y + N(p.xy * .42) * w.z, r2 = N(p.zy * 2.1) * w.x + N(p.xz * 2.1) * w.y + N(p.xy * 2.1) * w.z;
        float sl = 1. - n.y + (b.g - .5) * .16;
        vec3 grass = mix(vec3(.040, .078, .018), vec3(.115, .150, .036), a.r * .7 + b.r * .5); grass = mix(grass, vec3(.20, .165, .06), smoothstep(.55, .85, a.g * .6 + b.g * .45) * .55); grass *= .62 + f.g * .8;
        vec3 rock = mix(vec3(.085, .080, .078), vec3(.34, .315, .285), r.b * .65 + r2.g * .45) * (.6 + r2.b * .6); rock = mix(rock, rock * vec3(1.18, .95, .76), smoothstep(.4, .7, r.r)); rock *= .82 + .3 * sin(p.y * 7. + r.r * 9.);
        vec3 snow = vec3(.74, .80, .90) * (.9 + f.g * .14), sand = mix(vec3(.27, .215, .135), vec3(.42, .35, .24), b.g) * (.8 + f.g * .35);
        c = grass; float rk = max(smoothstep(.2, .36, sl), smoothstep(2.3, 3.5, p.y + (b.r - .5) * 1.8) * .85); c = mix(c, rock, rk);
        float sn = smoothstep(3.7, 4.7, p.y + (b.r - .5) * 1.7 + n.z * -.5) * (1. - smoothstep(.36, .62, sl)); c = mix(c, snow, sn);
        float sh = 1. - smoothstep(.10, .34, p.y + (b.g - .5) * .22); c = mix(c, sand, sh * (1. - rk * .6)); c *= mix(.42, 1., smoothstep(-.02, .12, p.y));
        float fv = m.g; if (fv > .1) { float row = .5 + .5 * sin((p.x * cos(fv * 9.) + p.z * sin(fv * 9.)) * 62.); vec3 fc = fv < .5 ? vec3(.30, .235, .075) : fv < .7 ? vec3(.115, .070, .042) : fv < .85 ? vec3(.085, .155, .030) : vec3(.36, .30, .045); c = mix(c, fc * (.68 + row * .5) * (.75 + f.g * .5), smoothstep(.1, .3, fv) * (1. - rk)); }
        float rd = smoothstep(.12, .7, m.r + (f.g - .5) * .3); c = mix(c, mix(vec3(.20, .165, .125), vec3(.33, .29, .235), f.g), rd);
        c *= mix(1., .36, clamp(m.b, 0., 1.) * shade); c *= mix(.3, 1., vAo);
        c *= mix(.62, 1., smoothstep(.36, .56, N(p.xz * .021 + vec2(time * .0022, time * .0008)).r));      // drifting cloud shadows
        rough_ = mix(mix(.95, .78, rk), .5, sn); rough_ = mix(rough_, .35, sh * .7);
        emis_ = vec3(1., .5, .16) * night * (rd * .16 + .03) * smoothstep(6.5, 1., length((p.xz - vec2(-4., 3.2)) * vec2(.8, 1.3)));`,
    });
    // fine bumps come from the noise texture, bent into the normal
    const base = m.onBeforeCompile; m.onBeforeCompile = (s) => { base(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 e = vec2(.012, 0.); vec2 q = vP.xz * .9; float h0 = N(q).g + N(vP.xz * .27).b * 1.6; vec2 d = vec2(N(q + e.xy).g + N((vP.xz + e.xy) * .27).b * 1.6, N(q + e.yx).g + N((vP.xz + e.yx) * .27).b * 1.6) - h0;
        float k = mix(.7, 2.2, smoothstep(.1, .35, 1. - vG.y)) * smoothstep(.0, .15, vP.y); normal = normalize(normal + normalize(normalMatrix_ * vec3(-d.x, 0., -d.y) + 1e-6) * min(length(d) * 9., .75) * k); }`).replace('void main() {', '#define normalMatrix_ mat3(viewMatrix)\nvoid main() {'); };
    // Triangles go column by column, so a cut piece can draw only its own columns.
    const ix = new Uint32Array(NX * NZ * 6); let q = 0; for (let i = 0; i < NX; i++) for (let j = NZ - 1; j >= 0; j--) { const a = idx(i, j), b = idx(i, j + 1), c = idx(i + 1, j + 1), d = idx(i + 1, j); ix.set([a, b, d, b, c, d], q); q += 6; }
    g.setIndex(new THREE.BufferAttribute(ix, 1)); const mesh = add(gLand, g, m), col = (x) => Math.round((x / W + .5) * NX) * NZ * 6, ends = [0, col(CUT[0]), col(CUT[1]), q], pad = NZ * 6; let now = -1;
    const range = (n) => (n < 0 ? g.setDrawRange(0, Infinity) : g.setDrawRange(Math.max(0, ends[n] - pad), ends[n + 1] - ends[n] + pad * 2));
    part = (n) => { now = n; range(n); }; mesh.onBeforeShadow = () => range(-1); mesh.onAfterShadow = () => range(now);
  }
  const hTex = new THREE.DataTexture(new Uint16Array(H.length), NX + 1, NZ + 1, THREE.RedFormat, THREE.HalfFloatType); H.forEach((v, i) => { hTex.image.data[i] = THREE.DataUtils.toHalfFloat(v); }); hTex.magFilter = hTex.minFilter = THREE.LinearFilter; hTex.needsUpdate = true; U.hT.value = hTex;

  /* ---------- cross-sections: soil, clay and rock strata ---------- */
  const soilM = detail(pbr(0xffffff, { side: THREE.DoubleSide }), {
    head: 'attribute float dep; varying float vD;', vert: 'vD = dep;',
    color: `
      vec2 q = vec2(p.x + p.z, p.y); vec4 a = N(q * vec2(.16, .3)), b = N(q * .8), f = N(q * 2.7); float d = vD + (b.r - .5) * .22;
      vec3 top = vec3(.045, .032, .020) * (.7 + f.g), clay = mix(vec3(.19, .095, .045), vec3(.29, .16, .085), a.r) * (.75 + f.g * .5);
      vec3 rk; float wy = q.y * 3.1 + q.x * .06 + (N(vec2(q.x * .013, .3)).g - .5) * 5. + (N(vec2(q.x * .11, q.y * .05)).r - .5) * .8 + (f.g - .5) * .12, li = floor(wy), lf = fract(wy), lr = fract(sin(li * 91.7) * 437.6), bl = N(vec2(q.x * .33 + lr * 7., li * .37)).a;
      rk = mix(vec3(.16, .135, .115), vec3(.40, .335, .265), lr) * (.72 + bl * .5); rk = mix(rk, vec3(.33, .19, .11), step(.72, fract(lr * 7.3)) * .7); rk *= .74 + .26 * smoothstep(.0, .12, lf) * smoothstep(1., .86, lf); rk *= .84 + .3 * f.g + .16 * b.b; rk *= 1. - .45 * smoothstep(.055, .0, abs(N(vec2(q.x * .9 + lr * 5., q.y * .22)).r - .5)) * step(.3, bl);
      c = mix(top, clay, smoothstep(.12, .34, d)); c = mix(c, rk, smoothstep(.7, 1.05, d + (a.b - .5) * .5));
      float st = smoothstep(.72, .8, f.b * b.g * 1.5) * smoothstep(.2, .5, d); c = mix(c, vec3(.30, .28, .25), st * .8); c *= .8 + .2 * smoothstep(3.2, 1., d); rough_ = .92;`,
  });
  const waterSideM = pbr(0x0d3b46, { roughness: .15, transparent: true, opacity: .82, side: THREE.DoubleSide });
  function section(at, along, flip = 1) {
    const g = new THREE.Group(), len = along === 'z' ? D : W, n = along === 'z' ? NZ : NX, pos = [], dep = [], ix = [], wp = [], wi = [];
    for (let i = 0; i <= n; i++) {
      const s = -len / 2 + len * i / n, h = along === 'z' ? height(at, s) : height(s, at), P = (y) => (along === 'z' ? [at, y, s] : [s, y, at]);
      pos.push(...P(h), ...P(BOTTOM)); dep.push(0, h - BOTTOM); if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k, k - 1, k + 1); }
      wp.push(...P(0), ...P(Math.min(h, 0))); if (i) { const k = i * 2; wi.push(k - 2, k - 1, k, k, k - 1, k + 1); }
    }
    const nv = along === 'z' ? [flip, 0, 0] : [0, 0, flip], mk = (p, i) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: p.length }, (_, k) => nv[k % 3]), 3)); q.setIndex(i); return q; };
    const a = mk(pos, ix); a.setAttribute('dep', new THREE.Float32BufferAttribute(dep, 1)); const so = add(g, a, soilM); so.castShadow = false; so.material.side = THREE.DoubleSide;
    if (wp.some((v, i) => i % 6 === 4 && v < -.02)) { const w = add(g, mk(wp, wi), waterSideM, 0, 0, 0, false); w.position[along === 'z' ? 'x' : 'z'] += flip * .004; }
    return g;
  }
  gLand.add(section(-W / 2, 'z', -1), section(W / 2, 'z', 1), section(-D / 2, 'x', -1), section(D / 2, 'x', 1));
  add(gLand, new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2), pbr(0x15100d), 0, BOTTOM, 0, false);
  const caps = new THREE.Group(); for (const c of CUT) for (const s of [-1, 1]) caps.add(section(c + s * .012, 'z', -s));

  /* ---------- water ---------- */
  const CLIPV = '#include <clipping_planes_pars_vertex>', CLIPF = '#include <clipping_planes_pars_fragment>';
  const waterM = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, clipping: true, depthWrite: false,
    vertexShader: `${CLIPV}\nvarying vec3 vP, vW; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition; \n#include <clipping_planes_vertex>\n }`,
    fragmentShader: `${CLIPF}
      uniform sampler2D nT, hT; uniform samplerCube cube; uniform float time; uniform vec3 sunD, sunC, amb; varying vec3 vP, vW;
      float hs(vec2 p){ return texture2D(nT, p * .19 + vec2(time * .011, time * .007)).g + texture2D(nT, p * .31 - vec2(time * .013, -time * .005)).r * .8 + texture2D(nT, p * .9 + vec2(-time * .03, time * .024)).g * .35; }
      void main(){
        #include <clipping_planes_fragment>
        float dep = -texture2D(hT, vec2(vP.x / 32. + .5, vP.z / 18. + .5)).r; if (dep < -.01) discard;
        vec2 e = vec2(.05, 0.); float h = hs(vP.xz); vec3 n = normalize(vec3(h - hs(vP.xz + e.xy), 1.15, h - hs(vP.xz + e.yx)));
        vec3 v = normalize(cameraPosition - vW); float fr = .03 + .97 * pow(1. - clamp(dot(n, v), 0., 1.), 4.);
        vec3 r = reflect(-v, n); r.y = abs(r.y); vec3 sky = textureCube(cube, r).rgb * (amb * 2.2 + sunC * .3);
        vec3 body = mix(vec3(.06, .34, .30), vec3(.006, .075, .115), 1. - exp(-dep * 3.2)) * (amb * 1.4 + sunC * max(sunD.y, 0.) * .8);
        vec3 c = mix(body, sky, clamp(fr * 1.25, 0., 1.)); vec3 hv = normalize(sunD + v); c += sunC * (pow(max(dot(n, hv), 0.), 260.) * 9. + pow(max(dot(n, hv), 0.), 40.) * .12);
        float fo = smoothstep(.12, .0, dep + (texture2D(nT, vP.xz * .7 + time * .02).g - .5) * .16 + sin(time * .8 + dep * 60.) * .012) * .55; c = mix(c, vec3(.8, .86, .88) * (amb + sunC * .35), fo);
        gl_FragColor = vec4(c, clamp(dep * 7. + fo, 0., .97));
      }`,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(W - .01, D - .01).rotateX(-Math.PI / 2), waterM); water.renderOrder = 1; gLand.add(water);
  // the river leaves the block as a waterfall
  const fallM = new THREE.ShaderMaterial({ uniforms: U, transparent: true, clipping: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `${CLIPV}\nvarying vec2 u; void main(){ u = uv; float t = 1. - uv.y; vec3 p = vec3((uv.x - .5) * mix(1., 1.7, t), -7. * t * t - .02, .55 * sqrt(t) + .35 * t); vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition; \n#include <clipping_planes_vertex>\n }`,
    fragmentShader: `${CLIPF}\nuniform sampler2D nT; uniform float time; uniform vec3 sunC, amb; varying vec2 u; void main(){ \n#include <clipping_planes_fragment>\n
      float t = 1. - u.y, a = texture2D(nT, vec2(u.x * .55, sqrt(t) * .9 - time * .33)).g, b = texture2D(nT, vec2(u.x * 1.3 + .3, sqrt(t) * .5 - time * .47)).r;
      float s = smoothstep(.3, .75, a * .6 + b * .5 + (1. - t) * .25) * smoothstep(0., .18, u.x) * smoothstep(1., .82, u.x); gl_FragColor = vec4(vec3(.72, .84, .88) * (amb * 1.5 + sunC * .4), s * (1. - t * .75)); }` });
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 6, 24), fallM); fall.position.set(9.42, 0, D / 2 - .05); fall.frustumCulled = false; fall.renderOrder = 2; gLand.add(fall);

  /* ---------- railway ---------- */
  {
    const pts = Array.from({ length: 120 }, (_, i) => trackAt(i / 120 * Math.PI * 2)), curve = new THREE.CatmullRomCurve3(pts, true);
    const ballast = detail(pbr(0x6c665f), { color: 'c = mix(vec3(.08, .074, .068), vec3(.30, .28, .26), N(p.xz * 3.1).g * .7 + N(p.xz * 7.).a * .4);' });
    add(gLand, new THREE.TubeGeometry(curve, 300, .27, 5, true).scale(1, .22, 1).translate(0, .435, 0), ballast);
    const n = mobile ? 220 : 420, sl = new THREE.InstancedMesh(box(.07, .04, .46), pbr(0x2b1d14), n), o = new THREE.Object3D();
    for (let i = 0; i < n; i++) { const u = i / n; o.position.copy(curve.getPointAt(u)); o.position.y = .625; o.lookAt(curve.getPointAt((u + .002) % 1).setY(.625)); o.rotateY(Math.PI / 2); o.updateMatrix(); sl.setMatrixAt(i, o.matrix); }
    sl.receiveShadow = true; gLand.add(sl);
    const steel = pbr(0x9aa1a8, { roughness: .28, metalness: .9 });
    for (const s of [-1, 1]) { const r = Array.from({ length: 200 }, (_, i) => { const a = i / 200 * Math.PI * 2; const p = trackAt(a, .66), q = trackAt(a + .01, .66).sub(p).normalize(); return p.add(V(-q.z, 0, q.x).multiplyScalar(s * .13)); }); add(gLand, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(r, true), 300, .016, 4, true), steel); }
    // stone bridges where the rivers pass under the line
    const stone = detail(pbr(0x8d857b), { color: 'c = mix(vec3(.13, .12, .108), vec3(.34, .31, .28), N(vec2(p.x + p.z, p.y) * 1.1).g); c *= .7 + .3 * smoothstep(.0, .08, abs(fract(p.y * 9.) - .5));' });
    for (const [x, z] of [[9.1, 7.4], [4, -2.3]]) { let a = Math.atan2((z - TRACK.z) / TRACK.rz, (x - TRACK.x) / TRACK.rx); const p = trackAt(a, 0), q = trackAt(a + .02, 0), g = new THREE.Group(); g.position.copy(p); g.lookAt(q); g.rotateY(Math.PI / 2);
      add(g, box(2.3, .16, .74), stone, 0, .46, 0); for (const s of [-1, 0, 1]) add(g, box(.22, .9, .66), stone, s * .62, 0, 0); for (const s of [-1, 1]) add(g, box(2.3, .1, .05), stone, 0, .68, s * .35); gLand.add(g); }
  }

  /* ---------- procedural buildings ---------- */
  const winM = glow(0xffa650), headM = glow(0xfff0c8, 3), parts = [];
  const plaster = [0xcfc4ae, 0xd9cdb8, 0xb9aa92, 0xc7b08c, 0xe0dccf], tiles = [0x7a3323, 0x8c3f2a, 0x5b2a20, 0x3d4650, 0x6b4630];
  const wallMs = plaster.map((c) => detail(pbr(c), { color: 'c *= .72 + .38 * N(vec2(p.x + p.z, p.y) * 1.3).g; c *= mix(.55, 1., smoothstep(.0, .28, fract(p.y * 1e-3) + p.y - .45));' }));
  const roofMs = tiles.map((c) => detail(pbr(c, { roughness: .75 }), { color: 'float t = fract(p.y * 21.); c *= (.55 + .55 * t) * (.7 + .6 * N(p.xz * 2.7).g);' }));
  const wood = pbr(0x3a2618), stoneB = pbr(0x6f6a63);
  const gable = (w, h, d) => { const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2); };
  const slab = (w, h, d) => { const g = new THREE.Group(), l = Math.hypot(w / 2 + .05, h), a = Math.atan2(h, w / 2); return [l, a, g]; };
  const houses = [], chimneys = [];
  function house(x, z, rot, s) {
    const g = new THREE.Group(), i = houses.length, w = s * (.8 + rnd() * .25), d = s * (1.05 + rnd() * .5), fl = rnd() < .35 ? 2 : 1, h = s * (.42 + fl * .3), rh = w * (.42 + rnd() * .16), wm = wallMs[i % 5], rm = roofMs[(i * 7 + (i >> 2)) % 5];
    add(g, box(w + .03, .5, d + .03), stoneB, 0, -.19, 0); add(g, box(w, h, d), wm, 0, h / 2, 0); add(g, gable(w, rh, d), wm, 0, h, 0);
    const [l, a] = slab(w, rh, d); for (const k of [-1, 1]) { const r = add(g, box(l + .05, .035, d + .14), rm, k * (w / 4 + .02), h + rh / 2 - .008, 0); r.rotation.z = -k * a; }
    add(g, box(.075, .26, .075), stoneB, w * .22, h + rh * .82, d * .24); chimneys.push(g.localToWorld ? [x, z, w * .22, h + rh * .82 + .15, d * .24, rot] : 0);
    const lit = () => (rnd() < .72 ? winM : null), cols = Math.max(2, Math.round(d / .24));
    for (let f = 0; f < fl + 0; f++) { const y = s * (.32 + f * .32);
      for (const k of [-1, 1]) for (let c = 0; c < cols; c++) { const m = lit() || wood; add(g, box(.012, .1 * s / .6, .075), m, k * (w / 2 + .004), y, (c - (cols - 1) / 2) * d / cols, false); }
      for (const k of [-1, 1]) for (const c of [-1, 1]) { const m = lit() || wood; add(g, box(.075, .1 * s / .6, .012), m, c * w * .24, y, k * (d / 2 + .004), false); } }
    add(g, box(.09, .19, .014), wood, 0, .1, d / 2 + .005); if (rnd() < .6) add(g, box(.075, .085, .012), winM, 0, h + rh * .35, d / 2 + .004, false);
    if (rnd() < .4) { add(g, box(w * .55, h * .62, d * .45), wm, w * .6, h * .31, d * .12); const r = add(g, box(w * .66, .035, d * .55), rm, w * .62, h * .66, d * .12); r.rotation.z = -.32; }
    g.position.set(x, height(x, z), z); g.rotation.y = rot; gTown.add(g); houses.push([x, z, Math.max(w, d) * .72]); parts.push(g); shadeAt(x, z, .75, .7);
  }
  // houses line up along the roads
  for (let t = 0; t < 900 && houses.length < (mobile ? 26 : 40); t++) {
    const r = roads[Math.floor(rnd() * 5)], i = 1 + Math.floor(rnd() * (r.length - 1)), u = rnd(), a = r[i - 1], b = r[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), side = rnd() < .5 ? -1 : 1, off = .5 + rnd() * .22;
    const x = a[0] + dx * u - dz / l * off * side, z = a[1] + dz * u + dx / l * off * side, s = .5 + rnd() * .2;
    if (roadD(x, z) < .44 || Math.abs(ell(TRACK, x, z) - 1) < .12 || CUT.some((c) => Math.abs(c - x) < .62) || houses.some(([p, q, k]) => Math.hypot(p - x, q - z) < k + .42) || Math.hypot(x + 5.3, z - 2.35) < 1 || height(x, z) < .3) continue;
    house(x, z, Math.atan2(dx, dz) + (rnd() - .5) * .12 + (rnd() < .3 ? Math.PI / 2 : 0), s);
  }
  { const g = new THREE.Group(), w = wallMs[4], r = roofMs[3]; add(g, box(.62, .62, 1.15), w, 0, .31, -.35); add(g, gable(.62, .42, 1.15), w, 0, .62, -.35); for (const k of [-1, 1]) { const q = add(g, box(.55, .035, 1.25), r, k * .165, .82, -.35); q.rotation.z = -k * .93; }
    add(g, box(.44, 1.5, .44), w, 0, .75, .4); add(g, new THREE.ConeGeometry(.36, 1.05, 4).rotateY(Math.PI / 4), r, 0, 2.02, .4); add(g, new THREE.SphereGeometry(.035, 8, 6), pbr(0xd8a840, { metalness: 1, roughness: .3 }), 0, 2.57, .4);
    for (const y of [.5, 1.2]) for (const k of [-1, 1]) add(g, box(.012, .2, .08), winM, k * .226, y, .4, false); add(g, box(.09, .22, .012), winM, 0, 1.2, .626, false); for (const k of [-1, 1]) for (const z of [-.7, -.35, 0]) add(g, box(.012, .26, .075), winM, k * .316, .36, z, false);
    g.position.set(-5.3, height(-5.3, 2.35), 2.35); g.rotation.y = .25; gTown.add(g); parts.push(g); shadeAt(-5.3, 2.3, 1, .7); }
  // windmill
  const mill = new THREE.Group(), sails = new THREE.Group();
  { const x = -14.4, z = 5.6; add(mill, new THREE.CylinderGeometry(.27, .46, 1.6, 20), wallMs[4], 0, .8, 0); add(mill, new THREE.CylinderGeometry(.5, .5, .06, 20), wood, 0, .5, 0); add(mill, new THREE.SphereGeometry(.3, 18, 10, 0, 7, 0, 1.6), roofMs[2], 0, 1.58, 0); for (const y of [.75, 1.15]) add(mill, box(.09, .13, .02), winM, 0, y, .37 - (y - .75) * .1, false); mill.position.set(x, height(x, z), z); mill.rotation.y = .5; gTown.add(mill); sails.position.set(0, 1.6, .36); mill.add(sails); shadeAt(x, z, .8, .7);
    for (let i = 0; i < 4; i++) { const s = new THREE.Group(); s.rotation.z = i * Math.PI / 2; add(s, box(.03, 1.25, .03), wood, 0, .62, 0); add(s, box(.2, .95, .008), pbr(0xd8cdb4, { side: THREE.DoubleSide }), .11, .74, 0); for (let k = 0; k < 6; k++) add(s, box(.21, .012, .02), wood, .11, .32 + k * .17, 0); sails.add(s); } }
  // lighthouse
  const lh = new THREE.Group(), beam = new THREE.Group();
  { const x = 11.6, z = .9, red = detail(pbr(0xa82a20, { roughness: .5 }), { color: 'c *= .75 + .4 * N(vec2(p.x + p.z, p.y) * .9).g;' }), wh = wallMs[4], R = (y) => .32 - y * .055;
    for (let i = 0; i < 5; i++) { const y = i * .5; add(lh, new THREE.CylinderGeometry(R(y + .5), R(y), .5, 24), i % 2 ? red : wh, 0, y + .25, 0); } add(lh, new THREE.CylinderGeometry(.5, .56, .3, 18), stoneB, 0, -.02, 0);
    add(lh, new THREE.CylinderGeometry(.27, .24, .05, 24), wood, 0, 2.52, 0); add(lh, new THREE.CylinderGeometry(.11, .11, .26, 12), glow(0xffdf9a, 6), 0, 2.68, 0, false); for (let i = 0; i < 8; i++) add(lh, box(.012, .28, .012), wood, Math.cos(i * .785) * .16, 2.68, Math.sin(i * .785) * .16); add(lh, new THREE.ConeGeometry(.24, .2, 20), red, 0, 2.92, 0);
    add(lh, box(.5, .38, .42), wh, -.6, .17, .1); const q = add(lh, new THREE.ConeGeometry(.42, .24, 4).rotateY(Math.PI / 4), roofMs[0], -.6, .48, .1); q.scale.z = .9; add(lh, box(.09, .1, .02), winM, -.6, .2, .315, false);
    lh.position.set(x, Math.max(.2, height(x, z)) - .02, z); gTown.add(lh); beam.position.y = 2.68; lh.add(beam); shadeAt(x, z, .8, .7); }
  const beamM = new THREE.ShaderMaterial({ uniforms: { k: { value: .1 } }, transparent: true, clipping: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `${CLIPV}\nvarying float x, f; void main(){ x = position.x / 8.; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); vec3 n = normalize(normalMatrix * normal); f = pow(abs(dot(n, normalize(mvPosition.xyz))), 1.6); gl_Position = projectionMatrix * mvPosition; \n#include <clipping_planes_vertex>\n }`,
    fragmentShader: `${CLIPF}\nuniform float k; varying float x, f; void main(){ \n#include <clipping_planes_fragment>\n gl_FragColor = vec4(vec3(1., .82, .5) * k * f * pow(max(0., 1. - x), 1.7), 1.); }` });
  for (const s of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.75, .05, 8, 24, 1, true).rotateZ(-Math.PI / 2).translate(4, 0, 0), beamM); b.rotation.y = s; b.renderOrder = 3; beam.add(b); }
  // sailing boats and a jetty
  const boats = [0, 1].map((i) => { const b = new THREE.Group(), k = i ? .75 : 1; add(b, new THREE.SphereGeometry(.2, 14, 8, 0, 7, Math.PI / 2, Math.PI / 2).scale(1.75, .6, .62), pbr(i ? 0x2a4c63 : 0x7a4526, { side: THREE.DoubleSide, roughness: .45 }), 0, .1, 0); add(b, box(.6, .015, .2), pbr(0xa98258), 0, .09, 0); add(b, new THREE.CylinderGeometry(.009, .012, .95, 6), wood, .03, .55, 0);
    const sh = new THREE.BufferGeometry(); sh.setAttribute('position', new THREE.Float32BufferAttribute([.02, 1, 0, .02, .18, 0, -.32, .18, .07, .05, .92, 0, .05, .16, 0, .32, .13, -.04], 3)); sh.computeVertexNormals(); add(b, sh, pbr(0xeee7d8, { side: THREE.DoubleSide, roughness: .9 })); b.scale.setScalar(k); gTown.add(b); return b; });
  { const g = new THREE.Group(); for (let i = 0; i < 9; i++) add(g, box(.13, .02, .3), wood, i * .15, .13, 0); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) add(g, box(.03, .5, .03), wood, i * .38, -.1, s * .13); g.position.set(3.15, 0, 3.9); g.rotation.y = .1; gTown.add(g); parts.push(g); }
  // street lamps
  { const o = [], lm = glow(0xffc070, 5); for (const r of roads.slice(0, 5)) for (let i = 1; i < r.length; i++) { const x = (r[i][0] + r[i - 1][0]) / 2 + .2, z = (r[i][1] + r[i - 1][1]) / 2 + .16; if (height(x, z) > .3) o.push([x, z]); } for (const [x, z] of o) { const y = height(x, z); add(gTown, box(.014, .34, .014), wood, x, y + .17, z); add(gTown, new THREE.SphereGeometry(.026, 8, 6), lm, x, y + .35, z, false); } }

  /* ---------- train ---------- */
  const wagons = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group(), loco = i === 0, body = pbr(loco ? 0x0c8a52 : 0xd9ddd8, { roughness: .32, metalness: .25 }), dark = pbr(0x14181a, { roughness: .5 });
    add(g, box(.3, .3, .98), body, 0, .27, 0); add(g, new THREE.CylinderGeometry(.15, .15, .98, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(1, .42, 1), pbr(0x4a5055, { roughness: .5 }), 0, .42, 0); add(g, box(.304, .05, .984), pbr(G2, { roughness: .35 }), 0, .17, 0); add(g, box(.24, .09, .86), dark, 0, .08, 0);
    if (loco) { add(g, box(.28, .13, .1), dark, 0, .33, .46); add(g, box(.27, .2, .2), body, 0, .2, .53); for (const s of [-1, 1]) add(g, new THREE.SphereGeometry(.022, 8, 6), headM, s * .09, .2, .64, false); }
    for (const s of [-1, 1]) for (let k = 0; k < (loco ? 2 : 7); k++) add(g, box(.006, .1, .09), winM, s * .152, .31, (k - (loco ? .5 : 3)) * .13, false);
    gTown.add(g); wagons.push(g);
  }

  /* ---------- instanced foliage, split by cut region so a slice only draws its own trees ---------- */
  // Shares equal corners between triangles, which saves the GPU two thirds of the tree vertices. near = triangles that are enough for the shadow.
  function weld(g, near) {
    const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, map = new Map(), P2 = [], N2 = [], C2 = [], ix = [];
    for (let i = 0; i < p.count; i++) {
      const k = `${Math.round(p.getX(i) * 4e3)},${Math.round(p.getY(i) * 4e3)},${Math.round(p.getZ(i) * 4e3)},${Math.round(c.getX(i) * 200)}`; let j = map.get(k);
      if (j === undefined) { j = P2.length / 3; map.set(k, j); P2.push(p.getX(i), p.getY(i), p.getZ(i)); N2.push(0, 0, 0); C2.push(c.getX(i), c.getY(i), c.getZ(i)); }
      N2[j * 3] += n.getX(i); N2[j * 3 + 1] += n.getY(i); N2[j * 3 + 2] += n.getZ(i); ix.push(j);
    }
    for (let i = 0; i < N2.length; i += 3) { const l = Math.hypot(N2[i], N2[i + 1], N2[i + 2]) || 1; N2[i] /= l; N2[i + 1] /= l; N2[i + 2] /= l; }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N2, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(C2, 3)); o.setIndex(ix); o.userData.near = near * 3; return o;
  }
  function conifer() {
    const pos = [], col = [], tiers = 7, seg = 9;
    for (const t of [0, 2, 4, 6, 1, 3, 5]) {           // every second tier first: those cast the shadow
      const y0 = .13 + t * .125, r = .23 * Math.pow(1 - t / tiers, .85) + .02, top = y0 + .24 - t * .006, off = t * 1.3;
      for (let s = 0; s < seg; s++) {
        const a = (s + off) / seg * 6.283, b = (s + 1 + off) / seg * 6.283, m = (a + b) / 2, ra = r * (.62 + .1 * noise(s * 3, t * 5)), rm = r * (.95 + .32 * noise(s * 7 + 2, t * 3)), dr = .05 + .03 * noise(s, t * 9);
        pos.push(0, top, 0, Math.cos(a) * ra, y0 + .02, Math.sin(a) * ra, Math.cos(m) * rm, y0 - dr, Math.sin(m) * rm, 0, top, 0, Math.cos(m) * rm, y0 - dr, Math.sin(m) * rm, Math.cos(b) * ra, y0 + .02, Math.sin(b) * ra);
        const e = .55 + t / tiers * .45; for (const k of [.32, .62, 1, .32, 1, .62]) col.push(k * e, k * e, k * e);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), .09, p.getZ(i)).normalize().multiplyScalar(.75).add(V(n.getX(i), Math.abs(n.getY(i)), n.getZ(i)).multiplyScalar(.45)).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return weld(g, 4 * seg * 2);    // rounded normals make the crown read as a soft volume
  }
  function broadleaf(detailN) {
    const out = { p: [], n: [], c: [] }, blobs = [[0, .36, 0, .2], [.11, .28, .06, .14], [-.1, .29, .05, .15], [.01, .27, -.11, .14], [.03, .48, .02, .13]]; let near = 0;
    for (const part of [0, 1]) for (const [x, y, z, r] of blobs) {
     if (!part) {
      const g = new THREE.IcosahedronGeometry(1, Math.min(detailN, 1)), q = g.attributes.position;       // dark inner volume
      for (let i = 0; i < q.count; i++) { const v = V(q.getX(i), q.getY(i), q.getZ(i)).normalize(), k = r * (.72 + .3 * noise(v.x * 3.1 + x * 40 + 9, v.y * 3.1 + v.z * 4.3 + 9)); out.p.push(x + v.x * k, y + v.y * k, z + v.z * k); const m = V(x * 2 + v.x * .8, .12 + v.y * .9, z * 2 + v.z * .8).normalize(); out.n.push(m.x, m.y, m.z); const c = clamp01(.12 + (y + v.y * k) * .8); out.c.push(c, c, c); }
      near = out.p.length / 9; continue; }
      const leaves = Math.round((detailN ? 1400 : 440) * r * r / .04 * .16 + 14);                          // loose leaf clumps give a ragged, light-catching outline
      for (let i = 0; i < leaves; i++) {
        const u = 1 - 2 * (i + .5) / leaves, th = i * 2.39996 + x * 9, w = Math.sqrt(1 - u * u), v = V(Math.cos(th) * w, u, Math.sin(th) * w), k = r * (.84 + .42 * noise(v.x * 3.1 + x * 40 + 9, v.y * 3.1 + v.z * 4.3 + 9) + rnd() * .12), sz = (detailN ? .037 : .07) * (.7 + rnd() * .8);
        const c0 = V(x + v.x * k, y + v.y * k, z + v.z * k), e1 = V(rnd() - .5, rnd() - .5, rnd() - .5).cross(v).normalize().addScaledVector(v, rnd() * .7 - .1), e2 = e1.clone().cross(v).normalize().addScaledVector(v, rnd() * .6 - .2), m = V(x * 2 + v.x * .8 + rnd() * .5 - .25, .12 + v.y * .9 + rnd() * .3, z * 2 + v.z * .8 + rnd() * .5 - .25).normalize(), c = clamp01(.28 + c0.y * 1.15) * (.65 + rnd() * .6);
        for (const [p, q2] of [[-1, -.6], [1, -.5], [.1, 1.1]]) { out.p.push(c0.x + (e1.x * p + e2.x * q2) * sz, c0.y + (e1.y * p + e2.y * q2) * sz, c0.z + (e1.z * p + e2.z * q2) * sz); out.n.push(m.x, m.y, m.z); out.c.push(c, c, c); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.c, 3)); return weld(g, near + 90);
  }
  const leafM = detail(pbr(0xffffff, { vertexColors: true, side: THREE.DoubleSide, roughness: .92 }), { color: 'c *= .62 + .85 * N(vec2(p.x + p.y * .7, p.z + p.y) * 1.35).g;' });
  { const b = leafM.onBeforeCompile; leafM.onBeforeCompile = (s) => { b(s); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
      #ifdef USE_INSTANCING
        float sw = position.y * position.y; transformed.x += sin(time * 1.5 + instanceMatrix[3].x * .8 + instanceMatrix[3].z) * sw * .035; transformed.z += cos(time * 1.2 + instanceMatrix[3].x) * sw * .02;
      #endif
      #include <project_vertex>`); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); }; }
  const slices = [new THREE.Group(), new THREE.Group(), new THREE.Group()]; gTown.add(...slices);
  const regionOf = (x) => (x < CUT[0] ? 0 : x < CUT[1] ? 1 : 2);
  function scatter(geo, list, m, shadow) {
    const o = new THREE.Object3D(), c = new THREE.Color(); list.sort((a, b) => b.z - a.z);      // front first, so hidden trees are skipped early
    for (let r = 0; r < 3; r++) { const l = list.filter((t) => regionOf(t.x) === r); if (!l.length) continue; const im = new THREE.InstancedMesh(geo, m, l.length); l.forEach((t, i) => { o.position.set(t.x, t.y, t.z); o.rotation.set(t.tx || 0, t.r, t.tz || 0); o.scale.set(t.s, t.s * (t.h || 1), t.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setRGB(...t.c)); }); im.castShadow = shadow; im.receiveShadow = true; im.renderOrder = -1;
      if (geo.userData.near) { im.onBeforeShadow = () => geo.setDrawRange(0, geo.userData.near); im.onAfterShadow = () => geo.setDrawRange(0, Infinity); } im.frustumCulled = false; slices[r].add(im); }
  }
  const pines = [], leafy = [], bushes = [], rocks = [], LIM = mobile ? [1100, 260, 350, 120] : [3000, 620, 1300, 420];
  for (let t = 0; t < 60000 && (pines.length < LIM[0] || leafy.length < LIM[1]); t++) {
    const x = (rnd() - .5) * (W - .5), z = (rnd() - .5) * (D - .5), h = height(x, z); if (h < .22 || h > 3.9) continue; const sl = slope(x, z), tr = Math.abs(ell(TRACK, x, z) - 1);
    if (sl > 1.15 || tr < .055 || roadD(x, z) < .3 || inField(x, z) || houses.some(([a, b, k]) => Math.hypot(a - x, b - z) < k + .12) || Math.hypot(x + 5.3, z - 2.35) < .85 || Math.hypot(x + 14.4, z - 5.6) < .8 || Math.hypot(x - 11.5, z - .9) < .95) continue;
    const town = x > -11 && x < 1.6 && z > .2 && z < 6, f = fbm(x * .42 + 3, z * .42 + 8, 3), up = clamp01((h - 2.4) / 1.5);
    if (town ? rnd() > .05 : f < .47 + up * .16 - (z < -1 ? .06 : 0) || rnd() < up * .6) continue;
    const pine = !town && (h > 1.1 || fbm(x * .3 + 50, z * .3, 2) < .56) ? 1 : rnd() < .25;
    if (pine && pines.length < LIM[0]) { const s = (.62 + rnd() * .55) * (1 - up * .45), k = .8 + rnd() * .5, w = rnd() * .25; pines.push({ x, y: h - .04, z, r: rnd() * 6, s, h: .95 + rnd() * .35, tx: (rnd() - .5) * .07, tz: (rnd() - .5) * .07, c: [(.052 + w * .06) * k, (.112 + w * .03) * k, .040 * k] }); shadeAt(x, z, .3 * s, .34); }
    else if (!pine && leafy.length < LIM[1]) { const s = .7 + rnd() * .65, k = .8 + rnd() * .5, a = rnd(); leafy.push({ x, y: h - .03, z, r: rnd() * 6, s, h: .9 + rnd() * .3, c: a < .16 ? [.42 * k, .19 * k, .035 * k] : a < .28 ? [.36 * k, .28 * k, .045 * k] : [.105 * k, .165 * k, .038 * k] }); shadeAt(x, z, .32 * s, .36); }
  }
  for (let t = 0; t < 30000 && (bushes.length < LIM[2] || rocks.length < LIM[3]); t++) {
    const x = (rnd() - .5) * (W - .3), z = (rnd() - .5) * (D - .3), h = height(x, z); if (h < .06) continue; const sl = slope(x, z); if (Math.abs(ell(TRACK, x, z) - 1) < .05 || roadD(x, z) < .2 || inField(x, z) || houses.some(([a, b, k]) => Math.hypot(a - x, b - z) < k * .8)) continue;
    if (h < 2.2 && h > .2 && sl < .9 && bushes.length < LIM[2] && rnd() < .5) { const k = .7 + rnd() * .6; bushes.push({ x, y: h - .035, z, r: rnd() * 6, s: .14 + rnd() * .2, h: .8, c: rnd() < .12 ? [.30 * k, .15 * k, .05 * k] : [.085 * k, .125 * k, .032 * k] }); }
    else if ((h < .3 || sl > .55 || h > 2.4) && rocks.length < LIM[3]) { const k = .7 + rnd() * .5; rocks.push({ x, y: h - .01, z, r: rnd() * 6, tx: rnd(), tz: rnd(), s: .03 + Math.pow(rnd(), 3) * .16, h: .75, c: [.21 * k, .195 * k, .175 * k] }); }
  }
  scatter(conifer(), pines, leafM, true); scatter(broadleaf(1), leafy, leafM, true);
  { const g = broadleaf(0); scatter(g, bushes, leafM, false); const r = new THREE.IcosahedronGeometry(1, 1), q = r.attributes.position; for (let i = 0; i < q.count; i++) { const v = V(q.getX(i), q.getY(i), q.getZ(i)), k = .72 + .55 * noise(v.x * 2 + 5, v.y * 2 + v.z * 3 + 5); q.setXYZ(i, v.x * k, v.y * k, v.z * k); } r.computeVertexNormals(); scatter(r, rocks, detail(pbr(0xffffff), { color: 'c *= .6 + .8 * N(p.xz * 2.3).g;' }), true); }
  const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.NoColorSpace; gt.anisotropy = 8; gt.flipY = true; U.gT.value = gt;

  /* ---------- clouds: lit soft puffs ---------- */
  const clouds = [];
  const cloudG = new THREE.InstancedBufferGeometry(); { const q = new THREE.PlaneGeometry(1, 1); cloudG.index = q.index; cloudG.attributes.position = q.attributes.position; cloudG.attributes.uv = q.attributes.uv; const c = [], d = []; const nC = mobile ? 6 : 9;
    for (let i = 0; i < nC; i++) { const L = 1.6 + rnd() * 1.8, n = mobile ? 9 : 16; for (let k = 0; k < n; k++) { const u = (k / (n - 1) - .5) * 2, b = 1 - u * u; c.push(i / nC * 36, 8.6 + ((i * 7) % 5) * .42, -7.4 + ((i * 5) % 9) * .85, 0); d.push(u * L, rnd() * .75 * b, (rnd() - .5) * 1.1, (.55 + rnd() * .55) * (.6 + b * .8)); } }
    cloudG.setAttribute('c', new THREE.InstancedBufferAttribute(new Float32Array(c), 4)); cloudG.setAttribute('d', new THREE.InstancedBufferAttribute(new Float32Array(d), 4)); cloudG.instanceCount = c.length / 4; }
  const cloudM = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, clipping: true,
    vertexShader: `${CLIPV}\nattribute vec4 c, d; uniform float time; uniform vec3 sunD; varying vec2 u; varying float hh, e, sd; varying vec3 L; void main(){ u = uv; sd = d.x * 3.7 + d.w * 9.; hh = d.y; vec3 p = c.xyz; p.x = mod(p.x + time * .11 + 18., 36.) - 18.; e = smoothstep(17., 13.5, abs(p.x)); p += d.xyz * vec3(1., .62, 1.);
      vec4 mvPosition = modelViewMatrix * vec4(p, 1.); mvPosition.xy += position.xy * d.w * vec2(2.9, 1.9); L = (viewMatrix * vec4(sunD, 0.)).xyz; gl_Position = projectionMatrix * mvPosition; \n#include <clipping_planes_vertex>\n }`,
    fragmentShader: `${CLIPF}\nuniform sampler2D nT; uniform float time; uniform vec3 sunC, amb; varying vec2 u; varying float hh, e, sd; varying vec3 L; void main(){ \n#include <clipping_planes_fragment>\n
      vec2 q = u * 2. - 1.; float r = length(q), n = texture2D(nT, u * .09 + sd + time * .001).r * .75 + texture2D(nT, u * .3 + sd * .7).g * .28; float a = smoothstep(1., .1, r + (n - .5) * .9); vec3 nn = normalize(vec3(q + (n - .5) * .9, sqrt(max(0., 1. - r * r)) + .25));
      float l = clamp(dot(nn, L) * .55 + .5, 0., 1.); vec3 col = amb * (1.15 + hh * .5) + sunC * (.06 + .52 * l * l) * (.7 + hh * .5); gl_FragColor = vec4(col, a * a * .42 * e); }` });
  const cloudMesh = new THREE.Mesh(cloudG, cloudM); cloudMesh.frustumCulled = false; cloudMesh.renderOrder = 5; gSky.add(cloudMesh);

  /* ---------- particles: chimney smoke, blowing snow, dust in the light, fireflies, waterfall mist ---------- */
  {
    const o = [], k = [], push = (x, y, z, type, n) => { for (let i = 0; i < n; i++) { o.push(x, y, z); k.push(type, rnd(), rnd()); } }, m = mobile ? .4 : 1;
    chimneys.forEach(([x, z, dx, dy, dz, r], i) => { if (i % 3 === 0) push(x + dx * Math.cos(r) + dz * Math.sin(r), height(x, z) + dy, z - dx * Math.sin(r) + dz * Math.cos(r), 0, 14); });
    for (const [px, pz] of peaks.slice(0, 3)) { let b = [px, pz, 0]; for (let i = 0; i < 400; i++) { const x = px + (rnd() - .5) * 4, z = pz + (rnd() - .5) * 4, h = height(x, z); if (h > b[2]) b = [x, z, h]; } push(b[0], b[2], b[1], 1, Math.round(40 * m)); }
    for (let i = 0; i < 240 * m; i++) push((rnd() - .5) * 30, 0, (rnd() - .5) * 17, 2, 1);
    for (let i = 0; i < 170 * m; i++) { const x = rnd() * 28 - 14, z = rnd() * 8.4; push(x, Math.max(height(x, z), 0) + .15, z, 3, 1); }
    push(9.42, -6.5, 10, 4, Math.round(46 * m));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(k, 3));
    const pm = new THREE.ShaderMaterial({ uniforms: { ...U, px: { value: 1 } }, transparent: true, depthWrite: false, clipping: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `${CLIPV}\nattribute vec3 k; uniform float time, night, px; uniform vec3 sunC, amb; varying vec4 c; varying float soft; void main(){ vec3 p = position; float a = fract(time * mix(.09, .13, k.z) + k.y), sz = 1.; soft = 1.;
        if (k.x < .5) { p += vec3(a * a * 1.5 + sin(a * 9. + k.z * 6.) * .05 * a, a * 1.15, a * .35 + (k.z - .5) * a * .3); sz = .08 + a * .5; c = vec4((amb * 1.5 + sunC * .3) * .55, 1.) * .30 * smoothstep(0., .1, a) * (1. - a) * (1. - a); }
        else if (k.x < 1.5) { a = fract(a * 2.); p += vec3(a * 2.6, .1 + sin(a * 3. + k.z * 5.) * .22, a * .9 + (k.z - .5) * .8); sz = .18 + a * .55; c = vec4(amb * 1.6 + sunC * .7, 1.) * .15 * smoothstep(0., .15, a) * (1. - a); }
        else if (k.x < 2.5) { p.y = .5 + k.y * 5.; p.x = mod(p.x + time * .16 * (k.z + .3) + 16., 32.) - 16.; p.y += sin(time * .5 + k.y * 40.) * .3; sz = .045; c = vec4(sunC * .9, 0.) * (.35 + .65 * sin(time * 1.3 + k.y * 60.)) * smoothstep(16., 13., abs(p.x)) * (1. - night); soft = 0.; }
        else if (k.x < 3.5) { p += vec3(sin(time * .6 + k.y * 50.), .5 + .45 * sin(time * .8 + k.z * 40.), cos(time * .5 + k.z * 50.)) * .4; sz = .055; c = vec4(vec3(.75, 1., .25) * 5., 0.) * pow(max(0., sin(time * 1.7 + k.y * 90.)), 3.) * night; soft = 0.; }
        else { a = fract(a * 3.); p += vec3((k.z - .5) * 3. * a, a * .9, (fract(k.y * 13.) - .3) * 2.2 * a); sz = .3 + a * 1.1; c = vec4(amb * 1.4 + sunC * .3, 1.) * .16 * (1. - a) * smoothstep(0., .1, a); }
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition; gl_PointSize = max(1.5, sz * px * projectionMatrix[1][1] / -mvPosition.z); \n#include <clipping_planes_vertex>\n }`,
      fragmentShader: `${CLIPF}\nuniform sampler2D nT; varying vec4 c; varying float soft; void main(){ \n#include <clipping_planes_fragment>\n vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q), a = max(0., 1. - r); a *= mix(a, .4 + texture2D(nT, gl_PointCoord * .3 + c.rg).r, soft); gl_FragColor = c * a; }` });
    const pts = new THREE.Points(g, pm); pts.frustumCulled = false; pts.renderOrder = 6; gSky.add(pts); U.px = pm.uniforms.px;
  }

  /* ---------- balloon ---------- */
  const balloon = new THREE.Group(), flame = glow(0xffa040, 1);
  {
    const cv = textTex(2048, 1024, (x, w, h) => {
      for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#e9ece6' : '#0fae66'; x.fillRect(i * w / 16, 0, w / 16 + 1, h); } x.fillStyle = '#0a100e'; x.fillRect(0, h * .42, w, h * .22);
      for (let k = 0; k < 4; k++) { x.save(); x.translate(k * w / 4 + 160, h * .45); x.scale(.118, .118); x.translate(-195, -301); x.fillStyle = '#2aff98'; x.fill(new Path2D('M467 301H1735L1393 617H195Z')); x.fillStyle = '#13d47c'; x.fill(new Path2D('M417 734H1386L1136 1028H542V1352L199 1620V1002Z')); x.restore(); }
      for (let i = 0; i < 32; i++) { const g = x.createLinearGradient(i * w / 32, 0, (i + 1) * w / 32, 0); g.addColorStop(0, 'rgba(0,0,0,.34)'); g.addColorStop(.25, 'rgba(0,0,0,0)'); g.addColorStop(.75, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.34)'); x.fillStyle = g; x.fillRect(i * w / 32, 0, w / 32, h); } });
    const pts = [[.13, -1.62], [.42, -1.32], [.86, -.78], [1.2, -.1], [1.3, .5], [1.08, 1.1], [.6, 1.5], [.01, 1.62]].map(([a, b]) => new THREE.Vector2(a, b)), env = new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(36), 96), p = env.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + .035 * Math.abs(Math.sin(a * 8)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } env.computeVertexNormals();
    const em = pbr(0xffffff, { map: cv, roughness: .62, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: cv, emissiveIntensity: 0 }); add(balloon, env, em, 0, 2.1, 0); balloon.userData.fabric = em;
    const wick = detail(pbr(0x8a5a32), { color: 'c *= .5 + .8 * step(.4, fract((p.x + p.z) * 26. + floor(p.y * 30.) * .5)) * (.6 + fract(p.y * 30.));' }); add(balloon, box(.36, .27, .36), wick, 0, -.08, 0); add(balloon, box(.4, .04, .4), pbr(0x4a2c18), 0, .07, 0); add(balloon, new THREE.SphereGeometry(.07, 10, 8).scale(1, 1.7, 1), flame, 0, .42, 0, false);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const r = add(balloon, new THREE.CylinderGeometry(.007, .007, .56, 4), wood, a * .15, .32, b * .15); } gSky.add(balloon);
    for (const s of [-1, 1]) { add(balloon, new THREE.CylinderGeometry(.045, .05, .16, 8), pbr([0xc96, 0x2a5da8, 0xb23][s + 1] || 0x2a5da8), s * .08, .13, 0); add(balloon, new THREE.SphereGeometry(.04, 10, 8), pbr(0xc99a78), s * .08, .25, 0); }
  }
  const birds = Array.from({ length: 9 }, (_, i) => { const g = new THREE.Group(), m = pbr(0x1d2226, { side: THREE.DoubleSide }), w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .06, 0, 0, -.05, .16, .03, -.02, .16, .03, -.02, .16, .03, .03, 0, 0, .06, .16, .03, .03, .16, .03, -.02, .32, 0, -.06], 3)); w.computeVertexNormals(); const a = new THREE.Mesh(w, m), b = new THREE.Mesh(w, m); b.scale.x = -1; g.add(a, b); gSky.add(g); return { g, a, b, i }; });

  /* ---------- merge static meshes per material ---------- */
  function bake(group) {
    group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), buckets = new Map(), c = new THREE.Color();
    (function walk(o) { [...o.children].forEach(walk); const m = o.material; if (!o.isMesh || o.isInstancedMesh || m.isShaderMaterial || m.map || m.transparent) return;
      const plain = m.isMeshStandardMaterial && !Object.hasOwn(m, 'onBeforeCompile') && m.side === THREE.FrontSide, key = plain ? `p${m.roughness}|${m.metalness}` : m.uuid; let b = buckets.get(key); if (!b) { b = { m: plain ? pbr(0xffffff, { vertexColors: true, roughness: m.roughness, metalness: m.metalness }) : m, plain, p: [], n: [], c: [], ex: {}, sh: o.castShadow }; buckets.set(key, b); }
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)), p = g.attributes.position;
      for (let i = 0; i < p.array.length; i++) { b.p.push(p.array[i]); b.n.push(g.attributes.normal.array[i]); } if (plain) { c.copy(m.color); for (let i = 0; i < p.count; i++) b.c.push(c.r, c.g, c.b); } o.removeFromParent(); })(group);
    buckets.forEach((b) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); if (b.plain) g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); add(group, g, b.m, 0, 0, 0, b.sh); });
  }
  const statics = new THREE.Group(); parts.forEach((p) => statics.add(p)); [...gTown.children].filter((o) => o.isMesh && !o.isInstancedMesh).forEach((o) => statics.add(o)); gTown.add(statics); bake(statics);
  beam.removeFromParent(); bake(lh); lh.add(beam); sails.removeFromParent(); bake(mill); mill.add(sails); bake(sails); boats.forEach(bake); wagons.forEach(bake);
  { const tmp = new THREE.Group(); const keep = balloon.children[0]; keep.removeFromParent(); bake(balloon); balloon.add(keep); }

  /* ---------- one reflection probe over the lake ---------- */
  function bakeProbe(hide) {
    const rt = new THREE.WebGLCubeRenderTarget(mobile ? 128 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(.2, 200, rt), v = [water, fall, balloon, cloudMesh, ...boats, ...hide], w = v.map((o) => o.visible), ac = renderer.autoClear;
    v.forEach((o) => { o.visible = false; }); cc.position.set(LAKE.x, .25, LAKE.z); renderer.autoClear = true; cc.update(renderer, scene); renderer.autoClear = ac; v.forEach((o, i) => { o.visible = w[i]; }); U.cube.value = rt.texture;
  }

  return { part, U, all, gLand, gTown, gSky, caps, slices, height, water, balloon, flame, beam, beamM, sails, boats, wagons, birds, winM, headM, bakeProbe, nT, pbr, glow, add, box };
}
