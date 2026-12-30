// 球飛出場外之後的落點：用畫面上真正的看台、頂棚、外牆三角面，加上本壘後方護網，一小步一小步往前推
import { clamp } from '../util.js';
import { BALL_R } from './field.js';

const CELL = 2, DT = 1 / 240, H = Math.hypot;
export const NET = { y0: 1.1, y1: 11 };
// 球的路線離某一點最近的距離與時間；兩筆取樣之間用線段算
export function closest(P, e, t0 = 0, t1 = 99) {
  let b = [99, 0]; const n = P.px.length; for (let i = Math.max(1, Math.floor(t0 * 60)); i < n && (i - 1) / 60 < t1; i++) { const ax = P.px[i - 1], ay = P.py[i - 1], az = P.pz[i - 1], dx = P.px[i] - ax, dy = P.py[i] - ay, dz = P.pz[i] - az, l = dx * dx + dy * dy + dz * dz || 1, s = clamp(((e[0] - ax) * dx + (e[1] - ay) * dy + (e[2] - az) * dz) / l, 0, 1), d = H(ax + dx * s - e[0], ay + dy * s - e[1], az + dz * s - e[2]); if (d < b[0]) b = [d, (i - 1 + s) / 60]; } return b;
}
export class Hit {
  // p、ix：三角面的頂點與索引；net：護網的折線 [x, z, 朝外法線 x, z]；stands：看台（判斷球停在哪一區）
  constructor(p, ix, { net = [], stands = [] } = {}) {
    this.p = p; this.ix = ix; this.net = net; this.stands = stands; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < ix.length; i++) { const k = ix[i] * 3; x0 = Math.min(x0, p[k]); x1 = Math.max(x1, p[k]); z0 = Math.min(z0, p[k + 2]); z1 = Math.max(z1, p[k + 2]); }
    this.x0 = x0; this.z0 = z0; const nx = (this.nx = Math.ceil((x1 - x0) / CELL) + 1), nz = (this.nz = Math.ceil((z1 - z0) / CELL) + 1), T = ix.length / 3, at = (this.at = new Uint32Array(nx * nz + 1)), c = (v, o, n) => clamp(Math.floor((v - o) / CELL), 0, n - 1);
    const each = (f) => { for (let t = 0; t < T; t++) { const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, d = ix[t * 3 + 2] * 3, i0 = c(Math.min(p[a], p[b], p[d]), x0, nx), i1 = c(Math.max(p[a], p[b], p[d]), x0, nx), j0 = c(Math.min(p[a + 2], p[b + 2], p[d + 2]), z0, nz), j1 = c(Math.max(p[a + 2], p[b + 2], p[d + 2]), z0, nz); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * nx + i, t); } };
    each((k) => at[k + 1]++); for (let k = 0; k < nx * nz; k++) at[k + 1] += at[k]; this.L = new Uint32Array(at[nx * nz]); const w = at.slice(); each((k, t) => (this.L[w[k]++] = t));
  }
  // 線段打到最近的一面：回傳 [比例, 法線]（法線朝著球來的方向）
  cast(ax, ay, az, bx, by, bz) {
    const { p, ix, L, at, nx, nz, x0, z0 } = this, dx = bx - ax, dy = by - ay, dz = bz - az, i0 = Math.max(0, Math.floor((Math.min(ax, bx) - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx) - x0) / CELL)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - z0) / CELL)), j1 = Math.min(nz - 1, Math.floor((Math.max(az, bz) - z0) / CELL)); let best = 2, n = null;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * nx + i; for (let q = at[k]; q < at[k + 1]; q++) {
      const t = L[q] * 3, a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3, e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2], e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2], hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, d = e1x * hx + e1y * hy + e1z * hz; if (d > -1e-9 && d < 1e-9) continue;
      const f = 1 / d, sx = ax - p[a], sy = ay - p[a + 1], sz = az - p[a + 2], u = f * (sx * hx + sy * hy + sz * hz); if (u < -1e-4 || u > 1.0001) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (dx * qx + dy * qy + dz * qz); if (v < -1e-4 || u + v > 1.0001) continue; const s = f * (e2x * qx + e2y * qy + e2z * qz); if (s < 0 || s > 1 || s >= best) continue;
      let mx = e1y * e2z - e1z * e2y, my = e1z * e2x - e1x * e2z, mz = e1x * e2y - e1y * e2x; const l = H(mx, my, mz) || 1, g = mx * dx + my * dy + mz * dz > 0 ? -1 / l : 1 / l; best = s; n = [mx * g, my * g, mz * g]; } }
    return n ? [best, n] : null;
  }
  // 有沒有穿過護網的那條線：回傳 [x, z, 朝外法線 x, z]
  cross(ax, az, bx, bz) { const N = this.net, dx = bx - ax, dz = bz - az; for (let i = 0; i < N.length - 1; i++) { const a = N[i], b = N[i + 1], ex = b[0] - a[0], ez = b[1] - a[1], d = dx * ez - dz * ex; if (Math.abs(d) < 1e-9) continue; const s = ((a[0] - ax) * ez - (a[1] - az) * ex) / d, u = ((a[0] - ax) * dz - (a[1] - az) * dx) / d; if (s >= 0 && s <= 1 && u >= 0 && u <= 1) return [ax + dx * s, az + dz * s, a[2], a[3]]; } return null; }
  // 停在哪裡：in 內野下層、up 上層、ofL／ofR 外野、field 場內、out 場外、top 頂棚或牆頂
  where(x, y, z, inF) {
    if (y < 0.3) return inF(x, z) ? 'field' : 'out'; let r = 'top';
    for (const S of this.stands) { let b = null, bd = 9; for (const p of S.P) { const d = H(x - p.x, z - p.z); if (!b || d < bd) { b = p; bd = d; } } if (!b) continue; const o = (x - b.x) * b.nx + (z - b.z) * b.nz, k = Math.floor((o - S.o0) / 0.86); if (k >= -4 && k <= S.rows && Math.abs(y - (S.y0 + clamp(k, 0, S.rows - 1) * S.rise)) < 1.1) r = S.zone; } return r;
  }
  // s：離開場內那一刻的位置與速度；把後面的位置接在 px、py、pz（每 1/60 秒一筆），acc 是空中的加速度
  run(s, P, acc, inF) {
    let { x, y, z, vx, vy, vz, t, step } = s, net = null, hit = null, nb = 0, still = 0, wall = false; const [px, py, pz] = P, sp = H(vx, vy, vz) || 1; const hs = H(vx, vz) || 1, ux = vx / hs, uz = vz / hs; let ox = x - (vx / sp) * 1.2, oz = z - (vz / sp) * 1.2;
    for (let n = 0; n < 240 * 9; n++) {
      if (!nb && !net) { const a = acc(vx, vy, vz); vx += a[0] * DT; vy += a[1] * DT; vz += a[2] * DT; } else { vy -= 9.81 * DT; if (net && !nb) { const k = 1 - 2.4 * DT; vx *= k; vz *= k; } }
      let qx = x + vx * DT, qy = y + vy * DT, qz = z + vz * DT; const g = !wall && y > NET.y0 - 0.15 && y < NET.y1 ? this.cross(ox, oz, qx, qz) : null; ox = x; oz = z;
      if (g) { // 護網把球接住：往前的力道全被吸收，球貼著網子掉下來
        const d = vx * g[2] + vz * g[3] > 0 ? 1 : -1; if (!net) net = { t, x: g[0], y, z: g[1], v: H(vx, vy, vz) }; x = g[0] - g[2] * 0.24 * d; z = g[1] - g[3] * 0.24 * d; vx = -g[2] * 0.4 * d; vz = -g[3] * 0.4 * d; vy = Math.min(0, vy) * 0.12; ox = x; oz = z; wall = true;
      } else {
        const v = H(vx, vy, vz) || 1e-6, c = net && !nb ? null : this.cast(x, y, z, qx + (vx / v) * BALL_R, qy + (vy / v) * BALL_R, qz + (vz / v) * BALL_R); let N = null;
        if (c) { const [f, m] = c, l = v * DT + BALL_R; x += (vx / v) * Math.max(0, f * l - BALL_R); y += (vy / v) * Math.max(0, f * l - BALL_R); z += (vz / v) * Math.max(0, f * l - BALL_R); N = m; x += m[0] * 0.004; y += m[1] * 0.004; z += m[2] * 0.004; } else { x = qx; y = qy; z = qz; if (y <= BALL_R && vy < 0) { y = BALL_R; N = [0, 1, 0]; } }
        if (N) { const vn = vx * N[0] + vy * N[1] + vz * N[2], soft = !net && y > 0.4, e = -vn < 0.9 ? 0 : !soft ? 0.36 : Math.abs(N[1]) < 0.5 ? 0.12 : nb ? 0.22 : 0.3, k = -vn < 0.9 ? 1 - (soft ? 9 : 4.5) * DT : soft ? (nb ? 0.5 : 0.36) : 0.74; vx = (vx - vn * N[0]) * k - vn * e * N[0]; vy = (vy - vn * N[1]) * k - vn * e * N[1]; vz = (vz - vn * N[2]) * k - vn * e * N[2]; if (soft) { const b = vx * ux + vz * uz; if (b < 0) { vx -= ux * b * 0.75; vz -= uz * b * 0.75; } } /* 椅子和人把球擋住，不會一路彈回場內 */ if (-vn >= 0.9 || !hit) { nb++; if (!hit) hit = { t, x, y, z, v: -vn }; } wall = false; still = H(vx, vy, vz) < 0.32 && N[1] > 0.6 ? still + 1 : 0; if (still > 6) vx = vz = 0; if (still > 20) { t += DT; break; } }
      }
      t += DT; if (++step % 4 === 0) { px.push(x); py.push(y); pz.push(z); }
    }
    px.push(x); py.push(y); pz.push(z); return { t0: s.t, net, hit, end: t, k: this.where(x, y, z, inF), x, y, z };
  }
}
