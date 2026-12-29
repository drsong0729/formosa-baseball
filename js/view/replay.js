// 電視轉播式重播：依這個 play 的關鍵時刻，挑不同機位剪成幾個鏡頭
import { clamp, lerp, smooth } from '../util.js';
import { BASES, D } from '../match/field.js';
export const FPS = 32;

const who = (v, m) => { const id = m.k === 'out' ? m.by : m.pid; return v.cast.map.get(id + (m.pos === 'C' ? 'catcher' : 'player')) || v.cast.map.get(id + 'player'); };
const atT = (v, i, sec) => { const t = (v.rec[i]?.t ?? 0) + sec; let j = i; while (j < v.rec.length - 1 && v.rec[j].t < t) j++; return j; };
const P = (a) => a.g.position;
const poss = (v, i, a) => { const q = v.rec[clamp(Math.round(i), 0, v.rec.length - 1)]?.a.find((w) => w[0] === a); return q ? [q[1], q[3]] : null; };
const ballAt = (v, i) => v.rec[clamp(Math.round(i), 0, v.rec.length - 1)].b;

// ── 機位 ────────────────────────────────
const swing = {
  low: (m) => ({ n: '打者正面低角度', cam: (v, b, u) => ({ p: [-m * lerp(2.5, 2.1, u), 0.85, lerp(-3.4, -3.0, u)], l: [m * 0.55, 1.08, -0.3], f: 33 }) }),
  side: (m) => ({ n: '一三壘側', cam: (v, b, u) => ({ p: [-m * 5.6, 1.35, lerp(-1.1, -1.5, u)], l: [m * 0.3, 1.1, -0.45], f: 25 }) }),
  back: (m) => ({ n: '打者背後', cam: (v, b, u) => ({ p: [m * 3.6, 1.7, lerp(2.5, 2.1, u)], l: [m * 0.35, 1.05, -1.0], f: 32 }) }),
  top: (m) => ({ n: '高空俯瞰', cam: (v, b, u) => ({ p: [-m * 0.7, 5.6, lerp(-4.2, -3.8, u)], l: [m * 0.4, 0.8, -0.35], f: 30 }) }),
};
const cf = () => ({ n: '中外野鏡頭', cam: () => ({ p: [2.6, 6.4, -70], l: [0.05, 1.15, -2], f: 6.6 }) });
const chase = () => ({ n: '追球鏡頭', cam: (v, b) => { const r = Math.hypot(b.x, b.z) || 1; return { p: [b.x - (b.x / r) * 9 + 2.5, Math.max(1.7, b.y * 0.75 + 1.4), b.z - (b.z / r) * 9], l: [b.x, Math.max(0.7, b.y), b.z], f: 40, k: 7 }; } });
const low = (x, z, s) => ({ n: '場邊低角度', cam: (v, b) => { const r = Math.hypot(x, z) || 1, [cx, cz] = v.core.F.clampIn(x + (z / r) * s * 5.2 - (x / r) * 1.5, z - (x / r) * s * 5.2 - (z / r) * 1.5, 1.2); return { p: [cx, 1.3, cz], l: [lerp(b.x, x, 0.25), Math.max(0.6, b.y * 0.9), lerp(b.z, z, 0.25)], f: 38, k: 9 }; } });
const wall = (x, y, z) => ({ n: '看台鏡頭', cam: (v, b) => { const r = Math.hypot(x, z) || 1; return { p: [x + (x / r) * 7 + (z / r) * 4, y + 6.5, z + (z / r) * 7 - (x / r) * 4], l: [b.x, b.y, b.z], f: 42, k: 9 }; } });
const front = (a, s) => ({ n: '守備員特寫', cam: (v, b, u) => { const p = P(a), r = Math.hypot(p.x, p.z) || 1, dx = -p.x / r, dz = -p.z / r, k = lerp(5.6, 4.7, u), [cx, cz] = v.core.F.clampIn(p.x + dx * k - dz * s * 2.4, p.z + dz * k + dx * s * 2.4, 0.8); return { p: [cx, 1.45, cz], l: [p.x, Math.max(1.0, Math.min(1.42, lerp(1.1, b.y, 0.2))), p.z], f: 35, k: 12 }; } });
const behind = (a, s) => ({ n: '守備員後方', cam: (v, b) => { const p = P(a), r = Math.hypot(p.x, p.z) || 1, at = (k) => v.core.F.clampIn(p.x + dx * 6 * k + dz * s * 2.2, p.z + dz * 6 * k - dx * s * 2.2, 0.8); let dx = p.x / r, dz = p.z / r, [cx, cz] = at(1); if (Math.hypot(cx - p.x, cz - p.z) < 4.6) { dx = -dx; dz = -dz; [cx, cz] = at(1); } return { p: [cx, 1.5, cz], l: [p.x - dx * 2, clamp(lerp(1.1, b.y, 0.25), 1.1, 2.9), p.z - dz * 2], f: 45, k: 9 }; } });
const bagLow = (b, s) => { const [bx, bz] = BASES[b % 4], ox = bx, oz = bz + D, l = Math.hypot(ox, oz) || 1, nx = ox / l, nz = oz / l, hm = b % 4 === 0; return { n: hm ? '本壘低角度' : '壘包低角度', cam: (v, q, u) => { const k = lerp(5.4, 4.6, u); return hm ? { p: [s * 4.4, 1.15, lerp(-3.6, -3.2, u)], l: [0, 0.85, 0.1], f: 36, k: 12 } : { p: [bx + nx * k - nz * s * 2.6, 1.05, bz + nz * k + nx * s * 2.6], l: [bx, 0.95, bz], f: 36, k: 12 }; } }; };
const bagHigh = (b, s) => { const [bx, bz] = BASES[b % 4], ox = -bx, oz = -D - bz, l = Math.hypot(ox, oz) || 1, nx = ox / l, nz = oz / l; return { n: '內野高角度', cam: (v, q, u) => ({ p: [bx + nx * 8.5 - nz * s * 3.4, lerp(4.4, 3.8, u), bz + nz * 8.5 + nx * s * 3.4], l: [bx, 0.8, bz], f: 32, k: 12 }) }; };
const runr = (a, s) => ({ n: '跑者鏡頭', cam: (v) => { const p = P(a), r = a.g.rotation.y, dx = Math.sin(r), dz = Math.cos(r); return { p: [p.x + dx * 5.2 - dz * s * 2.6, 1.5, p.z + dz * 5.2 + dx * s * 2.6], l: [p.x, 1.05, p.z], f: 34, k: 8 }; } });

