import * as T from './vendor/three.min.js';
import { WAX } from './shapes.js';
import * as G from './shaders.js';
import * as N from './time.js';
import * as snd from './sound.js';

/* ------------------------------------------------------------------ dates */
// Birthday: 30 December 1995. The clock runs on Riyadh time, UTC+3.
const BORN = 1995, MONTH = 11, DAY = 30, ZONE = 3 * 3600e3;
const query = new URLSearchParams(location.search);
const shift = query.get('now') ? Date.parse(query.get('now')) - Date.now() : 0;   // ?now=2026-12-30T00:00:00%2B03:00 previews any moment
const clock = () => Date.now() + shift;
function birthday() {
  const d = new Date(clock() + ZONE), y = d.getUTCFullYear();
  const today = d.getUTCMonth() === MONTH && d.getUTCDate() === DAY;
  const past = d.getUTCMonth() === MONTH && d.getUTCDate() > DAY;
  const year = past ? y + 1 : y;
  return { today, year, age: year - BORN, at: Date.UTC(year, MONTH, DAY) - ZONE };
}
let BD = birthday();
function left() {
  const s = Math.max(0, Math.ceil((BD.at - clock()) / 1000));
  return { s, d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, c: s % 60 };
}
const two = n => String(n).padStart(2, '0');

/* ------------------------------------------------------------------ helpers */
const $ = id => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const ease = k => { k = clamp(k); return k * k * k * (k * (k * 6 - 15) + 10); };
const span = (t, a, b) => clamp((t - a) / (b - a));
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
let seed = 7; const srnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const track = (t, keys) => {           // [[time, value...], ...] with smooth moves between
  if (t <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const a = keys[i - 1], b = keys[i], k = ease((t - a[0]) / (b[0] - a[0])); return a.slice(1).map((v, j) => mix(v, b[j + 1], k)); }
  return keys[keys.length - 1].slice(1);
};
const flick = (t, s) => 1 + .10 * Math.sin(t * 11.3 + s * 9) * Math.sin(t * 7.1 + s * 5) + .07 * Math.sin(t * 23 + s * 3);
const lin = h => { const c = new T.Color(h); return new T.Vector3(c.r, c.g, c.b); };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// Colours: the overalls, the pig, the red toy, the juice and the hoodie from the photo, plus the candle letters.
const HUE = { teal: '#1f86a6', pig: '#f07f8c', toy: '#d61f26', juice: '#f0780f', yellow: '#f6b41c', violet: '#7d4bb8', green: '#2f8f3e', blue: '#2f6fd8', cream: '#f3e2c0' };

/* ------------------------------------------------------------------ start up */
const canvas = $('c');
let gl;
try { gl = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' }); } catch (e) { plain(); throw e; }
gl.outputColorSpace = T.LinearSRGBColorSpace; gl.toneMapping = T.NoToneMapping; gl.autoClear = false;
const FLOAT = T.HalfFloatType;
function plain() {
  $('plain').hidden = false; $('open').hidden = true; $('skip').hidden = true; canvas.hidden = true;
  const f = () => { BD = birthday(); const l = left(); $('pa').textContent = BD.age; $('pt').textContent = BD.today ? '30 12' : `${l.d} ${two(l.h)}:${two(l.m)}:${two(l.c)}`; }; f(); setInterval(f, 500);
}

let W = 1, H = 1, aspect = 1, act = 'photo';
const sharp = { photo: 1, y: .9, c: .85 };              // drawing size for each scene, tuned while it runs
const target = (w, h, o = {}) => new T.WebGLRenderTarget(w, h, { type: FLOAT, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, ...o });
const solidT = target(4, 4, { depthBuffer: true, samples: 2 }), flatT = target(4, 4), sideT = target(4, 4); let main = flatT;   // the photo is flat and needs no edge smoothing
const LV = 6, dn = Array.from({ length: LV }, () => target(4, 4)), upT = Array.from({ length: LV - 1 }, () => target(4, 4)), stA = target(4, 4), stB = target(4, 4);
function size() {
  const w = innerWidth, h = innerHeight; aspect = w / h;
  const r = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1.9e6 / (w * h))) * sharp[act];
  gl.setPixelRatio(1); W = Math.max(2, Math.round(w * r)); H = Math.max(2, Math.round(h * r));
  gl.setSize(W, H, false); main = act === 'c' ? solidT : flatT; main.setSize(W, H);
  let a = W, b = H; for (let i = 0; i < LV; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); dn[i].setSize(a, b); if (i < LV - 1) upT[i].setSize(a, b); if (i === 2) { stA.setSize(a, b); stB.setSize(a, b); } }
  document.documentElement.style.setProperty('--barh', aspect > 1 ? '10vh' : '8vh');
  if (homeView) layout();
}
let homeView = null;

const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadG = new T.PlaneGeometry(2, 2);
const pass = (def, uniforms) => { const s = new T.Scene(), m = new T.Mesh(quadG, new T.ShaderMaterial({ ...def, uniforms, depthTest: false, depthWrite: false })); m.frustumCulled = false; s.add(m); return { s, u: uniforms, m }; };
const run = (p, to) => { gl.setRenderTarget(to); gl.render(p.s, flat); };
const V2 = () => ({ value: new T.Vector2() }), TX = () => ({ value: null }), F = v => ({ value: v });
const pBright = pass(G.bright, { t: TX(), px: V2() }), pDown = pass(G.down, { t: TX(), px: V2() }), pUp = pass(G.up, { t: TX(), b: TX(), px: V2(), k: F(.9) }), pStreak = pass(G.streak, { t: TX(), px: F(0) });
const pFinal = pass(G.final, { t: TX(), b: TX(), s: TX(), uT: F(0), uFade: F(1), uFlashW: F(0), uAspect: F(1), uGrain: F(.075) });
function lens(t, from) {
  pBright.u.t.value = from.texture; pBright.u.px.value.set(1 / W, 1 / H); run(pBright, dn[0]);
  for (let i = 1; i < LV; i++) { pDown.u.t.value = dn[i - 1].texture; pDown.u.px.value.set(1 / dn[i - 1].width, 1 / dn[i - 1].height); run(pDown, dn[i]); }
  let src = dn[LV - 1];
  for (let i = LV - 2; i >= 0; i--) { pUp.u.t.value = src.texture; pUp.u.b.value = dn[i].texture; pUp.u.px.value.set(.5 / dn[i + 1].width, .5 / dn[i + 1].height); run(pUp, upT[i]); src = upT[i]; }
  pStreak.u.t.value = dn[2].texture; pStreak.u.px.value = 2.2 / dn[2].width; run(pStreak, stA);
  pStreak.u.t.value = stA.texture; pStreak.u.px.value = 9 / dn[2].width; run(pStreak, stB);
  pFinal.u.t.value = from.texture; pFinal.u.b.value = upT[0].texture; pFinal.u.s.value = stB.texture;
  pFinal.u.uT.value = t; pFinal.u.uAspect.value = aspect; run(pFinal, null);
}

/* ------------------------------------------------------------------ scene one: the photo */
const load = u => new Promise((ok, no) => new T.TextureLoader().load(u, x => { x.colorSpace = T.NoColorSpace; x.minFilter = T.LinearFilter; x.generateMipmaps = false; ok(x); }, undefined, no));
const pu = { tPhoto: TX(), tPrint: TX(), tDepth: TX(), uCam: { value: new T.Vector3(900, 640, 400) }, uAspect: F(1), uT: F(0), uPower: F(0), uGlow: F(0), uWind: F(0), uReach: F(200), uRing: F(-200), uRingOn: F(0), uSmoke: F(0), uExpo: F(1), uPar: V2(), uMatch: { value: new T.Vector4(1040, 760, 0, 0) } };
const pPhoto = pass(G.photo, pu);

/* ------------------------------------------------------------------ him, the black hole and the corridor */
const bendT = target(1100, 1100), pBend = pass(N.bend, {});
const hu = { tBend: { value: bendT.texture }, uT: F(0), uAspect: F(1), uZoom: F(30), uGain: F(1), uTurn: F(0) }, pHole = pass(N.hole, hu);
const cu = { tAtlas: TX(), tPhoto: pu.tPhoto, uT: F(0), uAspect: F(1), uZ: F(0), uEnd: F(30), uRoll: F(0), uGain: F(1), uSpeed: F(0) }, pTime = pass(N.corridor, cu);
const gu = { uT: F(0), uAspect: F(1), uOpen: F(1), uShow: F(0) }, pGate = pass(N.gate, gu);
Object.assign(pGate.m.material, { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor });
const mu = { tMe: TX(), tAux: TX(), tPhoto: pu.tPhoto, tCake: TX(), uCam: { value: new T.Vector3(866, 900, 1300) }, uPar: V2(), uCakeAt: V2(), uAspect: F(1), uT: F(0), uGlow: F(1), uCold: F(1), uMirror: F(0), uLens: F(0), uCakeW: F(0), uPower: F(0), uWind: F(0), uThread: F(0) }, pMe = pass(N.me, mu);
const xu = { a: { value: flatT.texture }, b: { value: sideT.texture }, k: F(0) }, pMelt = pass(N.melt, xu);

