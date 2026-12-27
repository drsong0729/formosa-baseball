// 進階數據。公式採公開通用算法（FanGraphs Library），欄位參考台灣數據網站常見的呈現方式：
//   wOBA 權重先算「每個事件比出局多幾分」，再縮放到讓聯盟平均等於聯盟上壘率；wRC+、OPS+、ERA+ 以當季聯盟平均為 100，不做球場校正
//   FIP = (13×全壘打 + 3×(四壞+觸身) − 2×三振) ÷ 局數 + 聯盟常數（讓聯盟 FIP 等於聯盟防禦率）
import { newBat, newPit, addStats, career, isP } from './player.js';
import { teamG } from './league.js';

const RV = { bb: 0.55, hbp: 0.57, s: 0.7, d: 1, t: 1.27, hr: 1.65 }; // 相對於出局的得分價值
const raw = (b) => RV.bb * b.bb + RV.hbp * b.hbp + RV.s * (b.h - b.d - b.t - b.hr) + RV.d * b.d + RV.t * b.t + RV.hr * b.hr;
const den = (b) => b.ab + b.bb + b.hbp + b.sf, div = (a, b) => (b > 0 ? a / b : null), tb = (b) => b.h + b.d + 2 * b.t + 3 * b.hr;
const Zb = newBat(), Zp = newPit(), fb = (b) => ({ ...Zb, ...b }), fp = (s) => ({ ...Zp, ...s });
// 聯盟環境常數
export function envOf(B, P) { const obp = div(B.h + B.bb + B.hbp, den(B)) ?? 0.33, slg = div(tb(B), B.ab) ?? 0.38, w = div(raw(B), den(B)) || 0.27, scale = obp / w, ip = P.o / 3, era = ip ? (P.er * 9) / ip : 3.9; return { obp, slg, scale, woba: obp, rpa: div(B.r, B.pa) || 0.11, era: era || 3.9, cf: ip ? era - (13 * P.hr + 3 * (P.bb + P.hbp) - 2 * P.so) / ip : 3.1, pa: B.pa }; }
export function seasonTotals(L) { const B = newBat(), P = newPit(); for (const id in L.players) { const p = L.players[id]; addStats(B, p.b); if (p.p) addStats(P, p.p); } return [B, P]; }
const memo = new WeakMap();
export function env(L, y) {
  let M = memo.get(L); if (!M) memo.set(L, (M = {})); if (y === L.year) { const k = L.year + '/' + L.day + '/' + L.sched.reduce((n, g) => n + (g.done ? 1 : 0), 0); if (M.k !== k) { M.k = k; const [B, P] = seasonTotals(L); M.cur = B.pa > 300 ? envOf(B, P) : env(L, L.year - 1); } return M.cur; }
  if (L.env?.[y]) return L.env[y]; if (M[y]) return M[y]; const B = newBat(), P = newPit(); for (const S of [L.players, L.retired]) for (const id in S) for (const h of S[id].hist || []) if (h.y === y) { if (h.b) addStats(B, h.b); if (h.p) addStats(P, h.p); } return (M[y] = B.pa > 300 ? envOf(B, P) : { obp: 0.33, slg: 0.385, scale: 1.22, woba: 0.33, rpa: 0.115, era: 3.9, cf: 3.1, pa: 0 });
}
// 打者
export function batAdv(b0, e) {
  const b = fb(b0), D = den(b), woba = D ? (raw(b) / D) * e.scale : null, obp = div(b.h + b.bb + b.hbp, D), slg = div(tb(b), b.ab), avg = div(b.h, b.ab), wraa = woba == null ? null : ((woba - e.woba) / e.scale) * b.pa;
  return { avg, obp, slg, ops: obp == null ? null : obp + (slg || 0), opsp: obp == null ? null : 100 * (obp / e.obp + (slg || 0) / e.slg - 1), iso: slg == null ? null : slg - avg, babip: div(b.h - b.hr, b.ab - b.so - b.hr + b.sf), bip: div(b.ab - b.so, D), rc: div((b.h + b.bb) * tb(b), b.ab + b.bb), woba, wraa, wrcp: wraa == null || !b.pa ? null : ((wraa / b.pa + e.rpa) / e.rpa) * 100, bbp: div(b.bb, b.pa), kp: div(b.so, b.pa), bbk: div(b.bb, b.so), sbp: div(b.sb, b.sb + b.cs) };
}
// 投手
export function pitAdv(s0, e) {
  const s = fp(s0), ip = s.o / 3, full = s0 && s0.ab > 0, ab = full ? s.ab : s.bf - s.bb - s.hbp, on = s.h + s.bb + s.hbp, fip = ip ? (13 * s.hr + 3 * (s.bb + s.hbp) - 2 * s.so) / ip + e.cf : null, era = ip ? (s.er * 9) / ip : null, obp = div(on, full ? ab + s.bb + s.hbp + s.sf : s.bf), slg = full ? div(s.h + s.d + 2 * s.t + 3 * s.hr, ab) : null;
  return { era, erap: era == null ? null : era > 0 ? (100 * e.era) / era : 999, fip, whip: ip ? (s.h + s.bb) / ip : null, lob: div(on - s.r, on - 1.4 * s.hr), babip: div(s.h - s.hr, ab - s.so - s.hr + (full ? s.sf : 0)), avg: div(s.h, ab), obp, slg, opsp: slg == null || obp == null ? null : 100 * (obp / e.obp + slg / e.slg - 1), h9: ip ? (s.h * 9) / ip : null, hr9: ip ? (s.hr * 9) / ip : null, bb9: ip ? (s.bb * 9) / ip : null, k9: ip ? (s.so * 9) / ip : null, kbb: div(s.so, s.bb), bbp: div(s.bb, s.bf), kp: div(s.so, s.bf), sbp: s.sb + s.cs ? s.sb / (s.sb + s.cs) : null };
}
// 生涯：與聯盟比較的數據依各季打席／局數加權
export function careerAdv(L, p) {
  const P = isP(p) || p.pos === 'P', rows = (p.hist || []).filter((h) => (P ? h.p : h.b)).map((h) => ({ s: P ? h.p : h.b, y: h.y })); if (!p.retired) { const c = P ? p.p : p.b; if (c && (c.pa || c.o)) rows.push({ s: c, y: L.year }); } const T = P ? newPit() : newBat(); rows.forEach((r) => addStats(T, r.s)); if (!rows.length && p.c) addStats(T, P ? p.c.p : p.c.b);
  const e = rows.length ? env(L, rows[rows.length >> 1].y) : env(L, L.year), A = P ? pitAdv(T, e) : batAdv(T, e); for (const k of P ? ['erap', 'fip', 'opsp'] : ['opsp', 'wrcp', 'woba', 'wraa']) { let n = 0, w = 0; for (const r of rows) { const x = (P ? pitAdv(r.s, env(L, r.y)) : batAdv(r.s, env(L, r.y)))[k], q = P ? r.s.o || 0 : r.s.pa || 0; if (x != null && x < 900) { n += k === 'wraa' ? x : x * q; w += q; } } if (w) A[k] = k === 'wraa' ? n : n / w; } return { T, A };
}
// ── 欄位定義：[代號, 中文, 英文, 格式, 越低越好] ──
const f3 = (v) => (v == null ? '-' : v.toFixed(3).replace(/^(-?)0\./, '$1.')), f2 = (v) => (v == null ? '-' : v.toFixed(2)), f1 = (v) => (v == null ? '-' : v.toFixed(1)), f0 = (v) => (v == null ? '-' : v >= 900 ? '∞' : String(Math.round(v))), pc = (v) => (v == null ? '-' : (v * 100).toFixed(1));
export const BC = [['avg', '打擊率', 'AVG', f3], ['obp', '上壘率', 'OBP', f3], ['slg', '長打率', 'SLG', f3], ['ops', '攻擊指數', 'OPS', f3], ['opsp', '攻擊指數+', 'OPS+', f0], ['iso', '純長打率', 'ISO', f3], ['babip', '場內安打率', 'BABIP', f3], ['bip', '球入場率', 'BIP%', pc], ['rc', '製分能力', 'RC', f1], ['woba', '加權上壘率', 'wOBA', f3], ['wrcp', '加權製分+', 'wRC+', f0], ['bbp', '保送率', 'BB%', pc], ['kp', '被三振率', 'K%', pc, 1], ['bbk', '保送三振比', 'BB/K', f2], ['sbp', '盜壘成功率', 'SB%', pc]];
export const PC = [['era', '防禦率', 'ERA', f2, 1], ['erap', '防禦率+', 'ERA+', f0], ['fip', '獨立防禦率', 'FIP', f2, 1], ['whip', '每局被上壘率', 'WHIP', f2, 1], ['lob', '殘壘率', 'LOB%', pc], ['babip', '被場內安打率', 'BABIP', f3, 1], ['avg', '被打擊率', 'AVG', f3, 1], ['obp', '被上壘率', 'OBP', f3, 1], ['slg', '被長打率', 'SLG', f3, 1], ['opsp', '被攻擊指數+', 'OPS+', f0, 1], ['h9', '九局被安打', 'H/9', f2, 1], ['hr9', '九局被轟', 'HR/9', f2, 1], ['k9', '九局三振', 'K/9', f2], ['bbp', '保送率', 'BB%', pc, 1], ['kp', '三振率', 'K%', pc], ['kbb', '三振保送比', 'K/BB', f2], ['sbp', '被盜壘成功率', 'SB%', pc, 1]];
// PR 值：和本季有足夠出賽的球員相比，贏過百分之幾
export const enough = (L, p) => { const g = Math.max(1, teamG(L, p.team)); return isP(p) ? p.p && p.p.o >= Math.max(9, g * 1.05) : p.b.pa >= Math.max(15, g * 1.6); };
export function percentiles(L, p) {
  if (p.retired || !enough(L, p)) return null; const e = env(L, L.year), P = isP(p), F = P ? pitAdv : batAdv, S = (x) => F(P ? x.p : x.b, e), all = Object.values(L.players).filter((x) => x.team >= 0 && isP(x) === P && enough(L, x)).map(S), me = S(p); if (all.length < 8) return null;
  return (P ? ['era', 'fip', 'whip', 'avg', 'babip', 'lob', 'kp', 'bbp'] : ['wrcp', 'ops', 'avg', 'obp', 'slg', 'iso', 'babip', 'bbp', 'kp']).map((k) => { const c = (P ? PC : BC).find((x) => x[0] === k), v = me[k]; if (v == null) return null; const V = all.map((x) => x[k]).filter((x) => x != null), n = V.filter((x) => (c[4] ? x > v : x < v)).length + V.filter((x) => x === v).length / 2; return { k, n: c[1], en: c[2], v: c[3](v), pr: Math.max(1, Math.min(99, Math.round((n / V.length) * 100))) }; }).filter(Boolean);
}
export const HOW = [['攻擊指數 OPS', '上壘率＋長打率'], ['OPS+', '100 ×（上壘率÷聯盟上壘率＋長打率÷聯盟長打率－1），100 是聯盟平均'], ['純長打率 ISO', '長打率－打擊率'], ['場內安打率 BABIP', '（安打－全壘打）÷（打數－三振－全壘打＋高飛犧牲打）'], ['球入場率 BIP%', '（打數－三振）÷（打數＋四壞＋觸身＋高飛犧牲打）'], ['製分能力 RC', '（安打＋四壞）× 壘打數 ÷（打數＋四壞）'], ['加權上壘率 wOBA', '依得分價值替四壞、觸身和各種安打加權，再除以（打數＋四壞＋觸身＋高飛犧牲打）；權重每季縮放到聯盟平均等於聯盟上壘率'], ['加權製分+ wRC+', '用 wOBA 換算每打席製造的分數，和聯盟平均相比，100 是平均、120 是多 20%'], ['保送率 BB%、三振率 K%', '四壞或三振 ÷ 打席（投手用面對打者數）'], ['防禦率 ERA', '責失 × 9 ÷ 局數'], ['ERA+', '100 × 聯盟防禦率 ÷ 個人防禦率，越高越好'], ['獨立防禦率 FIP', '（13×全壘打＋3×（四壞＋觸身）－2×三振）÷ 局數＋聯盟常數，只看投手自己能控制的部分'], ['每局被上壘率 WHIP', '（安打＋四壞）÷ 局數'], ['殘壘率 LOB%', '（安打＋四壞＋觸身－失分）÷（安打＋四壞＋觸身－1.4×全壘打）'], ['勝場貢獻 WAR', '打擊、跑壘、守備或投球合計，比替補球員多幫球隊贏幾場']];