// 組鏡頭表。kind：hr／hit／out／base
export function plan(v, kind, info = {}) { const S = plan1(v, kind, info), n = v.rec.length; if (info.fan && S.length && n > 12) S.push({ a: n - 9, b: n - 3, sp: 6 / (FPS * 1.7), fan: info.fan, name: '看台反應', plain: true }); return S; }
function plan1(v, kind, info) { // 有跳接（或跳起來搆球）就一定要有那一段
  if (kind === 'k') return planK(v, info);
  const S = plan0(v, kind, info), n = v.rec.length; if (kind === 'hr' || !S.length) return S; const J = v.marks.filter((x) => x.k === 'jump').sort((a, b) => b.h - a.h)[0];
  if (J && !S.some((q) => q.a <= J.i - 4 && q.b >= J.top + 6)) { const c = front(J.ac, v.rng.chance(0.5) ? 1 : -1), a = clamp(J.i - 14, 0, n - 3), b = clamp(J.top + 13, a + 4, n - 1); S.push({ a, b, sp: 0.45, cam: c.cam, name: '跳接' }); S.sort((x, y) => x.a - y.a); }
  return S;
}
function plan0(v, kind, info = {}) {
  const n = v.rec.length, M = v.marks, S = [], g = v.rng, m = v.core.bat?.m || -1, sd = () => (g.chance(0.5) ? 1 : -1), one = (L) => { const q = L.filter((x) => x !== v.lastRp); v.lastRp = g.pick(q.length ? q : L); return v.lastRp; };
  const get = (k) => M.find((x) => x.k === k), all = (k) => M.filter((x) => x.k === k), add = (a, b, sp, c, hitAt) => { a = clamp(a, 0, n - 3); b = clamp(b, a + 4, n - 1); if (c) S.push({ a, b, sp, cam: c.cam, name: c.n, hitAt }); };
  const hit = get('hit'); const swingShot = (sp = 0.3, k = null) => hit && add(hit.i - 15, hit.i + 9, sp, swing[k || one(['low', 'side', 'back', 'top'])](m), hit.i);
  if (kind === 'hr' && hit) {
    swingShot(0.26, one(['low', 'side'])); add(hit.i - 20, hit.i + 26, 0.62, g.chance(0.55) ? cf() : swing.back(m), hit.i); const T = atT(v, Math.min(hit.i, n - 1), info.t), q = ballAt(v, T); add(T - 58, T + 14, 0.85, g.chance(0.7) ? wall(q[0], q[1], q[2]) : chase()); return S;
  }
  const outs = all('out'), fl = M.filter((x) => x.k === 'field' || (x.k === 'out' && x.how === 'air'));
  if (kind === 'hit' && hit) {
    swingShot(); const f = fl[0], a = f && who(v, f), L = get('land'), x = f?.i ?? n - 10; if (L && x - L.i > 40) { const q = ballAt(v, L.i); add(L.i - 24, L.i + 26, 0.75, low(q[0], q[2], sd())); } else { const q = ballAt(v, Math.max(hit.i + 12, x - 6)); add(Math.max(hit.i + 8, x - 40), x + 8, 0.8, a && g.chance(0.45) ? behind(a, sd()) : g.chance(0.5) ? low(q[0], q[2], sd()) : chase()); }
    const b = +info.code?.[0]; const r = v.cast.map.get(info.pid + 'player'); if (b >= 2 && r) { const [bx, bz] = BASES[b % 4]; let ar = -1; for (let i = hit.i + 40; i < n; i++) { const q = poss(v, i, r); if (q && Math.hypot(q[0] - bx, q[1] - bz) < 1.1) { ar = i; break; } } if (ar > 0) add(ar - 30, ar + 8, 0.6, g.chance(0.5) ? bagLow(b, sd()) : runr(r, sd())); }
    const hm = all('run').at(-1); if (hm && !(b >= 2 && S.length > 2)) add(hm.i - 28, hm.i + 8, 0.6, bagLow(4, sd())); return S;
  }
  if (kind === 'out') {
    const f = fl[0], a = f && who(v, f); if (f && a) { const air = f.k === 'out', y0 = v.rec[clamp(f.i - 40, 0, n - 1)]?.a.find((w) => w[0] === a)?.[2] ?? 0, jump = v.rec.slice(Math.max(0, f.i - 10), f.i + 6).some((q) => (q.a.find((w) => w[0] === a)?.[2] ?? 0) > y0 + 0.14); /* 跳接一定要拍到起跳到落地 */ if (air || jump) { if (f.dive || jump || g.chance(0.5)) { add(f.i - 34, f.i + (jump ? 14 : 5), 0.75, behind(a, sd())); add(f.i - 17, f.i + 13, 0.34, front(a, sd())); } else { swingShot(0.34); add(f.i - 24, f.i + 12, 0.42, front(a, sd())); } } else add(f.i - 14, f.i + (f.dive ? 20 : 17), f.dive ? 0.4 : 0.5, front(a, sd())); }
    const gr = outs.filter((x) => x.how !== 'air' && x.how !== 'iff' && x.base); for (const o of gr.slice(0, 2)) add(o.i - 20, o.i + 8, gr.length > 1 ? 0.45 : 0.36, g.chance(0.6) ? bagLow(o.base, sd()) : bagHigh(o.base, sd())); if (gr.length === 1 && !a) add(gr[0].i - 18, gr[0].i + 8, 0.4, bagHigh(gr[0].base, sd())); return S;
  }
  if (kind === 'base') { const o = outs[0]; if (!o) return S; const b = o.base || info.base || 2; add(o.i - 26, o.i + 5, 0.6, bagHigh(b, sd())); add(o.i - 18, o.i + 10, 0.32, bagLow(b, sd())); }
  return S;
}
export const planLen = (S) => S.reduce((t, s) => t + (s.dur || (s.b - s.a) / (FPS * s.sp)), 0);