/* ------------------------------------------------------------------ flames */
class Flames {
  constructor(n) {
    this.n = n; const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.p = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage);
    this.a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage);
    g.setAttribute('aPos', this.p); g.setAttribute('aPar', this.a); g.instanceCount = n;
    this.group = new T.Group(); this.gain = F(1); this.t = F(0);
    for (const s of [1, 0]) {
      const m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: G.flameVert, fragmentShader: G.flameFrag, uniforms: { uT: this.t, uSmokePass: F(s), uGain: this.gain }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }));
      m.frustumCulled = false; m.renderOrder = 6 - s; this.group.add(m);
    }
    for (let i = 0; i < n; i++) this.a.setXYZW(i, 0, 0, i * 1.37 + .5, 0);
  }
  set(i, x, y, z, s, pw, wind = 0, smoke = 0) { this.p.setXYZW(i, x, y, z, s); this.a.setX(i, pw); this.a.setY(i, wind); this.a.setW(i, smoke); }
  done(t) { this.t.value = t; this.p.needsUpdate = this.a.needsUpdate = true; }
}

/* ------------------------------------------------------------------ sparks */
const SP = 1500, sp = { p: new Float32Array(SP * 3), v: new Float32Array(SP * 3), c: new Float32Array(SP * 3), c0: new Float32Array(SP * 3), s: new Float32Array(SP), s0: new Float32Array(SP), l: new Float32Array(SP), L: new Float32Array(SP), g: new Float32Array(SP), d: new Float32Array(SP), i: 0 };
const spG = new T.BufferGeometry();
spG.setAttribute('position', new T.BufferAttribute(sp.p, 3).setUsage(T.DynamicDrawUsage)); spG.setAttribute('aCol', new T.BufferAttribute(sp.c, 3).setUsage(T.DynamicDrawUsage)); spG.setAttribute('aSize', new T.BufferAttribute(sp.s, 1).setUsage(T.DynamicDrawUsage));
const spM = new T.ShaderMaterial({ vertexShader: G.sparkVert, fragmentShader: G.sparkFrag, uniforms: { uScale: F(1000) }, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
const sparks = new T.Points(spG, spM); sparks.frustumCulled = false; sparks.renderOrder = 8;
function spark(x, y, z, vx, vy, vz, c, size, life, grav = 3, drag = 1.5) {
  const i = sp.i = (sp.i + 1) % SP, k = i * 3;
  sp.p[k] = x; sp.p[k + 1] = y; sp.p[k + 2] = z; sp.v[k] = vx; sp.v[k + 1] = vy; sp.v[k + 2] = vz;
  sp.c0[k] = c.x; sp.c0[k + 1] = c.y; sp.c0[k + 2] = c.z; sp.s0[i] = size; sp.l[i] = sp.L[i] = life; sp.g[i] = grav; sp.d[i] = drag;
}
function stepSparks(dt) {
  for (let i = 0; i < SP; i++) {
    if (sp.l[i] <= 0) { sp.s[i] = 0; continue; }
    sp.l[i] -= dt; const k = i * 3, q = Math.exp(-sp.d[i] * dt), f = Math.max(0, sp.l[i] / sp.L[i]);
    sp.v[k] *= q; sp.v[k + 1] = sp.v[k + 1] * q - sp.g[i] * dt; sp.v[k + 2] *= q;
    for (let j = 0; j < 3; j++) { sp.p[k + j] += sp.v[k + j] * dt; sp.c[k + j] = sp.c0[k + j] * (f * f * 1.2 + (f > .02 && Math.random() < .12 ? .7 * f : 0)); }
    sp.s[i] = sp.s0[i] * (.35 + .65 * f);
  }
  for (const n of ['position', 'aCol', 'aSize']) spG.attributes[n].needsUpdate = true;
}
const GOLD = new T.Vector3(5, 2.3, .7), HOT = new T.Vector3(6, 4.6, 2.8);

/* ------------------------------------------------------------------ shared candle light */
const NL = 14, uL = { value: Array.from({ length: NL }, () => new T.Vector4(0, 0, 0, 0)) }, uFlash = { value: new T.Vector3() }, uFill = { value: new T.Vector3() };
const lit = { uL, uFlash, uFill };
const solid = (o, def = {}) => new T.ShaderMaterial({ vertexShader: G.solidVert, fragmentShader: G.solidFrag, defines: def, uniforms: { ...lit, uCol: { value: o.col || new T.Vector3(1, 1, 1) }, uSpec: F(o.spec ?? .1), uGloss: F(o.gloss ?? 24), uWrap: F(o.wrap ?? .3) } });

const cam = new T.PerspectiveCamera(32, 1, .1, 120);

/* ------------------------------------------------------------------ the cake that counts down */
// two tiers: days and hours stand on the top one, minutes and seconds on the bottom one
const cake = new T.Scene(), R = 5.0, HALF = 5.3, TABLE = -2.35, R2 = 3.3, Z2 = -1.75, UP = 3.2;
const sky = new T.Mesh(quadG, new T.ShaderMaterial({ vertexShader: G.FSV, fragmentShader: G.skyFrag, uniforms: { uGain: F(1), uFlash }, depthTest: false, depthWrite: false }));
sky.frustumCulled = false; sky.renderOrder = -10; cake.add(sky);

// lights far behind, out of focus
const bokeh = (() => {
  const n = 130, g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1), p = new Float32Array(n * 4), c = new Float32Array(n * 4);
  const tint = [[.16, .30, .62], [.20, .34, .60], [.12, .22, .50], [1.3, .50, .12], [.22, .34, .55], [.14, .28, .60]];
  g.index = q.index; g.setAttribute('position', q.attributes.position);
  for (let i = 0; i < n; i++) {
    const z = srnd(-34, -11), sp2 = (30 - z) * .30; p.set([srnd(-sp2, sp2), srnd(-6, 22), z, srnd(.35, 1) ** 2 * 2.3], i * 4);
    const t = tint[Math.floor(srnd(0, 5.99))], b = srnd(.03, 1) ** 2 * .34 + .03; c.set([t[0] * b, t[1] * b, t[2] * b, srnd()], i * 4);
  }
  g.setAttribute('aPos', new T.InstancedBufferAttribute(p, 4)); g.setAttribute('aTint', new T.InstancedBufferAttribute(c, 4)); g.instanceCount = n;
  const m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: G.bokehVert, fragmentShader: G.bokehFrag, uniforms: { uT: F(0), uGain: F(0), uWide: F(1) }, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  m.frustumCulled = false; m.renderOrder = -5; cake.add(m); return m.material.uniforms;
})();

// frosting: spatula marks, piped words and soft shadows are baked once into a texture
const marks = document.createElement('canvas'); marks.width = marks.height = 1536;
const marksTx = new T.CanvasTexture(marks); marksTx.colorSpace = T.NoColorSpace; marksTx.minFilter = T.LinearFilter; marksTx.generateMipmaps = false; marksTx.flipY = false;
const frostRT = target(1536, 1536); const pFrost = pass(G.frostBake, { tMarks: { value: marksTx }, uHalf: F(HALF) });
const cakeMat = new T.ShaderMaterial({ vertexShader: G.solidVert, fragmentShader: G.cakeFrag, defines: { MATTE: 1 }, uniforms: { ...lit, tFrost: { value: frostRT.texture }, uHalf: F(HALF), uMode: F(0) } });
for (const [r, y0, y1, z] of [[R, TABLE, 0, 0], [R2, 0, UP, Z2]]) {
  const hgt = y1 - y0, pr = [[0, 0]]; for (let i = 1; i <= 12; i++) pr.push([r * .92 * i / 12, 0]);
  for (let a = 0; a <= 8; a++) { const k = a / 8 * Math.PI / 2; pr.push([r - .30 + Math.sin(k) * .30, -.30 + Math.cos(k) * .30]); }
  for (let i = 1; i <= 8; i++) pr.push([r, -.30 - (hgt - .30) * i / 8]);
  const m = new T.Mesh(new T.LatheGeometry(pr.reverse().map(([x, y]) => new T.Vector2(x, y)), 128), cakeMat); m.position.set(0, y1, z); cake.add(m);
}

// geometry helpers
function creased(g, limit = .62) {             // smooth normals, but keep true corners
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = p.count, fn = [], map = new Map(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); b.sub(a); c.sub(a); fn.push(b.clone().cross(c)); }
  const key = i => `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`;
  for (let i = 0; i < n; i++) { const k = key(i); (map.get(k) || map.set(k, []).get(k)).push(i / 3 | 0); }
  const N = new Float32Array(n * 3), u = new T.Vector3(), v = new T.Vector3();
  for (let i = 0; i < n; i++) { u.copy(fn[i / 3 | 0]).normalize(); v.set(0, 0, 0); for (const f of map.get(key(i))) { const q = fn[f], l = q.length(); if (l > 1e-12 && q.dot(u) / l > limit) v.add(q); } v.normalize(); if (!v.lengthSq()) v.copy(u); N.set([v.x, v.y, v.z], i * 3); }
  g.setAttribute('normal', new T.BufferAttribute(N, 3)); return g;
}
function merge(parts) {                        // [geometry, matrix, colour] -> one coloured mesh
  const P = [], N = [], C = [], v = new T.Vector3();
  for (const [g0, m, col] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0, nm = new T.Matrix4().copy(m).invert().transpose(), c = lin(col);
    for (let i = 0; i < g.attributes.position.count; i++) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(g.attributes.normal, i).transformDirection(nm); N.push(v.x, v.y, v.z); C.push(c.x, c.y, c.z); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('aCol', new T.BufferAttribute(new Float32Array(C), 3)); return g;
}
const at = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));

