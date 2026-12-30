// Q 版人物：以基本形狀合併成單一骨架網格，貼圖集上色，卡通光影＋描邊
import { gloveSet } from './glove.js';
import * as THREE from '../vendor/three.module.min.js';
import { AT, C, paintAtlas } from './art.js';
import { clamp, lerp, rad } from '../util.js';

const V3 = THREE.Vector3, M4 = THREE.Matrix4, Q = THREE.Quaternion;
export const J = { root: 0, spine: 1, head: 2, armL: 3, foreL: 4, handL: 5, armR: 6, foreR: 7, handR: 8, legL: 9, shinL: 10, footL: 11, legR: 12, shinR: 13, footR: 14 };
const REST = [[0, 0.58, 0], [0, 0.64, 0], [0, 1.05, 0], [0.25, 0.965, 0], [0.25, 0.765, 0], [0.25, 0.575, 0], [-0.25, 0.965, 0], [-0.25, 0.765, 0], [-0.25, 0.575, 0], [0.112, 0.56, 0], [0.112, 0.32, 0], [0.112, 0.085, 0], [-0.112, 0.56, 0], [-0.112, 0.32, 0], [-0.112, 0.085, 0]];
const PAR = [-1, 0, 1, 1, 3, 4, 1, 6, 7, 0, 9, 10, 0, 12, 13];
export const SH_Y = 0.965 - 0.64, UP = 0.2, FO = 0.19, HA = 0.045, THI = 0.24, SHI = 0.235, HIP = 0.02, ANK = 0.085;

// ── 幾何合併器 ─────────────────────────────
class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.b = []; this.f = []; this.i = []; }
  add(g, bone, uv, m = null, face = null) {
    if (m) g.applyMatrix4(m); const P = g.attributes.position, N = g.attributes.normal, off = this.p.length / 3, n = P.count, cell = typeof uv === 'number' ? cellUV(uv) : null, v = new V3(), nn = new V3(), src = g.userData.src, seen = src && [];
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i); nn.fromBufferAttribute(N, i); const [a, b, fc = 0] = cell || uv(v, nn, i, g); let k = -1;
      if (src) { const L = (seen[src[i]] ||= []); for (let j = 0; j < L.length; j += 4) if (L[j] === a && L[j + 1] === b && L[j + 2] === fc) k = L[j + 3]; if (k < 0) { k = this.p.length / 3; L.push(a, b, fc, k); } else { this.i.push(k); continue; } this.i.push(k); } // 拆開判斷過的三角形，相同的頂點合併回來
      this.p.push(v.x, v.y, v.z); this.n.push(nn.x, nn.y, nn.z); this.u.push(a, b); this.b.push(bone); this.f.push(fc); }
    if (src) return this;
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(off + g.index.getX(i)); else for (let i = 0; i < n; i++) this.i.push(off + i); return this;
  }
  build(skinned = true) {
    const g = new THREE.BufferGeometry(), n = this.b.length, N = new Int16Array(n * 4), U = new Uint16Array(n * 2), F = new Uint8Array(n * 4), B = (a, k, nm) => new THREE.BufferAttribute(a, k, nm); // 每個頂點 36 位元組（原本 56）
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) N[i * 4 + k] = Math.round(this.n[i * 3 + k] * 32767); for (let k = 0; k < 2; k++) U[i * 2 + k] = Math.round(clamp(this.u[i * 2 + k], 0, 1) * 65535); F[i * 4] = this.f[i]; }
    g.setAttribute('position', B(new Float32Array(this.p), 3)); g.setAttribute('normal', B(N, 4, true)); g.setAttribute('uv', B(U, 2, true)); g.setAttribute('aFace', B(F, 4)); g.setIndex(this.i);
    if (skinned) { const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = this.b[i]; sw[i * 4] = 255; } g.setAttribute('skinIndex', B(si, 4)); g.setAttribute('skinWeight', B(sw, 4, true)); }
    g.computeBoundingSphere(); g.boundingSphere.radius = 1.6; g.boundingSphere.center.set(0, 0.85, 0); return g;
  }
}
const split = (g) => { const q = g.toNonIndexed(); q.userData = { src: g.index.array }; return q; }; // 逐三角形換貼圖時先拆開，記住原本的頂點編號
const cellUV = (i) => { const [x, y, w, h] = AT.cell(i); return [(x + w / 2) / AT.W, (y + h / 2) / AT.H]; };
const T = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new M4().compose(new V3(x, y, z), new Q().setFromEuler(new THREE.Euler(rad(rx), rad(ry), rad(rz))), new V3(sx, sy, sz));
let DET = 1; // 幾何精細度（應援團與手機使用較低值）
const dn = (v, m) => Math.max(m, Math.round(v * DET));
const sph = (r, a = 14, b = 10, ...o) => new THREE.SphereGeometry(r, dn(a, 5), dn(b, 4), ...o);
const cyl = (r1, r2, h, s = 12, open = false) => new THREE.CylinderGeometry(r1, r2, h, dn(s, 5), 1, open);
const jersey = (y0, y1) => (v) => { const [X, Y, W, H] = AT.jersey; let a = Math.atan2(v.x, v.z); let u = (a - Math.PI / 2) / (Math.PI * 2); u -= Math.floor(u); return [(X + u * W) / AT.W, (Y + (1 - clamp((v.y - y0) / (y1 - y0), 0.004, 0.996)) * H) / AT.H]; };

function lathe(pts, seg = 22, zs = 0.8) { const g = new THREE.LatheGeometry(pts.map(([y, r]) => new THREE.Vector2(r, y)), seg, Math.PI / 2, Math.PI * 2); g.scale(1, 1, zs); g.computeVertexNormals(); return g; }
function limb(G, bone, x, y, len, r1, r2, cell, seg = 11) { G.add(cyl(r1, r2, len, seg, true), bone, cell, T(x, y - len / 2, 0)); }

