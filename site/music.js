// Three little songs made of oscillators and noise, so there is no audio file to load and nothing to license.
// Four tracks each; the playbox plays them under the edit, the mixer lets you turn the tracks up and down.
export const TRACKS = ['Drums', 'Bass', 'Chords', 'Lead'];
// drums: k kick, s snare, h hat, 16 steps to the bar; the other tracks are midi notes, 0 = rest, one bar per row
export const SONGS = [
  { name: 'Morning flight', bpm: 100, k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xx', soft: 1, bass: [45, 41, 48, 43], chords: [[57, 60, 64, 67], [53, 57, 60, 64], [55, 60, 64, 67], [55, 59, 62, 67]], lead: [76, 0, 0, 72, 0, 0, 74, 0, 76, 0, 79, 0, 0, 0, 0, 0, 72, 0, 0, 69, 0, 0, 72, 0, 74, 0, 72, 0, 0, 0, 0, 0] },
  { name: 'Whip pan', bpm: 124, k: 'x...x...x...x...', s: '....x.......x..x', h: '..x...x...x...xx', soft: 0, bass: [33, 33, 36, 31], chords: [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]], lead: [69, 0, 69, 72, 0, 69, 0, 76, 0, 74, 0, 72, 0, 69, 0, 67, 69, 0, 69, 72, 0, 74, 0, 76, 0, 79, 0, 76, 0, 74, 72, 0] },
  { name: 'Last train', bpm: 84, k: 'x..x......x.....', s: '....x.......x..x', h: 'x.xxx.x.x.xxx.x.', soft: 1, bass: [38, 43, 36, 41], chords: [[53, 57, 60, 64], [53, 57, 59, 65], [52, 55, 59, 64], [52, 57, 60, 64]], lead: [0, 0, 69, 0, 72, 0, 0, 0, 0, 74, 0, 72, 0, 69, 0, 0, 0, 0, 67, 0, 71, 0, 0, 0, 0, 72, 0, 67, 0, 64, 0, 0] },
];
export const beat = (i) => 60 / SONGS[i].bpm;
export const energy = (i, n) => { const s = SONGS[i], q = n % 16; return (s.k[q] === 'x' ? .6 : 0) + (s.s[q] === 'x' ? .5 : 0) + (s.h[q] === 'x' ? .22 : 0) + .16; };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export function createPlayer() {
  let ac = null, out, rec, bus = null, tracks = [], song = 0, next = 0, noise; const level = [1, 1, 1, 1];
  function boot() {
    if (ac) return true; const C = window.AudioContext || window.webkitAudioContext; if (!C) return false; ac = new C(); out = ac.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 5; const g = ac.createGain(); g.gain.value = .6; out.connect(g).connect(ac.destination); rec = ac.createMediaStreamDestination(); g.connect(rec);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return true;
  }
  const env = (to, t, a, v, d) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(to); return g; };
  const osc = (type, f, t, len, to, det = 0) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; o.connect(to); o.start(t); o.stop(t + len); return o; };
  const hiss = (t, len, f, type, to) => { const n = ac.createBufferSource(), q = ac.createBiquadFilter(); n.buffer = noise; q.type = type; q.frequency.value = f; n.connect(q).connect(to); n.start(t, Math.random() * .5, len); };
  function step(n, t) {
    const S = SONGS[song], L = 60 / S.bpm / 4, q = n % 16, bar = Math.floor(n / 16) % 4, [D, B, C, M] = tracks;
    if (S.k[q] === 'x') { const o = osc('sine', S.soft ? 110 : 150, t, .34, env(D, t, .002, .95, .3)); o.frequency.exponentialRampToValueAtTime(43, t + .12); }
    if (S.s[q] === 'x') { hiss(t, .2, 1700, 'highpass', env(D, t, .001, S.soft ? .22 : .4, .17)); osc('triangle', 190, t, .1, env(D, t, .001, .3, .08)); }
    if (S.h[q] === 'x') hiss(t, .06, 7800, 'highpass', env(D, t, .001, q % 4 ? .09 : .14, .045));
    if (q % 4 === (S.soft ? 0 : 2) || q === 7 || q === 14) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(S.soft ? 420 : 900, t); f.frequency.exponentialRampToValueAtTime(130, t + L * 2.2); f.connect(env(B, t, .006, .42, L * 2.4)); osc(S.soft ? 'triangle' : 'sawtooth', hz(S.bass[bar] + (q === 14 ? 12 : 0)), t, L * 3, f); }
    if (q === 0 || (!S.soft && q === 6) || q === 10) { const f = ac.createBiquadFilter(), d = (q ? 3.4 : S.soft ? 9 : 5) * L; f.type = 'lowpass'; f.frequency.setValueAtTime(S.soft ? 1300 : 2400, t); f.frequency.exponentialRampToValueAtTime(420, t + d); f.connect(env(C, t, S.soft ? .03 : .006, .1, d)); for (const m of S.chords[bar]) for (const det of [-6, 7]) osc('sawtooth', hz(m), t, d + .1, f, det); }
    const m = S.lead[n % 32]; if (m) { osc('triangle', hz(m), t, .5, env(M, t, .008, .2, .42)); osc('sine', hz(m + 12), t, .4, env(M, t, .004, .06, .3)); osc('triangle', hz(m), t + L * 3, .4, env(M, t + L * 3, .01, .06, .34)); }
  }
  return {
    level, get on() { return !!bus; },
    get stream() { return boot() ? rec.stream : null; },
    setLevel(i, v) { level[i] = v; if (tracks[i]) tracks[i].gain.setTargetAtTime(v, ac.currentTime, .02); },
    start(i, at) { if (!boot()) return; this.stop(); ac.resume(); song = i; bus = ac.createGain(); bus.connect(out); tracks = level.map((v) => { const g = ac.createGain(); g.gain.value = v; g.connect(bus); return g; }); next = Math.ceil(at / (60 / SONGS[i].bpm / 4) - .001); },
    stop() { if (!bus) return; const b = bus; bus = null; tracks = []; b.gain.setTargetAtTime(0, ac.currentTime, .015); setTimeout(() => b.disconnect(), 150); },
    tick(pos) { if (!bus) return; const L = 60 / SONGS[song].bpm / 4; if (next * L < pos - .1) next = Math.ceil(pos / L); while (next * L < pos + .16) { step(next, ac.currentTime + Math.max(0, next * L - pos)); next++; } },
  };
}