// piped swirls round the edge, and sprinkles
{
  const U = 54, V = 13, P = [], I = [];
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const v = j / V, u = i / U * Math.PI * 2, r = .60 * Math.pow(1 - v, .72) * (1 + .22 * Math.cos(9 * u + 6.5 * v) * (1 - v * .5)) * (1 + .10 * Math.sin(v * 15)) + .004;
    P.push(Math.cos(u) * r, v * .70 + .05 * Math.sin(v * 15) * (1 - v), Math.sin(u) * r);
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I); g.computeVertexNormals();
  const rings = [[22, R - .58, 0, 0, 1], [15, R2 - .46, UP, Z2, .80], [26, R2 + .16, .02, Z2, .46], [34, R + .12, TABLE + .04, 0, .62]], seat = [];
  const n = rings.reduce((a, r) => a + r[0], 0), m = new T.InstancedMesh(g, solid({ col: lin('#f6e2c0'), wrap: .22 }, { MATTE: 1 }), n); let j = 0;
  for (const [c, r, y, z, s] of rings) for (let i = 0; i < c; i++) { const a = (i + .5) / c * Math.PI * 2, q = s * srnd(.95, 1.05); if (s > .7) seat.push([Math.cos(a) * r, Math.sin(a) * r + z, q, y]); m.setMatrixAt(j++, at(Math.cos(a) * r, y - .03, Math.sin(a) * r + z, q, q, q, 0, srnd(0, 6), 0)); }
  m.frustumCulled = false; cake.add(m);
  const k = 250, cap = new T.CapsuleGeometry(.024, .085, 3, 6), sm = new T.InstancedMesh(cap, solid({ spec: .3, gloss: 40, wrap: .35 }), k), pal = [HUE.toy, HUE.juice, HUE.yellow, HUE.teal, HUE.pig, HUE.green, HUE.violet, '#ffffff'];
  for (let i = 0; i < k; i++) {
    let x, y, z;
    if (i < 185) { const [cx, cz, s, y0] = seat[i % seat.length], v = Math.sqrt(srnd(.02, .75)), a = srnd(0, 6.28), r = .60 * Math.pow(1 - v, .72) * s * 1.06; x = cx + Math.cos(a) * r; z = cz + Math.sin(a) * r; y = y0 + v * .7 * s; }
    else { const a = srnd(-.35, 3.5), r = srnd(R2 + .7, R - 1.2); x = Math.cos(a) * r; z = Math.sin(a) * r * .95 + .1; y = .05; }
    sm.setMatrixAt(i, at(x, y, z, 1, 1, 1, srnd(0, 6), srnd(0, 6), srnd(0, 6))); sm.setColorAt(i, new T.Color(pal[Math.floor(srnd(0, 7.99))]));
  }
  sm.frustumCulled = false; cake.add(sm);
}

// the white candle from the photo, in a brass flower holder, stands in front of the cake
const old = new T.Vector3(0, TABLE, 6.55), oldWax = new T.ShaderMaterial({ vertexShader: G.solidVert, fragmentShader: G.waxFrag, uniforms: { ...lit, uCol: { value: lin('#f2e6d4') }, uOwn: { value: new T.Vector4() } } });
const holder = new T.Group(); {
  const parts = [], b = '#a8742c', sph = new T.SphereGeometry(1, 24, 12), H1 = 1.28;
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + .3; parts.push([sph, at(Math.cos(a) * .34, .05, Math.sin(a) * .34, .30, .035, .21, 0, -a, .10), b]); }
  parts.push([sph, at(0, .06, 0, .22, .06, .22), b]);
  holder.add(new T.Mesh(merge(parts), solid({ spec: 1.1, gloss: 20, wrap: .3 }, { VCOL: 1 })));
  const c = new T.Mesh(new T.LatheGeometry([[.001, H1 - .02], [.07, H1 - .01], [.115, H1 - .05], [.125, H1 - .10], [.125, .05]].reverse().map(p => new T.Vector2(...p)), 28), oldWax), w = new T.Mesh(new T.CylinderGeometry(.012, .012, .14, 6), solid({ col: new T.Vector3(.03, .02, .02) })); w.position.y = H1 + .05;
  holder.add(c, w); cake.add(holder); holder.top = H1 + .10;
}

// lace tablecloth with pink flowers
{
  const c = document.createElement('canvas'), n = c.width = c.height = 1024, x = c.getContext('2d');
  x.fillStyle = '#4a1f26'; x.fillRect(0, 0, n, n); x.strokeStyle = 'rgba(255,236,220,.34)'; x.lineWidth = 2;
  for (let i = -n; i < n * 2; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + n, n); x.moveTo(i + n, 0); x.lineTo(i, n); x.stroke(); }
  const bloom = (X, Y, r, rot) => { for (const [ox, oy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) { x.save(); x.translate(X + ox, Y + oy); x.rotate(rot); for (let i = 0; i < 5; i++) { x.rotate(Math.PI * 2 / 5); x.beginPath(); x.ellipse(0, -r * .62, r * .36, r * .55, 0, 0, 7); x.fillStyle = '#d98a9c'; x.fill(); x.strokeStyle = '#fff1e4'; x.lineWidth = r * .07; x.stroke(); } x.beginPath(); x.arc(0, 0, r * .2, 0, 7); x.fillStyle = '#fff1e4'; x.fill(); x.restore(); } };
  [[250, 260, 120, .2], [760, 180, 84, 1], [540, 610, 132, .7], [150, 780, 80, 2], [880, 800, 116, .4], [930, 480, 60, 1.4], [420, 930, 66, .1]].forEach(a => bloom(...a));
  const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
  const m = new T.Mesh(new T.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new T.ShaderMaterial({ vertexShader: G.solidVert, fragmentShader: G.tableFrag, defines: { MATTE: 1 }, uniforms: { ...lit, tLace: { value: t }, uCakeR: F(R) }, transparent: true, depthWrite: false }));
  m.position.y = TABLE; m.renderOrder = -2; cake.add(m);
}

// the two toys from the photo, in sugar paste
const toys = (() => {
  const S = new T.SphereGeometry(1, 26, 18), C = new T.ConeGeometry(1, 1, 20), K = '#1b0d10';
  const pk = '#f0808f', dk = '#d85c70';
  const pig = merge([
    [S, at(0, .62, 0, .66, .68, .56), pk], [S, at(0, 1.50, .06, .60, .52, .52), pk],
    [S, at(0, 1.40, .56, .24, .185, .13), '#f79aa6'], [S, at(-.08, 1.41, .68, .036, .05, .02), dk], [S, at(.08, 1.41, .68, .036, .05, .02), dk],
    [C, at(-.36, 2.00, .04, .19, .40, .11, .1, 0, .42), pk], [C, at(.36, 2.00, .04, .19, .40, .11, .1, 0, -.42), pk],
    [S, at(-.25, 1.60, .50, .095, .030, .04, 0, 0, -.28), K], [S, at(.25, 1.60, .50, .095, .030, .04, 0, 0, .28), K],
    [S, at(-.40, .80, .36, .18, .30, .18, .3, 0, .7), pk], [S, at(.40, .80, .36, .18, .30, .18, .3, 0, -.7), pk],
    [S, at(-.34, .14, .36, .25, .19, .34), pk], [S, at(.34, .14, .36, .25, .19, .34), pk],
    [S, at(-.17, 1.05, .52, .17, .10, .06, 0, 0, .3), HUE.toy], [S, at(.17, 1.05, .52, .17, .10, .06, 0, 0, -.3), HUE.toy], [S, at(0, 1.05, .56, .065, .065, .06), HUE.toy],
  ]);
  const rd = '#cf1a22', cr = '#ecd0a0';
  const red = merge([
    [S, at(0, .66, 0, .62, .72, .54), rd], [S, at(0, .60, .26, .40, .50, .34), cr],
    [S, at(-.02, 1.58, .04, .56, .56, .52, 0, 0, .12), rd], [S, at(-.02, 1.34, .46, .25, .18, .20), cr], [S, at(-.02, 1.42, .64, .075, .055, .05), K],
    [S, at(-.25, 1.70, .41, .20, .21, .11, .0, -.35, 0), '#0d0709'], [S, at(.23, 1.70, .41, .20, .21, .11, 0, .35, 0), '#0d0709'],
    [S, at(-.20, 1.77, .515, .045, .045, .03), '#ffffff'], [S, at(.28, 1.77, .515, .045, .045, .03), '#ffffff'],
    [S, at(-.40, 2.16, 0, .15, .42, .10, 0, 0, .30), rd], [S, at(.36, 2.18, 0, .15, .42, .10, 0, 0, -.22), rd],
    [S, at(-.42, 2.24, .045, .13, .06, .08, 0, 0, .30), cr], [S, at(-.36, 2.03, .045, .14, .06, .08, 0, 0, .30), cr], [S, at(.39, 2.26, .045, .13, .06, .08, 0, 0, -.22), cr], [S, at(.34, 2.05, .045, .14, .06, .08, 0, 0, -.22), cr],
    [S, at(-.46, .86, .26, .16, .33, .16, .3, 0, .6), rd], [S, at(.46, .86, .26, .16, .33, .16, .3, 0, -.6), rd],
    [S, at(-.36, .15, .40, .24, .19, .33), rd], [S, at(.36, .15, .40, .24, .19, .33), rd], [S, at(-.36, .17, .66, .16, .13, .09), cr], [S, at(.36, .17, .66, .16, .13, .09), cr],
  ]);
  return [pig, red].map((g, i) => { const m = new T.Mesh(g, solid({ spec: .10, gloss: 18, wrap: .45 }, { VCOL: 1 })); m.hop = 9; m.home = new T.Vector3(); m.side = i ? 1 : -1; cake.add(m); return m; });
})();