function headGeo(G, hairStyle, fem) {
  const cy = 1.352, R = 0.305, S = [1.05, 1.0, 0.98], fx = (v) => [(AT.face(0)[0] + 96 + (v.x / (R * 1.05)) * 92) / AT.W, (AT.face(0)[1] + 96 - ((v.y - cy) / R) * 92) / AT.H, 1];
  const g = split(sph(R, 30, 22)); g.applyMatrix4(T(0, cy, 0, ...S)); const P = g.attributes.position, sk = cellUV(C.skin);
  G.add(g, J.head, (v, n, i) => { const t = Math.floor(i / 3) * 3; const z = (P.getZ(t) + P.getZ(t + 1) + P.getZ(t + 2)) / 3, y = (P.getY(t) + P.getY(t + 1) + P.getY(t + 2)) / 3; return z > 0.055 && y > cy - 0.285 ? fx(v) : [...sk, 0]; });
  for (const s of [-1, 1]) { G.add(sph(0.062, 10, 8), J.head, C.skin, T(s * 0.318, 1.325, -0.005, 0.55, 1, 0.8)); G.add(sph(0.03, 8, 6), J.head, C.skin2, T(s * 0.342, 1.325, 0.01, 0.5, 1, 0.8)); }
  G.add(sph(0.031, 9, 7), J.head, C.skin, T(0, 1.318, 0.298, 1.15, 0.9, 1));
  G.add(cyl(0.075, 0.09, 0.1, 12, true), J.spine, C.skin, T(0, 1.05, 0));
}
// 頭髮：style 0 短髮 1 平頭 2 旁分 3 長後髮 4 刺蝟 5 光頭 6 捲髮；女 10 馬尾 11 長髮 12 雙馬尾 13 鮑伯
function hairGeo(G, st, bone = J.head, top = false) {
  if (st === 5) return; if (top) return hairTop(G, st, bone); const cy = 1.352, R = st === 1 ? 0.313 : 0.325;
  const g = split(sph(R, 28, 20)); g.applyMatrix4(T(0, cy + 0.004, -0.006, 1.06, 1.02, 1.0)); const P = g.attributes.position, keep = [], NN = g.attributes.normal;
  const front = { 0: 1.5, 1: 1.52, 2: 1.475, 3: 1.49, 4: 1.51, 6: 1.485 }[st] ?? 1.475, low = { 1: 1.3, 3: 1.12, 11: 1.05, 13: 1.1, 10: 1.18, 12: 1.16 }[st] ?? 1.2;
  for (let t = 0; t < P.count; t += 3) { const x = (P.getX(t) + P.getX(t + 1) + P.getX(t + 2)) / 3, y = (P.getY(t) + P.getY(t + 1) + P.getY(t + 2)) / 3, z = (P.getZ(t) + P.getZ(t + 1) + P.getZ(t + 2)) / 3; const cut = st >= 10 ? front + Math.abs(x) * 0.12 * (x > 0 ? 1 : 0.2) - Math.max(0, Math.abs(x) - 0.2) * 2.2 : st === 2 ? front + (x > 0.05 ? 0.05 : -0.012) - Math.max(0, Math.abs(x) - 0.22) * 1.4 : front - Math.max(0, Math.abs(x) - 0.22) * 1.6; if (z > 0.05 ? y > cut : y > low + Math.max(0, z + 0.1) * 0.9) keep.push(t, t + 1, t + 2); }
  const q = new THREE.BufferGeometry(), a = [], b = []; q.userData = { src: keep.map((i) => g.userData.src[i]) }; for (const i of keep) { a.push(P.getX(i), P.getY(i), P.getZ(i)); b.push(NN.getX(i), NN.getY(i), NN.getZ(i)); } q.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(b, 3)); G.add(q, bone, C.hair);
  if (st !== 1) for (const s of [-1, 1]) G.add(sph(0.05, 8, 6), bone, C.hair, T(s * 0.318, st >= 10 ? 1.36 : 1.4, 0.06, 0.4, st >= 10 ? 2.3 : 1.3, 0.8));
  if (st >= 10) hairTail(G, st, bone);
}
function hairTop(G, st, bone) {
  if (st === 4) for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; G.add(new THREE.ConeGeometry(0.075, 0.16, 6), bone, C.hair, T(Math.sin(a) * 0.15, 1.655 + (i % 2) * 0.02, Math.cos(a) * 0.14, 1, 1, 1, Math.cos(a) * 38, 0, -Math.sin(a) * 38)); }
  if (st === 6) for (let i = 0; i < 20; i++) { const a = i * 2.4, y = i / 20, r = Math.sqrt(1 - y * y * 0.8) * 0.3; if (Math.cos(a) * r > 0.2 && y < 0.5) continue; G.add(sph(0.088, 8, 6), bone, i % 3 ? C.hair : C.hair2, T(Math.sin(a) * r * 1.02, 1.4 + y * 0.25, Math.cos(a) * r - 0.02)); }
  if (st === 0 || st === 2) for (let i = -2; i <= 2; i++) G.add(sph(0.075, 8, 6), bone, C.hair, T(i * 0.09 + (st === 2 ? -0.03 : 0), 1.565 - Math.abs(i) * 0.018, 0.235 - Math.abs(i) * 0.018, 0.95, 0.62, 0.7, 20, 0, i * 9));
}
function hairTail(G, st, bone) {
  if (st === 10) { G.add(sph(0.05, 8, 6), bone, C.trim, T(0, 1.55, -0.3)); G.add(sph(0.12, 12, 10), bone, C.hair, T(0, 1.42, -0.42, 0.86, 1.65, 0.8, 24)); G.add(sph(0.085, 10, 8), bone, C.hair2, T(0, 1.22, -0.45, 0.8, 1.5, 0.75, 8)); }
  if (st === 11) { G.add(sph(0.29, 18, 14), bone, C.hair, T(0, 1.17, -0.13, 1.02, 1.05, 0.62)); for (const s of [-1, 1]) G.add(sph(0.075, 9, 8), bone, C.hair, T(s * 0.29, 1.15, 0.05, 0.8, 2.4, 0.9)); }
  if (st === 12) for (const s of [-1, 1]) { G.add(sph(0.045, 8, 6), bone, C.trim, T(s * 0.33, 1.49, -0.08)); G.add(sph(0.1, 10, 8), bone, C.hair, T(s * 0.42, 1.32, -0.1, 0.85, 1.75, 0.85, 0, 0, s * 13)); G.add(sph(0.07, 9, 7), bone, C.hair2, T(s * 0.46, 1.13, -0.09, 0.8, 1.5, 0.8)); }
  if (st === 13) { G.add(sph(0.31, 20, 14), bone, C.hair, T(0, 1.24, -0.075, 1.07, 0.66, 0.86)); }
}
function capGeo(G, bone = 0, dy = 0) {
  const o = 0; dy += 0.05; const g = split(sph(0.332, 36, 16, 0, Math.PI * 2, 0, Math.PI * 0.5)); g.applyMatrix4(T(0, 1.385 + dy, -0.004, 1.05, 0.9, 1.03)); G.add(g, bone, badge(g, 1.425 + dy));
  G.add(new THREE.TorusGeometry(0.339, 0.013, 6, 30), bone, C.cap, T(0, 1.39 + dy, -0.004, 1.04, 1.02, 1, 90)); G.add(sph(0.026, 8, 6), bone, C.button, T(0, 1.684 + dy, -0.004, 1, 0.6, 1));
  // 帽簷
  const n = 14, m = 4, p = [], ix = []; const br = (k) => { for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = lerp(-1.12, 1.12, i / n), r0 = 0.325, len = 0.175 * Math.pow(Math.cos(a * 0.93), 0.7), r = r0 + (len * j) / m, x = Math.sin(a) * r * 1.03, z = Math.cos(a) * r * 1.02; p.push(x, 1.4 + dy - (j / m) * 0.012 - (x * x) * 0.26 * (0.35 + j / m) + k, z); } };
  br(0.012); br(-0.012); const w = m + 1, N = (n + 1) * w; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * w + j; ix.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); const b = a + N; ix.push(b, b + w, b + 1, b + 1, b + w, b + w + 1); } for (let i = 0; i < n; i++) { const a = i * w + m, b = a + N; ix.push(a, b, a + w, a + w, b, b + w); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); bg.setIndex(ix); bg.computeVertexNormals(); G.add(bg, bone, C.brim); return o;
}
// 帽徽貼片：以三角形為單位切換貼圖
function badge(g, yc) {
  const P = g.attributes.position, ok = []; for (let t = 0; t < P.count; t += 3) { let a = true; for (let k = 0; k < 3; k++) { const x = P.getX(t + k), y = P.getY(t + k), z = P.getZ(t + k), an = Math.atan2(x, z); if (Math.abs(an) > 0.5 || y < yc - 0.03 || y > yc + 0.225 || z < 0) a = false; } ok.push(a); }
  const c = cellUV(C.cap); return (v, n, i) => { if (!ok[(i / 3) | 0]) return c; const a = Math.atan2(v.x, v.z), y = v.y - yc; return [(AT.logo[0] + 64 + (a / 0.46) * 62) / AT.W, (AT.logo[1] + 64 - ((y - 0.098) / 0.115) * 60) / AT.H]; };
}
function helmetGeo(G, side, bone = 0) { // side：-1 右耳、1 左耳、0 兩側
  { const g = split(sph(0.35, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.5)); g.applyMatrix4(T(0, 1.418, -0.008, 1.03, 0.92, 1.03)); G.add(g, bone, badge(g, 1.462)); const h = sph(0.35, 28, 6, Math.PI * 0.98, Math.PI * 1.04, Math.PI * 0.48, Math.PI * 0.13); G.add(h, bone, C.cap, T(0, 1.418, -0.008, 1.03, 0.92, 1.03)); }
  for (const s of [-1, 1]) if (side === 0 || side === s) { G.add(sph(0.13, 14, 10), bone, C.cap, T(s * 0.318, 1.325, 0.0, 0.42, 1.05, 1.0)); G.add(sph(0.05, 8, 6), bone, C.black, T(s * 0.366, 1.31, 0.0, 0.3, 1, 1)); }
  G.add(cyl(0.36, 0.375, 0.022, 22, false), bone, C.brim, T(0, 1.437, 0.09, 0.93, 1, 0.98, 5));
}
// 捕手頭盔（面罩拿掉後還戴在頭上的部分）
function shellGeo(G, bone = 0) {
  G.add(sph(0.352, 26, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), bone, C.cap, T(0, 1.41, -0.02, 1.03, 0.93, 1.03)); G.add(sph(0.352, 24, 6, Math.PI * 0.98, Math.PI * 1.04, Math.PI * 0.48, Math.PI * 0.16), bone, C.cap, T(0, 1.41, -0.02, 1.03, 0.93, 1.03)); G.add(new THREE.TorusGeometry(0.36, 0.012, 6, 30), bone, C.gear2, T(0, 1.415, -0.02, 1.02, 1.02, 1, 90)); G.add(sph(0.035, 8, 6), bone, C.gear2, T(0, 1.737, -0.02, 1, 0.45, 1));
}
// 可以拿下來的面罩：鐵柵、額頭與兩頰的護墊、下巴墊、繞到後腦的束帶
function cageGeo(G, bone = 0, dz = 1) {
  const bar = (x1, y1, z1, x2, y2, z2, r = 0.012, col = C.metal) => { const a = new V3(x1, y1, z1), b = new V3(x2, y2, z2), d = b.clone().sub(a); G.add(cyl(r, r, d.length(), 6), bone, col, new M4().compose(a.add(b).multiplyScalar(0.5), new Q().setFromUnitVectors(new V3(0, 1, 0), d.normalize()), new V3(1, 1, 1))); };
  const pt = (a, y, r = 0.385) => [Math.sin(rad(a)) * r, y, Math.cos(rad(a)) * r]; const row = (y, w, r) => { for (let i = 0; i < 6; i++) bar(...pt(lerp(-w, w, i / 6), y, r), ...pt(lerp(-w, w, (i + 1) / 6), y, r)); };
  row(1.44, 58, 0.375); row(1.27, 62, 0.395); row(1.17, 52, 0.385); row(1.1, 38, 0.36); for (const a of [-24, 0, 24]) { bar(...pt(a, 1.27, 0.395), ...pt(a * 0.9, 1.1, 0.36)); } for (const a of [-58, 58]) bar(...pt(a, 1.44, 0.375), ...pt(a * 0.7, 1.1, 0.365));
  G.add(sph(0.06, 8, 6), bone, C.gear2, T(0, 1.075, 0.33, 1.7, 0.6, 0.6));
  for (let i = -4; i <= 4; i++) G.add(sph(0.036, 7, 5), bone, C.gear2, T(...pt(i * 12, 1.462, 0.372), 1.25, 0.8, 0.8, 0, i * 12)); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) G.add(sph(0.034, 7, 5), bone, C.gear2, T(...pt(s * (61 - i * i * 1.1), 1.42 - i * 0.07, 0.372), 0.85, 1.25, 0.8, 0, s * 58));
  const st = (y, i) => { const p = pt(58 + (244 * i) / 9, y - (0.02 + (1 - dz) * 0.1) * Math.sin((i / 9) * 3.14), 0.378); if (dz < 1) { p[2] = 0.2 + (p[2] - 0.2) * dz; p[0] *= 0.9; } return p; }; for (const y of [1.44, 1.3]) for (let i = 0; i < 9; i++) bar(...st(y, i), ...st(y, i + 1), 0.011, C.black); // 束帶；拿下來時鬆垮地縮回去
}
function bodyGeo(kind, L) {
  const G = new Geo(), fem = kind === 'cheer', w = 1;
  if (!fem) {
    G.add(sph(0.2, 16, 12), J.root, C.pants, T(0, 0.575, -0.002, 1.02, 0.8, 0.86)); G.add(cyl(0.186, 0.193, 0.046, 20, true), J.root, C.belt, T(0, 0.665, 0, 1.03, 1, 0.86)); G.add(new THREE.BoxGeometry(0.06, 0.04, 0.02), J.root, C.buckle, T(0, 0.665, 0.165));
    G.add(lathe([[0.63, 0.001], [0.632, 0.186], [0.7, 0.197], [0.8, 0.213], [0.9, 0.219], [0.97, 0.203], [1.02, 0.158], [1.055, 0.09]], 26, 0.84), J.spine, jersey(0.63, 1.055)); G.add(new THREE.TorusGeometry(0.095, 0.017, 6, 18), J.spine, C.collar, T(0, 1.044, 0.004, 1, 0.9, 1, 84));
  } else {
    G.add(sph(0.165, 16, 12), J.root, C.skirt, T(0, 0.58, 0, 1.04, 0.72, 0.9)); G.add(lathe([[0.63, 0.001], [0.632, 0.158], [0.7, 0.15], [0.78, 0.163], [0.88, 0.178], [0.96, 0.168], [1.015, 0.135], [1.05, 0.08]], 24, 0.84), J.spine, jersey(0.63, 1.05));
    // 百褶短裙
    const n = 28, p = [], ix = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, r = i % 2 ? 0.262 : 0.235; p.push(Math.sin(a) * 0.158, 0.668, Math.cos(a) * 0.14, Math.sin(a) * r, 0.475, Math.cos(a) * r * 0.92); } for (let i = 0; i < n; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); for (let i = 0; i < p.length / 3; i++) { const x = p[i * 3], z = p[i * 3 + 2], l = Math.hypot(x, z) || 1; g.attributes.normal.setXYZ(i, x / l, 0.35, z / l); } G.add(g, J.root, C.skirt); G.add(cyl(0.16, 0.162, 0.03, 20, true), J.root, C.trim, T(0, 0.665, 0, 1.02, 1, 0.9));
  }
  for (const s of [1, -1]) {
    const x = 0.25 * s, a = s > 0 ? J.armL : J.armR, f = a + 1, h = a + 2, l = s > 0 ? J.legL : J.legR, k = l + 1, ft = l + 2, q = fem ? 0.84 : 1;
    G.add(sph(0.098 * q, 12, 10), a, C.sleeve, T(x, 0.965, 0)); limb(G, a, x, 0.965, 0.128, 0.094 * q, 0.092 * q, C.sleeve); G.add(cyl(0.0945 * q, 0.0945 * q, 0.018, 12, true), a, C.trim, T(x, 0.838, 0)); limb(G, a, x, 0.83, 0.066, 0.07 * q, 0.067 * q, C.under);
    G.add(sph(0.068 * q, 10, 8), f, C.under, T(x, 0.765, 0)); limb(G, f, x, 0.765, 0.12, 0.066 * q, 0.06 * q, C.under); limb(G, f, x, 0.65, 0.075, 0.06 * q, 0.055 * q, C.skin); G.add(cyl(0.062 * q, 0.061 * q, 0.036, 12, true), f, C.band, T(x, 0.625, 0));
    if (fem) { for (let i = 0; i < 9; i++) { const b = i * 2.4, y = 1 - (i / 8) * 2, r = Math.sqrt(1 - y * y); G.add(new THREE.IcosahedronGeometry(0.07, 0), h, i % 2 ? C.pom : C.pom2, T(x + Math.cos(b) * r * 0.085, 0.525 + y * 0.085, Math.sin(b) * r * 0.085, 1, 1, 1, i * 40, i * 60)); } } else { G.add(sph(0.078, 12, 10), h, C.bg === undefined ? C.skin : C.skin, T(x, 0.535, 0, 0.92, 1, 0.82)); G.add(sph(0.031, 8, 6), h, C.skin, T(x - s * 0.02, 0.55, 0.064, 0.9, 1.25, 0.9)); }
    const lx = 0.112 * s; limb(G, l, lx, 0.56, 0.25, fem ? 0.092 : 0.112, fem ? 0.074 : 0.094, fem ? C.skin : C.pants); G.add(sph(fem ? 0.074 : 0.094, 11, 9), k, fem ? C.skin : C.pants, T(lx, 0.32, 0));
    if (fem) { limb(G, k, lx, 0.32, 0.12, 0.073, 0.07, C.skin); limb(G, k, lx, 0.2, 0.115, 0.074, 0.066, C.sock); G.add(cyl(0.0755, 0.075, 0.016, 12, true), k, C.sockT, T(lx, 0.196, 0)); }
    else if (L.socks) { limb(G, k, lx, 0.32, 0.07, 0.094, 0.092, C.pants); limb(G, k, lx, 0.25, 0.165, 0.08, 0.066, C.sock); G.add(cyl(0.081, 0.08, 0.016, 12, true), k, C.sockT, T(lx, 0.205, 0)); G.add(cyl(0.079, 0.078, 0.012, 12, true), k, C.sockT, T(lx, 0.178, 0)); }
    else { limb(G, k, lx, 0.32, 0.205, 0.094, 0.088, C.pants); limb(G, k, lx, 0.12, 0.04, 0.07, 0.068, C.sock); }
    G.add(sph(0.088, 14, 10), ft, C.shoe, T(lx, 0.068, 0.045, 0.98, 0.74, 1.62)); G.add(sph(0.09, 14, 8), ft, C.sole, T(lx, 0.032, 0.046, 1.0, 0.34, 1.66)); G.add(sph(0.05, 8, 6), ft, C.sockT, T(lx, 0.105, 0.035, 0.9, 0.5, 1));
    if (kind === 'catcher' || kind === 'pump') { const g2 = kind === 'pump' ? C.gear : C.gear2; if (kind === 'catcher') { G.add(sph(0.105, 12, 9), k, g2, T(lx, 0.325, 0.03, 1, 1.05, 0.9)); G.add(cyl(0.1, 0.09, 0.2, 12, false), k, g2, T(lx, 0.205, 0.022, 1, 1, 0.85)); G.add(cyl(0.103, 0.096, 0.03, 12, false), k, C.gear, T(lx, 0.255, 0.022, 1, 1, 0.86)); G.add(cyl(0.099, 0.093, 0.03, 12, false), k, C.gear, T(lx, 0.175, 0.022, 1, 1, 0.86)); G.add(sph(0.075, 10, 7), ft, g2, T(lx, 0.1, 0.075, 0.95, 0.6, 1.1)); } }
  }
  if (kind === 'catcher') { G.add(lathe([[0.645, 0.2], [0.7, 0.222], [0.8, 0.242], [0.92, 0.246], [0.985, 0.215], [1.02, 0.16]], 26, 0.9), J.spine, C.gear2, T(0, 0, 0.012)); for (const y of [0.7, 0.78, 0.86, 0.94]) G.add(new THREE.TorusGeometry(0.232, 0.013, 6, 24, Math.PI), J.spine, C.gear, T(0, y, 0.014, 1.02, 0.9, 1, 90)); }
  headGeo(G, L.hair, fem); hairGeo(G, fem ? 10 + ((L.hair || 0) % 4) : L.hair);
  return G;
}

