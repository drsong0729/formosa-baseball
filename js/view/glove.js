// 立體棒球手套：依守位分六種。座標以手掌為準：-y 指尖方向、+z 掌心（球袋）、+x 拇指側（左手）
//   p 投手（封閉編織網，藏住握球）  c 捕手（圓形厚墊、無分指）  1 一壘（長勺形、H 網）
//   i 二壘與游擊（小而淺、工字網）  3 三壘（梯形網）  o 外野（最長、H 網深袋）
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const kindOf = (pos) => ({ P: 'p', C: 'c', '1B': '1', '2B': 'i', SS: 'i', '3B': '3', LF: 'o', CF: 'o', RF: 'o', SP: 'p', RP: 'p', CP: 'p' })[pos] || 'i';
// 皮革配色：外皮、球袋、球網與滾邊、皮繩
const PAL = [['#8A4B22', '#B06C36', '#5E2F12', '#E6C48C'], ['#1E1C22', '#3B3742', '#4A4552', '#C98A3C'], ['#C98A3C', '#E0AC64', '#8A4B22', '#5B3418'], ['#B23A2A', '#C9584A', '#1E1C22', '#EBD9B4'], ['#274C9A', '#3F66B8', '#1B2130', '#E6C48C'], ['#5B3418', '#7C4B27', '#C98A3C', '#E6C48C']];
const SP = { i: { L: 0.232, w: 0.92, r: 0.0235 }, p: { L: 0.25, w: 0.98, r: 0.025 }, 3: { L: 0.25, w: 1, r: 0.0255 }, o: { L: 0.296, w: 1.03, r: 0.0255 } };

