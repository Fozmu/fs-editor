// Shared helpers, procedural noise textures and the post-processing chain (volumetric light, bloom, lens blur, grading).
import * as THREE from './vendor/three-0.160.0.min.js';
import { LOOKS, PLAIN, GRADE_SRC as GRADE } from './looks.js';
export { LOOKS, PLAIN };

export const clamp01 = (v) => Math.min(1, Math.max(0, v)), lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => t * t * (3 - 2 * t), span = (p, a, b) => ease(clamp01((p - a) / (b - a)));
export const back = (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 7;
export const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;   // seeded, so the world is the same on every visit

/* ---------- noise ---------- */
const P = new Float32Array(65536); { let s = 1234567; for (let i = 0; i < 65536; i++) { s = (s * 16807) % 2147483647; P[i] = s / 2147483647; } }
const at = (i, j, per) => P[((((i % per) + per) % per) * 251 + (((j % per) + per) % per) * 7919) & 65535];
export function noise(x, y, per = 4096) {
  const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j);
  return lerp(lerp(at(i, j, per), at(i + 1, j, per), u), lerp(at(i, j + 1, per), at(i + 1, j + 1, per), u), v);
}
export function fbm(x, y, oct = 5, per = 4096) { let s = 0, a = .5, n = 0; for (let o = 0; o < oct; o++) { s += a * noise(x, y, per); n += a; x = x * 2 + 17; y = y * 2 + 5; per *= 2; a *= .5; } return s / n; }
// Tileable RGBA noise: r = soft, g = fine, b = ridged, a = grain. Every surface shader reads this one texture.
export function noiseTexture(n) {
  const d = new Uint8Array(n * n * 4);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) {
    const x = i / n, y = j / n, a = fbm(x * 8, y * 8, 4, 8), b = fbm(x * 32, y * 32, 4, 32), c = 1 - Math.abs(fbm(x * 12, y * 12, 4, 12) * 2 - 1);
    d[k] = clamp01((a - .2) * 1.65) * 255; d[k + 1] = clamp01((b - .2) * 1.65) * 255; d[k + 2] = clamp01((c - .45) * 1.8) * 255; d[k + 3] = noise(i, j, n) * 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export function textTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }


