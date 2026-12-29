// 立體棒球手套：依守位分六種。座標以手掌為準：-y 指尖方向、+z 掌心（球袋）、+x 拇指側（左手）
//   p 投手（封閉編織網，藏住握球）  c 捕手（圓形厚墊、無分指）  1 一壘（長勺形、H 網）
//   i 二壘與游擊（小而淺、工字網）  3 三壘（梯形網）  o 外野（最長、H 網深袋）
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const kindOf = (pos) => ({ P: 'p', C: 'c', '1B': '1', '2B': 'i', SS: 'i', '3B': '3', LF: 'o', CF: 'o', RF: 'o', SP: 'p', RP: 'p', CP: 'p' })[pos] || 'i';
// 皮革配色：外皮、球袋、球網與滾邊、皮繩
const PAL = [['#8A4B22', '#B06C36', '#5E2F12', '#E6C48C'], ['#2C2A31', '#47434E', '#3D3945', '#DDB378'], ['#C98A3C', '#E0AC64', '#8A4B22', '#5B3418'], ['#B23A2A', '#C9584A', '#1E1C22', '#EBD9B4'], ['#274C9A', '#3F66B8', '#1B2130', '#E6C48C'], ['#5B3418', '#7C4B27', '#C98A3C', '#E6C48C']];

class Kit {
  constructor() { this.p = []; this.c = []; this.i = []; this.hull = 0; }
  // 沿路徑掃出橢圓截面的管：手指、滾邊、皮帶、皮繩都用它
  tube(P, R, col, { seg = 8, flat = 1, n = null, close = false, sq = 1, sh = null } = {}) {
    const b = this.p.length / 3, N = P.length, c = new THREE.Color(col), T = V(), A = V(), B = V(), q = V(); for (let k = 0; k < N; k++) {
      const a = P[close ? (k - 1 + N) % N : Math.max(0, k - 1)], d = P[close ? (k + 1) % N : Math.min(N - 1, k + 1)]; T.subVectors(d, a).normalize(); A.copy(n ? (typeof n === 'function' ? n(k) : n) : V(0, 0, 1)); A.addScaledVector(T, -A.dot(T)); if (A.lengthSq() < 1e-6) A.set(1, 0, 0).addScaledVector(T, -T.x); A.normalize(); B.crossVectors(T, A); const r = typeof R === 'function' ? R(N > 1 ? k / (N - 1) : 0) : R;
      for (let j = 0; j < seg; j++) { const t = (j / seg) * 6.28319, ct = Math.cos(t), st = Math.sin(t), cx = Math.sign(ct) * Math.abs(ct) ** sq, sx = Math.sign(st) * Math.abs(st) ** sq, m = sh ? sh(ct, st, N > 1 ? k / (N - 1) : 0) : 1; q.copy(P[k]).addScaledVector(B, cx * r).addScaledVector(A, sx * r * flat); this.p.push(q.x, q.y, q.z); this.c.push(Math.min(1, c.r * m), Math.min(1, c.g * m), Math.min(1, c.b * m)); }
    }
    const M = close ? N : N - 1; for (let k = 0; k < M; k++) for (let j = 0; j < seg; j++) { const a = b + k * seg + j, e = b + k * seg + ((j + 1) % seg), f = b + ((k + 1) % N) * seg + j, g = b + ((k + 1) % N) * seg + ((j + 1) % seg); this.i.push(a, f, e, e, f, g); }
    if (!close) for (const [s, fl] of [[0, 1], [(N - 1) * seg, 0]]) for (let j = 1; j < seg - 1; j++) fl ? this.i.push(b + s, b + s + j, b + s + j + 1) : this.i.push(b + s, b + s + j + 1, b + s + j); return this;
  }
  // 參數曲面（球袋、封閉網、手背）；two 兩面都畫
  patch(f, nu, nv, col, two = false) { const c = typeof col === 'function' ? null : new THREE.Color(col); for (const s of two ? [1, -1] : [1]) { const b = this.p.length / 3; for (let v = 0; v <= nv; v++) for (let u = 0; u <= nu; u++) { const q = f(u / nu, v / nv, s), k = c || new THREE.Color(col(u / nu, v / nv)); this.p.push(q.x, q.y, q.z); this.c.push(k.r, k.g, k.b); } for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) { const a = b + v * (nu + 1) + u, d = a + nu + 1; s > 0 ? this.i.push(a, a + 1, d, a + 1, d + 1, d) : this.i.push(a, d, a + 1, a + 1, d, d + 1); } } return this; }
  cut() { this.hull = this.i.length; return this; } // 之後加的細部（皮繩）不描黑邊
  build() { const mk = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i.slice(0, n)); g.computeVertexNormals(); const c = this.p.length / 3; g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c * 2), 2)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(new Float32Array(c).fill(1), 1)); g.computeBoundingSphere(); return g; }; return { g: mk(this.i.length), o: mk(this.hull || this.i.length) }; }
}
const curve = (pts, n) => new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'centripetal').getPoints(n);
const ring = (f, n) => Array.from({ length: n }, (_, k) => f((k / n) * 6.28319));

