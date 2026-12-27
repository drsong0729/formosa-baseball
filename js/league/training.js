// 訓練：球季中每週訓練、特訓、休賽季集訓
import { clamp } from '../util.js';
import { ovr, isP } from './player.js';
import { staffSkill } from './staff.js';
import { P as getP, teamPlayers, money, news } from './league.js';
import { TEAMS, RATE_N } from '../data.js';

export const FOCUS_H = { bal: '均衡發展', con: '打擊技巧', pow: '長打力', eye: '選球眼', spd: '速度跑壘', fld: '守備', arm: '臂力' };
export const FOCUS_P = { bal: '均衡發展', vel: '球速', ctl: '控球', stu: '球威變化球', sta: '體力', men: '抗壓' };
export const INTEN = ['輕鬆恢復', '正常訓練', '高強度'];
const COACH_FOR = { con: 'hit', pow: 'hit', eye: 'hit', spd: 'run', fld: 'fld', arm: 'fld', lead: 'fld', vel: 'pit', ctl: 'pit', stu: 'pit', sta: 'con', men: 'mgr' };
const LIMIT = { spd: 0.55, arm: 0.55, vel: 0.6, pow: 0.85 };

export const ageF = (a) => (a <= 20 ? 1.6 : a <= 22 ? 1.4 : a <= 25 ? 1.15 : a <= 28 ? 0.85 : a <= 31 ? 0.55 : a <= 34 ? 0.32 : 0.18);
export function gainRate(L, p, k) {
  const o = ovr(p), gap = clamp(((p.pot || o) - o) / 8, 0.07, 1.4);
  const c = staffSkill(L, p.team, COACH_FOR[k] || 'hit'), fac = L.teams[p.team]?.fac.train || 1;
  const farmB = p.roster === 2 ? 0.75 + staffSkill(L, p.team, 'farm') / 170 : 1;
  return ageF(p.age) * gap * (0.55 + c / 110) * (1 + 0.12 * (fac - 1)) * (LIMIT[k] || 1) * farmB;
}
// 累積小數成長，滿 1 就提升能力。回傳提升量
export function addXp(p, k, v) {
  p.xp[k] = (p.xp[k] || 0) + v; let n = 0;
  while (p.xp[k] >= 1) { p.xp[k] -= 1; if (p.r[k] < 99) { p.r[k]++; n++; } }
  while (p.xp[k] <= -1) { p.xp[k] += 1; if (p.r[k] > 10) { p.r[k]--; n--; } }
  if (n) p.pot = Math.max(p.pot, ovr(p));
  return n;
}
export const attrsOf = (p) => (isP(p) ? ['vel', 'ctl', 'stu', 'sta', 'men'] : p.pos === 'C' ? ['con', 'pow', 'eye', 'spd', 'fld', 'arm', 'lead'] : ['con', 'pow', 'eye', 'spd', 'fld', 'arm']);

export function weeklyTraining(L, t, rng) {
  const T = L.teams[t], plan = T.plan, user = L.mode === 'gm' && t === L.ut;
  const it = [0.5, 1, 1.5][plan.inten] * clamp(1 - ((L.lvl ?? 65) - 65.5) * 0.08, 0.45, 1.25), ups = [];
  for (const p of teamPlayers(L, t)) {
    if (p.inj > 0 || (p.id === L.me && L.mode === 'career')) continue;
    const f = p.tf || (isP(p) ? plan.pit : plan.hit), at = attrsOf(p);
    const sp = p.sp ? 2.1 : 1;
    for (const k of at) {
      const w = f === 'bal' ? 0.42 : f === k ? 1 : 0.16;
      const n = addXp(p, k, 0.062 * w * it * sp * gainRate(L, p, k) * rng.f(0.6, 1.4));
      if (n && (p.sp || user)) ups.push({ p, k, n });
    }
    if (p.pit && rng.chance(0.05 * it * sp)) { const x = rng.pick(p.pit); if (x.lv < 95) x.lv++; }
    p.fat = clamp(p.fat + [0, 1.5, 6][plan.inten] + (p.sp ? 7 : 0), 0, 120);
    if (p.sp) money(L, t, -90000, '特別訓練');
    if (plan.inten === 2 && rng.chance(0.004)) p.form = clamp(p.form - 1, -3, 3);
  }
  if (user && ups.length) { T.ups = (T.ups || []).concat(ups.map((u) => ({ id: u.p.id, k: u.k, n: u.n, d: L.day }))).slice(-40); }
  return ups;
}

export const CAMPS = {
  basic: { n: '國內秋訓', cost: 2e6, d: '回到基本動作，全隊各項能力小幅成長。', g: { con: 0.7, pow: 0.7, eye: 0.7, spd: 0.6, fld: 1, arm: 0.6, lead: 0.8, vel: 0.6, ctl: 0.9, stu: 0.7, sta: 0.8, men: 0.6 } },
  power: { n: '重量訓練營', cost: 7e6, d: '專攻爆發力：長打力、球速、體力明顯提升。', g: { con: 0.3, pow: 2, eye: 0.2, spd: 0.7, fld: 0.2, arm: 1.3, lead: 0.2, vel: 1.7, ctl: 0.2, stu: 0.8, sta: 1.7, men: 0.4 } },
  japan: { n: '沖繩合同集訓', cost: 16e6, d: '與日本球隊同場練球，打擊技巧、控球與守備進步。', g: { con: 1.8, pow: 0.6, eye: 1.4, spd: 0.6, fld: 1.9, arm: 0.6, lead: 1.8, vel: 0.5, ctl: 1.9, stu: 0.9, sta: 0.8, men: 1.4 } },
  usa: { n: '美國數據訓練營', cost: 28e6, d: '高速攝影加上數據分析，球威與長打突破，年輕選手受惠最多。', g: { con: 1.3, pow: 2.1, eye: 1.1, spd: 0.5, fld: 0.6, arm: 0.9, lead: 1, vel: 1.9, ctl: 1.1, stu: 2.2, sta: 0.8, men: 0.7 } },
  care: { n: '休養復健計畫', cost: 4e6, d: '老將退化減緩、舊傷痊癒，新球季較不易受傷。', g: { con: 0.2, pow: 0.2, eye: 0.3, spd: 0.4, fld: 0.2, arm: 0.3, lead: 0.3, vel: 0.4, ctl: 0.3, stu: 0.3, sta: 0.5, men: 0.5 }, care: 1 },
};
export function runCamp(L, t, key, rng) {
  const c = CAMPS[key], out = [];
  money(L, t, -c.cost, '休賽季集訓');
  for (const p of teamPlayers(L, t)) {
    if (p.id === L.me && L.mode === 'career') continue;
    const b = ovr(p), r0 = { ...p.r };
    for (const k of attrsOf(p)) addXp(p, k, c.g[k] * 0.42 * Math.min(1.8, gainRate(L, p, k) + 0.08) * rng.f(0.3, 1.7) + (c.care && p.age > 31 ? 0.55 : 0));
    p.inj = 0; delete p.injN;
    const a = ovr(p); out.push({ id: p.id, b, a, d: attrsOf(p).map((k) => [k, p.r[k] - r0[k]]).filter((x) => x[1]) });
  }
  out.sort((x, y) => y.a - y.b - (x.a - x.b));
  if (t === L.ut) news(L, `${TEAMS[t].nick}完成${c.n}，${out.filter((x) => x.a > x.b).length} 名球員能力提升。`, { t });
  return out;
}
export const attrN = (k) => RATE_N[k];
export { getP };