class Kit {
  constructor() { this.p = []; this.c = []; this.i = []; this.hull = 0; }
  // 沿路徑掃出橢圓截面的管：手指、滾邊、皮帶、皮繩都用它
  tube(P, R, col, { seg = 8, flat = 1, n = null, close = false } = {}) {
    const b = this.p.length / 3, N = P.length, c = new THREE.Color(col), T = V(), A = V(), B = V(), q = V(); for (let k = 0; k < N; k++) {
      const a = P[close ? (k - 1 + N) % N : Math.max(0, k - 1)], d = P[close ? (k + 1) % N : Math.min(N - 1, k + 1)]; T.subVectors(d, a).normalize(); A.copy(n ? (typeof n === 'function' ? n(k) : n) : V(0, 0, 1)); A.addScaledVector(T, -A.dot(T)); if (A.lengthSq() < 1e-6) A.set(1, 0, 0).addScaledVector(T, -T.x); A.normalize(); B.crossVectors(T, A); const r = typeof R === 'function' ? R(N > 1 ? k / (N - 1) : 0) : R;
      for (let j = 0; j < seg; j++) { const t = (j / seg) * 6.28319; q.copy(P[k]).addScaledVector(B, Math.cos(t) * r).addScaledVector(A, Math.sin(t) * r * flat); this.p.push(q.x, q.y, q.z); this.c.push(c.r, c.g, c.b); }
    }
    const M = close ? N : N - 1; for (let k = 0; k < M; k++) for (let j = 0; j < seg; j++) { const a = b + k * seg + j, e = b + k * seg + ((j + 1) % seg), f = b + ((k + 1) % N) * seg + j, g = b + ((k + 1) % N) * seg + ((j + 1) % seg); this.i.push(a, f, e, e, f, g); }
    if (!close) for (const [s, fl] of [[0, 1], [(N - 1) * seg, 0]]) for (let j = 1; j < seg - 1; j++) fl ? this.i.push(b + s, b + s + j, b + s + j + 1) : this.i.push(b + s, b + s + j + 1, b + s + j); return this;
  }
  // 參數曲面（球袋、封閉網、手背）；two 兩面都畫
  patch(f, nu, nv, col, two = false) { const c = typeof col === 'function' ? null : new THREE.Color(col); for (const s of two ? [1, -1] : [1]) { const b = this.p.length / 3; for (let v = 0; v <= nv; v++) for (let u = 0; u <= nu; u++) { const q = f(u / nu, v / nv, s), k = c || new THREE.Color(col(u / nu, v / nv)); this.p.push(q.x, q.y, q.z); this.c.push(k.r, k.g, k.b); } for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) { const a = b + v * (nu + 1) + u, d = a + nu + 1; s > 0 ? this.i.push(a, a + 1, d, a + 1, d + 1, d) : this.i.push(a, d, a + 1, a + 1, d, d + 1); } } return this; }
  cut() { this.hull = this.i.length; return this; } // 之後加的細部（皮繩）不描黑邊
  // 加厚並往掌心捲：指尖、拇指、球網向前包成碗狀；球袋深處與指縫壓暗，立體感在遠處也看得出來
  puff() {
    const p = this.p, c = this.c; for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2]; if (y < -0.045) {
        const d = clamp((-y - 0.045) / 0.2, 0, 1), sd = clamp(Math.abs(x) / 0.13, 0, 1), k = smooth(clamp((-y - 0.045) / 0.05, 0, 1)); let nz = z * lerp(1, 1.75, k) + (d * d * 0.05 + sd * sd * 0.03 - 0.012) * k;
        const cu = d * d * 0.32; p[i + 1] = y * (1 - cu * 0.42); p[i] = x * (1 - d * 0.06); nz -= 0.006 * k; p[i + 2] = nz;
        const r = Math.hypot(x / 0.1, (y + 0.1) / 0.1), inner = z < 0.024 && z > -0.02 ? clamp(1 - r, 0, 1) : 0, back = z < -0.02 ? 0.12 : 0, ao = 1 - inner * 0.42 - back + clamp((z - 0.05) * 3.2, 0, 0.2); c[i] = Math.min(1, c[i] * ao); c[i + 1] = Math.min(1, c[i + 1] * ao); c[i + 2] = Math.min(1, c[i + 2] * ao);
      }
    }
    return this;
  }
  build() { this.puff(); const mk = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i.slice(0, n)); g.computeVertexNormals(); const c = this.p.length / 3; g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c * 2), 2)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(new Float32Array(c).fill(1), 1)); g.computeBoundingSphere(); return g; }; return { g: mk(this.i.length), o: mk(this.hull || this.i.length) }; }
}
const curve = (pts, n) => new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'centripetal').getPoints(n);
const digit = (pts, n) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'centripetal'); return [...Array.from({ length: n }, (_, i) => (i / (n - 1)) * 0.86), 0.91, 0.95, 0.98, 0.997].map((t) => c.getPoint(t)); }; // 指尖取樣較密，才會圓
const ring = (f, n) => Array.from({ length: n }, (_, k) => f((k / n) * 6.28319));