// 球網：在食指側與拇指側的邊線之間張開，往手背方向凹
function web(K, type, A, B, C, det, bow = 0.026) {
  const P = (s, t) => { const a = A(t), b = B(t), q = V(lerp(a.x, b.x, s), lerp(a.y, b.y, s), lerp(a.z, b.z, s)); q.z -= bow * Math.sin(Math.PI * clamp(s, 0, 1)) * (0.45 + 0.55 * Math.sin(Math.PI * clamp(t * 0.85 + 0.1, 0, 1))); return q; }, S = Math.round(8 * det) + 2, line = (s0, t0, s1, t1) => Array.from({ length: S }, (_, i) => P(lerp(s0, s1, i / (S - 1)), lerp(t0, t1, i / (S - 1)))), bar = (s0, t0, s1, t1, w, th = 0.42) => K.tube(line(s0, t0, s1, t1), w, C[2], { seg: 6, flat: th, n: V(0, 0.15, 1) });
  if (type === 'closed') { K.patch((u, v, s) => { const q = P(u, v); q.z += s * 0.006; return q; }, Math.round(8 * det), Math.round(8 * det), C[2], true); bar(0, 1, 1, 1, 0.012, 0.6); }
  if (type === 'i') { bar(-0.05, 0.97, 1.05, 0.97, 0.0135, 0.5); bar(0.5, 0.05, 0.5, 0.97, 0.0145, 0.42); bar(0, 0.2, 1, 0.2, 0.011, 0.42); }
  if (type === 'h') { bar(-0.05, 0.97, 1.05, 0.97, 0.0135, 0.5); bar(0.3, 0.05, 0.3, 0.97, 0.0115, 0.42); bar(0.7, 0.05, 0.7, 0.97, 0.0115, 0.42); bar(0.26, 0.55, 0.74, 0.55, 0.012, 0.42); }
  if (type === 't') { K.patch((u, v, s) => { const h = lerp(0.2, 0.33, v), q = P(0.5 + (u - 0.5) * 2 * h, 0.04 + v * 0.92); q.z += s * 0.006; return q; }, 5, Math.round(7 * det), C[2], true); bar(-0.05, 0.98, 1.05, 0.98, 0.0115, 0.5); }
  K.lace.push(() => { const L = (s0, t0, s1, t1, r = 0.0034) => K.tube(line(s0, t0, s1, t1).map((q) => q.add(V(0, 0, 0.0085))), r, C[3], { seg: 4 }); if (type === 'closed') { for (const s of [0.25, 0.5, 0.75]) L(s, 0.08, s, 0.96); for (const t of [0.2, 0.4, 0.6, 0.8]) L(0.02, t, 0.98, t); } if (type === 't') for (let k = 0; k < 5; k++) { const t = 0.12 + k * 0.18, h = lerp(0.2, 0.33, t); L(0, t, 0.5 - h, t + 0.07); L(1, t, 0.5 + h, t + 0.07); } if (type === 'i') for (const t of [0.35, 0.65]) { L(0, t, 0.42, t); L(1, t, 0.58, t); } if (type === 'h') for (const t of [0.3, 0.75]) { L(0, t, 0.24, t); L(1, t, 0.76, t); } });
}

