// 季中選秀會
import { clamp, by, ntd } from '../util.js';
import { SCHOOLS_HS, SCHOOLS_UNI, SCHOOLS_AMA, TEAMS } from '../data.js';
import { createPlayer, ovr, value, isP, fairSalary, prospect } from './player.js';
import { rngOf, news, money, freeNum, dirty, teamPlayers, refreshTeam } from './league.js';

export const ROUNDS = 8;
export const bonusOf = (pick) => { const r = Math.floor(pick / 6), k = pick % 6; const base = [600, 340, 230, 150, 100, 70, 45, 25][r], step = [38, 16, 12, 8, 5, 3, 2, 1][r]; return (base - k * step) * 10000; };

// 聯盟平均實力過高或過低時，微調新秀水準
export const tune = (L) => clamp((67.5 - (L.lvl ?? 67)) * 0.7, -6, 5);
export function makePool(L, n = 60) {
  const rng = rngOf(L), pool = [];
  for (let i = 0; i < n; i++) {
    const org = rng.wpick(['HS', 'UNI', 'AMA', 'RET'], [5, 4, 1.6, 0.35]);
    const age = org === 'HS' ? rng.i(18, 19) : org === 'UNI' ? rng.i(21, 23) : org === 'AMA' ? rng.i(22, 26) : rng.i(26, 31);
    const pos = rng.wpick(['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'], [27, 6, 4, 4, 4, 7, 3, 4, 4]);
    const p = createPlayer(rng, { pos, age, origin: org, years: 0, lvl: (org === 'HS' ? -11.5 : org === 'UNI' ? -7.5 : org === 'AMA' ? -5.5 : 1) + tune(L), sd: 8.5, roster: 2 });
    for (let k2 = 0; k2 < 4 && ovr(p) < 33; k2++) { const o = ovr(p), d = Math.ceil((33 - o) / 1.4) + rng.i(0, 3); for (const k in p.r) if (k !== 'lead' || pos === 'C') p.r[k] += d; if (p.pit) for (const x of p.pit) x.lv += d; p.pot = Math.max(p.pot + (k2 ? 0 : Math.round(d * 1.2)), ovr(p)); }
    p.team = -1; p.school = rng.pick(org === 'HS' ? SCHOOLS_HS : org === 'UNI' ? SCHOOLS_UNI : org === 'AMA' ? SCHOOLS_AMA : ['美國小聯盟', '日本獨立聯盟']);
    pool.push(p);
  }
  return pool;
}
// 球探看到的評價（有誤差）
export function scouted(L, p, t) {
  const lv = L.teams[t]?.fac.scout || 1, e = [0, 7, 5, 3.5, 2.2, 1.2][lv];
  const h = (s) => { let x = (p.id * 2654435761 + s * 97 + t * 1013) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x % 1000) / 500 - 1; };
  const o = clamp(Math.round(ovr(p) + h(1) * e), 20, 99); return { o, pot: clamp(Math.round((p.show ?? p.pot) + h(2) * e * 1.5), o, 99), err: e };
}
export const publicRank = (p) => (p.show ? value({ ...p, pot: p.show }) : value(p)) + (p.user ? 6 : 0);

export function startDraft(L) {
  const rng = rngOf(L);
  L.pool = L.pool.filter((p) => p.user || p.custom).concat(makePool(L, 60));
  const order = [...L.prevRank].reverse();
  L.pool.sort(by((p) => publicRank(p) + rng.n(0, 9)));
  L.draft = { y: L.year, order, i: 0, picks: [], done: false, board: L.pool.map((p) => p.id) };
  news(L, `${L.year} 年季中選秀會登場，${L.pool.length} 名新秀參選，狀元籤在${TEAMS[order[0]].full}手上。`, { big: 1 });
  return L.draft;
}
export const onClock = (L) => { const d = L.draft; return d.done ? -1 : d.order[d.i % 6]; };
export const poolLeft = (L) => { const s = new Set(L.draft.picks.map((x) => x.id)); return L.pool.filter((p) => !s.has(p.id)); };