// ── 共用快取 ─────────────────────────────
const gcache = new Map(); const cached = (k, f) => { if (!gcache.has(k)) gcache.set(k, f()); return gcache.get(k); };
let grad = null; export function toonRamp() { if (!grad) { const d = new Uint8Array([132, 186, 236, 255]); grad = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true; } return grad; }
export const shared = { rim: { value: 0.35 }, rimC: { value: new THREE.Color('#ffffff') }, clay: { value: new THREE.Color('#A9582F') }, turf: { value: new THREE.Color('#5E6A33') } };
// 球衣髒污：依站直時的身體位置決定髒在哪裡，動作怎麼變都跟著衣服走
// a 紅土、b 草皮與泥土；四個分量依序是：胸腹與前臂、膝蓋與大腿前側、右臀到右小腿外側、臀部與腿後側
export const newSoil = (s = 0) => ({ a: { value: new THREE.Vector4(0, 0, 0, 0) }, b: { value: new THREE.Vector4(0, 0, 0, 0) }, s: { value: (s * 7.31) % 61 } });
const SOIL = `uniform vec4 uDa, uDb; uniform float uDs; uniform vec3 uDk, uDg; varying vec3 vR;
float dh(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float dn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(dh(i),dh(i+vec3(1,0,0)),f.x),mix(dh(i+vec3(0,1,0)),dh(i+vec3(1,1,0)),f.x),f.y),mix(mix(dh(i+vec3(0,0,1)),dh(i+vec3(1,0,1)),f.x),mix(dh(i+vec3(0,1,1)),dh(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec2 dk(float a, vec3 q){ float n=dn(q)*.56+dn(q*2.6)*.29+dn(q*7.)*.15, t=.86-a*.62; return vec2(smoothstep(t,t+.2,n)*min(1.,a*3.)*(.62+.3*dn(q*1.7+9.)), smoothstep(t-.24,t+.12,n)*min(1.,a*2.)); }
vec3 soil(vec3 c){ vec3 p=vR; if(p.y>1.03) return c; float ax=abs(p.x), leg=1.-smoothstep(.54,.62,p.y), arm=smoothstep(.19,.23,ax)*smoothstep(.5,.56,p.y), fr=smoothstep(-.03,.08,p.z), kn=exp(-pow((p.y-.33)/.1,2.)); vec4 w;
 w.x=max(fr*(1.-leg)*(1.-arm)*smoothstep(1.03,.93,p.y),arm*smoothstep(.92,.76,p.y)*.95); w.y=leg*fr*(.42+.8*kn)*smoothstep(.05,.13,p.y);
 w.z=smoothstep(-.03,-.13,p.x)*(1.-arm)*max(leg,smoothstep(.8,.64,p.y))*(.45+.6*smoothstep(.1,-.05,p.z)); w.w=smoothstep(.04,-.07,p.z)*(1.-arm)*max(exp(-pow((p.y-.57)/.13,2.)),leg*.62);
 float e=dn(p*21.+uDs)*.5+.72, a=min(.9,dot(w,uDa)*e), b=min(.9,dot(w,uDb)*e); if(a+b<.02) return c; vec3 q=p*vec3(17.,8.5,17.)+uDs; vec2 k=dk(a,q); c=mix(c,mix(uDk,vec3(.62,.42,.27),.35),k.y*.42); c=mix(c,uDk,k.x); k=dk(b,q+23.7); c=mix(c,uDg*1.25,k.y*.3); return mix(c,uDg,k.x*.86); }
`;
export function toon(o = {}, soil = null) {
  const m = new THREE.MeshToonMaterial({ gradientMap: toonRamp(), ...o }); m.onBeforeCompile = (s) => { s.uniforms.uFace = m.userData.uFace || (m.userData.uFace = { value: 0 }); s.uniforms.uRim = shared.rim; s.uniforms.uRimC = shared.rimC; s.uniforms.uFlash = m.userData.uFlash || (m.userData.uFlash = { value: 0 });
    s.vertexShader = 'attribute float aFace; uniform float uFace;\n' + oneBone(s.vertexShader).replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv.x += aFace * uFace * 0.1875;\n#endif');
    s.fragmentShader = 'uniform float uRim; uniform vec3 uRimC; uniform float uFlash;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'float rm = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);\n outgoingLight += uRimC * smoothstep(0.35, 0.75, rm) * uRim * (diffuseColor.rgb * 0.7 + 0.15); outgoingLight = mix(outgoingLight, vec3(1.0), uFlash);\n#include <opaque_fragment>');
    if (soil) { Object.assign(s.uniforms, { uDa: soil.a, uDb: soil.b, uDs: soil.s, uDk: shared.clay, uDg: shared.turf }); s.vertexShader = 'varying vec3 vR;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vR = position;'); s.fragmentShader = SOIL + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if (dot(uDa + uDb, vec4(1.0)) > 0.01) diffuseColor.rgb = soil(diffuseColor.rgb);'); } };
  m.customProgramCacheKey = () => (soil ? 'toon1s' : 'toon1'); return m;
}
// 每個頂點只跟一根骨頭走：骨架矩陣只取一次，不必四根混合
export const oneBone = (v) => v.replace('#include <skinbase_vertex>', '#ifdef USE_SKINNING\n mat4 boneMatX = getBoneMatrix(skinIndex.x);\n#endif').replace('#include <skinnormal_vertex>', '#ifdef USE_SKINNING\n objectNormal = mat3(bindMatrixInverse) * (mat3(boneMatX) * (mat3(bindMatrix) * objectNormal));\n#endif\n/*skn*/').replace('#include <skinning_vertex>', '#ifdef USE_SKINNING\n transformed = (bindMatrixInverse * (boneMatX * (bindMatrix * vec4(transformed, 1.0)))).xyz;\n#endif\n/*skv*/');
// 描邊：有骨架的（身體、帽子）與沒有骨架的（手套、球棒）各用一份材質，每格不必來回切換著色程式
let gloveM = null; const outM = [null, null]; export function outlineMat(skin = false) {
  const k = skin ? 1 : 0; if (outM[k]) return outM[k]; const m = (outM[k] = new THREE.MeshBasicMaterial({ color: '#1a1420', side: THREE.BackSide, fog: true }));
  m.onBeforeCompile = (s) => { s.vertexShader = oneBone(s.vertexShader).replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifndef USE_SKINNING\n transformed += normalize(normal) * 0.0135;\n#endif').replace('/*skv*/', '#ifdef USE_SKINNING\n transformed += normalize(objectNormal) * 0.0135;\n#endif'); }; return m;
}
const atDet = (det, f) => { const o = DET; DET = det; const g = f(); DET = o; return g; };
export const bodyG = (kind, L, det = 1) => cached(`b_${kind}_${L.hair}_${L.socks}_${det}`, () => atDet(det, () => bodyGeo(kind, L).build()));
// 頭上的東西：'cap' 帽子、'helmL/R' 打擊頭盔、'mask' 頭盔＋面罩、'shell' 只有頭盔、'cage' 只有面罩、'ht?' 沒戴帽子時的頭頂頭髮
const HATS = { cap: (G, b) => capGeo(G, b), helmL: (G, b) => helmetGeo(G, 1, b), helmR: (G, b) => helmetGeo(G, -1, b), mask: (G, b) => { shellGeo(G, b); cageGeo(G, b); }, shell: shellGeo, cage: (G, b) => cageGeo(G, b, 0.32) };
const hatInto = (G, n, b) => (n.startsWith('ht') ? hairGeo(G, +n.slice(2), b, true) : HATS[n](G, b)); const hatG = (n, det) => cached(`h_${n}_${det}`, () => atDet(det, () => { const G = new Geo(); hatInto(G, n, J.head); return G.build(); }));
// 遠處用的簡化模型在背景慢慢準備，每格最多做一個，不會卡頓
const todo = []; export const prepLod = () => { todo.shift()?.(); }; const gready = (k) => gcache.has(k), lodDet = (det, n) => (n ? Math.min(det, n > 1 ? 0.4 : 0.62) : det);
export const partG = (n) => cached('p_' + n, () => { const G = new Geo(); hatInto(G, n, 0); const g = G.build(false); g.translate(0, -1.05, 0); g.computeBoundingSphere(); return g; });
export function batGeo() { return cached('bat', () => { const p = [[0, 0.001], [0, 0.03], [0.02, 0.031], [0.035, 0.017], [0.25, 0.0175], [0.45, 0.027], [0.62, 0.0375], [0.84, 0.0385], [0.875, 0.032], [0.885, 0.001]]; const g = new THREE.LatheGeometry(p.map(([y, r]) => new THREE.Vector2(r * 1.15, y)), 14); const c = []; for (let i = 0; i < g.attributes.position.count; i++) { const y = g.attributes.position.getY(i); const k = y < 0.3 ? [0.1, 0.1, 0.12] : [1, 1, 1]; c.push(...k); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g; }); }
export const BAT_C = ['#D9AE6E', '#2A1D18', '#B87A3A', '#1C2A44', '#9C2E26'];

export const PN = 54; // 姿勢欄位數
const RCH = (THI + SHI) * 0.996, _h = new V3(), _u = new V3(), _w = new V3(), _x = new V3(), _y = new V3(), _z = new V3(), _g = new V3(), _d = new V3(), _hc = new V3(), _tc = new V3(), _bc = new V3(), _e = new THREE.Euler(), _qf = new Q(), _m2 = new M4();
// ── 人體關節極限（度）。頭轉不夠時由胸口、骨盆幫忙轉，視線方向不變 ──
export const LIM = { headY: 74, headUp: 52, headDn: 48, headR: 34, spY: 46, spF: 72, spB: 26, spR: 32, hipF: 122, hipE: 28, hipA: 48, hipAd: 24, hipR: 42, knee: 142, dorsi: 32, plantar: 52, footY: 68, elbow: 0.128, armI: 96, armE: 104 };
// 目標在正後方附近時，頭維持原本那一側，不會左右甩
const side = (z, a, keep = 0) => { a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) > 2.2 && z.s && Math.sign(a) !== z.s) a += z.s * 6.28318; else if (!keep) z.s = Math.sign(a) || 1; return a; };
const LP = new Float32Array(PN), soft = (v, lo, hi) => { const w = 8; if (v > hi - w) { const e = v - hi + w; return hi - w + w * (1 - Math.exp(-e / w)); } if (v < lo + w) { const e = lo + w - v; return lo + w - w * (1 - Math.exp(-e / w)); } return v; };
export function limitPose(P, lx = 0, ly = 0, m = 1, air = false) {
  const Q2 = LP; Q2.set(P); const dg = 57.29578, hy = P[10] + ly * m * dg, hc = soft(hy, -LIM.headY, LIM.headY); let ex = hy - hc; Q2[10] = hc - ly * m * dg; Q2[7] += ex * 0.55; const sc = soft(Q2[7], -LIM.spY, LIM.spY); ex = Q2[7] - sc; Q2[7] = sc; Q2[1] += ex;
  const hp = P[9] + lx * dg, hq = soft(hp, -LIM.headUp, LIM.headDn); Q2[9] = hq - lx * dg; Q2[11] = soft(P[11], -LIM.headR, LIM.headR); Q2[6] = soft(P[6], -LIM.spB, LIM.spF); Q2[8] = soft(P[8], -LIM.spR, LIM.spR);
  for (const [i, s] of [[18, 1], [23, -1]]) { Q2[i] = clamp(P[i], -LIM.hipF, LIM.hipE); Q2[i + 1] = clamp(P[i + 1], -LIM.hipR, LIM.hipR); const z = clamp(P[i + 2] * s, -LIM.hipAd, LIM.hipA); Q2[i + 2] = z * s; Q2[i + 3] = clamp(P[i + 3], 0, LIM.knee); Q2[i + 4] = clamp(P[i + 4], -LIM.dorsi, LIM.plantar); }  return Q2;
}
const _v = new V3(), _v2 = new V3(), _q = new Q(), _q2 = new Q(), _m = new M4(), DOWN = new V3(0, -1, 0);
// 手肘候選位置：繞一圈取樣
const NS = 18, SA = Array.from({ length: NS }, (_, i) => ((i - NS / 2) / NS) * Math.PI * 2), SX = Float64Array.from(SA, Math.cos), SY = Float64Array.from(SA, Math.sin), SO = Uint8Array.from(SA.map((_, i) => i).sort((a, b) => Math.abs(a - NS / 2) - Math.abs(b - NS / 2))), CO = new Float32Array(NS), IA = rad(LIM.armI), EA = rad(LIM.armE);
// 肩關節：上臂不能往後、往內過頭；上臂內外旋有極限；手肘不會埋進身體
function reachIn(X, y, z, lim) { // X 朝自己那側為正
  if (X < lim + 0.06) { const e = lim + 0.06 - X; X = lim + 0.06 - 0.06 * (1 - Math.exp(-e / 0.06)); } const h = clamp((0.62 - y) / 0.16, 0, 1) * clamp((y + 0.1) / 0.12, 0, 1); if (z > -0.08 && h > 0) { const q = X / 0.268, zm = 0.268 * Math.sqrt(Math.max(0, 1 - q * q)) * h * clamp((z + 0.08) / 0.1, 0, 1); if (z < zm + 0.03) { const e = zm + 0.03 - z; z = zm + 0.03 * Math.exp(-e / 0.03); } } RI[0] = X; RI[1] = z;
}
const RI = [0, 0];
function shoulder(sg, ux, uy, uz, fx, fy, fz) {
  let v = 0; const zm = uy < -0.7 ? -0.8 : uy > 0 ? -0.42 : lerp(-0.8, -0.42, (uy + 0.7) / 0.7); if (uz < zm) v += (zm - uz) * 3.2; const la = ux * sg, xm = uz > 0.25 ? -0.62 : -0.12; if (la < xm) v += (xm - la) * 2.4;
  const ex = 0.25 * sg + ux * UP, ey = uy * UP, ez = uz * UP; if (ey < 0.08) { const r = h2(ex, ez * 1.1); if (r < 0.25) v += (0.25 - r) * 9; }
  const k = uy > 0.35 ? clamp(1 - (uy - 0.35) / 0.5, 0, 1) : 1; if (k > 0) { // 參考方向：手臂下垂時，前臂朝前＝0，往內為內旋
    const q = 1 / Math.max(0.06, 1 - uy), ax = -ux * uz * q, ay = uz, az = 1 - uz * uz * q, bx = -sg * (1 - ux * ux * q), by = -sg * ux, bz = sg * ux * uz * q; const c = fx * ax + fy * ay + fz * az, t = fx * bx + fy * by + fz * bz, m = h2(c, t), a = Math.atan2(t, c); const e = a > IA ? a - IA : a < -EA ? -EA - a : 0; v += e * 1.5 * Math.min(1, m * 1.6) * k; } return v;
}
// 前臂：掌心要朝向 want.n，需要的旋轉超過極限就加分
function forearm(sg, ux, uy, uz, fx, fy, fz, w) {
  _x.set(ux, uy, uz); _y.set(fx, fy, fz); palmN(sg, _x, _y, _z); const q = w.n, c = q.dot(_z), rx = (fy * _z.z - fz * _z.y) * sg, ry = (fz * _z.x - fx * _z.z) * sg, rz = (fx * _z.y - fy * _z.x) * sg, t = q.x * rx + q.y * ry + q.z * rz, a = Math.abs(Math.atan2(t, c)), m = h2(c, t), b = Math.acos(clamp(w.f.x * fx + w.f.y * fy + w.f.z * fz, -1, 1)); return Math.max(0, a - 1.45) * 0.9 * Math.min(1, m * 1.5) + Math.max(0, b - 0.9) * 0.7;
}
// 拇指朝上（前臂中立）時的掌心方向：由上臂與前臂的平面決定，手臂接近伸直時改用上臂方向推算
function palmN(sg, u, f, out) {
  const q = 1 / Math.max(0.06, 1 - u.y), bx = -sg * (1 - u.x * u.x * q), by = -sg * u.x, bz = sg * u.x * u.z * q; let x = (u.y * f.z - u.z * f.y) * sg, y = (u.z * f.x - u.x * f.z) * sg, z = (u.x * f.y - u.y * f.x) * sg; const l = h3(x, y, z), k = clamp((l - 0.12) / 0.3, 0, 1), i = l > 1e-4 ? k / l : 0; x = x * i + bx * (1 - k); y = y * i + by * (1 - k); z = z * i + bz * (1 - k); const d = x * f.x + y * f.y + z * f.z; out.set(x - d * f.x, y - d * f.y, z - d * f.z); if (out.lengthSq() < 1e-4) out.set(-sg, 0, 0); return out.normalize();
}
// 只留下某些骨頭的三角形，頂點資料共用
const subs = new WeakMap(); function partOf(g, k) { const M = subs.get(g) || {}; subs.set(g, M); if (M[k]) return M[k]; const S = g.attributes.skinIndex.array, I = g.index.array, ix = [], ok = k === 'arms' ? (b) => b >= J.foreL && b <= J.handR && b !== J.armR : (b) => b !== J.head; for (let t = 0; t < I.length; t += 3) if (ok(S[I[t] * 4])) ix.push(I[t], I[t + 1], I[t + 2]); const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(ix); q.boundingSphere = g.boundingSphere; return (M[k] = q); }
const GDET = [1, 0.6, 0.4], BSPH = new THREE.Sphere(new V3(0, 0.95, 0), 2.1), h2 = (a, b) => Math.sqrt(a * a + b * b), h3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);
export class Chibi {
  constructor(o) {
    const { look, kind = 'player', team = 0, home = true, num = '', name = '', texK = 0.5, outline = true, head = 'cap', scale = 1 } = o;
    this.o = o; this.kind = kind; this.group = new THREE.Group(); this.inner = new THREE.Group(); this.group.add(this.inner);
    const tex = new THREE.CanvasTexture(paintAtlas({ look, k: texK, kind: kind === 'pump' ? 'ump' : kind === 'catcher' ? 'player' : kind, team, home, num, name })); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; this.tex = tex;
    this.soil = o.soil || null; this.mat = toon({ map: tex }, this.soil); this.bones = REST.map((p, i) => { const b = new THREE.Bone(); const q = PAR[i] >= 0 ? REST[PAR[i]] : [0, 0, 0]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); return b; }); PAR.forEach((p, i) => p >= 0 && this.bones[p].add(this.bones[i]));
    this.inner.add(this.bones[0]); this.inner.updateMatrixWorld(true); this.skel = new THREE.Skeleton(this.bones); const g = bodyG(kind, look, o.det ?? 1); this.ld = 0;
    this.mesh = this.skin(g, this.mat); this.mesh.castShadow = !!o.shadow; if (outline) this.out = this.skin(g, outlineMat(true));
    this.inner.scale.set(look.w ?? 1, look.h ?? 1, look.w ?? 1); this.group.scale.setScalar(scale); this.S = scale; this.setHead(head);
    this.pose = new Float32Array(PN); this.lookAt = null; this.lx = this.ly = 0; this.face(0);
  }
  skin(g, m) { const s = new THREE.SkinnedMesh(g, m); s.boundingSphere = BSPH; s.bind(this.skel, new M4()); this.inner.add(s); return s; } // 自己給外接球：鏡頭外的人不畫、也不算骨架
  setHead(n) {
    if (this.headN === n) return; this.headN = n; const hs = this.o.look.hair; if (!n && this.kind !== 'cheer' && (hs === 0 || hs === 2 || hs === 4 || hs === 6)) n = 'ht' + hs; this.hatN = n; for (const k of ['hat', 'hatO']) if (this[k]) this[k].visible = false; if (!n) return; const g = hatG(n, lodDet(this.o.det ?? 1, this.ld));
    if (!this.hat0) { this.hat0 = this.skin(g, this.mat); this.hat0.castShadow = !!this.o.shadow; if (this.out) this.hatO0 = this.skin(g, outlineMat(true)); } this.hat = this.hat0; this.hatO = this.hatO0; this.hat.geometry = g; if (this.hatO) this.hatO.geometry = g; this.syncOut();
  }
  // 依畫面上的大小換模型：0 近看 1 中距離 2 很遠（不畫描邊）
  lod(n) {
    if (n === this.ld) return; const d = lodDet(this.o.det ?? 1, n), L = this.o.look, bk = `b_${this.kind}_${L.hair}_${L.socks}_${d}`, hk = this.hatN && `h_${this.hatN}_${d}`;
    if (!gready(bk) || (hk && !gready(hk))) { if (this.wait !== n) { this.wait = n; if (!gready(bk)) todo.push(() => bodyG(this.kind, L, d)); if (hk && !gready(hk)) todo.push(() => hatG(this.hatN || 'cap', d)); } return; }
    this.wait = null; this.ld = n; this.body(bodyG(this.kind, L, d)); if (hk) { const h = hatG(this.hatN, d); this.hat.geometry = h; if (this.hatO) this.hatO.geometry = h; } if (this.glove) this.gloveG(); this.syncOut();
  }
  // 第一人稱：鏡頭在自己頭裡，頭不畫。'body' 看得到自己的身體、'arms' 只留兩隻手
  own(v) { if (this.fv === v) return; this.fv = v; this.body(this.bg || this.mesh.geometry); this.syncOut(); }
  body(g) { this.bg = g; const q = this.fv ? partOf(g, this.fv) : g; this.mesh.geometry = q; if (this.out) this.out.geometry = q; }
  outline(v) { if (this.oV !== v) { this.oV = v; this.syncOut(); } }
  syncOut() { const v = this.oV !== false && this.ld < 2; if (this.out) this.out.visible = v; if (this.hat) this.hat.visible = !!this.hatN && !this.fv; if (this.hatO) this.hatO.visible = v && !!this.hatN && !this.fv; if (this.glove?.children[1]) this.glove.children[1].visible = v; }
  // 脫帽致意時拿在右手的帽子
  capHand(on) { if (!!this.capH === !!on) return; if (!on) { this.bones[J.handR].remove(this.capH); this.capH = null; return; } const g = partG('cap'), G = (this.capH = new THREE.Group()), q = new THREE.Group(); q.add(new THREE.Mesh(g, this.mat)); if (this.out) q.add(new THREE.Mesh(g, outlineMat())); q.position.set(0, -0.44, 0); G.add(q); G.position.set(0, -0.1, 0.05); G.rotation.set(rad(-100), 0, 0); G.scale.setScalar(0.8); this.bones[J.handR].add(G); }
  setGlove(on, side = 'L', ci = 0, kind = 'i') {
    if (this.glove) { this.glove.parent.scale.setScalar(1); this.glove.parent.remove(this.glove); this.glove = null; } if (!on) return; this.gCi = ci % 6; const { g, o } = gloveSet(kind, this.gCi, GDET[this.ld]), m = (gloveM ||= new THREE.MeshPhongMaterial({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide, shininess: 22, specular: '#4a3c2c' })), sx = side === 'R' ? -1 : 1; this.glove = new THREE.Group(); const a = new THREE.Mesh(g, m); a.scale.x = sx; a.castShadow = !!this.o?.shadow; this.glove.add(a);
    if (this.out) { const b = new THREE.Mesh(o, outlineMat()); b.scale.x = sx; this.glove.add(b); } const hb = this.bones[side === 'L' ? J.handL : J.handR]; hb.scale.setScalar(0.4); this.glove.scale.setScalar(2.5); hb.add(this.glove); // 手伸進手套裡，不會從球袋冒出來
    this.gSide = side; this.gKind = kind; this.syncOut();
  }
  gloveG() { const { g, o } = gloveSet(this.gKind, this.gCi, GDET[this.ld]), [a, b] = this.glove.children; a.geometry = g; if (b) b.geometry = o; }
  setBat(on, ci = 0) { if (!on) { if (this.bat) this.bat.visible = false; this.hasBat = false; return; } if (!this.bat) { this.bat = new THREE.Group(); const m = toon({ color: BAT_C[ci % 5], vertexColors: true }); this.bat.add(new THREE.Mesh(batGeo(), m)); if (this.out) this.bat.add(new THREE.Mesh(batGeo(), outlineMat())); this.inner.add(this.bat); } this.bat.visible = true; this.hasBat = true; }
  face(i) { const u = this.mat.userData.uFace || (this.mat.userData.uFace = { value: 0 }); u.value = i; this.fx = i; }
  // 依目前 pose 陣列設定骨架。P 欄位見 anim.js
  apply(P0, { bat = false, mirror = 1, air = false } = {}) {
    const gz = this.gz, lx = gz ? clamp(-gz.p, -1, 0.9) - rad(P0[9] + P0[6]) * 0.8 : this.lx, ly = gz ? clamp(side(gz, gz.y - this.group.rotation.y - rad(P0[1] + P0[7]) * mirror), -2, 2) - rad(P0[10]) * mirror : this.ly; if (gz) { this.lx = lx; this.ly = ly; } /* 重播要用 */ const P = limitPose(P0, lx, ly, mirror, air), B = this.bones, r = rad, m = mirror; const L = m === 1 ? 1 : -1; const rx = r(P[0]), ry = r(P[1]) * m, rz = r(P[2]) * m;
    const tL = m === 1 ? 18 : 23, tR = m === 1 ? 23 : 18; const legH = (i) => { const a = rx + r(P[i]), z = r(P[i + 2]); return HIP + THI * Math.cos(a) * Math.cos(z) + SHI * Math.cos(a + r(P[i + 3])) * Math.cos(z * 0.6) + ANK; };
    const gy = air ? 0.58 : Math.max(legH(18), legH(23)); B[0].position.set(P[3] * m, gy + P[4], P[5]); B[0].rotation.set(rx, ry, rz, 'YXZ');
    B[1].rotation.set(r(P[6]), r(P[7]) * m, r(P[8]) * m, 'YXZ'); B[2].rotation.set(r(P[9]) + lx, r(P[10]) * m + ly, r(P[11]) * m, 'YXZ'); if (gz) this.gazeTo(gz);
    const leg = (b, i) => { B[b].rotation.set(r(P[i]), r(P[i + 1]) * m, r(P[i + 2]) * m, 'YXZ'); B[b + 1].rotation.set(r(P[i + 3]), 0, 0); B[b + 2].rotation.set(r(P[i + 4]), 0, 0); }; leg(J.legL, tL); leg(J.legR, tR);
    const w = P[36]; if (w > 0.002) this.plant(P, w, m, air);
    B[0].updateMatrix(); B[1].updateMatrix(); B[2].updateMatrix(); _m.multiplyMatrices(B[0].matrix, B[1].matrix);
    // 頭、胸、腹的碰撞球（人物座標），球棒與手不會穿進身體
    const hr = this.headN && this.headN[0] === 'h' && this.headN[1] === 'e' ? 0.365 : 0.325; _hc.set(0, 0.302, 0).applyMatrix4(B[2].matrix);
    if (bat && this.bat) { // P[28..30] 握把位置、P[31..33] 棒頭方向（人物座標）
      _g.set(P[28] * m, P[29], P[30]); _d.set(P[31] * m, P[32], P[33]).normalize(); _tc.set(0, 0.25, 0).applyMatrix4(_m); _bc.set(0, 0.05, 0).applyMatrix4(_m); _w.copy(_hc).applyMatrix4(_m); _m2.copy(_m).invert(); for (let k = 0; k < 3; k++) { if (k < 2) { this.clear(_w, hr + 0.05, 0); this.clear(_tc, 0.245, 0.1); this.clear(_bc, 0.235, 0.1); } _g.applyMatrix4(_m2); reachIn(_g.x * m, _g.y, _g.z, -0.2); _g.x = RI[0] * m; _g.z = RI[1]; if (P[50] < 0.4) { reachIn(-_g.x * m, _g.y, _g.z, -0.24); _g.x = -RI[0] * m; _g.z = RI[1]; } _g.applyMatrix4(_m); }
      // 手構得到的範圍：太遠就把握把拉回來，手不會離開球棒
      _m2.copy(_m).invert(); for (let k = 0; k < 2; k++) for (const [sx, s, on] of [[0.25 * m, 0.055, P[52] < 0.4], [-0.25 * m, P[51] || 0.165, P[50] < 0.4]]) { if (!on) continue; _u.set(sx, SH_Y, 0).applyMatrix4(_m); _y.copy(_g).addScaledVector(_d, s).sub(_u); const q = _y.length(); if (q > 0.55) _g.addScaledVector(_y, (0.55 - q) / q); }
      this.bat.position.copy(_g); this.bat.quaternion.setFromUnitVectors(_v2.set(0, 1, 0), _d); const lo = m === 1 ? 'L' : 'R', hi = m === 1 ? 'R' : 'L'; _m2.copy(_m).invert(); const p1 = _x.copy(_g).addScaledVector(_d, 0.055).applyMatrix4(_m2); if (P[52] > 0.002) p1.lerp(_y.set(P[12] * m, P[13] + SH_Y, P[14]), P[52]); this.ik(lo, p1.x, p1.y - SH_Y, p1.z, P[34], P[48]); const p2 = _x.copy(_g).addScaledVector(_d, P[51] || 0.165).applyMatrix4(_m2), o = P[50]; if (o > 0.002) { const k = m === 1 ? 15 : 12; _y.set(P[15] * m, P[16] + SH_Y, P[17]);  p2.lerp(_y, o); } this.ik(hi, p2.x, p2.y - SH_Y, p2.z, P[35], P[49]);
    } else { const a = m === 1 ? 12 : 15, b = m === 1 ? 15 : 12; this.hand('L', P[a] * L, P[a + 1], P[a + 2], P[m === 1 ? 34 : 35], P[m === 1 ? 48 : 49], hr); this.hand('R', P[b] * L, P[b + 1], P[b + 2], P[m === 1 ? 35 : 34], P[m === 1 ? 49 : 48], hr); }
    if (this.glove && this.arm) this.wrist(this.gSide, this.arm[this.gSide].n, this.arm[this.gSide].f, this.glove.quaternion, 20);
  }
  // 第一人稱：頭直接轉到視線方向（世界座標的方位與俯仰），超過頸部極限就停在極限
  gazeTo(gz) { const z = gz; const B = this.bones; _q.copy(B[0].quaternion).multiply(B[1].quaternion).invert().multiply(_q2.setFromEuler(_e.set(-z.p, z.y - this.group.rotation.y, 0, 'YXZ'))); _e.setFromQuaternion(_q, 'YXZ'); B[2].rotation.set(clamp(_e.x, -rad(66), rad(LIM.headDn + 8)), clamp(side(gz, _e.y, 1), -rad(LIM.headY + 4), rad(LIM.headY + 4)), clamp(_e.z, -rad(LIM.headR), rad(LIM.headR)), 'YXZ'); }
  // 手的目標若落在頭或軀幹裡，推到表面再伸手
  hand(s, x, y, z, sw, ez, hr, want = null) {
    y += SH_Y; let dx = x - _hc.x, dy = y - _hc.y, dz = z - _hc.z, d = h3(dx, dy, dz), R = hr + 0.045; if (d < R) { if (d < 0.02) { dz = 1; d = 1; } const k = R / d; x = _hc.x + dx * k; y = _hc.y + dy * k; z = _hc.z + dz * k; }
    if (y < 0.36 && y > -0.06) { d = h2(x, z); if (d < 0.225) { if (d < 0.02) { x = 0; z = 0.225; } else { const k = 0.225 / d; x *= k; z *= k; } } } { const g = s === 'L' ? 1 : -1; reachIn(x * g, y, z, -0.15); x = RI[0] * g; z = RI[1]; } this.ik(s, x, y - SH_Y, z, sw, ez, want);
  }
  // 球棒避開一顆碰撞球：握把退一點、棒身轉開
  clear(c, R, s0) {
    const LB = 0.885; let t = clamp((c.x - _g.x) * _d.x + (c.y - _g.y) * _d.y + (c.z - _g.z) * _d.z, 0, LB); _u.copy(_g).addScaledVector(_d, t).sub(c); let n = _u.length(); if (n >= R) return; if (n < 0.02) { _u.set(0, 0, 1); n = 1; } const pen = R - Math.min(n, R); _u.multiplyScalar(1 / n); if (t < 0.2 + s0) { _g.addScaledVector(_u, pen); return; }
    _y.copy(_g).addScaledVector(_d, t).addScaledVector(_u, pen); _g.addScaledVector(_u, pen * 0.4); _d.copy(_y).sub(_g).normalize();
  }
  // 腳掌定位：給腳的落點，反推大腿與膝蓋；腳踩住地面，骨盆高度自動不超過腿長
  plant(P, w, m, air) {
    const B = this.bones, r = rad, qp = B[0].quaternion, S = [[J.legL, m === 1 ? 38 : 43, 0.112], [J.legR, m === 1 ? 43 : 38, -0.112]]; let y = P[37]; const f = []; const py0 = Math.atan2(2 * (qp.w * qp.y + qp.x * qp.z), 1 - 2 * (qp.y * qp.y + qp.x * qp.x)); for (const [, i] of S) { const kw = P[i === 38 ? 52 : 53], lift = this.heel?.[i] || 0; if (kw < 0.5) { let d = P[i + 3] * m - py0 * 57.29578; d -= Math.round(d / 360) * 360; const c = clamp(d, -LIM.footY, LIM.footY); P[i + 3] = (py0 * 57.29578 + c) * m; } if (lift > 0.5 && P[i + 4] >= 0) P[i + 4] = Math.max(P[i + 4], Math.min(LIM.plantar, P[i + 4] * 0.4 + lift)); }
    for (const [, i, hx] of S) { const pt = r(P[i + 4]), kw = P[i === 38 ? 52 : 53], fx = P[i] * m, fy = ANK + P[i + 1] + (pt > 0 ? 0.1 * Math.sin(pt) : 0.05 * Math.sin(-pt)) * (1 - kw), fz = P[i + 2], h = new V3(hx, -0.02, 0).applyQuaternion(qp), a = B[0].position.x + h.x - fx, b = B[0].position.z + h.z - fz; f.push([fx, fy, fz, h]); y = Math.min(y, fy + Math.sqrt(Math.max(0.03, RCH * RCH - a * a - b * b)) - h.y); }
    B[0].position.y = lerp(B[0].position.y, y + P[4], w);
    S.forEach(([b, i], k) => {
      const [fx, fy, fz, h] = f[k]; _h.set(fx - B[0].position.x - h.x, fy - B[0].position.y - h.y, fz - B[0].position.z - h.z); const d = clamp(_h.length(), 0.06, RCH); _h.normalize(); const yaw = r(P[i + 3]) * m, py = Math.atan2(2 * (qp.w * qp.y + qp.x * qp.z), 1 - 2 * (qp.y * qp.y + qp.x * qp.x)), dy = Math.atan2(Math.sin(py - yaw), Math.cos(py - yaw)), ky = yaw + dy * 0.3; _z.set(Math.sin(ky), 0.15, Math.cos(ky)); { const kw = P[i === 38 ? 52 : 53]; if (kw > 0.001) _z.set(lerp(_z.x, Math.sin(yaw) * 0.35, kw), lerp(0.15, -1, kw), lerp(_z.z, 0.35, kw)); } /* 單膝跪：膝蓋朝下著地 */ _z.addScaledVector(_h, -_z.dot(_h)); if (_z.lengthSq() < 1e-4) _z.set(0, 1, 0).addScaledVector(_h, -_h.y); _z.normalize();
      const a = Math.acos(clamp((THI * THI + d * d - SHI * SHI) / (2 * THI * d), -1, 1)); _u.copy(_h).multiplyScalar(Math.cos(a)).addScaledVector(_z, Math.sin(a)); _y.copy(_u).negate(); _z.addScaledVector(_u, -_z.dot(_u)).normalize(); _x.crossVectors(_y, _z); _qf.setFromRotationMatrix(_m2.makeBasis(_x, _y, _z)); const kn = Math.PI - Math.acos(clamp((THI * THI + SHI * SHI - d * d) / (2 * THI * SHI), -1, 1));
      _q.copy(qp).invert().multiply(_qf); B[b].quaternion.slerp(_q, w); const k0 = lerp(B[b + 1].rotation.x, kn, w); B[b + 1].rotation.set(k0, 0, 0); _q2.copy(qp).multiply(B[b].quaternion).multiply(B[b + 1].quaternion); { _v.set(0, 1, 0).applyQuaternion(_q2); const fw = _v.x * Math.sin(yaw) + _v.z * Math.cos(yaw), lean = Math.atan2(fw, _v.y) * 57.29578, h = (this.heel ||= { 38: 0, 43: 0 }); const want = P[i === 38 ? 52 : 53] > 0.4 ? 0 : clamp(lean - LIM.dorsi, 0, 46); h[i] += (want - h[i]) * 0.5; } _q2.invert(); _q.setFromEuler(_e.set(r(P[i + 4]), yaw, 0, 'YXZ')); _q2.multiply(_q); B[b + 2].quaternion.slerp(_q2, w);
    });
  }
  // 兩段式手臂 IK（目標為胸口座標，原點在兩肩中央）。手肘可以繞「肩到手」的軸轉一圈，挑最自然、不超過肩關節活動範圍的位置
  // want：希望的掌心方向 n 與指尖方向 f（戴手套接球時用），會一併考慮前臂旋轉的極限
  ik(s, x, y, z, sw = 0, fz = 0, want = null) {
    const sg = s === 'L' ? 1 : -1, b = s === 'L' ? J.armL : J.armR, B = this.bones; let dx = x - 0.25 * sg, dy = y, dz = z; let d = h3(dx, dy, dz); const l1 = UP, l2 = FO + HA, mx = l1 + l2, st = clamp(d / mx, 1, 1.32), n = d || 1; dx /= n; dy /= n; dz /= n; if (d < 1e-3) { dx = 0; dy = -1; dz = 0; } d = clamp(d, LIM.elbow, mx * 0.999);
    const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca); // 手肘方向：預設向下、向外、向後
    _v.set(sg * 0.55 + sw * 0.01 * sg, -0.75, -0.5 + fz); const dot = _v.x * dx + _v.y * dy + _v.z * dz; _v.x -= dot * dx; _v.y -= dot * dy; _v.z -= dot * dz; if (_v.lengthSq() < 1e-4) { _v.set(0, 0, -1); const q = -dz; _v.x -= q * dx; _v.y -= q * dy; _v.z -= q * dz; } _v.normalize();
    const K0 = (this.elb ||= { L: new V3(), R: new V3() })[s], hp = !LIM.raw && K0.lengthSq() > 0.5; let kx = 0, ky = 0, kz = 0; if (hp) { const q = K0.x * dx + K0.y * dy + K0.z * dz; kx = K0.x - q * dx; ky = K0.y - q * dy; kz = K0.z - q * dz; const l = h3(kx, ky, kz); if (l < 0.2) kx = ky = kz = 0; else { kx /= l; ky /= l; kz /= l; } } const px = _v.x, py = _v.y, pz = _v.z, qx = dy * pz - dz * py, qy = dz * px - dx * pz, qz = dx * py - dy * px; let mn = 1e9; if (sa > 0.02 && !LIM.raw) {
      for (let q = 0; q < NS; q++) { const i = SO[q], c = SX[i], t = SY[i], e0 = (1 - c) * 0.34; if (e0 > mn + 0.5) { CO[i] = 99; continue; } /* 離預設方向太遠，不可能入選，不用算 */ const ox = px * c + qx * t, oy = py * c + qy * t, oz = pz * c + qz * t, ux = dx * ca + ox * sa, uy = dy * ca + oy * sa, uz = dz * ca + oz * sa, fx = (dx * d - ux * l1) / l2, fy = (dy * d - uy * l1) / l2, f2 = (dz * d - uz * l1) / l2; const v = e0 + shoulder(sg, ux, uy, uz, fx, fy, f2) + (want ? forearm(sg, ux, uy, uz, fx, fy, f2, want) : 0) + (hp ? (1 - ox * kx - oy * ky - oz * kz) * 0.16 : 0); CO[i] = v; if (v < mn) mn = v; }
      let ax = 0, ay = 0, az = 0; for (let i = 0; i < NS; i++) { const e = CO[i] - mn; if (e > 0.5) continue; const w = Math.exp(-e * 26), c = SX[i], t = SY[i]; ax += (px * c + qx * t) * w; ay += (py * c + qy * t) * w; az += (pz * c + qz * t) * w; } _v.set(ax, ay, az); if (_v.lengthSq() < 1e-3) _v.set(px, py, pz); _v.normalize(); if (hp && kx * kx + ky * ky + kz * kz > 0.5) { const c = clamp(_v.x * kx + _v.y * ky + _v.z * kz, -1, 1); if (c < 0.82) { /* 一格最多轉約 35 度，手肘不會瞬間翻面 */ let tx = _v.x - c * kx, ty = _v.y - c * ky, tz = _v.z - c * kz, l = h3(tx, ty, tz); if (l < 1e-3) { tx = qx; ty = qy; tz = qz; l = 1; } _v.set(kx * 0.82 + (tx / l) * 0.572, ky * 0.82 + (ty / l) * 0.572, kz * 0.82 + (tz / l) * 0.572); } } } K0.copy(_v);
    const ux = dx * ca + _v.x * sa, uy = dy * ca + _v.y * sa, uz = dz * ca + _v.z * sa, A = (this.arm ||= { L: { u: new V3(), f: new V3(), n: new V3() }, R: { u: new V3(), f: new V3(), n: new V3() } })[s];
    _q.setFromUnitVectors(DOWN, _v2.set(ux, uy, uz)); B[b].quaternion.copy(_q); A.u.set(ux, uy, uz); A.f.set(dx * d - ux * l1, dy * d - uy * l1, dz * d - uz * l1).normalize(); _v2.copy(A.f).applyQuaternion(_q2.copy(_q).invert()); B[b + 1].quaternion.setFromUnitVectors(DOWN, _v2); B[b + 1].position.y = -UP * st; B[b + 2].position.y = -FO * st;
    // 手腕中立位置：拇指朝上時的掌心方向，手掌跟著前臂轉
    palmN(sg, A.u, A.f, A.n); _q2.copy(_q).multiply(B[b + 1].quaternion).invert(); _x.crossVectors(A.n, A.f).multiplyScalar(sg).applyQuaternion(_q2); B[b + 2].quaternion.setFromAxisAngle(_y.set(0, 1, 0), Math.atan2(_x.x, _x.z));
  }
  // 手腕：給想要的掌心方向 n 與指尖方向 f（胸口座標），收進前臂旋轉與手腕彎折的極限，回傳手套在手骨底下的旋轉
  wrist(s, n, f, out, bend = 58, pro = 88, sup = 92) {
    const A = this.arm?.[s]; if (!A) return out.identity(); const sg = s === 'L' ? 1 : -1; _x.copy(f).normalize(); const an = Math.acos(clamp(_x.dot(A.f), -1, 1)), lim = rad(bend); if (an > lim) { _y.copy(_x).addScaledVector(A.f, -_x.dot(A.f)); if (_y.lengthSq() < 1e-5) _y.copy(A.n); _y.normalize(); _x.copy(A.f).multiplyScalar(Math.cos(lim)).addScaledVector(_y, Math.sin(lim)); }
    _q.setFromUnitVectors(A.f, _x); _y.copy(A.n).applyQuaternion(_q); _z.crossVectors(_x, _y).multiplyScalar(sg); /* _y 中立掌心、_z 前臂外旋（掌心朝上）方向 */ const c = n.dot(_y), t = n.dot(_z); let a = Math.atan2(t, c); a = clamp(a, -rad(pro), rad(sup)); if (h2(c, t) < 0.08) a = 0; _y.multiplyScalar(Math.cos(a)).addScaledVector(_z, Math.sin(a)); // 掌心
    _z.copy(_y); _y.copy(_x).negate(); _x.crossVectors(_y, _z); _q.setFromRotationMatrix(_m2.makeBasis(_x, _y, _z)); const b = s === 'L' ? J.armL : J.armR, B = this.bones; _q2.copy(B[b].quaternion).multiply(B[b + 1].quaternion).multiply(B[b + 2].quaternion).invert(); return out.copy(_q2).multiply(_q);
  }
  lookTo(wx, wy, wz, k = 0.25) { // 頭部注視
    const g = this.group, dx = wx - g.position.x, dz = wz - g.position.z, yaw = Math.atan2(dx, dz) - g.rotation.y - rad(this.pose[1] + this.pose[7]) * (this.mir || 1); let a = Math.atan2(Math.sin(yaw), Math.cos(yaw)); a = clamp(a, -1.15, 1.15); const d = h2(dx, dz) || 1, p = clamp(-Math.atan2(wy - 1.35 * this.S, d), -0.75, 0.5); this.ly += (a - rad(this.pose[10]) * (this.mir || 1) - this.ly) * k; this.lx += (p - rad(this.pose[9] + this.pose[6]) * 0.8 - this.lx) * k;
  }
  dispose() { this.tex.dispose(); this.mat.dispose(); this.skel.dispose(); this.group.parent?.remove(this.group); }
}
export { Geo, sph, cyl, T, cellUV, shoulder };
