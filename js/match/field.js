// 球場幾何與球的飛行物理。座標：本壘 (0,0)，外野朝 -Z，一壘側為 +X，單位公尺
import { clamp, lerp, rad } from '../util.js';

export const BD = 27.43, D = BD / Math.SQRT2; // 壘間距離與對角分量
export const BASES = [[0, 0], [D, -D], [0, -2 * D], [-D, -D], [0, 0]];
export const RUBBER = -18.44;
// 投手丘高度（與地面模型同一顆球面）
export const moundY = (x, z) => { const d = x * x + (z - RUBBER) * (z - RUBBER); return d > 5.5 ? 0 : Math.max(0, Math.sqrt(73.96 - d) - 8.36); };
export const PLATE_Z = -0.25;           // 進壘點判定平面
export const ZONE = { hw: 0.27, y0: 0.52, y1: 1.22 };
export const BALL_R = 0.0369; // 直徑約 7.4 公分（規則圓周 22.9～23.5 公分）
export const polar = (r, th) => [r * Math.sin(rad(th)), -r * Math.cos(rad(th))];
export const angOf = (x, z) => (Math.atan2(x, -z) * 180) / Math.PI;

// 跑壘位置：u＝0 本壘、1 一壘…4 回本壘
export function pathPos(u, wide = 0) {
  const i = clamp(Math.floor(u), 0, 3), f = clamp(u - i, 0, 1), a = BASES[i], b = BASES[i + 1];
  let x = lerp(a[0], b[0], f), z = lerp(a[1], b[1], f);
  if (wide) { // 繞壘外擴
    const nx = (b[1] - a[1]) / BD, nz = -(b[0] - a[0]) / BD, k = Math.sin(f * Math.PI) * wide * (f > 0.45 ? 1 : f / 0.45);
    x -= nx * k; z -= nz * k;
  }
  return [x, z];
}

export class Field {
  constructor(park) {
    this.park = park;
    const { LF, CF, RF } = park, g = park.roof === 'dome' ? 5 : park.id === 7 ? 1.5 : 2.6;
    this.pts = [[-45, LF], [-22.5, (LF + CF) / 2 + g], [0, CF], [22.5, (RF + CF) / 2 + g], [45, RF]];
    this.wall = park.wall;
    const f = { 0: 1.12, 1: 0.86, 2: 1.02, 3: 0.96, 4: 1.0, 5: 1.05, 6: 1.05, 7: 1.15, 8: 1.05, 9: 1.05, 10: 1.02 }[park.id] || 1;
    this.fs = f; this.back = 16.6 * f;
    this.side = this._side(f);
    this.friction = park.turf === 'art' || park.turf === 'dome' ? 0.78 : 1;
    this.env = null; // 有畫面時放看台與護網的碰撞資料（match/hit.js），球會真的落在座位上
    this.dome = park.roof === 'dome'; this.wet = 0; // 濕滑程度 0～1
  }
  fence(th) { // 全壘打牆距離（角度 -45 左～45 右）
    const P = this.pts, t = clamp(th, -45, 45);
    let i = 0; while (i < 3 && t > P[i + 1][0]) i++;
    const p0 = P[Math.max(0, i - 1)][1], p1 = P[i][1], p2 = P[i + 1][1], p3 = P[Math.min(4, i + 2)][1], u = (t - P[i][0]) / (P[i + 1][0] - P[i][0]);
    return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);
  }
  _side(f) { // 一壘側邊牆（沿邊線距離 s, 外擴 o）→ 世界座標；三壘側鏡射
    const { RF, LF } = this.park;
    const prof = (len) => [[len, 1.2], [len * 0.86, 3.2 * f], [len * 0.68, 7.6 * f], [44, 12.2 * f], [30, 15.2 * f], [15, 16.6 * f], [3, 16.8 * f]];
    const w = (s, o, sg) => { const c = Math.SQRT1_2; return [sg * (s * c + o * c), -s * c + o * c]; };
    const R = prof(RF).map(([s, o]) => w(s, o, 1)), Lp = prof(LF).map(([s, o]) => w(s, o, -1));
    const arc = []; const B = this.back; // 本壘後方圓弧
    for (let a = 48; a >= -48; a -= 8) arc.push([B * Math.sin(rad(a)), B * Math.cos(rad(a))]);
    return { R, L: Lp, arc, poly: [...R, ...arc, ...Lp.slice().reverse()] };
  }
  // 是否超出界外牆（進看台）
  beyondFoul(x, z) {
    const th = angOf(x, z);
    if (Math.abs(th) <= 45) return false; if (Math.abs(th) < 47) return Math.hypot(x, z) > this.fence(Math.sign(th) * 45); // 緊貼邊線的窄帶也是可接球的界外區
    const P = this.side.poly; let inside = false;
    // 界外區多邊形：右外野標竿 → 一壘側 → 本壘後 → 三壘側 → 左外野標竿 → 本壘
    const V = [[0, -0.01], ...P];
    for (let i = 0, j = V.length - 1; i < V.length; j = i++) { const [xi, zi] = V[i], [xj, zj] = V[j]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside; }
    return !inside;
  }
  isDirt(x, z) {
    const dx = x, dz = z - RUBBER, d = Math.hypot(dx, dz);
    if (d < 2.8) return true;
    if (Math.hypot(x, z) < 4) return true;
    if (d > 28.96) return false;
    return !(Math.abs(x) + Math.abs(z + D) < D - 1.2) && z < 2;
  }
  clampIn(x, z, m = 0.8) { // 野手活動範圍限制
    const th = angOf(x, z), r = Math.hypot(x, z);
    if (Math.abs(th) <= 45) { const f = this.fence(th) - m; if (r > f) return [(x * f) / r, (z * f) / r]; return [x, z]; }
    if (this.beyondFoul(x * 1.04, z * 1.04)) { let k = 0.55, hi = 1; for (let i = 0; i < 11; i++) { const q = (k + hi) / 2; if (this.beyondFoul(x * q * 1.04, z * q * 1.04)) hi = q; else k = q; } return [x * k, z * k]; }
    return [x, z];
  }
}

