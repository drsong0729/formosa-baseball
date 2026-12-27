// 年度獎項：個人獎、金手套、最佳十人、新人王、最佳進步、MVP 等
import { by, avgOf } from '../util.js';
import { TEAMS, FIELD_POS } from '../data.js';
import { warOf, ops, era, fldAt, isP, ovr } from './player.js';
import { rngOf, leagueAvg, qualPA, qualIP, teamG, news, standings } from './league.js';

export const AW_N = {
  MVP: '年度最有價值球員', ROY: '年度最佳新人獎', MIP: '年度最佳進步獎', CB: '東山再起獎', PLAY: '年度最佳美技獎', GG: '金手套獎', B10: '最佳十人獎',
  AVG: '打擊王', HIT: '安打王', HR: '全壘打王', RBI: '打點王', SB: '盜壘王', W: '勝投王', ERA: '防禦率王', SO: '三振王', SV: '救援王', HLD: '中繼王',
  TS: '台灣大賽 MVP', PC: '季後挑戰賽 MVP', MGR: '最佳總教練', CH: '總冠軍', AS: '明星球員',
};
export const AW_CASH = { MVP: 1000000, ROY: 200000, MIP: 200000, CB: 100000, PLAY: 100000, GG: 30000, B10: 30000, AVG: 100000, HIT: 100000, HR: 100000, RBI: 100000, SB: 100000, W: 100000, ERA: 100000, SO: 100000, SV: 100000, HLD: 100000, TS: 300000, PC: 100000, CH: 200000 };
export const AW_PT = { MVP: 7, ROY: 1.5, MIP: 0.8, CB: 0.6, PLAY: 0.4, GG: 1, B10: 1.3, AVG: 2, HIT: 1.6, HR: 2, RBI: 1.8, SB: 1.4, W: 1.7, ERA: 2.2, SO: 1.8, SV: 1.7, HLD: 1.2, TS: 2.2, PC: 0.8, CH: 0.9 };

// 以 120 場球季為基準換算，方便跨季比較
export function seasonWar(L, p, lg = leagueAvg(L)) { return (warOf(p, p.b, p.p, p.f, lg) * 120) / L.opt.games; }

