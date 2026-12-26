// All sound is made live in the browser. The tune is "Good Morning to All" (1893), the melody of Happy Birthday.
const A = { ctx: null, out: null, film: null, on: true };
const now = () => A.ctx.currentTime;
const hz = m => 440 * 2 ** ((m - 69) / 12);
let noiseBuf;

export function start() {
  if (A.ctx) { A.ctx.resume(); return true; }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return false;
  const c = (A.ctx = new C());
  c.resume();
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 5;
  A.out = c.createGain(); A.out.gain.value = A.on ? .9 : 0;
  comp.connect(A.out).connect(c.destination);
  A.dry = comp;
  // a hall made from fading noise
  const len = c.sampleRate * 3.2, ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6; }
  A.hall = c.createConvolver(); A.hall.buffer = ir;
  const wet = c.createGain(); wet.gain.value = .55; A.hall.connect(wet).connect(comp);
  noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const n = noiseBuf.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  newReel();
  return true;
}
export const ready = () => !!A.ctx;
export function setOn(v) { A.on = v; if (A.out) A.out.gain.linearRampToValueAtTime(v ? .9 : 0, now() + .15); }
export const isOn = () => A.on;
export function pause(p) { if (A.ctx) p ? A.ctx.suspend() : A.ctx.resume(); }

// everything scheduled for the film goes through one reel, so it can be cut when someone skips
export function newReel() {
  if (!A.ctx) return;
  if (A.film) { const g = A.film; g.gain.cancelScheduledValues(now()); g.gain.setTargetAtTime(0, now(), .12); setTimeout(() => g.disconnect(), 900); }
  A.film = A.ctx.createGain(); A.film.connect(A.dry);
  A.send = A.ctx.createGain(); A.film.connect(A.send).connect(A.hall);
}
function voice(type, f, t, dur, vol, atk = .004, dest) {
  const o = A.ctx.createOscillator(), g = A.ctx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(dest || A.film); o.start(t); o.stop(t + dur + .05); return o;
}
function hiss(t, dur, vol, type, f0, f1, q = .7, atk = .01) {
  const s = A.ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = A.ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = A.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f).connect(g).connect(A.film); s.start(t, Math.random()); s.stop(t + dur + .05);
}
const bell = (m, t, v = .16, d = 2.2) => { voice('sine', hz(m), t, d, v); voice('sine', hz(m) * 2.76, t, d * .28, v * .30); voice('sine', hz(m) * 5.4, t, d * .10, v * .16); voice('triangle', hz(m) * 2, t, d * .5, v * .14); };
function pad(ms, t, dur, vol) {
  const f = A.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(980, t + dur * .55); f.frequency.linearRampToValueAtTime(240, t + dur);
  const g = A.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * .35); g.gain.linearRampToValueAtTime(0, t + dur);
  f.connect(g).connect(A.film);
  for (const m of ms) for (const dt of [-6, 5]) { const o = A.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt; o.connect(f); o.start(t); o.stop(t + dur + .05); }
}
function boom(t, v = .7) { const o = voice('sine', 92, t, 2.4, v, .005); o.frequency.exponentialRampToValueAtTime(30, t + .7); hiss(t, .9, v * .22, 'lowpass', 900, 70); }