const KD = 0.0054, KL = 0.00205;
// 積分整段球路。回傳取樣陣列（每 1/60 秒）與關鍵事件
export function flyPath(field, o) {
  const { x = 0, y = 0.85, z = -0.4, ev, la, sp, wind = [0, 0], back = null, hook = 0, free = false } = o;
  const c = Math.cos(rad(la)), v = [ev * c * Math.sin(rad(sp)), ev * Math.sin(rad(la)), -ev * c * Math.cos(rad(sp))];
  return integrate(field, [x, y, z], v, { wind, lift: back ?? clamp((la + 2) / 22, -0.35, 1), hook, live: !free });
}
export function integrate(field, p0, v0, { wind = [0, 0], lift = 0, hook = 0, bounced = false, live = true, tmax = 11 } = {}) {
  const N = Math.ceil(tmax * 60), px = [], py = [], pz = [];
  let [x, y, z] = p0, [vx, vy, vz] = v0, t = 0;
  const dt = 1 / 240, kd = KD * (field.dome ? 1.085 : 1), kl = KL * lift * (field.dome ? 0.84 : 1);
  const ev = { land: null, hr: null, gr2: null, wall: null, dead: null, fair: null, rest: null, apex: 0, stand: null };
  let roll = false, nb = bounced ? 1 : 0, step = 0, decided = null;
  const acc = (vx, vy, vz) => { const rx = vx - wind[0], rz = vz - wind[1], sp = Math.hypot(rx, vy, rz) || 1e-6, dk = kd * sp; let ax = -dk * rx, ay = -dk * vy - 9.81, az = -dk * rz; if (kl) { const uy = vy / sp, ux = rx / sp, uz = rz / sp, lx = -uy * ux, ly = 1 - uy * uy, lz = -uy * uz, a = (kl * sp * sp) / (Math.hypot(lx, ly, lz) || 1); ax += lx * a; ay += ly * a; az += lz * a; } if (hook) { const h = hook * 0.0012 * sp * sp, hn = Math.hypot(rx, rz) || 1; ax += (-rz / hn) * h; az += (rx / hn) * h; } return [ax, ay, az]; };
  const inF = (x, z) => { const th = angOf(x, z); return Math.abs(th) <= 45 ? Math.hypot(x, z) < field.fence(th) : !field.beyondFoul(x, z); }, leave = () => { const E = field.env; if (!E) return false; ev.out = E.run({ x, y, z, vx, vy, vz, t, step }, [px, py, pz], acc, inF); return true; }; // 飛出場外：接著算到落地停下來
  const mark = (fair) => { if (decided == null) { decided = fair; ev.fair = fair; ev.tFair = t; } };
  px.push(x); py.push(y); pz.push(z);
  while (t < tmax) {
    if (!roll) {
      const rx = vx - wind[0], rz = vz - wind[1], sp = Math.hypot(rx, vy, rz) || 1e-6;
      const dk = kd * sp; let ax = -dk * rx, ay = -dk * vy - 9.81, az = -dk * rz;
      if (kl) { const uy = vy / sp, ux = rx / sp, uz = rz / sp; let lx = -uy * ux, ly = 1 - uy * uy, lz = -uy * uz; const ln = Math.hypot(lx, ly, lz) || 1; const a = (kl * sp * sp) / ln; ax += lx * a; ay += ly * a; az += lz * a; }
      if (hook) { const h = hook * 0.0012 * sp * sp, hn = Math.hypot(rx, rz) || 1; ax += (-rz / hn) * h; az += (rx / hn) * h; }
      vx += ax * dt; vy += ay * dt; vz += az * dt;
      x += vx * dt; y += vy * dt; z += vz * dt;
      if (y > ev.apex) ev.apex = y;
      if (y <= BALL_R && vy < 0) {
        y = BALL_R; const hs = Math.hypot(vx, vz), steep = clamp(-vy / (hs + 0.1), 0, 1.5);
        if (!ev.land) { ev.land = { t, x, z, v: hs }; const th = angOf(x, z), r = Math.hypot(x, z); if (Math.abs(th) > 45) { if (r > BD || steep > 0.9) mark(false); } else if (r > BD * 0.98) mark(true); }
        nb++;
        const e = (field.friction < 1 ? 0.54 : 0.45) * (field.isDirt(x, z) ? 1.05 : 1) * (1 - 0.3 * field.wet); /* 場地濕，球彈不高 */
        vy = -vy * e; const k = lerp(0.91, 0.6, clamp(steep, 0, 1)); vx *= k; vz *= k;
        if (vy < 0.75) { roll = true; vy = 0; }
      }
    } else {
      const s = Math.hypot(vx, vz); const dec = (field.isDirt(x, z) ? 3.0 : 3.9) * field.friction * (1 + 0.45 * field.wet);
      if (s < dec * dt || s < 0.15) { ev.rest = { t, x, z }; vx = vz = 0; if (decided == null) mark(Math.abs(angOf(x, z)) <= 45); break; }
      const k = (s - dec * dt) / s; vx *= k; vz *= k; x += vx * dt; z += vz * dt; y = BALL_R;
    }
    // 通過一、三壘時判定界內外
    if (decided == null && nb > 0) { const r = Math.hypot(x, z), th = angOf(x, z); if (r > BD * 0.99) mark(Math.abs(th) <= 45.05); else if (Math.abs(th) > 62 && z > -4 && nb > 1) mark(false); }
    // 牆
    if (live) {
      const th = angOf(x, z), r = Math.hypot(x, z);
      if (Math.abs(th) <= 45.4) {
        const f = field.fence(th);
        if (r >= f - 0.05) {
          if (y > field.wall) { if (nb === 0) { mark(true); ev.hr = { t, x, y, z, th }; } else { ev.gr2 = { t, x, z }; } ev.dead = { t, why: nb === 0 ? 'hr' : 'gr2' }; // 繼續飛一小段供畫面使用
            if (!leave()) for (let k = 0; k < 150; k++) { for (let q = 0; q < 4; q++) { const s2 = Math.hypot(vx, vy, vz); vx -= kd * s2 * vx * dt; vy -= (kd * s2 * vy + 9.81) * dt; vz -= kd * s2 * vz * dt; x += vx * dt; y = Math.max(standH(r, Math.hypot(x, z), field), y + vy * dt); z += vz * dt; if (y <= standH(r, Math.hypot(x, z), field) + 0.01) { vx *= 0.6; vz *= 0.6; vy = Math.abs(vy) * 0.25; } } px.push(x); py.push(y); pz.push(z); }
            break; }
          const nx = -x / r, nz = -z / r, vn = vx * nx + vz * nz;
          if (vn < 0) { vx -= 1.36 * vn * nx; vz -= 1.36 * vn * nz; vx *= 0.72; vz *= 0.72; if (!ev.wall) ev.wall = { t, x, z, y }; }
          x = (x * (f - 0.08)) / r; z = (z * (f - 0.08)) / r;
        }
      } else if (field.beyondFoul(x, z)) {
        if (y > 1.1) { mark(false); ev.stand = { t, x, z }; ev.dead = { t, why: 'stand' }; if (leave()) { x += vx * 0.44; z += vz * 0.44; break; } for (let k = 0; k < 40; k++) { x += vx / 90; z += vz / 90; y = Math.max(1.2, y + vy / 60); vy -= 9.8 / 60; px.push(x); py.push(y); pz.push(z); } break; }
        const q = Math.hypot(x, z) || 1; vx *= -0.3; vz *= -0.3; x -= (x / q) * 0.2; z -= (z / q) * 0.2; if (nb === 0) { mark(false); ev.land ||= { t, x, z, v: 0 }; } if (!ev.wall) ev.wall = { t, x, z, y };
      }
    }
    t += dt; step++;
    if (step % 4 === 0) { px.push(x); py.push(y); pz.push(z); if (px.length > N) break; }
  }
  if (decided == null) mark(Math.abs(angOf(x, z)) <= 45);
  if (!ev.land) ev.land = { t, x, z, v: 0 };
  ev.n = px.length; ev.T = (px.length - 1) / 60;
  ev.dist = Math.hypot(ev.land.x, ev.land.z);
  if (ev.hr) { ev.dist = carry(p0, v0, { wind, lift, hook, dome: field.dome }); }
  return { px, py, pz, ev };
}
const standH = (f, r, field) => (r <= f ? BALL_R : field.wall + Math.min(9, (r - f) * 0.42));
function carry(p0, v0, { wind, lift, hook, dome }) { // 不考慮牆，推估落地距離
  let [x, y, z] = p0, [vx, vy, vz] = v0; const dt = 1 / 120, kd = KD * (dome ? 1.085 : 1), kl = KL * lift * (dome ? 0.84 : 1);
  for (let i = 0; i < 1400 && y > 0; i++) { const rx = vx - wind[0], rz = vz - wind[1], sp = Math.hypot(rx, vy, rz), uy = vy / sp, ux = rx / sp, uz = rz / sp; let lx = -uy * ux, ly = 1 - uy * uy, lz = -uy * uz; const ln = Math.hypot(lx, ly, lz) || 1, a = (kl * sp * sp) / ln; vx += (-kd * sp * rx + lx * a) * dt; vy += (-kd * sp * vy - 9.81 + ly * a) * dt; vz += (-kd * sp * rz + lz * a) * dt; x += vx * dt; y += vy * dt; z += vz * dt; }
  return Math.hypot(x, z);
}
export const sampleAt = (P, t) => { const f = clamp(t * 60, 0, P.px.length - 1), i = Math.min(P.px.length - 2, Math.floor(f)), k = f - i; return P.px.length < 2 ? [P.px[0], P.py[0], P.pz[0]] : [lerp(P.px[i], P.px[i + 1], k), lerp(P.py[i], P.py[i + 1], k), lerp(P.pz[i], P.pz[i + 1], k)]; };
