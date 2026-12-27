// 先發名單、打序、投手分工
import { ovr, canPlay, fldAt } from './player.js';
import { by } from '../util.js';

const NEED = ['C', 'SS', 'CF', '2B', '3B', 'RF', 'LF', '1B', 'DH'];
export function autoOrder(hitters, { rest = 72, must = null } = {}) {
  const ok = hitters.filter((p) => p.inj <= 0);
  const eff = (p, pos) => ovr(p, pos) + p.form * 1.2 - (p.fat > rest ? 14 : p.fat > 50 ? 4 : 0) - (canPlay(p, pos) ? 0 : 12) + (must === p.id ? 60 : 0) + (pos === 'C' && p.pos !== 'C' ? -45 : 0);
  const pick = {}, used = new Set();
  for (const pos of NEED) {
    let b = null, bv = -999;
    for (const p of ok) if (!used.has(p.id)) { const v = eff(p, pos); if (v > bv) { bv = v; b = p; } }
    if (!b) continue;
    pick[pos] = b; used.add(b.id);
  }
  // 交換改善
  for (let it = 0; it < 3; it++) {
    let ch = false;
    for (const a of NEED) for (const b of NEED) {
      if (a >= b || !pick[a] || !pick[b]) continue;
      if (eff(pick[a], b) + eff(pick[b], a) > eff(pick[a], a) + eff(pick[b], b) + 0.01) { [pick[a], pick[b]] = [pick[b], pick[a]]; ch = true; }
    }
    for (const a of NEED) for (const p of ok) if (!used.has(p.id) && pick[a] && eff(p, a) > eff(pick[a], a) + 0.01) { used.delete(pick[a].id); used.add(p.id); pick[a] = p; ch = true; }
    if (!ch) break;
  }
  const list = NEED.filter((x) => pick[x]).map((pos) => ({ p: pick[pos], pos }));
  return battingOrder(list);
}
export function battingOrder(list) {
  const L = [...list], out = [];
  const take = (f) => { L.sort(by((x) => f(x.p.r))); return L.shift(); };
  const all = (r) => r.con * 0.42 + r.pow * 0.4 + r.eye * 0.18;
  const s3 = take((r) => all(r) + r.con * 0.1), s4 = take((r) => all(r) * 0.6 + r.pow * 0.6);
  const s1 = take((r) => r.con * 0.38 + r.eye * 0.3 + r.spd * 0.42), s5 = take((r) => all(r) * 0.6 + r.pow * 0.45);
  const s2 = take((r) => r.con * 0.55 + r.eye * 0.22 + r.spd * 0.2);
  L.sort(by((x) => all(x.p.r)));
  out.push(s1, s2, s3, s4, s5, ...L);
  return out.filter(Boolean).map((x) => ({ pid: x.p.id, pos: x.pos }));
}
export function pitchingStaff(pitchers) {
  const ok = pitchers.filter((p) => p.inj <= 0);
  const sp = ok.filter((p) => p.role === 'SP').sort(by((p) => ovr(p)));
  const rp = ok.filter((p) => p.role !== 'SP').sort(by((p) => ovr(p) + (p.role === 'CP' ? 4 : 0)));
  const rot = sp.slice(0, 5);
  while (rot.length < 5 && rp.length > 4) rot.push(rp.pop());
  return { rot, cl: rp[0], su: rp.slice(1, 3), mid: rp.slice(3).concat(sp.slice(5)) };
}
export function defenseOf(order, get) {
  let s = 0, w = 0;
  const W = { C: 1, '1B': 0.7, '2B': 1.3, '3B': 1.1, SS: 1.5, LF: 0.9, CF: 1.4, RF: 0.95 };
  for (const o of order) if (W[o.pos]) { const p = get(o.pid); s += (fldAt(p, o.pos) * 0.8 + p.r.spd * 0.2) * W[o.pos]; w += W[o.pos]; }
  return w ? s / w : 50;
}
