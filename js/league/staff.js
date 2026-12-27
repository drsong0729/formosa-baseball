// 教練團：能力、薪資、退休球員轉任教練
import { clamp } from '../util.js';
import { makeName, COACH_KEYS } from '../data.js';
import { ovr } from './player.js';

let _cid = 0;
export const setCoachId = (n) => { _cid = n; };
export const coachSalary = (sk) => Math.round((70000 * Math.exp((sk - 40) * 0.042)) / 5000) * 5000;
export function newCoach(rng, main, lvl, from = null) {
  const s = {};
  for (const k of COACH_KEYS) s[k] = clamp(Math.round(lvl - 12 + rng.n(0, 8)), 20, 95);
  const m = main || rng.pick(COACH_KEYS); s[m] = clamp(Math.round(lvl + rng.n(4, 5)), 30, 97);
  const c = { id: 'c' + ++_cid, name: makeName(rng), age: rng.i(40, 60), s, main: m, team: -1, look: null };
  if (from) Object.assign(c, from);
  c.sal = coachSalary(c.s[c.main]); return c;
}
// 由退休球員能力推算教練能力
export function coachFromPlayer(rng, p, war = 0) {
  const r = p.r, P = p.pos === 'P', fame = clamp(war * 0.55, 0, 18), lead = r.men || r.lead || 50;
  const b = 40 + fame * 0.6;
  const s = {
    hit: P ? b - 14 : b + ((p.pk?.con || r.con) + (p.pk?.pow || r.pow) + (p.pk?.eye || r.eye) - 150) * 0.22,
    pit: P ? b + ((p.pk?.ctl || r.ctl) + (p.pk?.stu || r.stu) - 100) * 0.3 : p.pos === 'C' ? b + (r.lead - 50) * 0.3 : b - 14,
    fld: P ? b - 10 : b + ((p.pk?.fld || r.fld) - 50) * 0.45, run: P ? b - 14 : b + ((p.pk?.spd || r.spd) - 50) * 0.35,
    con: b - 2, mgr: b - 4 + (p.pos === 'C' || p.pos === 'SS' ? 7 : 0) + (lead - 50) * 0.18 + p.years * 0.5, farm: b + 2 + p.years * 0.3,
  };
  for (const k in s) s[k] = clamp(Math.round(s[k] + rng.n(0, 5)), 22, 96);
  const main = Object.keys(s).sort((x, y) => s[y] - s[x])[0];
  return newCoach(rng, main, 50, { name: p.name, age: p.age, s, main, pid: p.id, look: p.look, ex: { pos: p.pos, num: p.num, team: p.team } });
}
export function staffSkill(L, t, k) { const T = L.teams[t]; if (!T) return 50; const c = L.coaches[T.staff[k]]; return c ? c.s[k] : 34; }
export function hireCoach(L, t, k, cid) {
  const T = L.teams[t], old = T.staff[k], c = L.coaches[cid];
  if (!c) return false;
  if (old && old !== cid) { L.coaches[old].team = -1; L.coaches[old].role = null; L.coachPool.push(old); }
  for (const kk of COACH_KEYS) if (T.staff[kk] === cid) T.staff[kk] = null;
  T.staff[k] = cid; c.team = t; c.role = k; L.coachPool = L.coachPool.filter((x) => x !== cid);
  c.sal = coachSalary(c.s[k]); return true;
}
export function fireCoach(L, t, k) { const T = L.teams[t], c = L.coaches[T.staff[k]]; if (!c) return; c.team = -1; c.role = null; L.coachPool.push(c.id); T.staff[k] = null; }
// 休賽季：AI 球隊補強教練、教練老化退休
export function coachOffseason(L, rng) {
  for (const id in L.coaches) { const c = L.coaches[id]; c.age++; if (c.age > 68 && rng.chance(0.4)) { if (c.team >= 0) { const T = L.teams[c.team]; for (const k in T.staff) if (T.staff[k] === id) T.staff[k] = null; } delete L.coaches[id]; L.coachPool = L.coachPool.filter((x) => x !== id); } else for (const k in c.s) if (rng.chance(0.3)) c.s[k] = clamp(c.s[k] + rng.i(-1, 2), 20, 97); }
  while (L.coachPool.length < 7) { const c = newCoach(rng, null, rng.f(44, 70)); L.coaches[c.id] = c; L.coachPool.push(c.id); }
  if (L.coachPool.length > 22) L.coachPool.splice(14).forEach((id) => { if (!L.coaches[id]?.pid) delete L.coaches[id]; else L.coachPool.push(id); });
  for (const T of L.teams) {
    for (const k of COACH_KEYS) {
      const user = L.mode === 'gm' && T.id === L.ut;
      const cur = L.coaches[T.staff[k]];
      if (user && cur) continue;
      const best = L.coachPool.map((x) => L.coaches[x]).filter(Boolean).sort((a, b) => (b.s[k] + (b.ex?.team === T.id ? 6 : 0)) - (a.s[k] + (a.ex?.team === T.id ? 6 : 0)))[0];
      if (best && (!cur || best.s[k] > cur.s[k] + 6)) hireCoach(L, T.id, k, best.id);
    }
  }
}
export { ovr };