/* ---- wax letters and numbers ---- */
const wicks = { 0: .5, 1: .62, 2: .45, 3: .45, 4: .70, 5: .6, 6: .6, 7: .5, 8: .5, 9: .45, H: .86, A: .5, P: .22, Y: .90, B: .22, I: .5, R: .22, T: .5, D: .22 };
const glyphs = {};
function glyph(ch) {
  if (glyphs[ch]) return glyphs[ch];
  const path = new T.ShapePath();
  for (const c of WAX[ch][1]) c[0] === 'M' ? path.moveTo(c[1], c[2]) : c[0] === 'L' ? path.lineTo(c[1], c[2]) : c[0] === 'Q' ? path.quadraticCurveTo(...c.slice(1)) : c[0] === 'C' ? path.bezierCurveTo(...c.slice(1)) : 0;
  const shapes = path.toShapes(false), k = 1 / .73;
  let g = new T.ExtrudeGeometry(shapes, { depth: .085, bevelEnabled: true, bevelThickness: .045, bevelSize: .030, bevelOffset: -.022, bevelSegments: 4, curveSegments: 7 });
  g.computeBoundingBox(); const b = g.boundingBox; g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(k, k, k);
  g = creased(g); g.computeBoundingBox(); const w = g.boundingBox.max.x * 2;
  // where the wick stands: the top of the wax at that x
  const X = (wicks[ch] - .5) * w, p = g.attributes.position; let top = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - X) < .07) top = Math.max(top, p.getY(i));
  return (glyphs[ch] = { g, w, wx: X, wy: top });
}
const wickG = new T.CylinderGeometry(.016, .016, 1, 6).translate(0, .5, 0), stickG = new T.CylinderGeometry(.034, .034, 1, 10).translate(0, -.5, 0);
const wickM = solid({ col: new T.Vector3(.03, .02, .02) }), stickM = solid({ col: lin('#d8b888'), wrap: .5 });
const SLOTS = 23, fl = new Flames(SLOTS);
class Slot {
  constructor(i, col) {
    this.i = i; this.own = { value: new T.Vector4() }; this.col = lin(col);
    this.box = new T.Group();
    this.mesh = new T.Mesh(glyph('0').g, new T.ShaderMaterial({ vertexShader: G.solidVert, fragmentShader: G.waxFrag, uniforms: { ...lit, uCol: { value: this.col }, uOwn: this.own } }));
    this.wick = new T.Mesh(wickG, wickM); this.stick = new T.Mesh(stickG, stickM); this.box.add(this.mesh, this.wick, this.stick);
    this.ch = null; this.x = 0; this.y = 0; this.z = 0; this.h = 1; this.ry = 0; this.rise = 0; this.want = 0; this.pw = 0; this.lit = 0; this.melt = 9; this.smoke = 0; this.used = false; this.top = new T.Vector3(); cake.add(this.box);
  }
  put(ch, now) { if (ch === this.ch) return; if (this.ch === null || now || this.rise < .5) { this.ch = ch; this.mesh.geometry = glyph(ch).g; } else { this.next = ch; this.melt = 0; } }
  light(on, delay = 0) { this.to = on; this.wait = delay; }
  step(dt, t) {
    if (this.wait > 0) { this.wait -= dt; } else if (this.to !== undefined) { if (!this.to && this.lit > .1) this.smoke = .001; this.lit = this.to; this.born = 0; this.to = undefined; }
    this.born = (this.born ?? 9) + dt;
    this.pw += (this.lit - this.pw) * (1 - Math.exp(-dt * (this.lit ? 7 : 11)));
    if (this.smoke) { this.smoke += dt / 3.4; if (this.smoke >= 1) this.smoke = 0; }
    this.rise += clamp(this.want - this.rise, -dt * 1.5, dt * 1.5); const seen = Math.max(0, this.rise);
    let sy = 1, sx = 1, dip = 1;
    if (this.melt < .52) {
      const m = (this.melt += dt), half = .17;
      if (m >= half && this.next !== undefined) { this.ch = this.next; this.next = undefined; this.mesh.geometry = glyph(this.ch).g; }
      if (m < half) { const k = m / half; sy = 1 - .93 * k * k; } else { const k = (m - half) / (.52 - half), q = 1 - Math.exp(-6.5 * k) * Math.cos(k * 8.5); sy = .07 + .93 * q; }
      sx = 1 + .22 * (1 - sy); dip = .45 + .55 * clamp(sy);
    }
    const G_ = glyph(this.ch ?? '0'), h = this.h, r = ease(seen), up = mix(-(h + 1.0), .34, r) + (this.rise < 1 && this.want ? Math.sin(r * Math.PI) * .22 : 0);
    this.box.visible = this.used && this.rise > .002;
    this.box.position.set(this.x, this.y + up, this.z); this.box.rotation.y = this.ry;
    this.mesh.scale.set(h * sx, h * sy, h);
    const wy = G_.wy * h * sy, wx = G_.wx * h * sx; this.wick.position.set(wx, wy - .03, 0); this.wick.scale.set(1, .16, 1); this.stick.scale.set(1, .9, 1); this.stick.position.y = .08;
    const c = Math.cos(this.ry), s = Math.sin(this.ry); this.top.set(this.x + wx * c, this.y + up + wy + .11, this.z - wx * s);
    const f = this.pw * dip * flick(t, this.i) * (1 + .8 * Math.exp(-this.born * 5) * this.lit) * (this.box.visible ? 1 : 0);
    this.power = f; const size = .60 * Math.pow(h, .35);
    this.own.value.set(this.top.x, this.top.y + .12, this.top.z, f);
    fl.set(this.i, this.top.x, this.top.y - .02, this.top.z, size, f, wind * (.7 + .3 * Math.sin(t * 13 + this.i)), this.smoke);
  }
}
let wind = 0;
const oldLit = { to: 0, now: 0, was: 0, wait: 0, pw: 0, smoke: 0, power: 0, top: new T.Vector3() };
const nums = [HUE.violet, HUE.toy, HUE.violet, HUE.yellow, HUE.juice, HUE.teal, HUE.pig, HUE.green, HUE.toy].map((c, i) => new Slot(i, c));     // d d d  h h  m m  s s
const words = 'HAPPYBIRTHDAY'.split('').map((ch, i) => { const s = new Slot(9 + i, [HUE.toy, HUE.violet, HUE.yellow, HUE.yellow, HUE.juice, HUE.pig, HUE.green, HUE.juice, HUE.violet, HUE.toy, HUE.green, HUE.teal, HUE.juice][i]); s.put(ch, true); s.used = true; return s; });
cake.add(fl.group);

