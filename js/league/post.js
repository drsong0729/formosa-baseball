// 季後賽：季後挑戰賽（五戰三勝，半季冠軍先得 1 勝）與台灣大賽（七戰四勝）
import { standings, news, simGame, passDays, rngOf, refreshTeam } from './league.js';
import { TEAMS } from '../data.js';
import { era } from './player.js';
import { avgOf, ipOf } from '../util.js';

export function startPost(L) {
  const all = standings(L), h1 = L.champH?.[0] ?? standings(L, 0)[0].t, h2 = standings(L, 1)[0].t;
  L.champH = [h1, h2];
  const pct = (t) => all.find((r) => r.t === t);
  let ts, pc;
  if (h1 === h2) {
    const o = all.filter((r) => r.t !== h1); ts = h1;
    pc = { a: o[0].t, b: o[1].t, w: [0, 0], need: 3, n: 0, adv: 0 };
  } else {
    const [hi, lo] = pct(h1).pct >= pct(h2).pct ? [h1, h2] : [h2, h1]; ts = hi;
    const wc = all.find((r) => r.t !== hi && r.t !== lo).t;
    pc = { a: lo, b: wc, w: [1, 0], need: 3, n: 0, adv: 1 };
  }
  L.post = { pc, ts: { a: ts, b: null, w: [0, 0], need: 4, n: 0, adv: 0 }, stage: 'pc', st: {}, games: [], champ: null };
  passDays(L, L.day + 5);
  for (let t = 0; t < 6; t++) refreshTeam(L, t);
  news(L, `季後挑戰賽對戰出爐：${TEAMS[pc.a].full} 對 ${TEAMS[pc.b].full}${pc.adv ? `，${TEAMS[pc.a].nick}以半季冠軍身分先得 1 勝` : ''}。`, { big: 1 });
  return L.post;
}
const cur = (L) => L.post[L.post.stage];
export function nextPost(L) {
  const P = L.post; if (!P || P.champ != null) return null;
  if (P.next && !P.next.done) return P.next;
  const S = cur(L), n = S.n + 1;
  const hiHome = (P.stage === 'pc' ? (S.adv ? [1, 3, 4] : [1, 2, 5]) : [1, 2, 5, 6, 7]).includes(n);
  const h = hiHome ? S.a : S.b, a = hiHome ? S.b : S.a;
  P.next = { id: 90000 + P.games.length, d: L.day + ([1, 3, 6].includes(n) ? 2 : 1), h, a, park: P.stage === 'ts' && (n === 1 || n === 2) && (S.a <= 1 || S.b <= 1) ? 6 : TEAMS[h].home, type: P.stage === 'pc' ? 'PC' : 'TS', n, half: 1 };
  return P.next;
}
export function afterPost(L, g) {
  const P = L.post, S = cur(L); S.n++;
  P.games.push({ d: g.d, h: g.h, a: g.a, s: g.s, type: g.type, n: g.n, mvp: g.mvp, wp: g.wp, lp: g.lp, sv: g.sv });
  P.next = null;
  if (g.s[0] === g.s[1]) return null;
  const win = g.s[0] > g.s[1] ? g.a : g.h; S.w[win === S.a ? 0 : 1]++;
  if (S.w[0] >= S.need || S.w[1] >= S.need) {
    S.win = S.w[0] >= S.need ? S.a : S.b; const m = seriesMvp(L, S.win, P.stage); S.mvp = m.id; S.mvpS = m.s;
    if (P.stage === 'pc') {
      news(L, `${TEAMS[S.win].full}贏得季後挑戰賽，前進台灣大賽！`, { big: 1, t: S.win });
      P.ts.b = S.win; P.stage = 'ts'; P.stPC = P.st; P.st = {}; passDays(L, L.day + 3);
    } else {
      P.champ = S.win; const T = L.teams[S.win]; T.titles = (T.titles || 0) + 1; T.cash += 3e7; T.fin['總冠軍獎金'] = 3e7; T.fans = Math.min(99, T.fans + 8);
      L.champs.push({ y: L.year, t: S.win, w: Math.max(...S.w), l: Math.min(...S.w), opp: S.win === S.a ? S.b : S.a, mvp: L.players[S.mvp]?.name });
      news(L, `${TEAMS[S.win].full}奪下 ${L.year} 年台灣大賽總冠軍！`, { big: 1, t: S.win });
    }
    return S.win;
  }
  return null;
}
function seriesMvp(L, t) {
  let b = null, bv = -99;
  for (const id in L.post.st) { const p = L.players[id]; if (!p || p.team !== t) continue; const x = L.post.st[id]; const B = x.b, S = x.p; const v = (B.h || 0) * 1 + (B.hr || 0) * 3 + (B.rbi || 0) * 1.2 + (B.bb || 0) * 0.3 + (S.o || 0) * 0.3 - (S.er || 0) * 1.4 + (S.w || 0) * 1.6 + (S.sv || 0) * 1.5 + (S.so || 0) * 0.15; if (v > bv) { bv = v; b = id; } }
  const p = L.players[b], x = L.post.st[b]; if (!p) return { id: null, s: '' };
  return { id: p.id, s: p.pos === 'P' ? `${x.p.w || 0} 勝 ${x.p.sv || 0} 救援，${ipOf(x.p.o || 0)} 局防禦率 ${era(x.p).toFixed(2)}` : `打擊率 ${avgOf(x.b.h, x.b.ab)}，${x.b.hr || 0} 轟 ${x.b.rbi || 0} 打點` };
}
export function simPost(L, stopTeam = -1) {
  let g; while ((g = nextPost(L))) { if (stopTeam >= 0 && (g.h === stopTeam || g.a === stopTeam)) return g; passDays(L, g.d); simGame(L, g); afterPost(L, g); }
  return null;
}
export { rngOf };