export function computeAwards(L) {
  const lg = leagueAvg(L), rng = rngOf(L), all = Object.values(L.players).filter((p) => p.team >= 0);
  const W = new Map(all.map((p) => [p.id, seasonWar(L, p, lg)]));
  const st = standings(L), rk = Object.fromEntries(st.map((r) => [r.t, r.rk]));
  const list = [], add = (k, p, val, pos, cand) => { if (!p) return; list.push({ k, id: p.id, name: p.name, t: p.team, num: p.num, pos: pos || p.pos, val, cand: cand?.map((c) => ({ id: c.id, name: c.name, t: c.team, val: c._v })) }); };
  const top = (arr, f, asc) => arr.slice().sort(by(f, !asc))[0];
  const H = all.filter((p) => p.b.pa > 0 && !isP(p)), S = all.filter((p) => p.p && p.p.o > 0);
  const qh = H.filter((p) => qualPA(L, p)), qp = S.filter((p) => qualIP(L, p));
  const t1 = (k, arr, f, fmt, asc) => { const p = top(arr, f, asc); if (p && (asc || f(p) > 0)) add(k, p, fmt(p)); };
  t1('AVG', qh.length ? qh : H, (p) => p.b.h / Math.max(1, p.b.ab), (p) => avgOf(p.b.h, p.b.ab));
  t1('HIT', H, (p) => p.b.h + p.b.h / 1000 / Math.max(1, p.b.ab), (p) => `${p.b.h} 支`);
  t1('HR', H, (p) => p.b.hr + p.b.rbi / 1000, (p) => `${p.b.hr} 轟`);
  t1('RBI', H, (p) => p.b.rbi + p.b.hr / 1000, (p) => `${p.b.rbi} 分`);
  t1('SB', H, (p) => p.b.sb - p.b.cs / 100, (p) => `${p.b.sb} 次`);
  t1('ERA', qp.length ? qp : S.filter((p) => p.p.o > 60), (p) => era(p.p), (p) => era(p.p).toFixed(2), true);
  t1('W', S, (p) => p.p.w - era(p.p) / 100, (p) => `${p.p.w} 勝`);
  t1('SO', S, (p) => p.p.so, (p) => `${p.p.so} 次`);
  t1('HLD', S, (p) => p.p.hld - era(p.p) / 100, (p) => `${p.p.hld} 次`);
  t1('SV', S, (p) => p.p.sv - era(p.p) / 100, (p) => `${p.p.sv} 次`);
  // 金手套
  const gg = {};
  for (const pos of FIELD_POS) {
    const c = all.filter((p) => (p.f.pos[pos] || 0) >= teamG(L, p.team) * (pos === 'P' ? 0.13 : 0.42));
    const f = (p) => (pos === 'P' ? (p.r.fld + p.p.o / 18 - p.f.e * 2) : fldAt(p, pos) + p.r.spd * 0.12 + (pos === 'C' ? p.r.arm * 0.2 + p.r.lead * 0.2 : p.r.arm * 0.08) - (p.f.e * 130) / Math.max(20, p.b.g) * 0.3 + p.f.hi * 0.8 + rng.n(0, 1.2));
    const arr = c.map((p) => ({ p, v: f(p) })).sort(by((x) => x.v));
    if (arr[0]) { gg[pos] = arr[0].p; add('GG', arr[0].p, `失誤 ${arr[0].p.f.e}`, pos); }
  }
  // 最佳十人
  const best = (pos, n = 1) => {
    const c = pos === 'P' ? S : pos === 'OF' ? H.filter((p) => ['LF', 'CF', 'RF'].reduce((s, x) => s + (p.f.pos[x] || 0), 0) >= p.b.g * 0.5) : pos === 'DH' ? H.filter((p) => (p.f.pos.DH || 0) >= p.b.g * 0.42) : H.filter((p) => (p.f.pos[pos] || 0) >= p.b.g * 0.5);
    return c.sort(by((p) => (pos === 'P' ? W.get(p.id) + p.p.w * 0.08 : W.get(p.id) + ops(p.b) * 1.6))).slice(0, n);
  };
  for (const pos of ['P', 'C', '1B', '2B', '3B', 'SS']) for (const p of best(pos)) add('B10', p, stat(p), pos);
  for (const p of best('OF', 3)) add('B10', p, stat(p), ['LF', 'CF', 'RF'].sort((a, b) => (p.f.pos[b] || 0) - (p.f.pos[a] || 0))[0]);
  for (const p of best('DH')) add('B10', p, stat(p), 'DH');
  // 最佳美技
  { const c = all.filter((p) => !isP(p) && p.b.g > 10); const p = c.map((q) => ({ q, v: q.r.fld * 0.5 + q.r.spd * 0.3 + q.f.hi * 9 + rng.f(0, 30) })).sort(by((x) => x.v))[0]?.q; add('PLAY', p, p ? rng.pick(['飛身撲接沒收二壘安打', '全壘打牆前跳接沒收紅不讓', '跪姿長傳一壘刺殺', '反手攔截發動雙殺', '本壘觸殺守住再見分']) : ''); }
  // 東山再起、進步、新人
  const last = (p) => p.hist[p.hist.length - 1];
  const prevBest = (p) => Math.max(0, ...p.hist.slice(0, -1).map((h) => h.w || 0));
  { const c = all.filter((p) => p.age >= 28 && p.hist.length >= 3 && last(p).w < 0.8 && prevBest(p) > 2 && W.get(p.id) > 1.6).sort(by((p) => W.get(p.id) - last(p).w)); if (c[0]) add('CB', c[0], stat(c[0])); }
  const rk0 = all.filter((p) => isRookie(L, p) && (p.b.pa > 10 || (p.p && p.p.o > 10))), rk1 = rk0.filter((p) => p.b.pa > L.opt.games * 1.2 || (p.p && p.p.o > L.opt.games * 0.8));
  const rook = (rk1.length ? rk1 : rk0).sort(by((p) => W.get(p.id) + (p.p ? (p.p.sv + p.p.hld) * 0.05 : p.b.h * 0.01)));
  add('ROY', rook[0], rook[0] && stat(rook[0]), null, cand(rook));
  const mip = all.filter((p) => p.hist.length >= 1 && !isRookie(L, p) && p.age <= 33 && (p.b.pa > teamG(L, p.team) * 2 || (p.p && p.p.o > teamG(L, p.team)))).map((p) => ({ p, d: W.get(p.id) - Math.max(last(p).w || 0, (p.hist[p.hist.length - 2]?.w || 0) * 0.7) })).sort(by((x) => x.d)).map((x) => x.p);
  add('MIP', mip[0], mip[0] && stat(mip[0]), null, cand(mip));
  const mvp = all.map((p) => ({ p, v: W.get(p.id) * (isP(p) ? 0.94 : 1.04) + (rk[p.team] <= 2 ? 0.7 : rk[p.team] <= 3 ? 0.3 : 0) + (isP(p) ? p.p.w * 0.05 + p.p.sv * 0.02 : p.b.hr * 0.03 + p.b.rbi * 0.008) })).sort(by((x) => x.v)).map((x) => x.p);
  add('MVP', mvp[0], mvp[0] && stat(mvp[0]), null, cand(mvp));
  // 總教練
  { const exp = (t) => L.teams[t].strength0 ?? 0; const r = st.map((x) => ({ x, v: x.pct + (x.rk === 1 ? 0.05 : 0) - exp(x.t) * 0.004 })).sort(by((a) => a.v))[0].x; const c = L.coaches[L.teams[r.t].staff.mgr]; list.push({ k: 'MGR', id: c?.id, name: L.mode === 'gm' && r.t === L.ut ? L.gmName || c?.name || '總教練' : c?.name || '總教練', t: r.t, val: `${r.w} 勝 ${r.l} 敗` }); }
  if (L.post?.ts?.mvp) { const p = L.players[L.post.ts.mvp]; add('TS', p, L.post.ts.mvpS); }
  if (L.post?.pc?.mvp) { const p = L.players[L.post.pc.mvp]; add('PC', p, L.post.pc.mvpS); }
  const A = { y: L.year, list, champ: L.post?.champ ?? st[0].t };
  L.awards[L.year] = A;
  for (const a of list) { const p = L.players[a.id]; if (p && a.k !== 'MGR') p.aw.push({ y: L.year, k: a.k, t: p.team, pos: a.pos }); }
  if (A.champ != null) for (const p of all) if (p.team === A.champ && (p.b.g || (p.p && p.p.g))) p.aw.push({ y: L.year, k: 'CH', t: p.team });
  const me = L.players[L.me];
  if (me && L.career) { const mine = list.filter((a) => a.id === me.id); for (const a of mine) { const c = AW_CASH[a.k] || 0; L.career.wallet += c; L.career.log.unshift({ y: L.year, m: 11, what: AW_N[a.k] + '獎金', amt: c }); } if (A.champ === me.team) { L.career.wallet += AW_CASH.CH; L.career.log.unshift({ y: L.year, m: 11, what: '總冠軍分紅', amt: AW_CASH.CH }); } }
  const m = list.find((a) => a.k === 'MVP'); if (m) news(L, `${TEAMS[m.t].nick}${m.name}獲選 ${L.year} 年度 MVP！`, { pid: m.id, t: m.t, big: 1 });
  return A;
}
function cand(arr) { return arr.slice(0, 3).map((p) => ({ id: p.id, name: p.name, team: p.team, _v: stat(p) })); }
export function stat(p) {
  if (isP(p)) { const s = p.p; return `${s.w} 勝 ${s.l} 敗${s.sv ? ` ${s.sv} 救援` : ''}${s.hld ? ` ${s.hld} 中繼` : ''}，防禦率 ${era(s).toFixed(2)}，${s.so} 三振`; }
  const b = p.b; return `打擊率 ${avgOf(b.h, b.ab)}，${b.hr} 轟 ${b.rbi} 打點`;
}
export function isRookie(L, p) {
  if (p.origin === 'IMP' || p.years > 3) return false;
  const ab = p.hist.reduce((s, h) => s + (h.b?.ab || 0), 0), o = p.hist.reduce((s, h) => s + (h.p?.o || 0), 0), k = L.opt.games / 120;
  return ab <= 130 * k && o <= 150 * k;
}
export const legacy = (p) => (p.war || 0) + p.aw.reduce((s, a) => s + (AW_PT[a.k] || 0), 0);
export { ovr };
