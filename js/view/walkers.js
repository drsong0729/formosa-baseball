// 會離開座位的觀眾：起立、側身走到走道、上下階梯、從出入口離開，過一會兒再走回自己的位子坐下
import { clamp, lerp } from '../util.js';

const RD = 0.86, V = 1.05; // 每排深度、走路速度（公尺／秒）
const pos = (S, u, i, t) => { const n = S.P.length - 1, j = clamp(Math.floor(u), 0, n - 1), f = u - j, a = S.P[j], b = S.P[j + 1], o = S.o0 + (i + t) * RD; return [lerp(a.x, b.x, f) + lerp(a.nx, b.nx, f) * o, S.y0 + clamp(i, 0, S.rows - 1) * S.rise, lerp(a.z, b.z, f) + lerp(a.nz, b.nz, f) * o]; };
const path = (P) => { const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2])); return { P, s, L: s.at(-1) }; };
export class Walkers {
  constructor(st, L, n, rng, rz, loc) {
    this.rng = rng; this.list = []; const c = L.filter((s) => s.k != null && st.stands[s.k].gate?.length && Math.abs(near(st.stands[s.k].ais, s.j) - s.j) < 4.6); rng.shuffle(c); const used = new Set(), stage = (p) => rz.some((q) => { const [f, l] = loc({ x: p[0], z: p[2] }, q); return Math.abs(l) < 8 && f > (q.bk > 5 ? -6.3 : -5) && f < 3.4; });
    for (const s of c) { if (this.list.length >= n) break; const S = st.stands[s.k], g = near(S.gate, s.j), k0 = s.k + '/' + s.row + '/' + Math.round(s.j / 2); if (used.has(k0)) continue; const A = Math.abs(g - s.j) < 5 ? g : near(S.ais, s.j), out = this.route(S, s, A, A === g), other = S.rows > 4 ? this.route(S, s, A, false, clamp(s.row + rng.pick([-1, 1]) * rng.i(3, 6), 0, S.rows - 1)) : null; if (out.P.some(stage) || other?.P.some(stage)) continue; used.add(k0);
      const w = { s, x: s.x, y: s.y, z: s.z, r: s.r, up: 0, ph: 0, amp: 0, st: 'sit', t: rng.f(0, 20), out: A === g ? out : null, other: other || out, d: 0, v: V * rng.f(0.85, 1.2) }; this.list.push(w); const q = rng.next(); if (q < 0.34) { w.p = this.pick(w); w.st = 'go'; w.up = 1; w.d = rng.f(0, w.p.L); } else if (q < 0.5 && w.out) { w.p = w.out; w.st = 'away'; w.t = rng.f(2, 25); w.y = -50; } }
  }
  // 座位 → 前緣 → 沿著這一排到走道 → 階梯 →（出入口或另一排）
  route(S, s, A, exit, to = S.rows - 1) { const P = [[s.x, s.y, s.z], pos(S, s.j, s.row, 0.1)], d = Math.sign(A - s.j), n = Math.ceil(Math.abs(A - s.j)); for (let k = 1; k <= n; k++) P.push(pos(S, k === n ? A : s.j + d * k, s.row, 0.1)); const e = Math.sign(to - s.row); for (let i = s.row; i !== to; i += e) P.push(pos(S, A, i + e, 0.35)); if (exit) { P.push(pos(S, A, S.rows - 1, 1)); P.push(pos(S, A, S.rows - 1, 1.9)); } return path(P); }
  pick(w) { return w.out && this.rng.chance(0.6) ? w.out : w.other; }
  update(dt, hot) {
    const R = this.rng; dt = Math.min(dt, 0.1); for (const w of this.list) {
      if (w.st === 'sit') { w.up = Math.max(0, w.up - dt * 1.6); w.amp = 0; w.r = turn(w.r, w.s.r, dt * 5); if (!hot && (w.t -= dt) <= 0) { if (R.chance(0.15)) { w.st = 'stretch'; w.t = R.f(3, 8); } else { w.st = 'rise'; w.p = this.pick(w); w.d = 0; } } continue; }
      if (w.st === 'stretch') { w.up = Math.min(1, w.up + dt * 1.6); if ((w.t -= dt) <= 0) { w.st = 'sit'; w.t = R.f(4, 18); } continue; } // 站起來活動一下又坐下
      if (w.st === 'rise') { w.up = Math.min(1, w.up + dt * 1.6); if (w.up >= 1) w.st = 'go'; continue; }
      if (w.st === 'away') { if ((w.t -= dt) <= 0) w.st = 'back'; else continue; }
      if (w.st === 'stay') { w.amp = Math.max(0, w.amp - dt * 4); w.r = turn(w.r, w.s.r, dt * 4); if ((w.t -= dt) <= 0) w.st = 'back'; continue; }
      const f = w.st === 'go' ? 1 : -1, p = w.p; w.d = clamp(w.d + f * w.v * dt, 0, p.L); let i = 0; while (i < p.P.length - 2 && p.s[i + 1] < w.d) i++; const a = p.P[i], b = p.P[i + 1], k = (w.d - p.s[i]) / (p.s[i + 1] - p.s[i] || 1); w.x = lerp(a[0], b[0], k); w.y = lerp(a[1], b[1], k); w.z = lerp(a[2], b[2], k); w.up = 1; w.amp = Math.min(1, w.amp + dt * 4); w.ph += w.v * dt * 6.4; w.r = turn(w.r, Math.atan2((b[0] - a[0]) * f, (b[2] - a[2]) * f), dt * 7);
      if (f > 0 && w.d >= p.L) { if (p === w.out) { w.st = 'away'; w.t = R.f(4, 16); w.y = -50; w.amp = 0; } else { w.st = 'stay'; w.t = R.f(3, 12); } } else if (f < 0 && w.d <= 0) { w.st = 'sit'; w.x = w.s.x; w.y = w.s.y; w.z = w.s.z; w.t = R.f(3, 20); }
    }
  }
}
function near(A, u) { let b = A[0], d = 1e9; for (const x of A) if (Math.abs(x - u) < d) { d = Math.abs(x - u); b = x; } return b ?? 1e9; }
function turn(a, b, k) { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * Math.min(1, k); }