export function aiChoice(L, t) {
  const rng = rngOf(L), left = poolLeft(L), mine = teamPlayers(L, t), rd = Math.floor(L.draft.i / 6);
  const got = L.draft.picks.filter((x) => x.t === t).map((x) => L.pool.find((p) => p.id === x.id));
  const need = (p) => { const grp = (q) => (isP(q) ? 'P' : q.pos === 'C' ? 'C' : ['LF', 'CF', 'RF'].includes(q.pos) ? 'O' : 'I'); const g = grp(p); const have = mine.filter((q) => q.age < 26 && grp(q) === g).length + got.filter((q) => grp(q) === g).length * 2.4; const ideal = { P: 9, C: 2, O: 4, I: 6 }[g]; return clamp(1.18 - (have / ideal) * 0.16, 0.7, 1.2); };
  const userLate = L.pool.find((p) => p.user && left.includes(p));
  if (userLate && rd >= 5) return userLate;
  return left.map((p) => { const s = scouted(L, p, t); return { p, v: (6 + prospect(s.o, s.pot, p.age) + Math.pow(Math.max(0, s.o - 38), 2.15) / 12) * need(p) * rng.f(0.86, 1.14) * (p.user ? 1.03 : 1) }; }).sort(by((x) => x.v))[0]?.p;
}
export function pick(L, pid) {
  const d = L.draft, t = onClock(L), p = L.pool.find((x) => x.id === pid);
  if (!p || t < 0) return null;
  const n = d.i, e = { t, id: pid, n, r: Math.floor(n / 6) + 1, bonus: bonusOf(n) };
  d.picks.push(e); d.i++;
  if (d.i >= ROUNDS * 6 || !poolLeft(L).length) d.done = true;
  return e;
}
export function passPick(L) { const d = L.draft; d.i++; if (d.i >= ROUNDS * 6) d.done = true; }
export function autoDraft(L, stopAt = -1) { while (!L.draft.done) { const t = onClock(L); if (t === stopAt) return; const p = aiChoice(L, t); if (!p) { passPick(L); continue; } pick(L, p.id); } }

export function finishDraft(L) {
  const d = L.draft; let userPick = null;
  // 自創球員若落選，由順位最高的球隊以自主培訓合約簽下
  for (const p of poolLeft(L).filter((x) => x.user || x.custom)) d.picks.push({ t: d.order[0], id: p.id, n: ROUNDS * 6, r: ROUNDS + 1, bonus: 200000 });
  for (const e of d.picks) {
    const p = L.pool.find((x) => x.id === e.id);
    p.team = e.t; p.years = 0; p.joined = L.year; p.draft = { y: L.year, r: e.r, n: e.n + 1, t: e.t, bonus: e.bonus }; p.con = 3;
    p.roster = ovr(p) >= 58 || p.user ? 1 : 2; p.sal = Math.max(p.roster === 1 ? 100000 : 60000, Math.min(fairSalary(p), 160000));
    L.players[p.id] = p; dirty(L); p.num = freeNum(L, e.t, p.wantNum ?? null, p);
    money(L, e.t, -e.bonus, '新秀簽約金');
    if (p.user) userPick = e;
    if (e.n < 3 || p.user) news(L, `${TEAMS[e.t].full}第 ${e.r} 輪${e.n < 6 ? ['（狀元）', '（榜眼）', '（探花）', '', '', ''][e.n] : ''}指名${p.name}，簽約金 ${ntd(e.bonus)}。`, { pid: p.id, t: e.t, big: e.n === 0 || p.user ? 1 : 0 });
  }
  L.pool = []; L.lastDraft = { y: L.year, picks: d.picks }; dirty(L);
  trimRosters(L);
  for (let t = 0; t < 6; t++) refreshTeam(L, t);
  return userPick;
}
// 名單過多時釋出邊緣球員
export function trimRosters(L, max = 44) {
  for (let t = 0; t < 6; t++) {
    const cut = teamPlayers(L, t).filter((p) => p.id !== L.me && !p.user && p.draft?.y !== L.year).sort((a, b) => value(a) - value(b));
    let n = teamPlayers(L, t).length - max;
    for (const p of cut) { if (n <= 0) break; if (tooFew(L, t, p)) continue; delete L.players[p.id]; dirty(L); n--; }
  }
}
export function tooFew(L, t, p) {
  const T = teamPlayers(L, t);
  if (p.pos === 'C') return T.filter((x) => x.pos === 'C').length <= 3;
  if (isP(p)) return T.filter((x) => isP(x) && (x.role === 'SP') === (p.role === 'SP')).length <= (p.role === 'SP' ? 8 : 9);
  return T.filter((x) => x.pos === p.pos).length <= 2 && p.pos !== 'DH';
}