function row(list, z, width, h, gaps, bend) {
  const w = list.map(s => glyph(s.ch ?? '0').w * h), fixed = gaps.fixed, tot = list.reduce((a, _, i) => a + (fixed || w[i]) + (i ? gaps[i] : 0), 0), k = Math.min(1, width / tot);
  let x = -tot * k / 2;
  list.forEach((s, i) => { const c = (fixed || w[i]) * k; if (i) x += gaps[i] * k; s.x = x + c / 2; x += c; s.h = h * k; s.z = z - bend * s.x * s.x; s.ry = Math.atan(2 * bend * s.x) * -1 * .8; });
}
let threeDays = null;
function setRows() {
  const L = left(), big = L.d > 99; if (threeDays === big) return; threeDays = big;
  nums.forEach((s, i) => { s.used = i > 0 || big; s.put('0', s.ch === null); });
  const back = big ? nums.slice(0, 5) : nums.slice(1, 5), g = (n, k) => { const a = Array(n).fill(.08); a[k] = .62; a.fixed = .98; return a; };
  row(back, -.95, 4.9, 1.45, g(back.length, back.length - 2), .05); row(nums.slice(5), 2.62, 5.4, 1.45, g(4, 2), .05);
  row(words.slice(0, 5), -.95, 4.6, 1.45, Array(5).fill(.12), .05); row(words.slice(5), 2.78, 6.5, 1.28, Array(8).fill(.10), .055);
  [...back, ...words.slice(0, 5)].forEach(s => (s.y = UP)); back.forEach(s => (s.y = UP));
  bake(back);
}
const pipes = (() => {                    // four curved labels, one texture each
  return [0, 1, 2, 3].map(() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; const m = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({ vertexShader: G.pipeVert, fragmentShader: G.pipeFrag, uniforms: { ...lit, tWord: { value: t }, uShow: F(1) }, transparent: true })); m.renderOrder = 2; cake.add(m); return { c, t, m }; });
})();
function pipe(i, text, x, y, r, zc) {
  const { c, t, m } = pipes[i], q = c.getContext('2d'), w = 2.75, h = w / 2, P = [], N = [], U = [], I = [], n = 20, a0 = Math.asin(x / r);
  q.globalCompositeOperation = 'source-over'; q.fillStyle = '#000'; q.fillRect(0, 0, 512, 256); q.globalCompositeOperation = 'lighter'; q.lineJoin = q.lineCap = 'round'; q.textAlign = 'center'; q.font = '190px Icing';
  const f = Math.min(1, 440 / q.measureText(text).width); q.save(); q.translate(256, 170); q.scale(f, f);
  for (let k = 0; k < 10; k++) { q.lineWidth = 12.5 * (1 - k / 10) + 1; q.strokeStyle = 'rgb(25,0,0)'; q.strokeText(text, 0, 0); } q.restore(); t.needsUpdate = true;
  for (let k = 0; k <= n; k++) { const u = k / n, a = a0 + (u - .5) * w / r, sx = Math.sin(a), cz = Math.cos(a); for (const v of [0, 1]) { P.push(sx * (r + .025), y + (v - .5) * h, cz * (r + .025) + zc); N.push(sx, 0, cz); U.push(u, v); } if (k) { const b = k * 2; I.push(b - 2, b, b - 1, b - 1, b, b + 1); } }
  const g = m.geometry; g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(U), 2)); g.setIndex(I); m.frustumCulled = false;
}
function bake(back) {
  const L = left(), mid = (a, b) => (a.x + b.x) / 2;
  pipe(0, L.d === 1 ? 'day' : 'days', mid(back[0], back.at(-3)), UP - .62, R2, Z2); pipe(1, 'hours', mid(back.at(-2), back.at(-1)), UP - .62, R2, Z2);
  pipe(2, 'minutes', mid(nums[5], nums[6]) * 1.10, -.78, R, 0); pipe(3, 'seconds', mid(nums[7], nums[8]) * 1.10, -.78, R, 0);
  const c = marks.getContext('2d'), n = marks.width, k = n / (HALF * 2), P = v => (v + HALF) * k;
  c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, n, n); c.globalCompositeOperation = 'lighter';
  const dark = (s, col) => { c.save(); c.translate(P(s.x), P(s.z)); c.rotate(-s.ry); const w = glyph(s.ch ?? '0').w * s.h * k * .55, g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, col + '1)'); g.addColorStop(.45, col + '.8)'); g.addColorStop(1, col + '0)'); c.scale(Math.max(w, .4 * k) * 1.25, .42 * k); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); };
  for (const s of nums) if (s.used) dark(s, 'rgba(255,0,0,'); for (const s of words) dark(s, 'rgba(0,255,0,');
  const g = c.createRadialGradient(P(0), P(Z2), R2 * k * .97, P(0), P(Z2), (R2 + .9) * k); g.addColorStop(0, 'rgba(210,210,0,1)'); g.addColorStop(1, 'rgba(210,210,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(P(0), P(Z2), (R2 + .9) * k, 0, 7); c.arc(P(0), P(Z2), R2 * k * .97, 0, 7, true); c.fill();
  marksTx.needsUpdate = true; run(pFrost, frostRT); gl.setRenderTarget(null); baked = L.d;
}
let baked = -1;

/* ---- his portrait, behind the cake ---- */
const card = (() => {
  const u = { ...lit, tMe: mu.tMe, tAux: mu.tAux, uGain: F(2), uCold: F(1), uLow: F(1500) }, m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ vertexShader: N.cardVert, fragmentShader: N.cardFrag, uniforms: u, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
  m.frustumCulled = false; m.renderOrder = -3; cake.add(m); return { m, u };
})();

/* ---- camera and layout for the cake ---- */
function layout() {
  // wide screens: name on the left, cake on the right. Tall screens: name above the cake.
  const side = aspect > 1.42, P = side ? .285 : .33, tan = .2867, sn = Math.sin(P), cs = Math.cos(P), nz = side ? 1 : -2.6;
  let d, tx, ty, nx, sN, nw;
  if (side) { const half = Math.max(5.75, 9.3 / aspect); d = half / tan; ty = 1.22; const W2 = half * aspect; tx = -(W2 - 5.75) * .92; nx = tx - W2 * .55 ; nw = Math.min(W2 * .68, 7.2); sN = -half * .34; }
  else { d = Math.max(8.15 / (2 * tan * aspect), 8.6 / tan); const half = d * tan; tx = nx = 0; ty = mix(1.5, .90, clamp((1.2 - aspect) / .7)); nw = Math.min(6.7, half * aspect * 1.70); sN = Math.min(half * .80, 6.35); }
  const half = d * tan, ny = ty + (sN + nz * sn) / cs;
  homeView = { d, P, tx, ty, half, side, halfW: (d + 7) * tan * aspect, top: ty + half + 2.2, name: new T.Vector3(nx, ny, nz), nw };
  // head height in cake units; the portrait is 1500 photo pixels tall and his head about 1120 of them
  const head = side ? Math.min(half * 1.16, half * aspect * .62) : Math.min(half * .56, half * aspect * 1.34), hs = head / 1120, z = side ? 1 : -5.45, sH = side ? half * .28 : half * .715;
  card.m.scale.set(1659 * hs, 1500 * hs, 1); card.m.rotation.x = -P;
  { const cy = ty + (sH + z * sn) / cs; card.m.position.set(nx + (side ? 0 : -.05), cy - (1010 - 930) * hs * cs, z - (1010 - 930) * hs * sn * 0); }
  card.u.uGain.value = side ? 9.5 : 3.6; card.u.uLow.value = side ? 1640 : 1700;
  toys.forEach(m => m.home.set(m.side * (side ? 4.5 : 2.72), TABLE, side ? 5.0 : 6.2)); homeView.toy = side ? .92 : .82;
  old.set(side ? 0 : 0, TABLE, 6.7); holder.position.copy(old);
  document.body.classList.toggle('side', side);
  if (side) { const k = d / (d - nz * cs), r = document.documentElement.style; r.setProperty('--nx', `${50 + (nx - tx) / (half * aspect) * 50 * k}%`); r.setProperty('--ny', `${50 - sN / half * 50 * k}%`); }
}
const look = { yaw: 0, pit: 0, ty: 0, tp: 0, spin: 0 };
function homeCam(t, crane) {          // crane 0: in front of the name, 1: resting on the cake
  const h = homeView, k = ease(crane), sway = calm ? 0 : 1;
  const d = mix(Math.max(h.nw * 1.22 / (2 * .2867 * aspect), h.d * .5) , h.d, k), P = mix(-.02, h.P, k) + sway * Math.sin(t * .19) * .018 * k + look.pit, y = mix(-.20, 0, k) + sway * Math.sin(t * .13) * .075 * k + look.yaw;
  const tx = mix(h.name.x, h.tx, k), tY = mix(h.name.y - .1, h.ty, k), tz = mix(h.name.z, 0, k);
  cam.position.set(tx + Math.sin(y) * Math.cos(P) * d, tY + Math.sin(P) * d, tz + Math.cos(y) * Math.cos(P) * d); cam.up.set(0, 1, 0); cam.lookAt(tx, tY, tz);
}

