// 季末流程：封存成績、退休、教練轉任、名人堂、退休背號、合約、集訓、新球季
import { clamp, by, ntd } from '../util.js';
import { TEAMS, POS_N } from '../data.js';
import { ovr, value, fairSalary, agePlayer, resetSeason, career, isP, createPlayer } from './player.js';
import { rngOf, leagueAvg, news, dirty, teamPlayers, refreshTeam, makeSchedule, blankRec, standings, money, freeNum, settleMonths, autoRoster } from './league.js';
import { seasonWar, legacy, AW_N } from './awards.js';
import { envOf, seasonTotals } from './adv.js';
import { coachFromPlayer, coachOffseason } from './staff.js';
import { runCamp } from './training.js';
import { trimRosters, tooFew, tune } from './draft.js';

const pack = (o) => { const r = {}; for (const k in o) { const v = o[k]; if (typeof v === 'number' ? v : v && Object.keys(v).length) r[k] = v; } return r; };

// 1. 封存本季成績
export function archive(L) {
  const lg = leagueAvg(L), rk = standings(L);
  L.prevRank = rk.map((r) => r.t); if (L.post?.champ != null) L.prevRank = [L.post.champ, ...L.prevRank.filter((t) => t !== L.post.champ)];
  (L.env ||= {})[L.year] = Object.fromEntries(Object.entries(envOf(...seasonTotals(L))).map(([k, v]) => [k, +v.toFixed(4)])); // 當季聯盟環境，之後算歷年 OPS+、wRC+、FIP 用
  for (const id in L.players) {
    const p = L.players[id]; if (p.team < 0) continue;
    const w = Math.round(seasonWar(L, p, lg) * 10) / 10, o = ovr(p);
    p.pk ||= {}; for (const k in p.r) p.pk[k] = Math.max(p.pk[k] || 0, p.r[k]);
    if (p.b.g || (p.p && p.p.g)) {
      p.hist.push({ y: L.year, t: p.team, o, w, b: p.b.pa ? pack(p.b) : undefined, p: p.p && p.p.o ? pack(p.p) : undefined, f: pack({ e: p.f.e, dp: p.f.dp, hi: p.f.hi, po: p.f.po, a: p.f.a }) });
      p.war = Math.round(((p.war || 0) + w) * 10) / 10; (p.tw ||= {})[p.team] = Math.round(((p.tw[p.team] || 0) + w) * 10) / 10;
    } else p.hist.push({ y: L.year, t: p.team, o, w: 0 });
    (p.ty ||= {})[p.team] = (p.ty[p.team] || 0) + 1; p.years++;
  }
  L.seasons.push({ y: L.year, rk: rk.map((r) => ({ t: r.t, w: r.w, l: r.l, k: r.k })), champ: L.post?.champ, half: L.champH });
  for (const T of L.teams) { T.hist.push({ y: L.year, w: T.rec.w, l: T.rec.l, k: T.rec.t, rk: rk.find((r) => r.t === T.id).rk, ch: L.post?.champ === T.id ? 1 : 0 }); T.finHist.push({ y: L.year, f: T.fin }); if (T.finHist.length > 6) T.finHist.shift(); }
}

