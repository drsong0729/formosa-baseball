// 成就與個人紀錄：跟著帳號走（一日球迷只存在這台裝置）
import * as SV from './save.js';
import { career, isP } from './league/player.js';
import { PARKS } from './data.js';

const A = (id, cat, n, d) => ({ id, cat, n, d });
export const ACH = [
  A('c1', '球員生涯', '新秀報到', '創造第一位球員並在選秀會被選中'), A('c2', '球員生涯', '首輪之星', '在選秀會第一輪就被選走'), A('c3', '球員生涯', '第一支安打', '生涯擊出首支安打'), A('c4', '球員生涯', '第一轟', '生涯擊出首支全壘打'), A('c5', '球員生涯', '第一勝', '投手生涯拿下首勝'), A('c6', '球員生涯', '百安俱樂部', '生涯累積 100 支安打'), A('c7', '球員生涯', '千安打者', '生涯累積 1,000 支安打'), A('c8', '球員生涯', '百轟重砲', '生涯累積 100 支全壘打'), A('c9', '球員生涯', '三振機器', '投手生涯累積 500 次三振'), A('c10', '球員生涯', '守護神', '投手生涯累積 50 次救援成功'),
  A('c11', '球員生涯', '新人王', '拿下最佳新人'), A('c12', '球員生涯', '金手套', '拿下金手套獎'), A('c13', '球員生涯', '年度 MVP', '拿下年度最有價值球員'), A('c14', '球員生涯', '冠軍戒指', '以球員身分贏得台灣大賽'), A('c15', '球員生涯', '名人堂', '退休後票選進入棒球名人堂'), A('c16', '球員生涯', '永久傳奇', '背號被球隊永久退休'), A('c17', '球員生涯', '新的開始', '因為交易或自由球員換過球隊'), A('c18', '球員生涯', '星探', '同時擁有 3 位生涯球員'),
  A('g1', '球團經營', '走馬上任', '開始經營一支球隊'), A('g2', '球團經營', '季後賽常客', '帶隊打進季後賽'), A('g3', '球團經營', '封王', '帶隊贏得台灣大賽'), A('g4', '球團經營', '王朝', '連續三年贏得台灣大賽'), A('g5', '球團經營', '百勝總管', '任內累積 100 勝'), A('g6', '球團經營', '十年樹人', '帶同一支球隊滿 10 個球季'), A('g7', '球團經營', '例行賽霸主', '全年勝率第一'),
  A('m1', '親自上場', '首勝', '親自操作贏得第一場比賽'), A('m2', '親自上場', '一棒定江山', '親手轟出全壘打'), A('m3', '親自上場', '滿貫砲', '親手打出滿貫全壘打'), A('m4', '親自上場', '再見功臣', '親手打出再見安打或再見全壘打'), A('m5', '親自上場', '雙響砲', '單場親手擊出 2 支全壘打'), A('m6', '親自上場', 'K 功了得', '單場投出 10 次三振'), A('m7', '親自上場', '完封勝', '親自操作投手群讓對手一分未得（至少 5 局）'), A('m8', '親自上場', '無安打比賽', '對手整場沒有安打（至少 5 局）'), A('m9', '親自上場', '飛毛腿', '親自下令盜壘成功'), A('m10', '親自上場', '趁虛而入', '趁暴投或捕逸進壘成功'), A('m11', '親自上場', '飛身美技', '親自操作的守備員撲接成功'), A('m12', '親自上場', '大場面', '親眼見證雙方清空板凳'), A('m13', '親自上場', '環島十球場', '在 10 座球場都親自打過比賽'), A('m14', '親自上場', '六隊通', '親自操作過全部 6 支球隊'), A('m15', '親自上場', '老球皮', '親自打完 50 場比賽'), A('m16', '親自上場', '五連勝', '親自上場 5 連勝'),
  A('w1', '到場看球', '第一次的親密接觸', '觀戰坐在觀眾席時，被界外球或全壘打打到'),
];
export const total = () => { const t = {}, R = SV.prof().rec; for (const d in R) for (const k in R[d]) t[k] = k[0] === '_' ? (t[k] || 0) | R[d][k] : /^mx/.test(k) ? Math.max(t[k] || 0, R[d][k]) : (t[k] || 0) + R[d][k]; return t; };
const bits = (n) => { let c = 0; while (n) { c += n & 1; n >>>= 1; } return c; };
function give(ids) { const p = SV.prof(), N = ids.filter((i) => i && !p.ach[i]); if (!N.length) return []; for (const i of N) p.ach[i] = Date.now(); p.dirty = 1; SV.putProf(p); return N.map((i) => ACH.find((a) => a.id === i)).filter(Boolean); }

// 比賽中當場解鎖的成就；回傳這次新解鎖的
export const unlock = (...ids) => give(ids);