// 掌心：外圈到中心往手背凹成球袋；手背是相反方向的凸面
function palm(K, O, depth, back, C, det) {
  const at = (t, r, z0) => { const [x, y, z] = O(t), [cx, cy, cz] = O.c; return V(lerp(cx, x, r), lerp(cy, y, r), lerp(cz, z, r) + z0); }, nu = Math.round(22 * det), nv = Math.round(6 * det);
  K.patch((u, v) => at(u * 6.28319, 1 - v, -depth * (1 - (1 - v) ** 2.2)), nu, nv, (u, v) => (v > 0.45 ? C[1] : C[0])); K.patch((u, v) => at(-u * 6.28319, 1 - v, -depth - back * Math.sqrt(1 - (1 - v) ** 2) + depth * (1 - v) ** 3), nu, nv, C[0]);
}
// 球網：在食指側與拇指側的邊線之間張開，往手背方向凹
function web(K, type, A, B, C, det, bow = 0.026) {
  const P = (s, t) => { const a = A(t), b = B(t), q = V(lerp(a.x, b.x, s), lerp(a.y, b.y, s), lerp(a.z, b.z, s)); q.z -= bow * Math.sin(Math.PI * clamp(s, 0, 1)) * (0.45 + 0.55 * Math.sin(Math.PI * clamp(t * 0.85 + 0.1, 0, 1))); return q; }, S = Math.round(8 * det) + 2, line = (s0, t0, s1, t1) => Array.from({ length: S }, (_, i) => P(lerp(s0, s1, i / (S - 1)), lerp(t0, t1, i / (S - 1)))), bar = (s0, t0, s1, t1, w, th = 0.42) => K.tube(line(s0, t0, s1, t1), w, C[2], { seg: 6, flat: th, n: V(0, 0.15, 1) });
  if (type === 'closed') { K.patch((u, v, s) => { const q = P(u, v); q.z += s * 0.006; return q; }, Math.round(8 * det), Math.round(8 * det), C[2], true); bar(0, 1, 1, 1, 0.012, 0.6); }
  if (type === 'i') { bar(-0.05, 0.97, 1.05, 0.97, 0.0135, 0.5); bar(0.5, 0.05, 0.5, 0.97, 0.0145, 0.42); bar(0, 0.2, 1, 0.2, 0.011, 0.42); }
  if (type === 'h') { bar(-0.05, 0.97, 1.05, 0.97, 0.0135, 0.5); bar(0.3, 0.05, 0.3, 0.97, 0.0115, 0.42); bar(0.7, 0.05, 0.7, 0.97, 0.0115, 0.42); bar(0.26, 0.55, 0.74, 0.55, 0.012, 0.42); }
  if (type === 't') { K.patch((u, v, s) => { const h = lerp(0.2, 0.33, v), q = P(0.5 + (u - 0.5) * 2 * h, 0.04 + v * 0.92); q.z += s * 0.006; return q; }, 5, Math.round(7 * det), C[2], true); bar(-0.05, 0.98, 1.05, 0.98, 0.0115, 0.5); }
  K.lace.push(() => { const L = (s0, t0, s1, t1, r = 0.0034) => K.tube(line(s0, t0, s1, t1).map((q) => q.add(V(0, 0, 0.0085))), r, C[3], { seg: 4 }); if (type === 'closed') { for (const s of [0.25, 0.5, 0.75]) L(s, 0.08, s, 0.96); for (const t of [0.2, 0.4, 0.6, 0.8]) L(0.02, t, 0.98, t); } if (type === 't') for (let k = 0; k < 5; k++) { const t = 0.12 + k * 0.18, h = lerp(0.2, 0.33, t); L(0, t, 0.5 - h, t + 0.07); L(1, t, 0.5 + h, t + 0.07); } if (type === 'i') for (const t of [0.35, 0.65]) { L(0, t, 0.42, t); L(1, t, 0.58, t); } if (type === 'h') for (const t of [0.3, 0.75]) { L(0, t, 0.24, t); L(1, t, 0.76, t); } });
}
function cuff(K, C) { const y = 0.012; K.tube([V(0, y + 0.014, 0), V(0, y - 0.006, 0), V(0, y - 0.03, 0.002)], (t) => 0.056 + t * 0.008, C[0], { seg: 12, n: V(1, 0, 0) }); K.tube(ring((t) => V(Math.cos(t) * 0.06, y + 0.012, Math.sin(t) * 0.06), 14), 0.0085, C[2], { seg: 5, close: true, n: V(0, 1, 0) }); K.tube(curve([[-0.062, -0.028, -0.02], [-0.02, -0.036, -0.062], [0.03, -0.034, -0.06], [0.064, -0.026, -0.018]], 8), 0.017, C[2], { seg: 6, flat: 0.4, n: (k) => V(-0.02 + k * 0.004, 0, -1) }); }

