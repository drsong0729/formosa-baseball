// 情蒐：記錄玩家面對每個球種、每個位置的反應，讓電腦投捕找出弱點、設計引誘球
// 位置以打者為準：0～8 好球帶九宮格（欄：內角、中間、外角；列：高、中、低），9 高過好球帶、10 低於好球帶、11 內角壞球、12 外角壞球
import { ZONE } from './field.js';
import { PITCHES } from '../data.js';
import { clamp } from '../util.js';

export const REG = ['內角高', '正中偏高', '外角高', '內角', '正中央', '外角', '內角低', '正中偏低', '外角低', '高於好球帶', '低於好球帶', '內角壞球', '外角壞球'];
export const regOf = (x, y, m) => { const r = x * m; if (y > ZONE.y1) return 9; if (y < ZONE.y0) return 10; if (Math.abs(x) > ZONE.hw) return r > 0 ? 11 : 12; const c = r > ZONE.hw / 3 ? 0 : r < -ZONE.hw / 3 ? 2 : 1, h = (ZONE.y1 - ZONE.y0) / 3; return (y > ZONE.y1 - h ? 0 : y > ZONE.y0 + h ? 1 : 2) * 3 + c; };
// 沒有資料時的一般打者：出棒率、揮空率（出棒時）、強勁擊球率（出棒時）
const br = (t) => PITCHES[t].by < -0.15 || Math.abs(PITCHES[t].bx) > 0.25;
const PR = { s: (t, r) => (r === 4 ? 0.8 : r < 9 ? 0.68 : r === 10 ? (br(t) ? 0.34 : 0.2) : r === 9 ? 0.28 : 0.24), w: (t, r) => (r === 4 ? 0.12 : r < 9 ? 0.18 : r === 10 ? (br(t) ? 0.5 : 0.36) : 0.4) * (br(t) ? 1.15 : 0.95), h: (t, r) => (r === 4 ? 0.42 : r < 9 ? 0.28 : 0.07) };
const DEC = 0.992, NEW = () => ({ v: 1, c: {}, t: {}, n: 0 });
export class Scout {
  // d：以前累積的資料；k：對手研究的深度 0～1
  constructor(d, k = 0.5) { this.d = d?.v === 1 && d.c && d.t ? d : NEW(); this.g = NEW(); this.k = k; this.last = null; this.tips = 0; this.re = []; }
  // res：take 沒揮、miss 揮空、foul 界外、in 打進場內；ev 擊球初速；te 揮棒時機（秒，正＝太晚）
  add(t, r, res, ev = 0, te = null) {
    const sw = res !== 'take', one = [1, sw ? 1 : 0, res === 'miss' ? 1 : 0, res === 'in' && ev >= 36 ? 1 : 0]; for (const [D, dec] of [[this.d, DEC], [this.g, 1]]) { if (dec < 1) { for (const k in D.c) D.c[k] = D.c[k].map((x) => +(x * dec).toFixed(3)); for (const k in D.t) D.t[k] = D.t[k].map((x) => +(x * dec).toFixed(4)); } const k = t + r; const a = (D.c[k] ||= [0, 0, 0, 0]); one.forEach((x, i) => (a[i] += x)); if (sw && te != null && Math.abs(te) < 0.25) { const q = (D.t[t] ||= [0, 0]); q[0]++; q[1] += te; } D.n++; } this.re.push({ t, r }); if (this.re.length > 9) this.re.shift(); this.memo = null;
  }
  cell(t, r) { const a = this.d.c[t + r] || [0, 0, 0, 0], b = this.g.c[t + r] || [0, 0, 0, 0]; return a.map((x, i) => x + b[i] * 1.6); } // 今天的表現看得更重
  build() {
    const T = {}, R = {}, A = [0, 0, 0, 0, 0, 0]; const K = new Set([...Object.keys(this.d.c), ...Object.keys(this.g.c)]); for (const k of K) { const t = k.slice(0, 2), r = +k.slice(2); if (!PITCHES[t]) continue; const c = this.cell(t, r), e = [c[1], c[0] * PR.s(t, r), c[2], c[1] * PR.w(t, r), c[3], c[1] * PR.h(t, r)]; for (const q of [(T[t] ||= [0, 0, 0, 0, 0, 0]), (R[r] ||= [0, 0, 0, 0, 0, 0]), A]) e.forEach((x, i) => (q[i] += x)); } this.memo = { T, R, A }; return this.memo;
  }
  // 預估：出棒、揮空、被打強勁球的機率。資料少的地方參考同球種與同位置的整體表現
  est(t, r) {
    const { T, R } = this.memo || this.build(), Z = [0, 0, 0, 0, 0, 0], a = T[t] || Z, b = R[r] || Z, c = this.cell(t, r), q = (i, n0) => clamp(((a[i] + n0) / (a[i + 1] + n0)) * ((b[i] + n0) / (b[i + 1] + n0)), 0.35, 2.6), mix = (p, x, n) => (p * 3.5 + x) / (3.5 + n); return { s: clamp(mix(PR.s(t, r) * q(0, 3), c[1], c[0]), 0.03, 0.98), w: clamp(mix(PR.w(t, r) * q(2, 1.4), c[2], c[1]), 0.03, 0.95), h: clamp(mix(PR.h(t, r) * q(4, 1.4), c[3], c[1]), 0.02, 0.8) };
  }
  late(t) { const a = this.d.t[t] || [0, 0], b = this.g.t[t] || [0, 0], n = a[0] + b[0] * 1.6; return n < 2 ? 0 : (a[1] + b[1] * 1.6) / (n + 3); }
  // 這一球對投手的價值：讓他揮空或站著不動拿好球，避免被打強、避免投成壞球
  value(t, r, b, s, on) {
    const E = this.est(t, r), z = r < 9, K = s === 2 ? 2.1 : 1, H = 2.3 + on * 0.5, W = b === 3 ? 1.9 : b === 2 ? 0.95 : 0.5, foul = s === 2 ? 0.05 : 0.55, rest = Math.max(0, 1 - E.w - E.h); return E.s * (E.w * K - E.h * H + rest * (foul * 0.45 + 0.12)) + (1 - E.s) * (z ? K * 0.95 : -W);
  }
  // 從一般配球產生的候選球裡挑：研究得越深，越常選到最有效的那一顆
  pick(cand, { b, s, m, on, rng, lead = 50 }) {
    const L = this.last, fam = clamp((this.d.n + this.g.n * 2) / 45, 0, 1), A = (this.memo || this.build()).A, soft = this.k < 0.4 && A[0] > 12 && A[2] / A[0] > 0.4 ? 0.4 : 1, k = this.k * fam * (0.75 + lead / 200) * soft; /* 低難度時，對還在苦戰的玩家手下留情 */ if (!rng.chance(Math.min(0.92, k * 1.15))) return cand[0]; /* 研究不深時，多半照一般習慣配球 */ const V = cand.map((p) => { const r = regOf(p.x, p.y, m); let v = this.value(p.t, r, b, s, on); const lt = this.late(p.t), P = PITCHES[p.t]; if (P.spd > 0.94) v += clamp(lt * 5, -0.18, 0.2); else v += clamp(-lt * 5, -0.18, 0.2); // 老是太晚就塞速球，老是太早就給慢的
      if (L) { const Q = PITCHES[L.t]; if (L.t === p.t && L.r === r) v -= 0.4; else if (L.t === p.t) v -= 0.08; if (Q.spd - P.spd > 0.1 && (L.r < 3 || L.r === 9) && p.y < 0.75) v += 0.28; if (P.spd - Q.spd > 0.1 && p.y > 1) v += 0.22; if (br(p.t) && L.r % 3 === 2 && L.r < 9 && r === 12) v += 0.18; } for (const q of this.re) v -= (q.r === r ? 0.13 : 0) + (q.t === p.t ? 0.07 : 0); return v; }); // 最近投過的球種與位置會少投一點，免得被猜到；先高快再低變、先慢再快、外角好球之後再往外拉
    const T = 0.5 - 0.3 * k, mx = Math.max(...V); let i = 0; const W = V.map((v) => Math.exp((v - mx) / T)); let q = rng.f(0, 1) * W.reduce((a, x) => a + x, 0); for (; i < W.length - 1; i++) if ((q -= W[i]) <= 0) break; return cand[i];
  }
  // 整理成報告：弱點、引誘球、不敢投的地方
  report() {
    const T = Object.keys(PITCHES).filter((t) => t !== 'KN' && (this.memo || this.build()).T[t]?.[1] > 1.5), all = []; for (const t of T) for (let r = 0; r < 13; r++) { const c = this.cell(t, r), n = c[0]; all.push({ t, r, n, sw: c[1], ...this.est(t, r) }); } const z = all.filter((x) => x.r < 9 && x.sw >= 1.5), o = all.filter((x) => x.r > 8 && x.n >= 2);
    return { n: Math.round(this.d.n), weak: z.filter((x) => x.w > 0.24 || x.h < 0.16).sort((a, b) => b.w - b.h - (a.w - a.h)).slice(0, 3), chase: o.filter((x) => x.s > 0.36).sort((a, b) => b.s * b.w - a.s * a.w).slice(0, 3), hot: z.filter((x) => x.h > 0.32).sort((a, b) => b.h - a.h).slice(0, 3), T: T.map((t) => { const q = this.memo.T[t]; return { t, s: q[0], w: q[0] ? q[2] / q[0] : 0, h: q[0] ? q[4] / q[0] : 0, lt: this.late(t) }; }).sort((a, b) => b.s - a.s) };
  }
  tip() { if (this.tips >= 2 || this.k < 0.25 || this.d.n < 30) return ''; const R = this.report(), c = R.chase[0], w = R.weak[0]; const x = this.tips === 0 ? c && `對手情蒐：他會追打${REG[c.r]}的${PITCHES[c.t].n}` : w && `對手情蒐：${REG[w.r]}的${PITCHES[w.t].n}是他的弱點`; if (x) this.tips++; return x || ''; }
}
