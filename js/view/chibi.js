// Q 版人物：以基本形狀合併成單一骨架網格，貼圖集上色，卡通光影＋描邊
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
    if (m) g.applyMatrix4(m); const P = g.attributes.position, N = g.attributes.normal, off = this.p.length / 3, n = P.count, cell = typeof uv === 'number' ? cellUV(uv) : null, v = new V3(), nn = new V3();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i); nn.fromBufferAttribute(N, i); this.p.push(v.x, v.y, v.z); this.n.push(nn.x, nn.y, nn.z); const [a, b, fc = 0] = cell || uv(v, nn, i, g); this.u.push(a, b); this.b.push(bone); this.f.push(fc); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(off + g.index.getX(i)); else for (let i = 0; i < n; i++) this.i.push(off + i); return this;
  }
  build(skinned = true) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(this.f, 1)); g.setIndex(this.i);
    if (skinned) { const n = this.b.length, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = this.b[i]; sw[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); }
    g.computeBoundingSphere(); g.boundingSphere.radius = 1.6; g.boundingSphere.center.set(0, 0.85, 0); return g;
  }
}
const cellUV = (i) => { const [x, y, w, h] = AT.cell(i); return [(x + w / 2) / AT.W, (y + h / 2) / AT.H]; };
const T = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new M4().compose(new V3(x, y, z), new Q().setFromEuler(new THREE.Euler(rad(rx), rad(ry), rad(rz))), new V3(sx, sy, sz));
let DET = 1; // 幾何精細度（應援團與手機使用較低值）
export const setDetail = (v) => { DET = v; };
const dn = (v, m) => Math.max(m, Math.round(v * DET));
const sph = (r, a = 14, b = 10, ...o) => new THREE.SphereGeometry(r, dn(a, 5), dn(b, 4), ...o);
const cyl = (r1, r2, h, s = 12, open = false) => new THREE.CylinderGeometry(r1, r2, h, dn(s, 5), 1, open);
const jersey = (y0, y1) => (v) => { const [X, Y, W, H] = AT.jersey; let a = Math.atan2(v.x, v.z); let u = (a - Math.PI / 2) / (Math.PI * 2); u -= Math.floor(u); return [(X + u * W) / AT.W, (Y + (1 - clamp((v.y - y0) / (y1 - y0), 0.004, 0.996)) * H) / AT.H]; };

function lathe(pts, seg = 22, zs = 0.8) { const g = new THREE.LatheGeometry(pts.map(([y, r]) => new THREE.Vector2(r, y)), seg, Math.PI / 2, Math.PI * 2); g.scale(1, 1, zs); g.computeVertexNormals(); return g; }
function limb(G, bone, x, y, len, r1, r2, cell, seg = 11) { G.add(cyl(r1, r2, len, seg, true), bone, cell, T(x, y - len / 2, 0)); }