/* ------------------------------------------------------------------ the film */
// seconds after the match is struck
const TM = { puff: 12.0, dark: 13.3, song: 17.5 };          // the song is 17.7 seconds long and starts at the black hole
TM.years = TM.song + 3.0; TM.found = TM.song + 7.1; TM.now = TM.song + 10.5; TM.small = TM.song + 13.7; TM.end = TM.song + 17.75;
const LINES = [
  [.9, 3.4, 'One candle.'],
  [4.1, 6.9, 'I was this small.'],
  [7.7, 11.5, 'And I was not alone.'],
  [TM.dark + .9, TM.song - .45, 'Now it is only me.'],
  [TM.found + .5, TM.now - .35, 'I came back to see you.'],
  [TM.now + .35, TM.small + .2, 'Why did I grow up to see this sadness?'],
  [TM.small + 1.1, TM.end - .75, 'Stay small.'],
];
let mode = 'wait', t = 0, abs = 0, said = null, party = null, homeT = 0, strikeT = -1, ringGo = 0;
const match = { x: 1010, y: 742, tx: 1010, ty: 742, on: 0 };
function say(text) { if (said === text) return; said = text; const s = $('sub'); s.classList.remove('on'); clearTimeout(say.k); if (text) say.k = setTimeout(() => { s.textContent = text; s.classList.add('on'); }, said ? 230 : 0); }
function stamp(y) { const s = $('stamp'); if (y === null) { s.classList.remove('on'); return; } const h = `30 12<i>’</i>${two(y % 100)}`; if (s.h !== h) s.innerHTML = s.h = h; s.classList.add('on'); }
const bars = on => document.documentElement.style.setProperty('--bar', on ? 'var(--barh)' : '0px');

const drift = () => { const px = calm ? 0 : 1; return [(Math.sin(abs * .42) * .015 + look.yaw * .06) * px, (Math.cos(abs * .33) * .008 - look.pit * .04) * px]; };
function photoFrame(t, dt) {
  const wait = mode === 'wait' || strikeT >= 0, A = clamp((aspect - .5) / 1.2), w = (p, l) => mix(p, l, A), near = Math.max(900, 625 * aspect), wide = Math.max(1530, 1160 * aspect);
  // framing: close on the candle, up to the baby, back to all three
  const [cx, cy, cw] = wait ? [mix(905, 912, A), w(742, 742), w(330, 1010)] : track(t, [[0, w(905, 912), 742, w(330, 1010)], [3.3, w(900, 906), 700, w(350, 960)], [6.0, w(826, 822), w(330, 256), w(470, near)], [7.2, w(826, 822), w(340, 262), w(490, near * 1.03)], [10.4, w(842, 768), w(500, 500), w(1290, wide)], [TM.puff + 1.5, w(842, 768), w(512, 504), w(1230, wide * .96)]]);
  pu.uCam.value.set(cx, cy, cw); pu.uAspect.value = aspect; pu.uT.value = abs;
  const k = wait ? 0 : t, out = TM.puff, fk = flick(abs, .4);
  flameAt(k, out, wait ? 0 : 1);
  pu.uGlow.value *= mix(.62, 1.18, ease(k / 6)) * (1 + 1.6 * Math.exp(-k * 2.6)); pu.uReach.value = mix(200, 780, ease((k - .2) / 8));
  pu.uRing.value = wait ? -300 : mix(-120, 2100, clamp((k - .5) / 5.2) ** 1.7); pu.uRingOn.value = wait ? 0 : clamp(k * 1.4 - .5) * (1 - span(k, 3.6, 5.4));
  pu.uExpo.value = wait ? 1.25 + .12 * Math.sin(abs * .8) : mix(1.25, .55, ease(k / 3)) * (1 - span(k, out, out + 1.2) * .85);
  pu.uPar.value.set(...drift());
  // the match
  if (strikeT >= 0) { strikeT += dt; const q = ease(strikeT / .55); match.x = mix(match.sx, 913, q); match.y = mix(match.sy, 664, q); if (strikeT > .62) { strikeT = -1; begin(); } }
  else if (mode === 'wait') { if (!match.held) { match.tx = mix(905, 912, A) + cw * .17 + Math.sin(abs * .9) * cw * .035; match.ty = 742 + Math.sin(abs * 1.3) * 16; } const f = 1 - Math.exp(-dt * 6); match.x += (match.tx - match.x) * f; match.y += (match.ty - match.y) * f; match.on = Math.min(1, match.on + dt * .9); }
  else { match.on = Math.max(0, match.on - dt * 1.6); match.x += dt * 140; match.y += dt * 90; }
  pu.uMatch.value.set(match.x, match.y, match.on * (.9 + .1 * fk), match.on);
}
function flameAt(k, out, on) {                // the candle in the photo: alight until `out`, then smoke
  const alive = on * clamp(k * 3) * (k < out ? 1 : Math.max(0, 1 - (k - out) * 9)), gust = Math.exp(-(((k - out + .05) / .26) ** 2)) + .28 * Math.exp(-(((k - out + 1.1) / .3) ** 2)), fk = flick(abs, .4);
  pu.uPower.value = alive * (1 + 1.2 * Math.exp(-k * 3.2)) * (.93 + .07 * fk) * (1 - .55 * Math.min(1, gust)); pu.uWind.value = gust * 1.4 + .06 * Math.sin(abs * 1.7);
  pu.uGlow.value = alive * fk * (1 - .6 * Math.min(1, gust)); pu.uSmoke.value = k > out + .1 ? clamp((k - out - .1) / 3.0) : 0;
}
function photoShot(k, out, wish) {            // the photo again, seen from the other side of the years
  const A = clamp((aspect - .5) / 1.2), w = (p, l) => mix(p, l, A), wide = Math.max(1530, 1160 * aspect), z = ease(k / (wish ? 9 : 4.2));
  pu.uCam.value.set(w(842, 768), w(500, 500), mix(w(1560, wide * 1.16), w(1180, wide * .90), z)); pu.uAspect.value = aspect; pu.uT.value = abs;
  flameAt(k - .25, out, 1); pu.uGlow.value *= 1.12; pu.uReach.value = 780; pu.uRing.value = 2100; pu.uRingOn.value = 0; pu.uExpo.value = .5 * (1 - span(k, out, out + 1)); pu.uMatch.value.set(-900, 0, 0, 0);
  const [px, py] = drift(); pu.uPar.value.set(px * 1.5, py * 1.4); run(pPhoto, main);
}
function gateOver(k, open) { gu.uT.value = abs; gu.uAspect.value = aspect; gu.uOpen.value = mix(.16, .92, ease(open)); gu.uShow.value = 1; run(pGate, main); }
// The eyes of the two portraits sit at the same place on the screen, so one can melt into the other.
const eyes = { me: [866, 921, 317.5], small: [822, 266.5, 116] };
function eyeCam(who, wide) { const [x, y, d] = eyes[who], cw = d * wide; return [x, y + cw / aspect * .055, cw]; }
function meShot(o) {
  mu.uCam.value.set(...o.cam); mu.uAspect.value = aspect; mu.uT.value = abs; const fk = flick(abs, 2.2);
  mu.uGlow.value = o.glow * fk; mu.uCold.value = o.cold; mu.uMirror.value = o.mirror || 0; mu.uLens.value = (o.lens || 0) * fk; mu.uThread.value = o.thread || 0; mu.uCakeW.value = o.cakeW || 0; mu.uPower.value = (o.cakeW ? 1 : 0) * (.93 + .07 * fk); mu.uWind.value = .06 * Math.sin(abs * 1.3); if (o.cakeAt) mu.uCakeAt.value.set(...o.cakeAt);
  const [px, py] = drift(); mu.uPar.value.set(px * 1100, py * 1100); run(pMe, o.to || main);
}
function aloneFrame(k, len) {                 // him, one small cake, one candle, then into the flame
  const tall = aspect < 1, W0 = tall ? 1330 : Math.max(2500, 1500 * aspect), base = [866, tall ? 1090 : 985, W0], cw = tall ? 700 : 620, H0 = W0 / aspect, cakeX = tall ? 866 : 866 + 860, cakeY = base[1] + H0 * (tall ? .345 : .30), fl = [cakeX + .0025 * cw, cakeY - .77 * cw];
  if (!tall) base[0] += 330;
  const go = ease(span(k, len - 1.15, len + .1)) ** 1.4, slow = 1 - .06 * span(k, 0, len);
  meShot({ cam: [mix(base[0], fl[0], Math.min(1, go * 1.6)), mix(base[1], fl[1], Math.min(1, go * 1.6)), base[2] * slow * Math.exp(mix(0, Math.log(.035), go))], glow: .78 * clamp(k / 1.3), cold: .8 * clamp(k / 1.6), cakeW: cw, cakeAt: [cakeX, cakeY] });
  return go;
}
function holeFrame(k, len) {
  if (!bent) { run(pBend, bendT); bent = true; }
  const tall = aspect < 1, far = tall ? 44 : 27, q = k / len;
  hu.uT.value = abs + 4; hu.uAspect.value = aspect; hu.uTurn.value = -.20 + q * .16; hu.uZoom.value = far * Math.exp(mix(0, Math.log(.13), ease(q) ** 1.3)) * mix(1.35, 1, ease(k / 1.2)); hu.uGain.value = clamp(k * 2.2) * 1.25; run(pHole, main);
}
const LONG = 30;
function yearsFrame(k, len) {
  const q = clamp(k / len), z = mix(0, LONG - (aspect < 1 ? 1.62 : 1.38), 1 - (1 - q) ** 2.1);
  cu.uT.value = abs; cu.uAspect.value = aspect; cu.uZ.value = z; cu.uEnd.value = LONG; cu.uSpeed.value = 1 - q; cu.uRoll.value = .35 * (1 - ease(q)); cu.uGain.value = clamp(k * 1.8); run(pTime, main);
}