// 從聯盟進度判斷生涯與球團成就
export function scanLeague(L) {
  if (!L) return []; const G = []; if (L.mode === 'career') {
    const me = L.players[L.me] || L.retired[L.lastMe]; if (me && (me.team >= 0 || me.retired)) { const c = me.c || career(me), P = isP(me) || me.pos === 'P', b = c.b, s = c.p, aw = new Set((me.aw || []).map((x) => x.k)); G.push('c1', me.draft?.r === 1 && 'c2'); if (!P) G.push(b.h >= 1 && 'c3', b.hr >= 1 && 'c4', b.h >= 100 && 'c6', b.h >= 1000 && 'c7', b.hr >= 100 && 'c8'); else G.push(s.w >= 1 && 'c5', s.so >= 500 && 'c9', s.sv >= 50 && 'c10'); G.push(aw.has('ROY') && 'c11', aw.has('GG') && 'c12', aw.has('MVP') && 'c13', aw.has('CH') && 'c14', me.trail?.length && 'c17'); }
    for (const id in L.retired) { const r = L.retired[id]; if (!r.user) continue; G.push(r.hof && 'c15', L.teams.some((T) => T.ret.some((x) => x.id === r.id)) && 'c16'); } G.push(SV.careers().length >= 3 && 'c18');
  } else if (L.mode === 'gm') {
    const t = L.ut, y0 = (L.y0 ??= L.year), H = L.teams[t].hist.filter((h) => h.y >= y0), ch = L.champs.filter((c) => c.t === t && c.y >= y0).map((c) => c.y); G.push('g1', (H.some((h) => L.seasons.find((s) => s.y === h.y)?.half?.includes(t)) || (L.post && (L.post.ts?.a === t || L.post.ts?.b === t || L.post.pc?.a === t || L.post.pc?.b === t))) && 'g2', ch.length && 'g3', ch.some((y) => ch.includes(y + 1) && ch.includes(y + 2)) && 'g4', H.reduce((n, h) => n + h.w, 0) + (H.at(-1)?.y === L.year ? 0 : L.teams[t].rec.w) >= 100 && 'g5', H.length >= 10 && 'g6', H.some((h) => h.rk === 1) && 'g7');
  } return give(G);
}
// 親自上場的比賽：ft 是比賽中發生的特殊事件
export function scanMatch(gs, ctl, g, ft = {}) {
  if (!gs || ctl.mode === 'watch' || ctl.side < 0) return []; const s = ctl.side, ids = ctl.mode === 'solo' ? [ctl.pid] : Object.keys(gs.box).filter((id) => gs.used[s].includes(+id) || gs.sides[s].order.some((o) => o.pid === +id)), S = { h: 0, hr: 0, rbi: 0, sb: 0, k: 0 }, w = gs.result?.win === s, inn = gs.inn; let one = 0;
  for (const id of ids) { const x = gs.box[id]; if (!x) continue; S.h += x.b.h; S.hr += x.b.hr; S.rbi += x.b.rbi; S.sb += x.b.sb; S.k += x.p.so; one = Math.max(one, x.b.hr); } const p = SV.prof(), d = SV.device(), r = (p.rec[d] ||= {}), T = gs.sides[s].team; r.g = (r.g || 0) + 1; if (w) r.w = (r.w || 0) + 1; r.cst = w ? (r.cst || 0) + 1 : 0; r.mxst = Math.max(r.mxst || 0, r.cst); for (const k in S) r[k] = (r[k] || 0) + S[k]; r.mxhr = Math.max(r.mxhr || 0, one); r.mxrbi = Math.max(r.mxrbi || 0, S.rbi); r.mxk = Math.max(r.mxk || 0, S.k); r.mxrun = Math.max(r.mxrun || 0, gs.score[s]); r._park = (r._park || 0) | (1 << g.park); r._team = (r._team || 0) | (1 << T); p.dirty = 1; SV.putProf(p);
  const mine = new Set(ids.map(Number)), E = gs.events, last = E.at(-1), t = total(), pit = ctl.mode === 'team' || gs.used[s].includes(ctl.pid);
  return give([w && 'm1', S.hr && 'm2', E.some((e) => e.code === 'HR' && e.runs === 4 && mine.has(e.pid)) && 'm3', w && s === 1 && last?.runs && last.half === 1 && /B$|HR/.test(last.code) && last.code !== 'BB' && last.inn >= gs.innings && mine.has(last.pid) && 'm4', one >= 2 && 'm5', S.k >= 10 && 'm6', pit && w && ctl.mode === 'team' && inn >= 5 && gs.score[1 - s] === 0 && 'm7', pit && ctl.mode === 'team' && inn >= 5 && gs.H[1 - s] === 0 && 'm8', ft.sb && 'm9', ft.wp && 'm10', ft.dive && 'm11', ft.brawl && 'm12', bits(t._park) >= PARKS.length && 'm13', bits(t._team) >= 6 && 'm14', t.g >= 50 && 'm15', t.mxst >= 5 && 'm16']);
}
