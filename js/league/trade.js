// 球員交易系統：價值評估、AI 報價、執行交易
import { clamp, sum, by, ntd } from '../util.js';
import { TEAMS, POS_S } from '../data.js';
import { ovr, value, isP, fairSalary } from './player.js';
import { teamPlayers, dirty, refreshTeam, news, mail, money, freeNum, dateOf } from './league.js';

export const DEADLINE = 126; // 7/31
export const tradeOpen = (L) => (L.phase === 'h1' || L.phase === 'h2') ? L.day <= DEADLINE : ['draft', 'contract', 'camp'].includes(L.phase);
const CASH = 14 / 1e6;

export function needFactor(L, t, p) {
  const T = teamPlayers(L, t).filter((x) => x.id !== p.id);
  const o = ovr(p);
  if (isP(p)) { const s = T.filter((x) => isP(x) && (x.role === 'SP') === (p.role === 'SP')).map((x) => ovr(x)).sort((a, b) => b - a); const n = p.role === 'SP' ? 4 : 5; return o > (s[n - 1] ?? 40) + 2 ? 1.12 : o < (s[n] ?? 40) ? 0.8 : 1; }
  const s = T.filter((x) => x.pos === p.pos).map((x) => ovr(x)).sort((a, b) => b - a);
  return o > (s[0] ?? 42) + 2 ? 1.18 : o < (s[1] ?? 40) ? 0.76 : 0.96;
}
export const valFor = (L, t, p) => value(p) * needFactor(L, t, p) * (p.sal > fairSalary(p) * 1.3 ? 0.88 : 1);

// 對方（ai）是否接受：give＝我方送出，get＝我方得到，cash>0＝我方付給對方
export function evalTrade(L, me, ai, give, get, cash = 0) {
  const G = give.map((id) => L.players[id]), Q = get.map((id) => L.players[id]);
  if (!G.length && !Q.length) return { ok: false, ratio: 0, why: '先選擇要交換的球員。' };
  if (!Q.length || !G.length && cash <= 0) return { ok: false, ratio: 0, why: Q.length ? '至少要送出一名球員或現金。' : '選擇想要的對方球員。' };
  if (cash > 0 && L.teams[me].cash < cash) return { ok: false, ratio: 0, why: '球團資金不足。' };
  if (cash < 0 && L.teams[ai].cash < -cash + 2e7) return { ok: false, ratio: 0.2, why: '對方付不出這筆現金。' };
  const inV = sum(G, (p) => valFor(L, ai, p)) + Math.max(0, cash) * CASH, outV = sum(Q, (p) => valFor(L, ai, p)) + Math.max(0, -cash) * CASH;
  const top = Math.max(...Q.map((p) => ovr(p)));
  let need = 1.04 + (top >= 80 ? 0.14 : top >= 74 ? 0.06 : 0) + Math.max(0, G.length - Q.length) * 0.05;
  const ratio = inV / Math.max(1, outV * need);
  const left = teamPlayers(L, ai).length - Q.length + G.length;
  if (left > 46) return { ok: false, ratio, why: '對方名單已滿，減少送出的人數。' };
  const chk = depthOk(L, ai, get, give) && depthOk(L, me, give, get);
  if (!chk) return { ok: false, ratio, why: '交易後會有一方缺捕手、先發投手或野手，湊不出名單。' };
  const why = ratio >= 1 ? '對方願意接受。' : ratio > 0.9 ? '只差一點，再加一點誠意。' : ratio > 0.7 ? '對方覺得不夠划算。' : '對方完全沒興趣。';
  return { ok: ratio >= 1, ratio, why };
}
function depthOk(L, t, out, inn) {
  const o = new Set(out), T = teamPlayers(L, t).filter((p) => !o.has(p.id)).concat(inn.map((id) => L.players[id]));
  const c = (f) => T.filter(f).length;
  return c((p) => p.pos === 'C') >= 2 && c((p) => isP(p) && p.role === 'SP') >= 6 && c((p) => isP(p) && p.role !== 'SP') >= 7 && c((p) => !isP(p)) >= 15 && c((p) => ['LF', 'CF', 'RF'].includes(p.pos)) >= 4;
}
export function execTrade(L, a, b, fromA, fromB, cash = 0) {
  const mv = (ids, to) => ids.forEach((id) => {
    const p = L.players[id], old = p.team;
    (p.trail ||= []).push({ y: L.year, from: old, to, how: '交易' });
    p.team = to; p.joined = L.year; dirty(L); p.num = freeNum(L, to, p.num, p); p.lock = 0; p.sp = 0; p.block = 0;
    if (p.roster === 2 && ovr(p) > 58) p.roster = 1;
  });
  mv(fromA, b); mv(fromB, a); dirty(L);
  if (cash) { money(L, a, -cash, '交易現金'); money(L, b, cash, '交易現金'); }
  const nm = (ids) => ids.map((id) => `${POS_S[L.players[id].pos]}${L.players[id].name}`).join('、') || '現金';
  news(L, `【交易】${TEAMS[a].nick}送出 ${nm(fromA)}${cash > 0 ? `＋${ntd(cash)}` : ''}，從${TEAMS[b].nick}換回 ${nm(fromB)}${cash < 0 ? `＋${ntd(-cash)}` : ''}。`, { big: 1, trade: 1, t: a, t2: b });
  L.tradeLog = [{ y: L.year, d: L.day, a, b, fromA: [...fromA], fromB: [...fromB], cash }, ...(L.tradeLog || [])].slice(0, 60);
  refreshTeam(L, a); refreshTeam(L, b);
}