function begin() {
  if (mode !== 'wait') return; mode = 'film'; t = 0; document.body.classList.remove('home'); document.body.classList.add('film'); bars(true); snd.newReel(); snd.score(TM); $('open').hidden = true;
  nums.forEach(s => { s.rise = s.want = 0; s.lit = s.pw = 0; }); words.forEach(s => { s.rise = s.want = 0; s.lit = s.pw = 0; }); party = null;
}
function strike() {
  if (mode !== 'wait' || strikeT >= 0) return; clearTimeout(auto);
  match.sx = match.x; match.sy = match.y; match.on = 1; strikeT = 0; $('open').style.opacity = 0;
}
function goHome(fast) {
  if (mode === 'home') return; mode = 'home'; homeT = 0; if (!fast) for (const s of nums.concat(words)) { s.want = s.rise = s.lit = s.pw = 0; s.to = undefined; } document.body.classList.remove('film'); document.body.classList.add('home'); $('open').hidden = true; bars(false); stamp(null);
  if (fast) { snd.newReel(); pFinal.u.uFade.value = 0; }
  if (BD.today) { setRows(); nums.forEach(s => { s.want = 0; s.light(0); }); celebrate(); } else arrive(fast ? .05 : .16);
  homeLine();
}
function arrive(gap) { setRows(); showTime(true); if (mode === 'home') { oldLit.to = 1; oldLit.wait = .2; } nums.forEach((s, i) => { s.want = s.used ? 1 : 0; if (s.lit < .5) s.light(1, .35 + i * gap); }); }
const homeLine = () => { const d = new Date(BD.at + ZONE).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }); say(BD.today ? `${BD.age} today. Happy birthday to me.` : `Kader turns ${BD.age} on ${d} 30 December.`); };

function showTime(now) {
  const L = left(), s = String(L.d).padStart(3, '0') + two(L.h) + two(L.m) + two(L.c); nums.forEach((n, i) => n.put(s[i], now));
  if (L.m !== showTime.m) { showTime.m = L.m; $('say').textContent = `${L.d} days, ${L.h} hours and ${L.m} minutes until Kader turns ${BD.age}`; }
}
showTime.s = -1;
function blow() {
  if (mode !== 'home' || party) return; party = { t: 0, stay: false }; say('Make a wish.'); $('blow').disabled = true; snd.fx.puff(0, .7);
}
function celebrate() { words.forEach((s, i) => { s.want = 1; s.light(1, .4 + i * .1); }); oldLit.to = 1; oldLit.wait = .2; $('blow').disabled = false; }
// He blows, it goes dark, and for a moment he is back at the old table.
const WISH = { photo: 2.6, out: 12.4, back: 14.2, end: 16.6 };
function partyFrame(dt) {
  if (!party) return; const p = party, a = p.t, b = (p.t += dt), hit = x => a < x && b >= x;
  wind = 1.5 * Math.exp(-(((b - .45) / .3) ** 2));
  if (!p.out && b > .2) { p.out = 1; nums.concat(words).forEach(s => { if (s.lit) s.light(0, .12 + (s.x + 3) * .07); }); oldLit.to = 0; oldLit.wait = .75; }
  if (hit(WISH.photo - .3)) { snd.newReel(); snd.song(.3, 7.05, .9); }
  if (hit(WISH.photo + 1.6)) say('I wish I was small again.');
  if (hit(WISH.photo + 6.4)) say(null);
  if (hit(WISH.out - .1)) snd.fx.puff(0, .4);
  if (hit(WISH.back)) { (BD.today ? words : nums.filter(s => s.used)).forEach((s, i) => s.light(1, i * .14)); oldLit.to = 1; oldLit.wait = .1; }
  if (hit(WISH.end)) { party = null; $('blow').disabled = false; homeLine(); }
}
function memory(p) {                          // the photo inside the wish
  const k = p - WISH.photo, out = WISH.out - WISH.photo; photoShot(k, out, true);
  gateOver(k, clamp(k / 6)); return clamp(k / 1.5) * (1 - span(k, out + .5, out + 1.5));
}

function cakeFrame(t, dt, crane) {
  setRows();
  if (mode === 'home' && !party && !BD.today) { showTime(); if (baked !== left().d) bake(threeDays ? nums.slice(0, 5) : nums.slice(1, 5)); if (left().s <= 0) { BD = birthday(); if (BD.today) { nums.forEach(s => { s.want = 0; s.light(0); }); celebrate(); homeLine(); } } }
  if (mode === 'home' && BD.today && !birthday().today) { BD = birthday(); party = null; threeDays = null; words.forEach(s => { s.want = 0; s.light(0); }); arrive(.1); homeLine(); $('blow').disabled = false; }
  for (const s of nums) s.step(dt, abs); for (const s of words) s.step(dt, abs);
  // hand the brightest flames to the shaders
  if (oldLit.wait > 0) oldLit.wait -= dt; else oldLit.now = oldLit.to;
  if (oldLit.was && !oldLit.now) oldLit.smoke = .001; oldLit.was = oldLit.now; if (oldLit.smoke) { oldLit.smoke += dt / 3.4; if (oldLit.smoke >= 1) oldLit.smoke = 0; }
  oldLit.pw += (oldLit.now - oldLit.pw) * (1 - Math.exp(-dt * 7)); const op = oldLit.pw * flick(abs, 31); oldLit.power = op; oldLit.top.set(old.x, old.y + holder.top + .20, old.z);
  fl.set(22, old.x, old.y + holder.top - .03, old.z, .62, op, wind, oldLit.smoke); oldWax.uniforms.uOwn.value.set(old.x, old.y + holder.top + .1, old.z, op); fl.done(abs);
  const all = nums.concat(words, oldLit).filter(s => s.power > .01).sort((a, b) => b.power - a.power); let sum = 0;
  for (let i = 0; i < NL; i++) { const s = all[i]; if (s) { uL.value[i].set(s.top.x, s.top.y + .22, s.top.z, s.power * (s === oldLit ? 1.05 : all.length > 10 ? .30 : .50)); sum += s.power; } else uL.value[i].w = 0; }
  const glow = clamp(sum / 8);
  uFill.value.set(.034, .022, .018).multiplyScalar(glow).add(new T.Vector3(.005, .008, .020));
  { const w = words[6].rise; pipes.forEach(p => (p.m.material.uniforms.uShow.value = clamp(1 - w * 2.2))); }
  cakeMat.uniforms.uMode.value += (clamp(words[6].rise * 1.4) - cakeMat.uniforms.uMode.value) * (1 - Math.exp(-dt * 6));
  bokeh.uT.value = abs; bokeh.uWide.value = Math.max(.62, aspect * 1.15); bokeh.uGain.value = .55 * (.5 + .5 * glow); sky.material.uniforms.uGain.value = .62;
  card.u.uCold.value = .55 + .25 * glow;
  toys.forEach((m, i) => { m.hop += dt; const h = m.hop < .9 ? Math.abs(Math.sin(m.hop / .45 * Math.PI)) * (m.hop < .45 ? 1.0 : .38) : 0, dance = 0; const sq = m.hop < .9 ? 1 - .16 * Math.cos(m.hop / .45 * Math.PI * 2) * Math.exp(-m.hop * 2.5) : 1; m.position.set(m.home.x, m.home.y + h + dance, m.home.z); m.rotation.set(0, -m.side * .42 + Math.sin(abs * .7 + i) * .05 + (m.hop < .9 ? Math.sin(m.hop * 7) * .5 * m.side : 0), Math.sin(abs * 1.1 + i * 2) * .025 + dance * .3 * Math.sin(abs * 2.7)); const s = homeView.toy ?? 1; m.scale.set((2 - sq) * s, sq * s, (2 - sq) * s); });
  homeCam(abs, crane);
}