export const fx = {
  strike(d = 0) { if (!A.ctx) return; const t = now() + d; hiss(t, .16, .22, 'highpass', 2600, 5200, .6, .005); hiss(t + .10, .75, .26, 'bandpass', 3800, 700, .7, .03); hiss(t + .3, 1.6, .06, 'lowpass', 900, 200, .5, .2); },
  puff(d = 0, v = .5) { if (!A.ctx) return; const t = now() + d; hiss(t, .85, v, 'bandpass', 420, 1500, .5, .16); hiss(t + .1, .7, v * .5, 'lowpass', 700, 160, .4, .1); },
  pop(d = 0, v = .5) { if (!A.ctx) return; const t = now() + d; const o = voice('sine', 130, t, .6, v, .003); o.frequency.exponentialRampToValueAtTime(38, t + .3); hiss(t, .5, v * .6, 'lowpass', 2400, 160); for (let i = 0; i < 12; i++) hiss(t + .25 + Math.random() * .9, .04, v * .13, 'highpass', 3000, 6000, .7, .002); },
  whistle(d = 0) { if (!A.ctx) return; const t = now() + d; const o = voice('sine', 520, t, .8, .025, .1); o.frequency.exponentialRampToValueAtTime(1500, t + .75); },
  squeak() { if (!A.ctx) return; const t = now(); for (const [k, a, b] of [[0, 900, 1500], [.13, 1450, 780]]) { const o = voice('square', a, t + k, .13, .05, .01); o.frequency.exponentialRampToValueAtTime(b, t + k + .1); } },
  light(d = 0, m = 72) { if (!A.ctx) return; bell(m, now() + d, .10, 1.4); hiss(now() + d, .12, .03, 'highpass', 3000, 5000, .6, .004); },
  boom(d = 0, v) { if (A.ctx) boom(now() + d, v); },
};

const TUNE = [[67, .75], [67, .25], [69, 1], [67, 1], [72, 1], [71, 2], [67, .75], [67, .25], [69, 1], [67, 1], [74, 1], [72, 2], [67, .75], [67, .25], [79, 1], [76, 1], [72, 1], [71, 1], [69, 1.6], [77, .75], [77, .25], [76, 1], [72, 1], [74, 1], [72, 3]];
const CHORDS = [[1, [48, 55, 64]], [4, [43, 59, 65]], [7, [43, 59, 65]], [10, [48, 55, 64]], [13, [48, 60, 64]], [16, [41, 57, 60]], [19.6, [48, 55, 64]], [21.6, [43, 53, 59]], [22.6, [48, 55, 64]]];
export function tune(d, beat = .58, full = false) {
  if (!A.ctx) return; let t = now() + d; const t0 = t;
  for (const [m, b] of TUNE) { bell(m + 5, t, full ? .17 : .13, 2.4); if (full) bell(m + 17, t, .04, 1.2); t += b * beat; }
  for (const [b, c] of CHORDS) { const at = t0 + b * beat; c.forEach((m, i) => voice('triangle', hz(m + 5), at + i * .02, 2.2, full ? .06 : .035, .03)); if (full) { voice('sine', hz(c[0] - 7), at, 1.6, .16, .02); } }
}

// the score of the film, times in seconds after the match is struck
export function score(T) {
  if (!A.ctx) return; const t = now();
  fx.strike(.05);
  pad([41, 48, 53], t + .8, 7, .035); pad([38, 45, 53, 57], t + 6.2, 6.2, .040);
  [[1.6, 72], [2.4, 77], [4.4, 74], [5.4, 81], [7.8, 77], [8.8, 76], [9.8, 72]].forEach(([d, m]) => bell(m, t + d, .055, 3));
  fx.puff(T.puff - .25, .55);
  boom(t + T.years - .9, .75);
  const scale = [0, 2, 4, 7, 9];
  T.lights.forEach((d, i) => bell(53 + 12 * Math.floor(i / 5 % 4) + scale[i % 5] + (i > 19 ? 12 : 0), t + d, .06 + .002 * i, 1.8));
  pad([29, 41, 48], t + T.years, 5, .05); pad([34, 46, 53, 58], t + T.years + 4.2, 4.4, .05); pad([36, 48, 55, 60, 64], t + T.years + 7.4, 3.4, .06);
  hiss(t + T.name - 2.6, 2.6, .12, 'bandpass', 300, 5200, .8, 2.3);
  boom(t + T.name, .9);
  hiss(t + T.name, 4, .035, 'highpass', 5000, 7000, .5, .2);
  tune(T.name + .5, .56);
  boom(t + T.cake + .6, .5);
}