// AI 之間交易、AI 向玩家報價、生涯模式交易要求
export function aiTradeTick(L, rng) {
  if (!(L.phase === 'h1' || L.phase === 'h2') || L.day > DEADLINE) return;
  const hot = L.day > DEADLINE - 26 ? 2.2 : 1;
  const user = L.mode === 'gm' ? L.ut : -1;
  if (rng.chance(0.2 * hot)) {
    const [a, b] = rng.shuffle([0, 1, 2, 3, 4, 5].filter((t) => t !== user)).slice(0, 2);
    const d = findDeal(L, a, b, rng); if (d) execTrade(L, a, b, d[0], d[1]);
  }
  if (user >= 0 && !L.quiet && rng.chance(0.16 * hot) && L.inbox.filter((m) => m.type === 'trade' && !m.done).length < 3) {
    const ai = rng.pick([0, 1, 2, 3, 4, 5].filter((t) => t !== user)), d = findDeal(L, user, ai, rng, true);
    if (d) mail(L, { type: 'trade', from: ai, give: d[0], get: d[1], cash: d[2] || 0, exp: L.day + 14, text: `${TEAMS[ai].full}提出交易：想要${L.players[d[0][0]].name}，願意送出${d[1].map((x) => L.players[x].name).join('、')}${d[2] ? `，另加現金 ${ntd(-d[2])}` : ''}。` });
  }
  const c = L.career, me = L.players[L.me];
  if (L.mode === 'career' && me && c) {
    const want = c.reqTrade != null, p = want ? 0.5 : c.trust < 22 ? 0.03 : 0.004;
    if (rng.chance(p * hot)) {
      const opts = [0, 1, 2, 3, 4, 5].filter((t) => t !== me.team && (c.reqTrade == null || c.reqTrade < 0 || t === c.reqTrade));
      for (const t of rng.shuffle(opts)) {
        const v = value(me), cand = teamPlayers(L, t).filter((q) => Math.abs(value(q) - v) < v * 0.3 + 12 && depthOk(L, me.team, [me.id], [q.id]) && depthOk(L, t, [q.id], [me.id])).sort(by((q) => needFactor(L, me.team, q)));
        if (cand[0]) { const from = me.team; execTrade(L, from, t, [me.id], [cand[0].id]); c.reqTrade = null; c.trust = 50; c.traded = { from, to: t, y: L.year, d: L.day, for: cand[0].name }; break; }
      }
    }
  }
}
function findDeal(L, a, b, rng, toUser = false) {
  const A = teamPlayers(L, a).filter((p) => p.id !== L.me && p.inj <= 0 && !(toUser && p.block)), B = teamPlayers(L, b).filter((p) => p.id !== L.me && p.inj <= 0);
  for (let i = 0; i < 70; i++) {
    const p = rng.pick(A), q = rng.pick(B);
    if (p.origin === 'IMP' || q.origin === 'IMP') continue;
    const va = value(p), vb = value(q); if (va < 40 || vb < 40) continue;
    if (needFactor(L, b, p) < 1 || needFactor(L, a, q) < 0.95) continue;
    const r = vb / va;
    if (r > 0.88 && r < 1.14 && depthOk(L, a, [p.id], [q.id]) && depthOk(L, b, [q.id], [p.id])) return [[p.id], [q.id], 0];
    if (toUser && r > 0.6 && r <= 0.88) { const cash = -Math.round(((va - vb) / CASH) / 5e5) * 5e5; if (-cash < 3e7 && depthOk(L, a, [p.id], [q.id]) && depthOk(L, b, [q.id], [p.id])) return [[p.id], [q.id], cash]; }
  }
  return null;
}
export const deadlineText = (L) => { const d = dateOf(L, DEADLINE); return `${d.getMonth() + 1}月${d.getDate()}日`; };
export { clamp };