// 五指手套：手指、拇指是一節節有厚度的皮墊，沿著碗形往前捲；掌心是連續凹陷的球袋，背面留手腕開口與腕帶
const FS = { // 總長、半寬、球袋深、指尖前捲、拇指前伸、拇指長
  i: { L: 0.238, hw: 0.092, dp: 0.03, cup: 0.066, tf: 0.104, tl: 0.176 }, p: { L: 0.256, hw: 0.095, dp: 0.034, cup: 0.076, tf: 0.114, tl: 0.192 }, 3: { L: 0.262, hw: 0.097, dp: 0.036, cup: 0.078, tf: 0.118, tl: 0.196 }, o: { L: 0.306, hw: 0.098, dp: 0.04, cup: 0.096, tf: 0.132, tl: 0.226 } };
function fielder(kind, C, det) {
  const K = new Kit(), F = FS[kind], { L, hw, dp, cup, tf, tl } = F, seg = Math.max(7, Math.round(11 * det)), nd = Math.max(7, Math.round(10 * det)); K.lace = [];
  const prof = new THREE.CatmullRomCurve3([V(0, 0, 0.03), V(0, -L * 0.16, 0.004), V(0, -L * 0.4, -dp * 0.45), V(0, -L * 0.62, -dp * 0.2), V(0, -L * 0.82, cup * 0.32), V(0, -L, cup)], false, 'centripetal'), LEN = [0.86, 0.965, 1, 0.955], pit = hw * 2 * 0.242; // 側面輪廓
  const col = (i, v) => { const w = clamp(v, 0, 1.02), q = prof.getPoint(Math.min(1, w) * (0.4 + 0.6 * LEN[i] * 1) ), k = i - 1.5, sp = lerp(0.8, 1, smooth(clamp(v / 0.45, 0, 1))) + 0.09 * v, x = k * pit * sp + 0.0; const side = k < 0 ? Math.abs(k / 1.5) ** 2 * 0.034 : Math.abs(k / 1.5) ** 2 * 0.012; return V(x, q.y, q.z + side * (0.55 + 0.75 * v)); };
  const nrm = (i) => V([0.5, 0.18, 0.0, -0.1][i], 0.22, 1).normalize(), fr = pit * 0.545, tip = (t) => (t > 0.84 ? Math.sqrt(Math.max(0.02, 1 - ((t - 0.84) / 0.16) ** 2)) : 1), ts = [...Array.from({ length: nd }, (_, i) => (i / (nd - 1)) * 0.84), 0.9, 0.95, 0.985, 1], edge = (ct, st) => (1 - 0.42 * Math.abs(ct) ** 5) * (st > 0.2 ? 0.86 : 1.06);
  const fin = [0, 1, 2, 3].map((i) => ts.map((t) => col(i, lerp(0.24, 1, t)))); fin.forEach((P, i) => K.tube(P, (u) => { const t = ts[Math.round(u * (ts.length - 1))]; return fr * lerp(0.92, 1.03, clamp(t * 2, 0, 1)) * tip(t); }, C[0], { seg, flat: 0.74, n: nrm(i), sq: 0.72, sh: edge }));
  // 拇指：從掌根往外、往前伸，內側面對球袋
  const th = new THREE.CatmullRomCurve3([V(0.036, -0.006, 0.026), V(hw * 0.92, -tl * 0.2, 0.032), V(hw * 1.42, -tl * 0.5, tf * 0.46), V(hw * 1.62, -tl * 0.8, tf * 0.74), V(hw * 1.54, -tl * 1.08, tf * 0.94)], false, 'centripetal'), tP = ts.map((t) => th.getPoint(t)), tN = V(-0.86, 0.1, 0.42).normalize(); K.tube(tP, (u) => { const t = ts[Math.round(u * (ts.length - 1))]; return fr * 1.22 * lerp(0.86, 1.04, clamp(t * 1.8, 0, 1)) * tip(t); }, C[0], { seg, flat: 0.66, n: (k) => tN.clone().lerp(V(-0.35, 0.1, 1), clamp(1 - (k / (ts.length - 1)) * 2.4, 0, 1)), sq: 0.74, sh: edge });
  // 球袋與手背：把各指中線連成一片曲面
  const web0 = (v) => { const a = col(3, 0.1 + v * 0.42), b = th.getPoint(0.12 + v * 0.36); return a.lerp(b, 0.52).add(V(0, 0, -0.012 * Math.sin(v * Math.PI))); }, cols = [(v) => col(0, 0.03 + v * 0.6).add(V(-fr * 0.86, 0, 0.012)), (v) => col(0, 0.02 + v * 0.62), (v) => col(1, 0.02 + v * 0.62), (v) => col(2, 0.02 + v * 0.62), (v) => col(3, 0.02 + v * 0.6), web0, (v) => th.getPoint(0.05 + v * 0.56), (v) => th.getPoint(0.05 + v * 0.62).add(V(0.008, 0, 0.014))];
  const sheet = (u, v, o, ob) => { const P = cols.map((f) => f(v)), k = clamp(u, 0, 1) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(k)), f = k - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], cr = (p, q, r, s) => 0.5 * (2 * q + (r - p) * f + (2 * p - 5 * q + 4 * r - s) * f * f + (3 * q - p - 3 * r + s) * f * f * f), q = V(cr(a.x, b.x, c.x, d.x), cr(a.y, b.y, c.y, d.y), cr(a.z, b.z, c.z, d.z)); const m = o * (1 - 0.6 * Math.abs(u - 0.45) ** 3 * 4) * (o > 0 ? 1 - 0.55 * clamp((v - 0.72) / 0.28, 0, 1) : 1); q.z += m * (u > 0.8 ? 0.55 : 1); if (u > 0.72) q.x -= Math.sign(o) * Math.abs(o) * ((u - 0.72) / 0.28) * 0.75; void ob; return q; };
  const nu = Math.round(18 * det), nv = Math.round(9 * det), base = new THREE.Color(C[1]), dark = new THREE.Color(C[0]); K.patch((u, v) => sheet(u, v, 0.0205), nu, nv, (u, v) => { const d = Math.hypot((u - 0.52) / 0.42, (v - 0.55) / 0.6), k = clamp(1.05 - d, 0, 1); return base.clone().lerp(dark, clamp((d - 0.62) * 1.6, 0, 1)).multiplyScalar(1 - 0.34 * k * k); }); K.patch((u, v) => sheet(1 - u, 0.3 + v * 0.62, -0.0165), nu, Math.round(6 * det), (u, v) => dark.clone().multiplyScalar(v < 0.12 ? 0.8 : 0.98));
  // 掌根厚墊
  const heel = curve([[-hw * 1.16, -L * 0.36, 0.05], [-hw * 1.04, -L * 0.16, 0.05], [-hw * 0.56, 0.004, 0.047], [-0.004, -0.006, 0.041], [hw * 0.5, 0.006, 0.048], [hw * 1.0, -L * 0.1, 0.055], [hw * 1.46, -tl * 0.42, tf * 0.5]], Math.round(16 * det)); K.tube(heel, (t) => 0.0172 * (0.62 + 0.38 * Math.sin(Math.PI * clamp(t, 0.06, 0.94))), C[0], { seg: Math.max(6, Math.round(8 * det)), n: V(0, 0, 1), sh: (ct, st) => 0.94 + 0.12 * st });
  strap(K, C, hw, L, det); K.cut();
  const on = (P, a, b) => (t) => { const k = clamp(lerp(a, b, t), 0, 1) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(k)); return P[i].clone().lerp(P[i + 1], k - i); }, eA = on(fin[3], 0.3, 0.82), eB = on(tP, 0.42, 0.84); web(K, { i: 'i', p: 'closed', 3: 't', o: 'h' }[kind], (t) => eA(t).add(V(fr * 0.8, 0, 0.002)), (t) => eB(t).add(V(-fr * 0.35, 0, -fr * 0.5)), C, det, kind === 'o' ? 0.046 : 0.034);
  // 滾邊：手背每道指縫、食指與小指外緣、拇指兩側
  const pipe = (P, r = 0.0032, c = C[3]) => K.tube(P, r, c, { seg: 4 }), vs = Array.from({ length: Math.round(8 * det) + 2 }, (_, i, a) => lerp(0.36, 0.93, i / (Math.round(8 * det) + 1))); for (let i = 0; i < 3; i++) pipe(vs.map((v) => col(i, v).lerp(col(i + 1, v), 0.5).add(V(0, 0, -fr * 0.6)))); pipe(vs.map((v) => col(0, v).add(V(-fr * 0.86, 0, -fr * 0.42)))); pipe(vs.map((v) => col(3, v).add(V(fr * 0.8, 0, -fr * 0.5)))); { const t3 = Array.from({ length: 8 }, (_, i) => 0.2 + i * 0.1); pipe(t3.map((t) => th.getPoint(t).add(V(fr * 0.62, 0, -fr * 0.72)))); pipe(t3.map((t) => th.getPoint(t).add(V(fr * 0.75, 0, fr * 0.62)))); }
  // 指間的交叉皮繩、掌根一圈穿繩、小指拇指的收口繩
  for (let i = 0; i < 3; i++) for (const [a, b] of [[0.74, 0.84], [0.84, 0.74]]) { const p = col(i, a), q = col(i + 1, b), n = V(0, 0.004, fr * 0.78); K.tube([p.add(n), p.clone().lerp(q, 0.5).add(n).add(V(0, 0, -0.004)), q.add(n)], 0.0036, C[3], { seg: 4 }); }
  for (let i = 1; i < heel.length - 1; i += det < 0.8 ? 2 : 1) { const p = heel[i], a = heel[i - 1], d = V().subVectors(heel[i + 1], a).normalize(), m = V(-d.y, d.x, 0).normalize(), r = 0.0186; K.tube([p.clone().addScaledVector(m, r * 0.92).add(V(0, 0, r * 0.2)), p.clone().add(V(0, 0, r)), p.clone().addScaledVector(m, -r * 0.92).add(V(0, 0, r * 0.2))], 0.0042, C[3], { seg: 4 }); }
  for (const x of [-0.03, 0.012]) K.tube([V(x, -L * 0.3, 0.0), V(x + 0.012, -L * 0.36, -0.002), V(x + 0.008, -L * 0.43, -0.004)].map((q) => q.add(V(0, 0, 0.021))), 0.0034, C[3], { seg: 4 });
  for (const [x, y, z, a] of [[-hw * 1.2, -L * 0.34, 0.05, -1], [hw * 1.6, -tl * 0.46, tf * 0.52, 1]]) K.tube([V(x, y, z), V(x + a * 0.018, y + 0.014, z + 0.006), V(x + a * 0.022, y + 0.04, z)], 0.0036, C[3], { seg: 4 });
  K.lace.forEach((f) => f()); return K.build();
}
// 手腕：背面的開口（看得到裡面）、滾邊、腕帶與布標
function strap(K, C, hw, L, det) {
  const w = hw * 0.82, y0 = -0.012, open = (t) => { const c = Math.cos(t), s = Math.sin(t); return V(c * hw * 0.62, -L * 0.135 + s * L * 0.085, -0.036 - 0.018 * (1 - c * c)); };
  const n = Math.round(14 * det); K.patch((u, v) => { const q = open(u * 6.28319), c = V(0, -L * 0.135, -0.034); return c.lerp(q, 1 - v * 0.98).add(V(0, 0, 0.012 * v)); }, n, 1, '#17120F', true); // 開口內裡
  K.patch((u, v) => { const t = -u * 6.28319, q = open(t), c = Math.cos(t), s = Math.sin(t), o = V(c * hw * 1.0, s > 0 ? 0.004 : -L * 0.31, s > 0 ? 0.012 - (1 - c * c) * 0.05 : -0.022 - 0.008 * (1 - c * c)); o.y = lerp(-L * 0.12, o.y, Math.abs(s) ** 0.7); o.z = lerp(0.014, o.z, Math.abs(s) ** 0.6); return q.lerp(o, v); }, n + 4, 3, C[0]); // 開口四周的皮面
  K.tube(ring(open, n), 0.0062, C[3], { seg: 5, close: true, n: V(0, 0, 1) });
  K.tube(curve([[-w * 1.12, y0 - 0.012, 0.018], [-w * 0.8, y0 + 0.004, -0.034], [0, y0 + 0.01, -0.062], [w * 0.8, y0 + 0.004, -0.034], [w * 1.12, y0 - 0.012, 0.018]], Math.round(12 * det)), 0.0205, C[2], { seg: 8, flat: 0.32, n: (k) => { const t = k / Math.round(12 * det) - 0.5; return V(t * 1.9, 0, -1); }, sq: 0.7 });
  const lb = curve([[-0.03, y0 + 0.011, -0.0675], [0, y0 + 0.012, -0.0705], [0.03, y0 + 0.011, -0.0675]], 4); K.tube(lb, 0.0125, '#F1E9D8', { seg: 6, flat: 0.14, n: V(0, 0, -1), sq: 0.5 }); K.tube(lb.slice(1, 4).map((q) => q.clone().add(V(0, 0, -0.0022))), 0.0045, C[0], { seg: 4, flat: 0.2, n: V(0, 0, -1) });
}
// 捕手與一壘手的無分指手套：一圈厚墊圍成深碗，背面有手腕開口與滾邊
function mitt(kind, C, det) {
  const one = kind === '1', K = new Kit(), M = one ? { a: 0.1, up: 0.182, dn: 0.092, cy: -0.112, zr: 0.026, zt: 0.082, zs: 0.034, dp: 0.05, th: 0.024, rr: 0.0215, g: [22, 74] } : { a: 0.124, up: 0.124, dn: 0.094, cy: -0.112, zr: 0.036, zt: 0.05, zs: 0.03, dp: 0.056, th: 0.032, rr: 0.0325, g: [34, 78] }, rr = M.rr; K.lace = [];
  const O = (t) => { const c = Math.cos(t), s = Math.sin(t), q = Math.max(0, s); return V((one ? Math.sign(c) * Math.abs(c) ** 0.84 : c) * M.a + q * (one ? 0.018 : 0.006), M.cy - s * (s > 0 ? M.up : M.dn), M.zr + q ** 1.5 * M.zt + Math.abs(c) ** 2.4 * M.zs * (c > 0 ? 1.25 : 1)); }, zc = M.zr - M.dp, at = (t, r, back) => { const q = O(t), k = r ** 2.1, z0 = back ? zc - M.th : zc, z1 = back ? q.z - rr * 0.5 : q.z; return V(q.x * r + 0.004 * (1 - r), lerp(M.cy, q.y, r), lerp(z0, z1, back ? r ** 2.7 : k)); }, xy = (x, y) => { const dx = (x - 0.004) / M.a, dy = -(y - M.cy) / (y < M.cy ? M.up : M.dn); return [Math.atan2(dy, dx), Math.min(1, Math.hypot(dx, dy))]; };
  const nu = Math.round(26 * det), nv = Math.round(8 * det), c0 = new THREE.Color(C[0]), c1 = new THREE.Color(C[1]); K.patch((u, v) => at(u * 6.28319, 1 - v, false), nu, nv, (u, v) => c1.clone().lerp(c0, clamp((0.42 - v) * 3, 0, 1)).multiplyScalar(1 - 0.36 * clamp(v * 1.2 - 0.2, 0, 1) ** 2)); K.patch((u, v) => { const q = at(-u * 6.28319, 1 - v, true); return q; }, nu, nv, (u, v) => c0.clone().multiplyScalar(0.94));
  const D = Math.PI / 180, [g0, g1] = M.g, n = Math.round(38 * det), rim = Array.from({ length: n }, (_, i) => O(lerp(g1, 360 + g0, i / (n - 1)) * D)); K.tube(rim, (t) => rr * (0.9 + 0.12 * Math.sin(t * Math.PI)) * Math.min(1, 0.45 + 14 * Math.min(t, 1 - t)), C[0], { seg: Math.round(11 * det) + 1, flat: one ? 0.9 : 0.98, n: V(0, 0, 1), sq: 0.82, sh: (ct, st) => 0.96 + 0.12 * st });
  strap(K, C, one ? 0.082 : 0.094, one ? 0.26 : 0.25, det); K.cut();
  const A = (t) => at(lerp(g1 + 30, g1 + 3, t) * D, 0.5 + 0.54 * t, false), B = (t) => at(lerp(g0 - 30, g0 - 3, t) * D, 0.56 + 0.48 * t, false); web(K, one ? 'h' : 'closed', A, B, C, det, one ? 0.034 : 0.026);
  // 背面分指的滾邊、球袋的靶線與摺線
  const pipe = (P, r = 0.0032, c = C[3]) => K.tube(P, r, c, { seg: 4 }), S = Math.round(8 * det) + 2; for (const [x0, x1] of one ? [[-0.05, -0.062], [-0.018, -0.02], [0.016, 0.026]] : [[-0.066, -0.084], [-0.028, -0.034], [0.012, 0.018]]) pipe(Array.from({ length: S }, (_, i) => { const v = i / (S - 1), y = lerp(-0.092, M.cy - M.up * 0.9, v), [t, r] = xy(lerp(x0, x1, v), y); return at(t, Math.min(0.97, r), true).add(V(0, 0, -0.0026)); }));
  pipe(Array.from({ length: S }, (_, i) => at(lerp(g0 - 8, -62, i / (S - 1)) * D, 0.84, true).add(V(0, 0, -0.0026))));
  if (!one) K.tube(ring((t) => at(t, 0.62, false).add(V(0, 0, 0.003)), Math.round(22 * det)), 0.0028, C[3], { seg: 4, close: true, n: V(0, 0, 1) }); for (const s of one ? [96, 128] : [100, 150, 210]) K.tube(Array.from({ length: 6 }, (_, i) => at(s * D, 0.2 + i * 0.14, false).add(V(0, 0, 0.0035))), 0.003, C[2], { seg: 4 });
  const m = Math.round((one ? 21 : 20) * (det < 0.8 ? 0.6 : 1)); for (let i = 0; i < m; i++) { const t = lerp(g1 + 14, 360 + g0 - 14, i / (m - 1)) * D, q = O(t), d = q.clone().sub(V(0.004, M.cy, 0)).setZ(0).normalize(), k = rr * 1.06; K.tube([q.clone().addScaledVector(d, -k * 0.86).add(V(0, 0, k * 0.5)), q.clone().addScaledVector(d, -k * 0.1).add(V(0, 0, k * 0.98)), q.clone().addScaledVector(d, k * 0.86).add(V(0, 0, k * 0.5))], 0.0044, C[3], { seg: 4 }); }
  K.lace.forEach((f) => f()); return K.build();
}
// 球停在球袋裡的位置（手套座標）
export const pocket = (kind) => (kind === 'c' ? [0, -0.112, 0.022] : kind === '1' ? [0, -0.12, 0.018] : [0.004, -0.11, 0.031]);
const cache = new Map();
export function gloveSet(kind = 'i', color = 0, det = 1) { const k = kind + color + det; if (!cache.has(k)) { const C = PAL[color % PAL.length]; cache.set(k, kind === 'c' || kind === '1' ? mitt(kind, C, det) : fielder(kind, C, det)); } return cache.get(k); }
