// 靜態幾何建構器：把大量方塊、面、桿件合併成單一網格（頂點上色）
import * as THREE from '../vendor/three.module.min.js';
import { hex } from '../util.js';

const cc = new Map(); const col = new THREE.Color();
export const rgb = (c) => { if (Array.isArray(c)) return c; if (!cc.has(c)) { const [r, g, b] = hex(c); col.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); cc.set(c, [col.r, col.g, col.b]); } return cc.get(c); };
export const shade = (c, k) => rgb(c).map((v) => Math.min(1, v * k));
export class VB {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = null; }
  tri(a, b, c, color) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const k = rgb(color); for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.n.push(nx, ny, nz); this.c.push(k[0], k[1], k[2]); } }
  quad(a, b, c, d, color) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  quad2(a, b, c, d, color, color2 = color) { this.quad(a, b, c, d, color); this.quad(d, c, b, a, color2); }
  box(x, y, z, w, h, d, color, ry = 0, top = null) {
    const c = Math.cos(ry), s = Math.sin(ry), P = (i, j, k) => { const lx = (i * w) / 2, lz = (k * d) / 2; return [x + lx * c + lz * s, y + (j * h) / 2, z - lx * s + lz * c]; };
    const A = P(-1, -1, 1), B = P(1, -1, 1), C = P(1, 1, 1), D = P(-1, 1, 1), E = P(-1, -1, -1), F = P(1, -1, -1), G = P(1, 1, -1), H = P(-1, 1, -1);
    this.quad(A, B, C, D, color); this.quad(F, E, H, G, color); this.quad(B, F, G, C, color); this.quad(E, A, D, H, color); this.quad(D, C, G, H, top || color); this.quad(E, F, B, A, color);
  }
  rod(a, b, r, color, n = 6) { // 圓桿
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(), u = Math.abs(d.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), s = new THREE.Vector3().crossVectors(d, u).normalize(), t = new THREE.Vector3().crossVectors(s, d);
    const ring = (P) => Array.from({ length: n }, (_, i) => { const a2 = (i / n) * Math.PI * 2; return [P.x + (s.x * Math.cos(a2) + t.x * Math.sin(a2)) * r, P.y + (s.y * Math.cos(a2) + t.y * Math.sin(a2)) * r, P.z + (s.z * Math.cos(a2) + t.z * Math.sin(a2)) * r]; });
    const R1 = ring(A), R2 = ring(B); for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(R1[i], R2[i], R2[j], R1[j], color); }
  }
  mesh(mat) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat || new THREE.MeshLambertMaterial({ vertexColors: true })); m.matrixAutoUpdate = false; return m; }
}
// 折線等距重取樣並附外法線（遠離場中央）
export function resample(pts, step, cx = 0, cz = -35) {
  const out = []; let acc = 0, S = [0]; for (let i = 1; i < pts.length; i++) S.push((acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])));
  const n = Math.max(2, Math.round(acc / step)); let k = 0; for (let i = 0; i <= n; i++) { const s = (acc * i) / n; while (k < S.length - 2 && S[k + 1] < s) k++; const f = (s - S[k]) / (S[k + 1] - S[k] || 1); out.push({ x: pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f, z: pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f, s, i }); }
  for (let it = 0; it < 3; it++) for (let i = 1; i < out.length - 1; i++) { out[i].x = (out[i - 1].x + out[i].x * 2 + out[i + 1].x) / 4; out[i].z = (out[i - 1].z + out[i].z * 2 + out[i + 1].z) / 4; }
  for (let i = 0; i < out.length; i++) { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)]; let nx = -(b.z - a.z), nz = b.x - a.x; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (nx * (out[i].x - cx) + nz * (out[i].z - cz) < 0) { nx = -nx; nz = -nz; } out[i].nx = nx; out[i].nz = nz; }
  for (let it = 0; it < 4; it++) for (let i = 1; i < out.length - 1; i++) { const nx = out[i - 1].nx + out[i].nx * 2 + out[i + 1].nx, nz = out[i - 1].nz + out[i].nz * 2 + out[i + 1].nz, l = Math.hypot(nx, nz) || 1; out[i].nx = nx / l; out[i].nz = nz / l; }
  out.len = acc; return out;
}
export const off = (p, o, y) => [p.x + p.nx * o, y, p.z + p.nz * o];
