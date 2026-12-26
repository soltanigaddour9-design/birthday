// The music under the film. The quiet notes at the start are made live in the browser; then his song plays (song.mp3).
const A = { ctx: null, out: null, film: null, on: true, song: null, raw: null };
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
  newReel(); decode();
  return true;
}
// his song
export function fetchSong(url) { A.raw = fetch(url).then(r => r.arrayBuffer()).catch(() => null); }
function decode() { A.ready = A.raw && A.raw.then(b => b && A.ctx.decodeAudioData(b.slice(0))).then(b => (A.song = b)).catch(() => null); }
export function song(d, from = 0, vol = 1) {
  if (!A.ctx) return; const t0 = now() + d, reel = A.film;
  const go = b => { if (!b || reel !== A.film) return; const s = A.ctx.createBufferSource(), g = A.ctx.createGain(), late = Math.max(0, now() - t0), at = Math.max(t0, now()); s.buffer = b; g.gain.setValueAtTime(from > 0 ? 0 : vol, at); if (from > 0) g.gain.linearRampToValueAtTime(vol, at + .8); s.connect(g).connect(reel.dryOnly); s.start(at, from + late); };
  A.song ? go(A.song) : A.ready && A.ready.then(go);
}
export const ready = () => !!A.ctx;
export function setOn(v) { A.on = v; if (A.out) A.out.gain.linearRampToValueAtTime(v ? .9 : 0, now() + .15); }
export const isOn = () => A.on;
export function pause(p) { if (A.ctx) p ? A.ctx.suspend() : A.ctx.resume(); }

// everything scheduled for the film goes through one reel, so it can be cut when someone skips
export function newReel() {
  if (!A.ctx) return;
  if (A.film) for (const g of [A.film, A.film.dryOnly]) { g.gain.cancelScheduledValues(now()); g.gain.setTargetAtTime(0, now(), .12); setTimeout(() => g.disconnect(), 900); }
  A.film = A.ctx.createGain(); A.film.connect(A.dry); A.film.dryOnly = A.ctx.createGain(); A.film.dryOnly.connect(A.out);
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

// the score of the film, times in seconds after the match is struck
export function score(T) {
  if (!A.ctx) return; const t = now();
  fx.strike(.05);
  pad([38, 45, 50], t + .8, 7, .032); pad([34, 41, 50, 53], t + 6.2, 6.2, .036);
  [[1.6, 69], [2.6, 74], [4.4, 72], [5.6, 77], [7.8, 76], [9.0, 74], [10.2, 69]].forEach(([d, m]) => bell(m, t + d, .045, 3.2));
  fx.puff(T.puff - .25, .5);
  pad([26, 38, 45], t + T.dark + .1, T.song - T.dark + .5, .05); bell(62, t + T.dark + 1.3, .03, 3.5);
  hiss(t + T.song - 1.5, 1.6, .10, 'bandpass', 200, 2600, .8, 1.35);
  boom(t + T.song - .02, .55);
  song(T.song);
}