let scene = null;
const enter = a => { if (act !== a) { act = a; size(); tune.reset(); } };
function frame(dt) {
  abs += dt; look.yaw += (look.ty - look.yaw) * (1 - Math.exp(-dt * 5)); look.pit += (look.tp - look.pit) * (1 - Math.exp(-dt * 5)); if (!drag) { const r = Math.exp(-dt * .9); look.spin *= r; look.ty = look.hx * .07 + look.spin; }
  let fade = 1, white = 0, grain = .06; if (mode === 'film') t += dt;
  if (mode === 'film' && t >= TM.end) goHome(false);
  const film = mode === 'film', S = t - TM.song, wish = mode === 'home' && party && party.t > WISH.photo && party.t < WISH.out + 1.5;
  enter(mode === 'wait' || wish || film && (t < TM.song || t >= TM.found) ? 'photo' : film ? 'y' : 'c');
  if (mode === 'wait' || film && t < TM.dark) {
    photoFrame(t, dt); grain = .075; fade = mode === 'wait' ? clamp(abs / 1.6) : 1 - span(t, TM.dark - .6, TM.dark - .05); if (film) white = .55 * Math.exp(-t * 7); run(pPhoto, main);
  } else if (film && t < TM.song) { const go = aloneFrame(t - TM.dark, TM.song - TM.dark); grain = .075; white = 1.1 * go ** 5; }
  else if (film && t < TM.years) { holeFrame(S, 3); white = .9 * Math.exp(-S * 4.5); fade = 1 - span(S, 2.45, 2.95); }
  else if (film && t < TM.found) { const k = t - TM.years; yearsFrame(k, TM.found - TM.years); white = .5 * span(k, 3.75, 4.1) ** 2; }
  else if (film && t < TM.now) { const k = t - TM.found; photoShot(k, 1e3); gateOver(k, k / 3); white = .5 * Math.exp(-k * 5); fade = 1 - span(k, 3.1, 3.4) * .85; }
  else if (film) {
    // face to face
    const k = t - TM.now, m = ease(span(t, TM.small, TM.small + 1.5)), tall = aspect < 1, wide = (tall ? 4.35 : Math.max(8.6, 4.45 * aspect)) * (1 - .10 * span(k, 0, 7.2)), out = TM.end - TM.now - .95;
    if (m < 1) meShot({ cam: eyeCam('me', wide), glow: .80 * clamp(k / .8), cold: .8, mirror: .045 * clamp(k / 1.2), lens: .38 * clamp(k / 1.4), thread: 1 });
    if (m > 0) {
      const to = m < 1 ? sideT : main, keep = main; if (m < 1) { sideT.setSize(W, H); main = sideT; }
      photoShot(k, out); pu.uCam.value.set(...eyeCam('small', wide)); pu.uPar.value.multiplyScalar(.6); run(pPhoto, main); main = keep;
      if (m < 1) { xu.a.value = flatT.texture; xu.k.value = m; run(pMelt, solidT.width === W ? solidT : (solidT.setSize(W, H), solidT)); shown = solidT; }
    }
    fade = 1 - span(k, out + .35, out + .9);
  } else if (wish) { fade = memory(party.t); partyFrame(dt); }
  else {
    if (scene !== 'c') { scene = 'c'; cake.add(sparks); }
    cam.aspect = aspect; cam.updateProjectionMatrix(); spM.uniforms.uScale.value = H / (2 * .2867); gl.setRenderTarget(main);
    homeT += dt; fade = homeT < 50 ? clamp(homeT * .8) : 1; partyFrame(dt); if (!party) wind *= Math.exp(-dt * 3);
    cakeFrame(t, dt, 1); stepSparks(dt); gl.setRenderTarget(main); gl.setClearColor(0, 1); gl.clear(); gl.render(cake, cam);
  }
  if (mode === 'film') {
    const l = LINES.find(([a, b]) => t >= a && t < b); say(l ? l[2] : null);
    // the date in the corner runs backwards, from this year to the day he was born
    if (t > TM.song - .2 && t < TM.found - .1) stamp(Math.round(mix(BD.year, BORN, ease(span(t, TM.years + .1, TM.found - .5))))); else stamp(null);
  }
  pFinal.u.uFade.value = fade; pFinal.u.uFlashW.value = white; pFinal.u.uGrain.value = grain; lens(abs, shown || main); shown = null;
}
let shown = null;

/* ------------------------------------------------------------------ hands on */
let drag = null; look.hx = 0;
addEventListener('pointermove', e => {
  const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
  if (mode === 'wait' && e.pointerType !== 'touch' && strikeT < 0) { const c = pu.uCam.value; match.held = true; match.tx = c.x + x * c.z; match.ty = c.y + y * c.z / aspect; }
  if (drag) { look.spin = clamp(drag.s - (e.clientX - drag.x) / innerWidth * 1.5, -.8, .8); look.ty = look.spin; if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag.moved = true; }
  else if (e.pointerType !== 'touch') { look.hx = x * 2; look.tp = y * .06; }
});
canvas.addEventListener('pointerdown', e => { if (mode === 'home') drag = { x: e.clientX, y: e.clientY, s: look.spin }; });
addEventListener('pointerup', e => {
  if (!drag) return; const d = drag; drag = null; if (d.moved || mode !== 'home') return;
  snd.start(); const v = new T.Vector3(); let hit = null;
  for (const m of toys) { v.set(m.position.x, m.position.y + 1.1, m.position.z).project(cam); const r = 1.35 / (homeView.d * .2867) * innerHeight / 2; if (Math.hypot((v.x + 1) / 2 * innerWidth - e.clientX, (1 - v.y) / 2 * innerHeight - e.clientY) < r) hit = m; }
  if (hit) { hit.hop = 0; snd.fx.light(0, hit.side < 0 ? 69 : 72); }
});
addEventListener('pointercancel', () => (drag = null));
canvas.addEventListener('click', () => { if (mode === 'wait' && ready) { snd.start(); strike(); } });
$('go').onclick = () => { snd.start(); strike(); };
$('skip').onclick = () => goHome(true);
$('blow').onclick = () => { snd.start(); blow(); };
$('again').onclick = () => { snd.start(); mode = 'wait'; scene = null; Object.assign(match, { x: 1010, y: 742, on: 1, held: false }); strikeT = -1; $('blow').disabled = false; say(null); begin(); };
$('snd').onclick = () => { snd.start(); const v = !snd.isOn(); snd.setOn(v); $('snd').setAttribute('aria-pressed', v); $('snd').setAttribute('aria-label', v ? 'Turn the sound off' : 'Turn the sound on'); $('waves').toggleAttribute('hidden', !v); $('mute').toggleAttribute('hidden', v); };
addEventListener('resize', size);
document.addEventListener('visibilitychange', () => snd.pause(document.hidden));

/* ------------------------------------------------------------------ roll */
let ready = false, auto, last = 0;
// Keeps the film smooth: fewer pixels when a device struggles, more when it has room to spare.
const tune = {
  a: [], tops: 0,
  reset() { this.a.length = 0; this.skip = 12; },
  add(ms) {
    if (this.skip-- > 0 || ms > 120) return; this.a.push(ms); if (this.a.length < 36) return;
    const m = this.a.sort((x, y) => x - y)[22], q = sharp[act]; this.a.length = 0;
    if (m > 37 && q > .5) { sharp[act] = Math.max(.5, q * (m > 60 ? .74 : .87)); if (this.up === act) this.tops++; this.up = null; }
    else if (m < 21 && q < 1 && this.tops < 2) { sharp[act] = Math.min(1, q * 1.15); this.up = act; }
    else return; size(); this.reset();
  },
};
function loop(n) {
  requestAnimationFrame(loop); const ms = n - last, dt = Math.min(.25, ms / 1000 || .016); last = n; if (document.hidden) return;
  frame(dt); tune.add(ms);
}
let bent = false;
async function warm() {                       // prepare the later scenes while the match is still burning
  try { for (const p of [pMe, pHole, pTime, pGate, pMelt]) await gl.compileAsync(p.s, flat); await gl.compileAsync(cake, cam); if (mode !== 'wait' || strikeT >= 0) return; run(pBend, bendT); bent = true; gl.setRenderTarget(solidT); gl.render(cake, cam); for (const p of [pMe, pHole, pTime, pGate]) run(p, sideT); gl.setRenderTarget(null); } catch (e) { /* they will be prepared when they appear */ }
}
async function boot() {
  try { [pu.tPhoto.value, pu.tPrint.value, pu.tDepth.value, mu.tMe.value, mu.tAux.value, mu.tCake.value, cu.tAtlas.value] = await Promise.all(['photo', 'print', 'depth', 'me', 'me-aux', 'cake', 'years'].map(n => load(`img/${n}.webp`))); } catch (e) { plain(); return; }
  await Promise.all(['50px Icing', '20px Stamp', '600 20px Sofia'].map(f => document.fonts.load(f, 'days 30'))).catch(() => { });
  size(); layout(); setRows(); snd.fetchSong('song.mp3'); ready = true; $('go').disabled = false;
  if (query.has('step')) { window.film = { sharp, bendT, gl, frame, begin, goHome, blow, set: x => { t = x; }, get t() { return t; }, TM, get mode() { return mode; }, get party() { return party; } }; frame(.02); document.title = 'ready'; return; }
  if (calm) { goHome(true); }
  else auto = setTimeout(() => strike(), 11000);        // starts by itself if nobody touches it
  tune.reset(); requestAnimationFrame(n => { last = n; loop(n); warm(); });
}
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); plain(); });
boot();