function headGeo(G, hairStyle, fem) {
  const cy = 1.352, R = 0.305, S = [1.05, 1.0, 0.98], fx = (v) => [(AT.face(0)[0] + 96 + (v.x / (R * 1.05)) * 92) / AT.W, (AT.face(0)[1] + 96 - ((v.y - cy) / R) * 92) / AT.H, 1];
  const g = sph(R, 30, 22).toNonIndexed(); g.applyMatrix4(T(0, cy, 0, ...S)); const P = g.attributes.position, sk = cellUV(C.skin);
  G.add(g, J.head, (v, n, i) => { const t = Math.floor(i / 3) * 3; const z = (P.getZ(t) + P.getZ(t + 1) + P.getZ(t + 2)) / 3, y = (P.getY(t) + P.getY(t + 1) + P.getY(t + 2)) / 3; return z > 0.055 && y > cy - 0.285 ? fx(v) : [...sk, 0]; });
  for (const s of [-1, 1]) { G.add(sph(0.062, 10, 8), J.head, C.skin, T(s * 0.318, 1.325, -0.005, 0.55, 1, 0.8)); G.add(sph(0.03, 8, 6), J.head, C.skin2, T(s * 0.342, 1.325, 0.01, 0.5, 1, 0.8)); }
  G.add(sph(0.031, 9, 7), J.head, C.skin, T(0, 1.318, 0.298, 1.15, 0.9, 1));
  G.add(cyl(0.075, 0.09, 0.1, 12, true), J.spine, C.skin, T(0, 1.05, 0));
}
// 頭髮：style 0 短髮 1 平頭 2 旁分 3 長後髮 4 刺蝟 5 光頭 6 捲髮；女 10 馬尾 11 長髮 12 雙馬尾 13 鮑伯
function hairGeo(G, st, bone = J.head, top = false) {
  if (st === 5) return; if (top) return hairTop(G, st, bone); const cy = 1.352, R = st === 1 ? 0.313 : 0.325;
  const g = sph(R, 28, 20).toNonIndexed(); g.applyMatrix4(T(0, cy + 0.004, -0.006, 1.06, 1.02, 1.0)); const P = g.attributes.position, keep = [], NN = g.attributes.normal;
  const front = { 0: 1.5, 1: 1.52, 2: 1.475, 3: 1.49, 4: 1.51, 6: 1.485 }[st] ?? 1.475, low = { 1: 1.3, 3: 1.12, 11: 1.05, 13: 1.1, 10: 1.18, 12: 1.16 }[st] ?? 1.2;
  for (let t = 0; t < P.count; t += 3) { const x = (P.getX(t) + P.getX(t + 1) + P.getX(t + 2)) / 3, y = (P.getY(t) + P.getY(t + 1) + P.getY(t + 2)) / 3, z = (P.getZ(t) + P.getZ(t + 1) + P.getZ(t + 2)) / 3; const cut = st >= 10 ? front + Math.abs(x) * 0.12 * (x > 0 ? 1 : 0.2) - Math.max(0, Math.abs(x) - 0.2) * 2.2 : st === 2 ? front + (x > 0.05 ? 0.05 : -0.012) - Math.max(0, Math.abs(x) - 0.22) * 1.4 : front - Math.max(0, Math.abs(x) - 0.22) * 1.6; if (z > 0.05 ? y > cut : y > low + Math.max(0, z + 0.1) * 0.9) keep.push(t, t + 1, t + 2); }
  const q = new THREE.BufferGeometry(), a = [], b = []; for (const i of keep) { a.push(P.getX(i), P.getY(i), P.getZ(i)); b.push(NN.getX(i), NN.getY(i), NN.getZ(i)); } q.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(b, 3)); G.add(q, bone, C.hair);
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
  const o = 0; dy += 0.05; const g = sph(0.332, 36, 16, 0, Math.PI * 2, 0, Math.PI * 0.5).toNonIndexed(); g.applyMatrix4(T(0, 1.385 + dy, -0.004, 1.05, 0.9, 1.03)); G.add(g, bone, badge(g, 1.425 + dy));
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
  { const g = sph(0.35, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.5).toNonIndexed(); g.applyMatrix4(T(0, 1.418, -0.008, 1.03, 0.92, 1.03)); G.add(g, bone, badge(g, 1.462)); const h = sph(0.35, 28, 6, Math.PI * 0.98, Math.PI * 1.04, Math.PI * 0.48, Math.PI * 0.13); G.add(h, bone, C.cap, T(0, 1.418, -0.008, 1.03, 0.92, 1.03)); }
  for (const s of [-1, 1]) if (side === 0 || side === s) { G.add(sph(0.13, 14, 10), bone, C.cap, T(s * 0.318, 1.325, 0.0, 0.42, 1.05, 1.0)); G.add(sph(0.05, 8, 6), bone, C.black, T(s * 0.366, 1.31, 0.0, 0.3, 1, 1)); }
  G.add(cyl(0.36, 0.375, 0.022, 22, false), bone, C.brim, T(0, 1.437, 0.09, 0.93, 1, 0.98, 5));
}
function maskGeo(G, bone = 0) {
  G.add(sph(0.352, 26, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), bone, C.cap, T(0, 1.41, -0.02, 1.03, 0.93, 1.03)); G.add(sph(0.352, 24, 6, Math.PI * 0.98, Math.PI * 1.04, Math.PI * 0.48, Math.PI * 0.16), bone, C.cap, T(0, 1.41, -0.02, 1.03, 0.93, 1.03));
  const bar = (x1, y1, z1, x2, y2, z2, r = 0.012) => { const a = new V3(x1, y1, z1), b = new V3(x2, y2, z2), d = b.clone().sub(a); G.add(cyl(r, r, d.length(), 6), bone, C.metal, new M4().compose(a.add(b).multiplyScalar(0.5), new Q().setFromUnitVectors(new V3(0, 1, 0), d.normalize()), new V3(1, 1, 1))); };
  const pt = (a, y, r = 0.385) => [Math.sin(rad(a)) * r, y, Math.cos(rad(a)) * r]; const row = (y, w, r) => { for (let i = 0; i < 6; i++) bar(...pt(lerp(-w, w, i / 6), y, r), ...pt(lerp(-w, w, (i + 1) / 6), y, r)); };
  row(1.44, 58, 0.375); row(1.27, 62, 0.395); row(1.17, 52, 0.385); row(1.1, 38, 0.36); for (const a of [-24, 0, 24]) { bar(...pt(a, 1.27, 0.395), ...pt(a * 0.9, 1.1, 0.36)); } for (const a of [-58, 58]) bar(...pt(a, 1.44, 0.375), ...pt(a * 0.7, 1.1, 0.365));
  G.add(sph(0.06, 8, 6), bone, C.gear2, T(0, 1.075, 0.33, 1.7, 0.6, 0.6)); 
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
export const shared = { rim: { value: 0.35 }, rimC: { value: new THREE.Color('#ffffff') } };
export function toon(o = {}) {
  const m = new THREE.MeshToonMaterial({ gradientMap: toonRamp(), ...o }); m.onBeforeCompile = (s) => { s.uniforms.uFace = m.userData.uFace || (m.userData.uFace = { value: 0 }); s.uniforms.uRim = shared.rim; s.uniforms.uRimC = shared.rimC; s.uniforms.uFlash = m.userData.uFlash || (m.userData.uFlash = { value: 0 });
    s.vertexShader = 'attribute float aFace; uniform float uFace;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv.x += aFace * uFace * 0.1875;\n#endif');
    s.fragmentShader = 'uniform float uRim; uniform vec3 uRimC; uniform float uFlash;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'float rm = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);\n outgoingLight += uRimC * smoothstep(0.35, 0.75, rm) * uRim * (diffuseColor.rgb * 0.7 + 0.15); outgoingLight = mix(outgoingLight, vec3(1.0), uFlash);\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'toon1'; return m;
}
let outM = null; export function outlineMat() {
  if (outM) return outM; outM = new THREE.MeshBasicMaterial({ color: '#1a1420', side: THREE.BackSide, fog: true });
  outM.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifndef USE_SKINNING\n transformed += normalize(normal) * 0.0135;\n#endif').replace('#include <skinning_vertex>', '#include <skinning_vertex>\n#ifdef USE_SKINNING\n transformed += normalize(objectNormal) * 0.0135;\n#endif'); }; return outM;
}
export const bodyG = (kind, L, det = 1) => cached(`b_${kind}_${L.hair}_${L.socks}_${det}`, () => { const o = DET; DET = det; const g = bodyGeo(kind, L).build(); DET = o; return g; });
const partG = (n) => cached('p_' + n, () => { const G = new Geo(); if (n === 'cap') capGeo(G); if (n === 'helmL') helmetGeo(G, 1); if (n === 'helmR') helmetGeo(G, -1); if (n === 'mask') maskGeo(G); if (n.startsWith('ht')) hairGeo(G, +n.slice(2), 0, true); const g = G.build(false); g.translate(0, -1.05, 0); g.computeBoundingSphere(); return g; });
export function batGeo() { return cached('bat', () => { const p = [[0, 0.001], [0, 0.03], [0.02, 0.031], [0.035, 0.017], [0.25, 0.0175], [0.45, 0.027], [0.62, 0.0375], [0.84, 0.0385], [0.875, 0.032], [0.885, 0.001]]; const g = new THREE.LatheGeometry(p.map(([y, r]) => new THREE.Vector2(r * 1.15, y)), 14); const c = []; for (let i = 0; i < g.attributes.position.count; i++) { const y = g.attributes.position.getY(i); const k = y < 0.3 ? [0.1, 0.1, 0.12] : [1, 1, 1]; c.push(...k); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g; }); }
export function gloveGeo(kind = 'f') { return cached('glove' + kind, () => { const G = new Geo(), c = 0; const k = kind === 'c' ? 1.18 : 1; G.add(sph(0.1 * k, 14, 10), 0, c, T(0, -0.075, 0.012, 1.02, 1.12, 0.52)); if (kind === 'c') G.add(new THREE.TorusGeometry(0.105, 0.032, 8, 18), 0, c, T(0, -0.085, 0.02, 1.05, 1.15, 1)); else { for (let i = 0; i < 4; i++) G.add(sph(0.036, 9, 7), 0, c, T(-0.06 + i * 0.038, -0.168 - (i === 1 || i === 2 ? 0.016 : 0), 0.02, 0.9, 1.7, 0.9)); G.add(sph(0.038, 9, 7), 0, c, T(0.09, -0.09, 0.042, 0.9, 1.75, 0.9, 0, 0, 28)); G.add(sph(0.05, 8, 6), 0, c, T(0.05, -0.145, 0.035, 1, 1, 0.35)); } G.add(cyl(0.062, 0.066, 0.05, 12, true), 0, c, T(0, 0.012, 0)); return G.build(false); }); }
export const GLOVE_C = ['#8A4B22', '#1E1C22', '#C98A3C', '#B23A2A', '#274C9A', '#5B3418'], BAT_C = ['#D9AE6E', '#2A1D18', '#B87A3A', '#1C2A44', '#9C2E26'];

export const PN = 52; // 姿勢欄位數
const RCH = (THI + SHI) * 0.996, _h = new V3(), _u = new V3(), _w = new V3(), _x = new V3(), _y = new V3(), _z = new V3(), _g = new V3(), _d = new V3(), _hc = new V3(), _tc = new V3(), _bc = new V3(), _e = new THREE.Euler(), _qf = new Q(), _m2 = new M4();
const _v = new V3(), _v2 = new V3(), _q = new Q(), _q2 = new Q(), _m = new M4(), DOWN = new V3(0, -1, 0);
export class Chibi {
  constructor(o) {
    const { look, kind = 'player', team = 0, home = true, num = '', name = '', texK = 0.5, outline = true, head = 'cap', scale = 1 } = o;
    this.o = o; this.kind = kind; this.group = new THREE.Group(); this.inner = new THREE.Group(); this.group.add(this.inner);
    const tex = new THREE.CanvasTexture(paintAtlas({ look, k: texK, kind: kind === 'pump' ? 'ump' : kind === 'catcher' ? 'player' : kind, team, home, num, name })); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; this.tex = tex;
    this.mat = toon({ map: tex }); this.bones = REST.map((p, i) => { const b = new THREE.Bone(); const q = PAR[i] >= 0 ? REST[PAR[i]] : [0, 0, 0]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); return b; }); PAR.forEach((p, i) => p >= 0 && this.bones[p].add(this.bones[i]));
    this.inner.add(this.bones[0]); this.inner.updateMatrixWorld(true); const sk = (this.skel = new THREE.Skeleton(this.bones)); const g = bodyG(kind, look, o.det ?? 1);
    const mk = (m) => { const s = new THREE.SkinnedMesh(g, m); s.bind(sk, new M4()); s.frustumCulled = false; this.inner.add(s); return s; }; this.mesh = mk(this.mat); this.mesh.castShadow = !!o.shadow; if (outline) this.out = mk(outlineMat());
    this.inner.scale.set(look.w ?? 1, look.h ?? 1, look.w ?? 1); this.group.scale.setScalar(scale); this.S = scale; this.setHead(head);
    this.pose = new Float32Array(PN); this.lookAt = null; this.lx = this.ly = 0; this.face(0);
  }
  setHead(n) { if (this.headN === n) return; this.headN = n; const hs = this.o.look.hair; if (!n && this.kind !== 'cheer' && (hs === 0 || hs === 2 || hs === 4 || hs === 6)) n = 'ht' + hs; if (this.hat) { this.bones[J.head].remove(this.hat); this.hat = null; } if (this.hatO) { this.bones[J.head].remove(this.hatO); this.hatO = null; } if (!n) return; const g = partG(n); this.hat = new THREE.Mesh(g, this.mat); this.hat.castShadow = !!this.o.shadow; this.bones[J.head].add(this.hat); if (this.out) { this.hatO = new THREE.Mesh(g, outlineMat()); this.bones[J.head].add(this.hatO); } }
  // 脫帽致意時拿在右手的帽子
  capHand(on) { if (!!this.capH === !!on) return; if (!on) { this.bones[J.handR].remove(this.capH); this.capH = null; return; } const g = partG('cap'), G = (this.capH = new THREE.Group()), q = new THREE.Group(); q.add(new THREE.Mesh(g, this.mat)); if (this.out) q.add(new THREE.Mesh(g, outlineMat())); q.position.set(0, -0.44, 0); G.add(q); G.position.set(0, -0.1, 0.05); G.rotation.set(rad(-100), 0, 0); G.scale.setScalar(0.8); this.bones[J.handR].add(G); }
  setGlove(on, side = 'L', ci = 0, kind = 'f') { if (this.glove) { this.glove.parent.remove(this.glove); this.glove = null; } if (!on) return; const g = gloveGeo(kind), m = toon({ color: GLOVE_C[ci % 6] }); this.glove = new THREE.Group(); const a = new THREE.Mesh(g, m); if (side === 'R') a.scale.x = -1; this.glove.add(a); if (this.out) { const b = new THREE.Mesh(g, outlineMat()); if (side === 'R') b.scale.x = -1; this.glove.add(b); } this.glove.castShadow = true; this.bones[side === 'L' ? J.handL : J.handR].add(this.glove); this.gSide = side; }
  setBat(on, ci = 0) { if (!on) { if (this.bat) this.bat.visible = false; this.hasBat = false; return; } if (!this.bat) { this.bat = new THREE.Group(); const m = toon({ color: BAT_C[ci % 5], vertexColors: true }); this.bat.add(new THREE.Mesh(batGeo(), m)); if (this.out) this.bat.add(new THREE.Mesh(batGeo(), outlineMat())); this.inner.add(this.bat); } this.bat.visible = true; this.hasBat = true; }
  face(i) { const u = this.mat.userData.uFace || (this.mat.userData.uFace = { value: 0 }); u.value = i; this.fx = i; }
  // 依目前 pose 陣列設定骨架。P 欄位見 anim.js
  apply(P, { bat = false, mirror = 1, air = false } = {}) {
    const B = this.bones, r = rad, m = mirror; const L = m === 1 ? 1 : -1; const rx = r(P[0]), ry = r(P[1]) * m, rz = r(P[2]) * m;
    const tL = m === 1 ? 18 : 23, tR = m === 1 ? 23 : 18; const legH = (i) => { const a = rx + r(P[i]), z = r(P[i + 2]); return HIP + THI * Math.cos(a) * Math.cos(z) + SHI * Math.cos(a + r(P[i + 3])) * Math.cos(z * 0.6) + ANK; };
    const gy = air ? 0.58 : Math.max(legH(18), legH(23)); B[0].position.set(P[3] * m, gy + P[4], P[5]); B[0].rotation.set(rx, ry, rz, 'YXZ');
    B[1].rotation.set(r(P[6]), r(P[7]) * m, r(P[8]) * m, 'YXZ'); B[2].rotation.set(r(P[9]) + this.lx, r(P[10]) * m + this.ly, r(P[11]) * m, 'YXZ');
    const leg = (b, i) => { B[b].rotation.set(r(P[i]), r(P[i + 1]) * m, r(P[i + 2]) * m, 'YXZ'); B[b + 1].rotation.set(r(P[i + 3]), 0, 0); B[b + 2].rotation.set(r(P[i + 4]), 0, 0); }; leg(J.legL, tL); leg(J.legR, tR);
    const w = P[36]; if (w > 0.002) this.plant(P, w, m, air);
    B[0].updateMatrix(); B[1].updateMatrix(); B[2].updateMatrix(); _m.multiplyMatrices(B[0].matrix, B[1].matrix);
    // 頭、胸、腹的碰撞球（人物座標），球棒與手不會穿進身體
    const hr = this.headN && this.headN[0] === 'h' && this.headN[1] === 'e' ? 0.365 : 0.325; _hc.set(0, 0.302, 0).applyMatrix4(B[2].matrix);
    if (bat && this.bat) { // P[28..30] 握把位置、P[31..33] 棒頭方向（人物座標）
      _g.set(P[28] * m, P[29], P[30]); _d.set(P[31] * m, P[32], P[33]).normalize(); _tc.set(0, 0.25, 0).applyMatrix4(_m); _bc.set(0, 0.05, 0).applyMatrix4(_m); _w.copy(_hc).applyMatrix4(_m); for (let k = 0; k < 2; k++) { this.clear(_w, hr + 0.05, 0); this.clear(_tc, 0.245, 0.1); this.clear(_bc, 0.235, 0.1); }
      // 手構得到的範圍：太遠就把握把拉回來，手不會離開球棒
      _m2.copy(_m).invert(); for (let k = 0; k < 2; k++) for (const [sx, s, on] of [[0.25 * m, 0.055, 1], [-0.25 * m, P[51] || 0.165, P[50] < 0.4]]) { if (!on) continue; _u.set(sx, SH_Y, 0).applyMatrix4(_m); _y.copy(_g).addScaledVector(_d, s).sub(_u); const q = _y.length(); if (q > 0.55) _g.addScaledVector(_y, (0.55 - q) / q); }
      this.bat.position.copy(_g); this.bat.quaternion.setFromUnitVectors(_v2.set(0, 1, 0), _d); const lo = m === 1 ? 'L' : 'R', hi = m === 1 ? 'R' : 'L'; _m2.copy(_m).invert(); const p1 = _x.copy(_g).addScaledVector(_d, 0.055).applyMatrix4(_m2); this.ik(lo, p1.x, p1.y - SH_Y, p1.z, P[34], P[48]); const p2 = _x.copy(_g).addScaledVector(_d, P[51] || 0.165).applyMatrix4(_m2), o = P[50]; if (o > 0.002) { const k = m === 1 ? 15 : 12; _y.set(P[15] * m, P[16] + SH_Y, P[17]); void k; p2.lerp(_y, o); } this.ik(hi, p2.x, p2.y - SH_Y, p2.z, P[35], P[49]);
    } else { const a = m === 1 ? 12 : 15, b = m === 1 ? 15 : 12; this.hand('L', P[a] * L, P[a + 1], P[a + 2], P[m === 1 ? 34 : 35], P[m === 1 ? 48 : 49], hr); this.hand('R', P[b] * L, P[b + 1], P[b + 2], P[m === 1 ? 35 : 34], P[m === 1 ? 49 : 48], hr); }
  }
  // 手的目標若落在頭或軀幹裡，推到表面再伸手
  hand(s, x, y, z, sw, ez, hr) {
    y += SH_Y; let dx = x - _hc.x, dy = y - _hc.y, dz = z - _hc.z, d = Math.hypot(dx, dy, dz), R = hr + 0.045; if (d < R) { if (d < 0.02) { dz = 1; d = 1; } const k = R / d; x = _hc.x + dx * k; y = _hc.y + dy * k; z = _hc.z + dz * k; }
    if (y < 0.36 && y > -0.06) { d = Math.hypot(x, z); if (d < 0.225) { if (d < 0.02) { x = 0; z = 0.225; } else { const k = 0.225 / d; x *= k; z *= k; } } } this.ik(s, x, y - SH_Y, z, sw, ez);
  }
  // 球棒避開一顆碰撞球：握把退一點、棒身轉開
  clear(c, R, s0) {
    const LB = 0.885; let t = clamp((c.x - _g.x) * _d.x + (c.y - _g.y) * _d.y + (c.z - _g.z) * _d.z, 0, LB); _u.copy(_g).addScaledVector(_d, t).sub(c); let n = _u.length(); if (n >= R) return; if (n < 0.02) { _u.set(0, 0, 1); n = 1; } const pen = R - Math.min(n, R); _u.multiplyScalar(1 / n); if (t < 0.2 + s0) { _g.addScaledVector(_u, pen); return; }
    _y.copy(_g).addScaledVector(_d, t).addScaledVector(_u, pen); _g.addScaledVector(_u, pen * 0.4); _d.copy(_y).sub(_g).normalize();
  }
  // 腳掌定位：給腳的落點，反推大腿與膝蓋；腳踩住地面，骨盆高度自動不超過腿長
  plant(P, w, m, air) {
    const B = this.bones, r = rad, qp = B[0].quaternion, S = [[J.legL, m === 1 ? 38 : 43, 0.112], [J.legR, m === 1 ? 43 : 38, -0.112]]; let y = P[37]; const f = [];
    for (const [, i, hx] of S) { const pt = r(P[i + 4]), fx = P[i] * m, fy = ANK + P[i + 1] + (pt > 0 ? 0.1 * Math.sin(pt) : 0.05 * Math.sin(-pt)), fz = P[i + 2], h = new V3(hx, -0.02, 0).applyQuaternion(qp), a = B[0].position.x + h.x - fx, b = B[0].position.z + h.z - fz; f.push([fx, fy, fz, h]); y = Math.min(y, fy + Math.sqrt(Math.max(0.03, RCH * RCH - a * a - b * b)) - h.y); }
    B[0].position.y = lerp(B[0].position.y, y + P[4], w); void air;
    S.forEach(([b, i], k) => {
      const [fx, fy, fz, h] = f[k]; _h.set(fx - B[0].position.x - h.x, fy - B[0].position.y - h.y, fz - B[0].position.z - h.z); const d = clamp(_h.length(), 0.06, RCH); _h.normalize(); const yaw = r(P[i + 3]) * m, py = Math.atan2(2 * (qp.w * qp.y + qp.x * qp.z), 1 - 2 * (qp.y * qp.y + qp.x * qp.x)), dy = Math.atan2(Math.sin(py - yaw), Math.cos(py - yaw)), ky = yaw + dy * 0.3; _z.set(Math.sin(ky), 0.15, Math.cos(ky)); _z.addScaledVector(_h, -_z.dot(_h)); if (_z.lengthSq() < 1e-4) _z.set(0, 1, 0).addScaledVector(_h, -_h.y); _z.normalize();
      const a = Math.acos(clamp((THI * THI + d * d - SHI * SHI) / (2 * THI * d), -1, 1)); _u.copy(_h).multiplyScalar(Math.cos(a)).addScaledVector(_z, Math.sin(a)); _y.copy(_u).negate(); _z.addScaledVector(_u, -_z.dot(_u)).normalize(); _x.crossVectors(_y, _z); _qf.setFromRotationMatrix(_m2.makeBasis(_x, _y, _z)); const kn = Math.PI - Math.acos(clamp((THI * THI + SHI * SHI - d * d) / (2 * THI * SHI), -1, 1));
      _q.copy(qp).invert().multiply(_qf); B[b].quaternion.slerp(_q, w); const k0 = lerp(B[b + 1].rotation.x, kn, w); B[b + 1].rotation.set(k0, 0, 0); _q2.copy(qp).multiply(B[b].quaternion).multiply(B[b + 1].quaternion).invert(); _q.setFromEuler(_e.set(r(P[i + 4]), yaw, 0, 'YXZ')); _q2.multiply(_q); B[b + 2].quaternion.slerp(_q2, w);
    });
  }
  // 兩段式手臂 IK（目標為胸口座標，原點在兩肩中央）
  ik(s, x, y, z, sw = 0, fz = 0) {
    const sg = s === 'L' ? 1 : -1, b = s === 'L' ? J.armL : J.armR, B = this.bones; let dx = x - 0.25 * sg, dy = y, dz = z; let d = Math.hypot(dx, dy, dz); const l1 = UP, l2 = FO + HA, mx = l1 + l2, st = clamp(d / mx, 1, 1.32); d = Math.min(d, mx * 0.999 * 1.0); if (d < 0.05) d = 0.05; const n = Math.hypot(dx, dy, dz) || 1; dx /= n; dy /= n; dz /= n;
    const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), a = Math.acos(ca); // 手肘方向：預設向下、向外、向後
    _v.set(sg * 0.55 + sw * 0.01 * sg, -0.75, -0.5 + fz); const dot = _v.x * dx + _v.y * dy + _v.z * dz; _v.x -= dot * dx; _v.y -= dot * dy; _v.z -= dot * dz; if (_v.lengthSq() < 1e-4) _v.set(0, 0, -1); _v.normalize(); const sa = Math.sin(a), co = Math.cos(a), ux = dx * co + _v.x * sa, uy = dy * co + _v.y * sa, uz = dz * co + _v.z * sa;
    _q.setFromUnitVectors(DOWN, _v2.set(ux, uy, uz)); B[b].quaternion.copy(_q); const ex = ux * l1, ey = uy * l1, ez = uz * l1; _v2.set(dx * d - ex, dy * d - ey, dz * d - ez).normalize().applyQuaternion(_q2.copy(_q).invert()); B[b + 1].quaternion.setFromUnitVectors(DOWN, _v2); B[b + 1].position.y = -UP * st; B[b + 2].position.y = -FO * st;
  }
  lookTo(wx, wy, wz, k = 0.25) { // 頭部注視
    const g = this.group, dx = wx - g.position.x, dz = wz - g.position.z, yaw = Math.atan2(dx, dz) - g.rotation.y - rad(this.pose[1] + this.pose[7]) * (this.mir || 1); let a = Math.atan2(Math.sin(yaw), Math.cos(yaw)); a = clamp(a, -1.15, 1.15); const d = Math.hypot(dx, dz) || 1, p = clamp(-Math.atan2(wy - 1.35 * this.S, d), -0.75, 0.5); this.ly += (a - rad(this.pose[10]) * (this.mir || 1) - this.ly) * k; this.lx += (p - rad(this.pose[9] + this.pose[6]) * 0.8 - this.lx) * k;
  }
  dispose() { this.tex.dispose(); this.mat.dispose(); this.skel.dispose(); this.group.parent?.remove(this.group); }
}
export { Geo, sph, cyl, T, cellUV };
