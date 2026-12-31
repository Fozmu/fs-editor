// Colour looks and the grading shader. The 3D world and the playbox use the same ones.
/* ---------- colour looks: same names and recipes as in the editor ---------- */
// [exposure, contrast, saturation, warmth] [shadow tint amount, hue, highlight tint amount, hue] [duotone, dark hue, light hue, b&w] [grain, scanlines, rgb split, vignette]
export const LOOKS = [
  { n: 'Golden Hour', s: '#ffb347,#ff6f3c', v: [[.15, 1, 1.12, .55], [0, 0, .4, 35], [0, 0, 0, 0], [0, 0, 0, .1]] },
  { n: 'Teal & Orange', s: '#12737a,#ff8a3d', v: [[.05, 1.12, 1.12, 0], [.5, 190, .4, 30], [0, 0, 0, 0], [0, 0, 0, .1]] },
  { n: 'Cyberpunk', s: '#ff00c8,#00f0ff', v: [[.15, 1.2, 1.3, 0], [.62, 285, .55, 185], [0, 0, 0, 0], [0, 0, 0, .2]] },
  { n: 'Duotone Fire', s: '#5c0011,#ffd166', v: [[.2, 1.15, 1, 0], [0, 0, 0, 0], [1, 350, 50, 0], [0, 0, 0, 0]] },
  { n: 'Noir', s: '#777,#000', v: [[.3, 1.45, 1, 0], [0, 0, 0, 0], [0, 0, 0, 1], [.25, 0, 0, .6]] },
  { n: 'Retro VHS', s: '#ff004c,#00c3ff', v: [[.1, .95, 1.2, .05], [0, 0, 0, 0], [0, 0, 0, 0], [.4, .5, 1, .15]] },
];
export const PLAIN = [[0, 1.04, 1.06, 0], [0, 0, 0, 0], [0, 0, 0, 0], [.05, 0, 0, .22]];
export const GRADE_SRC = `
  vec3 hue(float h){ return clamp(abs(mod(h / 60. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); }
  vec3 grade(vec4 a, vec4 b, vec4 c, vec4 d, vec2 u, vec2 res, float time){
    vec2 o = vec2(d.z * .0035, 0.);
    vec3 x = d.z > 0. ? vec3(look(u - o).r, look(u).g, look(u + o).b) : look(u);
    x *= exp2(a.x); x *= vec3(1. + a.w * .28, 1. + a.w * .06, 1. - a.w * .3);
    float l = dot(x, vec3(.299, .587, .114));
    x = mix(vec3(l), x, a.z * (1. - c.w)); x = (x - .42) * a.y + .42;
    l = clamp(dot(x, vec3(.299, .587, .114)), 0., 1.);
    x = mix(x, x * .55 + hue(b.y) * .3, b.x * (1. - smoothstep(0., .55, l)));
    x = mix(x, l * 1.15 * mix(vec3(1.), hue(b.w), .55) + x * .15, b.z * smoothstep(.35, .95, l));
    x = mix(x, mix(hue(c.y) * .26, mix(hue(c.z), vec3(1.), .3), smoothstep(.02, .85, l)), c.x);
    x += (fract(sin(dot(floor(u * res) + fract(time) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) * d.x * .22;
    x *= 1. - d.y * .35 * step(.5, fract(u.y * res.y / 5.));
    vec2 q = u - .5; x *= 1. - d.w * smoothstep(.12, .62, dot(q, q) * 1.6);
    return x;
  }`;