// 2. 退休、教練、名人堂、退休背號
export function retireChance(p) {
  const o = ovr(p);
  if (p.age < 31) return o < 42 && p.age > 26 ? 0.4 : 0;
  return clamp((p.age - 33) * 0.085 + (64 - o) * 0.022 + (p.age >= 39 ? 0.25 : 0), 0, 0.97);
}
export function makeRetired(L, p) {
  const c = career(p, false);
  return { id: p.id, name: p.name, num: p.num, pos: p.pos, role: p.role, bats: p.bats, throws: p.throws, look: p.look, age: p.age, years: p.years, war: p.war || 0, tw: p.tw || {}, ty: p.ty || {}, team: p.team, last: p.team, c: { b: pack(c.b), p: pack(c.p) }, hist: p.hist, aw: p.aw, y: L.year, user: p.user ? 1 : 0, draft: p.draft, r: p.r, pk: p.pk || p.r, pit: p.pit, retired: 1, origin: p.origin };
}
export function doRetire(L, id, { coach = null } = {}) {
  const rng = rngOf(L), p = L.players[id]; if (!p) return null;
  const R = makeRetired(L, p), leg = legacy(p);
  L.retired[id] = R; delete L.players[id]; dirty(L);
  const old = L.teams[R.team]?.order; if (old) L.teams[R.team].order = null;
  let co = null;
  if (coach ?? rng.chance(clamp(0.16 + (p.war || 0) * 0.018 + (p.years - 8) * 0.03, 0.05, 0.85))) {
    co = coachFromPlayer(rng, p, p.war || 0); L.coaches[co.id] = co; L.coachPool.push(co.id); R.coach = co.id;
  }
  if (leg >= 14 || p.user) L.ballot.push({ id, y: L.year + 1, n: 0 });
  return { R, co, leg };
}
export function retirePhase(L) {
  const rng = rngOf(L), out = { y: L.year, ret: [], hof: [], nums: [], coach: [] };
  // 隊上戰力邊緣的老將多半會選擇高掛球鞋
  const edge = new Set();
  for (let t = 0; t < 6; t++) [...teamPlayers(L, t)].sort((a, b) => value(b) - value(a)).slice(30).forEach((p) => { if (p.age >= 31) edge.add(p.id); });
  for (const id of Object.keys(L.players)) {
    const p = L.players[id]; if (p.team < 0 || p.id === L.me) continue;
    if (p.origin === 'IMP' ? p.age > 36 || rng.chance(0.18) : rng.chance(edge.has(p.id) ? Math.max(0.62, retireChance(p)) : retireChance(p))) {
      if (p.origin === 'IMP') { if (p.war > 12) doRetire(L, id, { coach: false }); else { delete L.players[id]; dirty(L); } continue; }
      const x = doRetire(L, id);
      out.ret.push({ id: p.id, name: p.name, t: p.team, age: p.age, years: p.years, war: p.war || 0, pos: p.pos, num: p.num, coach: x.co ? x.co.id : null });
      if (x.co) out.coach.push(x.co.id);
    }
  }
  out.ret.sort(by((r) => r.war));
  for (const r of out.ret.slice(0, 3)) if (r.war > 5) news(L, `${TEAMS[r.t].nick}${r.name}宣布退休，${r.years} 年職棒生涯畫下句點${r.coach ? '，並將轉任教練' : ''}。`, { t: r.t, pid: r.id });
  out.hof = voteHof(L); out.nums = autoNumbers(L);
  // 精簡退休名單，避免存檔過大
  const keep = new Set([...L.ballot.map((b) => b.id), ...L.hof.map((h) => h.id), ...L.teams.flatMap((T) => T.ret.map((r) => r.id)), ...Object.values(L.coaches).map((c) => c.pid)]);
  for (const id in L.retired) { const R = L.retired[id]; if (!keep.has(+id) && !R.user && (R.war < 10 || L.year - R.y > 2) && L.year - R.y >= 1) { if (R.war < 14) delete L.retired[id]; else { delete R.look?._; if (R.hist.length) R.hist = R.hist.map((h) => ({ y: h.y, t: h.t, w: h.w, o: h.o })); } } }
  L.retireOut = out; return out;
}
export function hofPct(L, R, tries, rng) { const s = legacy(R); return clamp(1 + 99 / (1 + Math.exp(-(s - 47) / 6.5)) + tries * 2.5 + rng.n(0, 3.5), 0.4, 99.6); }
export function voteHof(L) {
  const rng = rngOf(L), out = [];
  L.ballot = L.ballot.filter((b) => {
    if (b.y > L.year) return true;
    const R = L.retired[b.id]; if (!R) return false;
    const pct = Math.round(hofPct(L, R, b.n, rng) * 10) / 10; b.n++; b.last = pct;
    out.push({ id: b.id, name: R.name, pct, in: pct >= 75, n: b.n });
    if (pct >= 75) { L.hof.push({ id: b.id, y: L.year, pct }); R.hof = L.year; news(L, `${R.name}以 ${pct}% 得票率入選棒球名人堂！`, { big: 1, pid: b.id }); return false; }
    return pct >= 5 && b.n < 8;
  });
  return out.sort(by((x) => x.pct));
}
export const teamLegacy = (R, t) => (R.tw?.[t] || 0) + R.aw.filter((a) => a.t === t).reduce((s, a) => s + ({ MVP: 6, TS: 3, GG: 0.8, B10: 1, CH: 1 }[a.k] || 1.2), 0) + (R.ty?.[t] || 0) * 0.6;
export function canRetireNum(L, R, t) { return (R.ty?.[t] || 0) >= 5 && teamLegacy(R, t) >= 24 && !L.teams[t].ret.some((x) => x.id === R.id); }
export function retireNumber(L, id, t, num = null) {
  const R = L.retired[id], T = L.teams[t], n = num ?? R.num;
  if (T.ret.some((x) => x.num === n)) return false;
  T.ret.push({ num: n, id, name: R.name, y: L.year });
  for (const p of teamPlayers(L, t)) if (p.num === n) p.num = freeNum(L, t, null, p);
  T.fans = clamp(T.fans + 2, 0, 99);
  news(L, `${TEAMS[t].full}宣布 ${n} 號成為退休背號，向${R.name}致敬。`, { big: 1, t, pid: id }); return true;
}
function autoNumbers(L) {
  const out = [];
  for (const id in L.retired) {
    const R = L.retired[id]; if (R.y !== L.year) continue;
    for (let t = 0; t < 6; t++) if ((R.ty?.[t] || 0) >= 6 && teamLegacy(R, t) >= 40 && !(L.mode === 'gm' && t === L.ut && !L.quiet)) if (retireNumber(L, id, t)) out.push({ id: +id, t, num: R.num, name: R.name });
  }
  return out;
}