/* ---------- post chain ---------- */
const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const v4 = (a) => a.map((x) => new THREE.Vector4(...x));
export function createPost(renderer, sun, noiseTex, mobile) {
  const quadScene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(quadScene, cam); };
  const hdr = { type: THREE.HalfFloatType, depthBuffer: false };
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: mobile ? 2 : 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const LV = 5, down = [], up = [];
  for (let i = 0; i < LV; i++) { down.push(new THREE.WebGLRenderTarget(4, 4, hdr)); if (i < LV - 1) up.push(new THREE.WebGLRenderTarget(4, 4, hdr)); }
  const vol = new THREE.WebGLRenderTarget(4, 4, hdr), px = () => ({ value: new THREE.Vector2() });

  const mDown = pass(`uniform sampler2D t; uniform vec2 p; varying vec2 u; void main(){
    vec3 c = texture2D(t, u).rgb * 4.; c += texture2D(t, u + p * vec2(1., 1.)).rgb + texture2D(t, u + p * vec2(-1., 1.)).rgb + texture2D(t, u + p * vec2(1., -1.)).rgb + texture2D(t, u + p * vec2(-1., -1.)).rgb;
    gl_FragColor = vec4(min(c / 8., vec3(24.)), 1.); }`, { t: { value: null }, p: px() });
  const mUp = pass(`uniform sampler2D t, s; uniform vec2 p; uniform float k; varying vec2 u; void main(){
    vec3 c = texture2D(t, u + p * vec2(1., 0.)).rgb + texture2D(t, u + p * vec2(-1., 0.)).rgb + texture2D(t, u + p * vec2(0., 1.)).rgb + texture2D(t, u + p * vec2(0., -1.)).rgb;
    c += (texture2D(t, u + p * vec2(.7, .7)).rgb + texture2D(t, u + p * vec2(-.7, .7)).rgb + texture2D(t, u + p * vec2(.7, -.7)).rgb + texture2D(t, u + p * vec2(-.7, -.7)).rgb);
    gl_FragColor = vec4(mix(texture2D(s, u).rgb, c / 8., k), 1.); }`, { t: { value: null }, s: { value: null }, p: px(), k: { value: .62 } });

  // Light shafts: march through the air above the land and test every step against the sun's real shadow map.
  const mVol = pass(`
    #include <packing>
    uniform sampler2D dT, sT, nT; uniform mat4 inv, sM; uniform vec3 eye, sunD, sunC, amb; uniform float time, amt, mist; varying vec2 u;
    void main(){
      float dz = texture2D(dT, u).r; vec4 w = inv * vec4(vec3(u, dz) * 2. - 1., 1.); w /= w.w;
      vec3 rd = w.xyz - eye; float far = length(rd); rd /= far;
      vec3 a = (vec3(-17., -.2, -10.) - eye) / rd, b = (vec3(17., 9., 10.) - eye) / rd, mn = min(a, b), mx = max(a, b);
      float t0 = max(max(mn.x, mn.y), max(mn.z, 0.)), t1 = min(min(mx.x, mx.y), min(mx.z, far)); vec3 sum = vec3(0.);
      if (t1 > t0 && amt > .01) {
        const float N = ${mobile ? '10.' : '16.'}; float st = (t1 - t0) / N, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), c = dot(rd, sunD);
        float ph = .35 + 1.7 * pow(max(0., .5 + .5 * c), 5.);
        for (float i = 0.; i < N; i++) {
          vec3 q = eye + rd * (t0 + (i + j) * st); vec4 s = sM * vec4(q, 1.); s.xyz /= s.w;
          float lit = step(s.z - .004, unpackRGBAToDepth(texture2D(sT, s.xy)));
          float n = texture2D(nT, q.xz * .045 + vec2(time * .006, q.y * .03)).r;
          float edge = smoothstep(17., 14.5, abs(q.x)) * smoothstep(10., 8., abs(q.z));
          float d = (.010 + mist * exp(-max(q.y, 0.) * 1.5) * smoothstep(.35, .8, n)) * smoothstep(9., 5., q.y) * edge;
          sum += d * st * (sunC * lit * ph + amb);
        }
      }
      gl_FragColor = vec4(sum * amt, 1.);
    }`, { dT: { value: target.depthTexture }, sT: { value: null }, nT: { value: noiseTex }, inv: { value: new THREE.Matrix4() }, sM: { value: new THREE.Matrix4() }, eye: { value: V(0, 0, 0) }, sunD: { value: V(0, 1, 0) }, sunC: { value: new THREE.Color() }, amb: { value: new THREE.Color() }, time: { value: 0 }, amt: { value: 1 }, mist: { value: .12 } });

  const final = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: VS,
    uniforms: { t: { value: target.texture }, bl: { value: up[0].texture }, sf: { value: down[0].texture }, vo: { value: vol.texture }, vp: px(), A: { value: v4(PLAIN) }, B: { value: v4(PLAIN) }, wipe: { value: -1 }, line: { value: 0 }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, bloom: { value: .16 }, tilt: { value: .8 }, focus: { value: .5 } },
    fragmentShader: `
      uniform sampler2D t, bl, sf, vo; uniform vec4 A[4], B[4]; uniform float wipe, line, time, bloom, tilt, focus; uniform vec2 res, vp; varying vec2 u;
      vec3 look(vec2 p){
        float s = smoothstep(.2, .62, abs(p.y - focus)) * tilt;                 // tilt-shift: the far and near edges go soft like a macro lens
        vec3 c = mix(texture2D(t, p).rgb, texture2D(sf, p).rgb, s);
        c = mix(c, texture2D(bl, p).rgb, bloom + s * .1);
        c += (texture2D(vo, p + vp * vec2(.7, .3)).rgb + texture2D(vo, p + vp * vec2(-.3, .7)).rgb + texture2D(vo, p + vp * vec2(-.7, -.3)).rgb + texture2D(vo, p + vp * vec2(.3, -.7)).rgb) * .25;
        return linearToOutputTexel(vec4(toneMapping(c), 1.)).rgb;
      }
      ${GRADE}
      void main(){
        vec3 x = u.x < wipe ? grade(B[0], B[1], B[2], B[3], u, res, time) : grade(A[0], A[1], A[2], A[3], u, res, time);
        x = mix(x, vec3(.17, 1., .6), line * (1. - smoothstep(1.2, 2.4, abs(u.x - wipe) * res.x)));
        gl_FragColor = vec4(x, 1.);
      }`,
  });
  return {
    target, final, vol: mVol.uniforms,
    setSize(w, h) {
      target.setSize(w, h); final.uniforms.res.value.set(w, h);
      let a = w, b = h; for (let i = 0; i < LV; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); down[i].setSize(a, b); if (i < LV - 1) up[i].setSize(a, b); }
      const q = mobile ? 3 : 2.5; vol.setSize(Math.round(w / q), Math.round(h / q)); final.uniforms.vp.value.set(q / w, q / h).multiplyScalar(1.6);
    },
    render(camera) {
      const s = mVol.uniforms;
      if (sun.shadow.map) {
        s.sT.value = sun.shadow.map.texture; s.sM.value.copy(sun.shadow.matrix); s.eye.value.copy(camera.position); s.sunD.value.copy(sun.position).normalize();
        s.inv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); draw(mVol, vol);
      }
      let src = target; for (let i = 0; i < LV; i++) { mDown.uniforms.t.value = src.texture; mDown.uniforms.p.value.set(1 / src.width, 1 / src.height); draw(mDown, down[i]); src = down[i]; }
      for (let i = LV - 2; i >= 0; i--) { mUp.uniforms.t.value = src.texture; mUp.uniforms.s.value = down[i].texture; mUp.uniforms.p.value.set(1.2 / src.width, 1.2 / src.height); draw(mUp, up[i]); src = up[i]; }
      draw(final, null);
    },
  };
}