function fielder(kind, C, det) { // 五指手套
  const nd = Math.round(7 * det) + 4, TS = (t) => { const k = Math.round(t * (nd - 1)), m = nd - 4; return k < m ? (k / (m - 1)) * 0.86 : [0.91, 0.95, 0.98, 0.997][k - m]; }; const K = new Kit(), { L, w, r } = SP[kind]; K.lace = []; const FL = [0.9, 0.985, 1, 0.965], cup = kind === 'o' ? 0.082 : 0.068, fx = (i) => (-0.083 + i * 0.0418) * w; const O = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c * 0.1 * w + 0.004, -0.088 - s * (s > 0 ? 0.07 : 0.066), 0.03 + Math.abs(c) ** 3 * 0.012 + (s > 0 ? s * 0.01 : 0)]; }; O.c = [0.006, -0.09, 0.03];
  palm(K, O, 0.034, 0.028, C, det);
  const fin = [0, 1, 2, 3].map((i) => { const x = fx(i), e = L * FL[i], sp = (i - 1.5) * 0.006; return digit([[x * 0.9, -0.085, 0.012], [x, -0.135, 0.022], [x + sp * 0.6, lerp(-0.135, -e, 0.55), 0.045], [x + sp, -e, cup]], Math.round(7 * det)); }); const R = (q) => (t) => q * ((k) => (k < 0.12 ? 0.8 + k * 1.7 : k > 0.86 ? Math.sqrt(Math.max(0.03, 1 - ((k - 0.86) / 0.14) ** 2)) : 1))(TS(t));
  fin.forEach((P, i) => K.tube(P, R(r * (i === 0 ? 1.12 : 1)), C[0], { seg: Math.round(8 * det) + 1, flat: 0.72, n: V(0, 0.25, 1) }));
  const TL = kind === 'o' ? 0.232 : kind === 'i' ? 0.186 : 0.2, th = digit([[0.052, -0.026, 0.004], [0.108 * w, -0.066, 0.026], [0.146 * w, -0.128, 0.05], [0.146 * w, -TL, cup + 0.004]], Math.round(7 * det)); K.tube(th, R(r * 1.2), C[0], { seg: Math.round(8 * det) + 1, flat: 0.78, n: V(-0.5, 0.2, 1) });
  const on = (P, a, b) => (t) => { const k = clamp(lerp(a, b, t), 0, 1) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(k)); return P[i].clone().lerp(P[i + 1], k - i); };
  K.tube(ring((t) => V(...O(t)).add(V(0, 0, 0.002)), Math.round(22 * det)).slice(Math.round(11 * det) - 1), 0.0085, C[2], { seg: 5 }); cuff(K, C); K.cut(); web(K, { i: 'i', p: 'closed', 3: 't', o: 'h' }[kind], on(fin[3], 0.2, 0.74), on(th, 0.3, 0.72), C, det, kind === 'o' ? 0.036 : 0.024);
  // 指尖橫穿的皮繩、掌根縫線、球袋中央的摺線
  const tip = fin.map((P) => P[P.length - 5].clone().add(V(0, 0, r * 0.62))); K.tube(curve([[tip[0].x - r, tip[0].y, tip[0].z - 0.01], ...tip.map((q) => q.toArray()), [tip[3].x + r, tip[3].y, tip[3].z - 0.01]], 14), 0.0042, C[3], { seg: 4 });
  for (let i = 0; i < 3; i++) { const a = fin[i][Math.round((fin[i].length - 5) * 0.72)], b = fin[i + 1][Math.round((fin[i].length - 5) * 0.72)]; K.tube([a.clone().add(V(0.004, 0, r * 0.66)), a.clone().lerp(b, 0.5).add(V(0, 0, r * 0.3)), b.clone().add(V(-0.004, 0, r * 0.66))], 0.0036, C[3], { seg: 4 }); }
  for (const x of [-0.05, -0.018, 0.018]) K.tube([V(x, -0.03, 0.036), V(x + 0.012, -0.042, 0.03)], 0.004, C[3], { seg: 4 }); K.lace.forEach((f) => f()); return K.build();
}
function mitt(kind, C, det) { // 捕手與一壘手的無分指手套
  const K = new Kit(), one = kind === '1'; K.lace = []; const a = one ? 0.1 : 0.122, up = one ? 0.17 : 0.128, dn = one ? 0.082 : 0.082, cy = one ? -0.112 : -0.1, rr = one ? 0.0235 : 0.034; const O = (t) => { const c = Math.cos(t), s = Math.sin(t), top = Math.max(0, s); return [(one ? Math.sign(c) * Math.abs(c) ** 0.82 : c) * a + (one ? top * 0.016 : 0.004), cy - s * (s > 0 ? up : dn), (one ? 0.022 : 0.03) + top ** 1.5 * (one ? 0.074 : 0.034) + Math.abs(c) ** 3 * 0.012]; }; O.c = [0.004, cy - (one ? 0.03 : 0.012), one ? 0.034 : 0.034];
  palm(K, O, one ? 0.046 : 0.044, one ? 0.026 : 0.03, C, det); const n = Math.round((one ? 34 : 30) * det), gap = (t) => { const d = ((t * 180) / Math.PI + 360) % 360; return d > (one ? 38 : 44) && d < (one ? 78 : 76); }, all = ring((t) => t, n * 2), arc = (from, to, m) => Array.from({ length: m }, (_, i) => { const t = lerp(from, to, i / (m - 1)) * (Math.PI / 180); return V(...O(t)); }); void gap; void all;
  const g0 = one ? 24 : 36, g1 = one ? 78 : 80; K.tube(arc(g1, 360 + g0, n), (t) => rr * (0.86 + 0.14 * Math.sin(t * Math.PI)) * (t < 0.03 || t > 0.97 ? 0.55 : 1), C[0], { seg: Math.round(9 * det) + 1, flat: one ? 0.95 : 0.98, n: V(0, 0, 1) }); // 厚墊外圈，拇指與食指間留給球網
  const A = (t) => { const q = O((lerp(g1 + 34, g1 + 2, t) * Math.PI) / 180), c = O.c; return V(lerp(c[0], q[0], 0.55 + 0.45 * t), lerp(c[1], q[1], 0.55 + 0.45 * t), lerp(c[2] - 0.018, q[2], t)); }, B = (t) => { const q = O((lerp(g0 - 34, g0 - 2, t) * Math.PI) / 180), c = O.c; return V(lerp(c[0], q[0], 0.62 + 0.38 * t), lerp(c[1], q[1], 0.62 + 0.38 * t), lerp(c[2] - 0.014, q[2], t)); }; 
  cuff(K, C); K.cut(); web(K, one ? 'h' : 'closed', A, B, C, det, one ? 0.03 : 0.022); const m = one ? 13 : 12; for (let i = 0; i < m; i++) { const t = ((g1 + 16 + (i * (330 - (g1 - g0))) / m) * Math.PI) / 180, q = V(...O(t)), c = V(...O.c), d = q.clone().sub(c).setZ(0).normalize(); K.tube([q.clone().addScaledVector(d, -rr * 0.85).add(V(0, 0, rr * 0.55)), q.clone().add(V(0, 0, rr * 1.03)), q.clone().addScaledVector(d, rr * 0.85).add(V(0, 0, rr * 0.55))], 0.0042, C[3], { seg: 4 }); }
  for (const s of one ? [-0.4, 0.05] : [-0.55, -0.12, 0.3]) K.tube(Array.from({ length: 6 }, (_, i) => { const v = i / 5, r = 0.25 + v * 0.5, t = Math.PI / 2 - s * 1.2, q = O(t), c = O.c; return V(lerp(c[0], q[0], r), lerp(c[1], q[1], r), lerp(c[2], q[2], r) - (one ? 0.046 : 0.044) * (1 - r ** 2.2) + 0.004); }), 0.0032, C[2], { seg: 4 }); K.lace.forEach((f) => f()); return K.build();
}
const cache = new Map();
export function gloveSet(kind = 'i', color = 0, det = 1) { const k = kind + color + det; if (!cache.has(k)) { const C = PAL[color % PAL.length]; cache.set(k, kind === 'c' || kind === '1' ? mitt(kind, C, det) : fielder(kind, C, det)); } return cache.get(k); }