// 3. 合約與自由球員
export const FA_YEARS = 7;
export function contractPhase(L) {
  const rng = rngOf(L); L.fa = [];
  for (const id in L.players) {
    const p = L.players[id]; if (p.team < 0) continue;
    p.con = (p.con || 1) - 1;
    if (p.con > 0) continue;
    p.ask = Math.round((fairSalary(p) * rng.f(0.96, 1.18)) / 5000) * 5000;
    const user = (L.mode === 'gm' && p.team === L.ut && !L.quiet) || (p.id === L.me && L.mode === 'career' && !L.quiet);
    if (user) { p.exp = 1; continue; }
    aiRenew(L, p, rng);
  }
}
function aiRenew(L, p, rng) {
  const T = teamPlayers(L, p.team), o = ovr(p);
  const fa = p.years >= FA_YEARS && o >= 58 && rng.chance(0.24);
  if (p.origin === 'IMP') { if (o < 66 || rng.chance(0.25)) { release(L, p); return; } }
  if (fa) { L.fa.push(p.id); p.faFrom = p.team; return; }
  if (o < 44 && p.age > 26 && !tooFew(L, p.team, p) && T.length > 34) { release(L, p); return; }
  p.sal = p.ask; p.con = rng.i(1, p.age < 31 ? 3 : 2); delete p.ask;
}
export function release(L, p) { const t = p.team; if (p.war > 8 && p.age > 32) doRetire(L, p.id); else delete L.players[p.id]; dirty(L); return t; }
// 自由球員對報價的評分
export function offerScore(L, p, t, sal, yrs) { const T = L.teams[t]; return (sal / (p.ask || fairSalary(p))) * 100 + (T.fans - 50) * 0.12 + ((T.hist[T.hist.length - 1]?.rk || 4) - 3.5) * -1.6 + (p.faFrom === t ? 6 : 0) + (yrs - 2) * (p.age > 31 ? 3 : 1); }
export function aiOffers(L, p, rng, skip = -1) {
  const v = [];
  for (let t = 0; t < 6; t++) {
    if (t === skip) continue;
    const T = teamPlayers(L, t), same = T.filter((q) => q.pos === p.pos && (q.role || 0) === (p.role || 0)).map((q) => ovr(q)).sort((a, b) => b - a);
    const need = ovr(p) > (same[0] || 40) ? 1.12 : ovr(p) > (same[1] || 40) ? 1.02 : 0.86;
    if (L.teams[t].cash < 3e7) continue;
    const sal = Math.round((p.ask * need * rng.f(0.93, 1.08)) / 5000) * 5000, yrs = p.age > 33 ? 1 : rng.i(2, 4);
    v.push({ t, sal, yrs, sc: offerScore(L, p, t, sal, yrs) + rng.n(0, 3) });
  }
  return v.sort(by((x) => x.sc));
}
export function signFA(L, p, t, sal, yrs) {
  const from = p.faFrom ?? p.team; p.team = t; dirty(L); p.sal = sal; p.con = yrs; p.roster = 1; p.num = freeNum(L, t, p.num, p); delete p.ask; delete p.exp; delete p.faFrom;
  if (from !== t) { p.joined = L.year; (p.trail ||= []).push({ y: L.year, from, to: t, how: '自由球員' }); news(L, `自由球員${p.name}與${TEAMS[t].full}簽下 ${yrs} 年合約，月薪 ${ntd(sal)}。`, { big: ovr(p) > 72 ? 1 : 0, pid: p.id, t }); }
  L.fa = (L.fa || []).filter((x) => x !== p.id);
}
export function finishContracts(L) {
  const rng = rngOf(L);
  for (const id in L.players) { const p = L.players[id]; if (p.exp && p.id !== L.me) { p.sal = p.ask; p.con = 1; delete p.exp; delete p.ask; } }
  for (const id of [...(L.fa || [])]) { const p = L.players[id]; if (!p) continue; const o = aiOffers(L, p, rng, L.mode === 'gm' && !L.quiet ? L.ut : -1)[0]; if (o) signFA(L, p, o.t, o.sal, o.yrs); else release(L, p); }
  L.fa = [];
  fillRosters(L, rng);
}
// 補足各守位人數並補進洋將
export function fillRosters(L, rng) {
  for (let t = 0; t < 6; t++) {
    const need = [['P', 'SP', 9], ['P', 'RP', 10], ['C', 0, 3], ['1B', 0, 2], ['2B', 0, 2], ['3B', 0, 2], ['SS', 0, 2], ['LF', 0, 2], ['CF', 0, 2], ['RF', 0, 2]];
    const T = () => teamPlayers(L, t);
    const mk = (o) => { const p = createPlayer(rng, { team: t, ...o }); L.players[p.id] = p; dirty(L); p.num = freeNum(L, t, null, p); p.joined = L.year; p.sal = fairSalary(p); p.con = rng.i(1, 2); return p; };
    let imp = T().filter((p) => p.origin === 'IMP').length;
    while (imp < 3) { mk({ pos: 'P', role: imp === 1 ? 'CP' : 'SP', origin: 'IMP', age: rng.i(26, 32), lvl: rng.f(5, 12), years: 0 }); imp++; }
    for (const [pos, role, n] of need) { let c = T().filter((p) => p.pos === pos && (!role || (role === 'SP') === (p.role === 'SP'))).length; while (c < n) { mk({ pos, role: role || undefined, age: rng.i(22, 29), lvl: -7 + tune(L), years: rng.i(0, 3), roster: 2 }); c++; } }
  }
}