// 三振：追球 → 打者正側面 → 主審後上方。時間軸用比賽時間（秒），球的位置直接由球路算出來，慢動作才不會抖
function planK(v, info) {
  const e = info.e, X = v.rec, n = X.length, m = v.core.bat?.m || -1, tc = e.t0 + e.T, te = e.t0 + e.T * 1.066, at = (t) => { let j = 0; while (j < n - 2 && X[j + 1].ct <= t) j++; return j; }, S = []; if (!n || X[0].ct > e.t0 + 0.08) return S;
  const pt = `${info.name}　${e.v} km/h`, sh = (seg, name, cam, o = {}) => { const L = seg.map(([t0, t1, d]) => [Math.max(t0, X[0].ct), Math.min(t1, X[n - 1].ct), d]).filter((q) => q[1] - q[0] > 0.02); if (!L.length) return; const a = at(L[0][0]), b = at(L.at(-1)[1]) + 1, dur = L.reduce((t, q) => t + q[2], 0); S.push({ a, b, dur, seg: L, sp: 0.2, name, cam, e, te, ...o }); };
  // 1 跟在球後面飛向本壘，最後停在打者前方
  sh([[e.t0 - 0.1, e.t0, 0.35], [e.t0, tc - 0.02, 2.0], [tc - 0.02, te + 0.1, 0.75]], `追球鏡頭　${pt}`, (q, b) => { const u = clamp((b.z + 16.8) / 16, 0, 1), s = -m, z = Math.min(b.z - lerp(1.9, 2.8, u), -2.8); return { p: [b.x * 0.8 + s * lerp(0.95, 0.55, smooth(u)), b.y * 0.8 + lerp(0.7, 0.52, u), z], l: [b.x * 0.92, b.y * 0.94, Math.max(b.z + 0.9, z + 3)], f: q.port ? lerp(27, 24, u) : lerp(38, 35, u), k: 26 }; }, { trace: 0.09 });
  // 2 站在打者正面的側邊，看揮棒和球進手套
  sh([[tc - 0.3, tc - 0.12, 0.7], [tc - 0.12, tc + 0.1, 1.9], [tc + 0.1, tc + 0.42, 0.7]], `打者正面　${pt}`, (q, b, u) => ({ p: [-m * lerp(6.0, 5.5, u), 1.3, lerp(-1.5, -1.1, u)], l: [m * 0.35, 1.02, q.port ? -0.1 : -0.62], f: q.port ? 34 : 28 }), { trace: 0.07, sw: info.sw });
  // 3 主審後上方：整條球路畫出來，加上好球帶與進壘點
  sh([[e.t0 - 0.06, te + 0.02, 2.7], [te + 0.02, te + 0.75, 0.95]], `主審後上方　${pt}`, (q, b, u) => ({ p: [-m * 1.05, lerp(5.3, 5.0, u), lerp(6.6, 6.2, u)], l: [-m * 0.12, q.port ? 1.6 : 1.95, -1.7], f: q.port ? 23 : 35 }), { trace: 9, zone: true });
  return S;
}
