// 聯盟草創期的傳奇：名人堂成員與退休背號，讓紀錄館一開始就有歷史
import { clamp } from '../util.js';
import { createPlayer, isP } from './player.js';

export function seedLegends(L, rng) {
  const gf = L.opt.games / 120, Y = L.year, base = [['P', 'SP'], ['1B'], ['SS'], ['C'], ['CF'], ['3B'], ['P', 'CP'], ['LF'], ['2B'], ['RF']], pos = rng.shuffle(base);
  for (let i = 0; i < 9; i++) {
    const t = i % 6, [ps, role] = pos[i], p = createPlayer(rng, { pos: ps, role, age: 40, origin: 'AMA', lvl: 12, sd: 2, years: 0 }), n = rng.i(14, 19), end = Y - rng.i(4, 13), st = end - n + 1, hist = [], aw = []; let war = 0;
    const lv = rng.f(0.92, 1.12), pw = clamp((p.r.pow - 50) / 40, 0.05, 1.2), sp = clamp((p.r.spd - 40) / 45, 0, 1.1);
    for (let k = 0; k < n; k++) {
      const y = st + k, a = Math.sin(((k + 1.4) / (n + 1.6)) * Math.PI) ** 0.55 * lv * rng.f(0.86, 1.1), h = { y, t, o: Math.round(clamp(60 + a * 24, 50, 95)), f: { e: rng.i(1, 9) } };
      if (!isP(p)) { const pa = Math.round(gf * clamp(505 * Math.min(1, a + 0.12), 120, 530)), bb = Math.round(pa * rng.f(0.07, 0.12)), ab = pa - bb - Math.round(8 * gf), H = Math.round(ab * clamp(0.222 + a * 0.085, 0.2, 0.372)), hr = Math.round(pa * (0.006 + pw * 0.04) * a), d = Math.round(H * rng.f(0.15, 0.21)), tr = rng.i(0, 4); h.b = { g: Math.round(pa / 4.3), pa, ab, h: H, d, t: Math.round(tr * gf), hr, r: Math.round(H * 0.34 + hr * 0.6 + bb * 0.2), rbi: Math.round(H * 0.31 + hr * 1.45), bb, so: Math.round(pa * rng.f(0.11, 0.2)), sb: Math.round(gf * sp * 32 * a * rng.f(0.6, 1.2)), hbp: Math.round(5 * gf), sf: Math.round(3 * gf) }; h.w = +(a * 5.6 - 0.9 + rng.f(-0.6, 0.8)).toFixed(1); }
      else if (role === 'SP') { const o = Math.round(gf * clamp(470 * Math.min(1.05, a + 0.05), 120, 560)), er = Math.round(((3.75 - a * 1.25 + rng.f(-0.3, 0.3)) * o) / 27), w = Math.round((o / 32) * clamp(0.42 + a * 0.36, 0.3, 0.85)); h.p = { g: Math.round(o / 18.5), gs: Math.round(o / 18.8), w, l: Math.max(1, Math.round(o / 32 - w + 3 * gf)), o, h: Math.round(o * 0.33), er, r: er + Math.round(6 * gf), bb: Math.round(o * 0.085), so: Math.round((o / 3) * (0.62 + a * 0.32)), hr: Math.round(o * 0.026), sv: 0, hld: 0 }; h.w = +(a * 5.4 - 0.6 + rng.f(-0.5, 0.8)).toFixed(1); }
      else { const o = Math.round(gf * 170 * Math.min(1.1, a + 0.15)), er = Math.round(((3.1 - a * 1.35 + rng.f(-0.3, 0.3)) * o) / 27); h.p = { g: Math.round(o / 2.9), gs: 0, w: Math.round(gf * rng.i(1, 5)), l: Math.round(gf * rng.i(1, 5)), sv: Math.round(gf * 33 * a * rng.f(0.7, 1.1)), hld: Math.round(gf * rng.i(0, 6)), o, h: Math.round(o * 0.27), er, r: er + 2, bb: Math.round(o * 0.09), so: Math.round((o / 3) * (0.95 + a * 0.28)), hr: Math.round(o * 0.018) }; h.w = +(a * 3.4 - 0.2 + rng.f(-0.3, 0.6)).toFixed(1); }
      war += h.w; hist.push(h); const A = (k2, c) => rng.chance(c) && aw.push({ y, k: k2, t, pos: ps }); if (a > 0.9) { A('B10', 0.62); A('GG', ps === 'P' ? 0.2 : 0.4); if (!isP(p)) { A('AVG', 0.16); A('HR', pw > 0.6 ? 0.3 : 0.02); A('RBI', pw > 0.5 ? 0.22 : 0.05); A('SB', sp > 0.75 ? 0.3 : 0); A('HIT', 0.18); } else if (role === 'SP') { A('W', 0.28); A('ERA', 0.24); A('SO', 0.24); } else A('SV', 0.42); A('MVP', role === 'CP' ? 0.04 : 0.15); } A('CH', 0.17);
    }
    aw.unshift({ y: st, k: 'ROY', t, pos: ps }); const C = { b: {}, p: {} }; for (const h of hist) for (const s of ['b', 'p']) if (h[s]) for (const k in h[s]) C[s][k] = (C[s][k] || 0) + h[s][k];
    const num = i < 6 ? rng.pick([1, 3, 5, 7, 10, 17, 18, 21, 23, 25, 32, 42, 51, 52, 59, 61, 71, 99].filter((x) => !L.teams[t].ret.some((r) => r.num === x))) : p.num || rng.i(11, 60), hy = Math.min(Y - 1, end + rng.i(1, 3));
    const R = { id: p.id, name: p.name, num, pos: ps, role, bats: p.bats, throws: p.throws, look: p.look, age: 22 + n, years: n, war: +war.toFixed(1), tw: { [t]: +war.toFixed(1) }, ty: { [t]: n }, team: t, last: t, c: C, hist, aw, y: end, user: 0, r: p.r, pk: p.r, pit: p.pit, retired: 1, origin: p.origin, hof: hy, legend: 1 };
    L.retired[R.id] = R; L.hof.push({ id: R.id, y: hy, pct: +rng.f(76, 98.6).toFixed(1) }); if (i < 6) { for (const q of Object.values(L.players)) if (q.team === t && q.num === num) { const u = new Set(Object.values(L.players).filter((x) => x.team === t).map((x) => x.num)); let v = 60; while (u.has(v) || v === num) v++; q.num = v; } L.teams[t].ret.push({ num, id: R.id, name: R.name, y: end + 1 }); }
  }
  L.hof.sort((a, b) => a.y - b.y);
}