// 4. 集訓後進入新球季
export function aiCamps(L) { const rng = rngOf(L); for (let t = 0; t < 6; t++) if (!(L.mode === 'gm' && t === L.ut && !L.quiet)) { const rich = L.teams[t].cash > 2e8; runCamp(L, t, rng.wpick(['basic', 'power', 'japan', 'usa', 'care'], rich ? [1, 2, 3, 3, 1] : [4, 2, 1, 0.3, 1]), rng); } }
// 戰績墊底的球隊練兵空間較大，避免聯盟長期一面倒
const BAL = [-0.35, -0.18, 0, 0.1, 0.3, 0.45];
export function newSeason(L) {
  const rng = rngOf(L), rep = [];
  for (const id in L.players) { const p = L.players[id]; const a = agePlayer(p, rng, p.id === L.me ? 0.35 : L.mode === 'gm' && p.team === L.ut ? 0 : BAL[L.prevRank.indexOf(p.team)] || 0); if (p.team === L.ut || p.id === L.me) rep.push({ id: p.id, ...a }); p.fat = 0; p.inj = 0; delete p.injN; p.form = clamp(Math.round(rng.n(0, 0.9)), -2, 2); p.pg = p.b.g || p.p?.g || 0; resetSeason(p); p.sp = 0; }
  coachOffseason(L, rng); settleMonths(L, 5);
  for (const T of L.teams) {
    T.rec = blankRec(); T.fin = {}; T.rotI = 0; T.auto = L.mode !== 'gm' || T.id !== L.ut ? true : T.auto; T.fans = clamp(T.fans + (50 - T.fans) * 0.15, 10, 98);
    const fw = 0.72 + T.fans / 160; if (T.spon) T.spon.amt = Math.round((8.6e7 * fw) / 1e6) * 1e6;
    if (T.id !== L.ut || L.mode !== 'gm') aiInvest(L, T, rng);
  }
  trimRosters(L);
  // 讓聯盟整體實力長期維持穩定
  { const f = Object.values(L.players).filter((p) => p.team >= 0 && p.roster === 1); L.lvl = f.reduce((s, p) => s + ovr(p), 0) / Math.max(1, f.length); }
  L.year++; L.day = 0; L.phase = 'h1'; L.post = null; L.champH = null; L.draft = null; L.devRep = rep;
  makeSchedule(L);
  for (let t = 0; t < 6; t++) { autoRoster(L, t); refreshTeam(L, t); L.teams[t].strength0 = teamPlayers(L, t).filter((p) => p.roster === 1).reduce((s, p) => s + ovr(p), 0) / 28 - 60; }
  news(L, `${L.year} 球季開幕！`, { big: 1 });
}
function aiInvest(L, T, rng) {
  const cost = [0, 25e6, 48e6, 90e6, 160e6];
  for (const k of rng.shuffle(['train', 'med', 'scout', 'park', 'cheer'])) { const c = cost[T.fac[k]]; if (c && T.cash > c + 1.2e8 && rng.chance(0.5)) { T.cash -= c; T.fac[k]++; break; } }
  if (T.cash > 6e8) T.cash = 6e8 + (T.cash - 6e8) * 0.4;
  if (T.cash < 4e7) T.cash = 4e7;
}
export { AW_N, POS_N, value, isP, money };
