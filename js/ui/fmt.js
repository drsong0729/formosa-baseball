// 文字與小元件格式
import { esc, avgOf, eraOf, ipOf, pct3, inkOn, ntd } from '../util.js';
import { TEAMS, POS_N, POS_S, ROLE_N, PITCHES, ORIGIN_N } from '../data.js';
import { ovr, grade, isP, obp, slg, whip, era, kmh } from '../league/player.js';
import { logoSVG } from '../view/art.js';

export const tc = (t) => (t >= 0 ? TEAMS[t] : { c1: '#5B6B7A', c2: '#C9D1DA', nick: '自由', full: '自由球員', city: '', dark: '#0E1B2C', logo: null });
// 隊色：黑底球隊改用副色當強調色，避免和墨色混在一起
export const lead = (t) => (t === 3 ? '#6B45C9' : tc(t).c1);
export const cv = (t) => `--c:${tc(t).c1};--o:${inkOn(tc(t).c1)}`;
export const cvl = (t) => `--c:${lead(t)};--o:${inkOn(lead(t))}`;
export const logo = (t, s = 40, ring = '#fff') => (t >= 0 ? logoSVG(t, s, ring) : `<svg class="logo" viewBox="0 0 100 100" width="${s}" height="${s}" aria-hidden="true"><circle cx="50" cy="50" r="40" fill="#fff" stroke="#5B6B7A" stroke-width="6"/><path d="M28 22C42 38 42 62 28 78M72 22C58 38 58 62 72 78" fill="none" stroke="#D8232A" stroke-width="5"/></svg>`);
export const nm = (p) => esc(p?.name || '');
export const posT = (p) => (isP(p) ? `${ROLE_N[p.role] || ''}投手`.replace('終結者投手', '終結者') : POS_N[p.pos]);
export const posS = (p) => (isP(p) ? { SP: '先', RP: '中', CP: '終' }[p.role] : POS_S[p.pos]);
export const hand = (p) => `${p.throws === 'L' ? '左' : '右'}投${p.bats === 'L' ? '左' : p.bats === 'S' ? '左右' : '右'}打`;
export const org = (p) => ORIGIN_N[p.origin] || '';
export const gcol = (v) => (v >= 90 ? '#C2185B' : v >= 80 ? '#D8232A' : v >= 70 ? '#D96A00' : v >= 60 ? '#1E7A46' : v >= 50 ? '#1F6FB5' : v >= 40 ? '#4A5A69' : '#7A8794');
export const ov = (p, cls = '') => { const v = typeof p === 'number' ? p : ovr(p); return `<span class="ov ${cls}" style="--g:${gcol(v)}"><i>${grade(v)}</i><b class="num">${v}</b></span>`; };
export const avg = (b) => (b.ab ? avgOf(b.h, b.ab) : '.---');
export const eraS = (s) => (s && s.o ? eraOf(s.er, s.o) : '-.--');
export const batS = (b) => `打擊率 ${avg(b)}　全壘打 ${b.hr}　打點 ${b.rbi}`;
export const pitS = (s) => `${s.w} 勝 ${s.l} 敗${s.sv ? ` ${s.sv} 救援` : ''}${s.hld ? ` ${s.hld} 中繼` : ''}　防禦率 ${eraS(s)}`;
export const seaS = (p) => (isP(p) ? pitS(p.p) : batS(p.b));
export const rec = (r) => `${r.w} 勝 ${r.l} 敗${(r.t ?? r.k) ? ` ${r.t ?? r.k} 和` : ''}`;
export const pc = (v) => pct3(v);
export const formN = ['極差', '低潮', '偏冷', '普通', '不錯', '火燙', '巔峰'];
export const formI = (f) => { const c = ['#4A6FA5', '#5C86BC', '#7A9CC6', '#8A97A3', '#E09A2B', '#E2661F', '#D8232A'][f + 3]; const a = [150, 130, 110, 90, 65, 40, 15][f + 3]; return `<svg class="fm" viewBox="0 0 24 24" width="18" height="18" role="img" aria-label="狀態${formN[f + 3]}"><path d="M12 3l7 9h-4.4v9H9.4v-9H5z" fill="${c}" transform="rotate(${a} 12 12)"/></svg>`; };
export const sal = (v) => ntd(v) + '/月';
export { esc, avgOf, eraOf, ipOf, pct3, inkOn, ntd, TEAMS, POS_N, POS_S, PITCHES, ovr, grade, isP, obp, slg, whip, era, kmh, ROLE_N };
export const baseN = ['', '一壘', '二壘', '三壘', '本壘'];
export const cnNum = (n) => ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五'][n] ?? String(n);
export const CODE = { K: '三振', BB: '四壞保送', IBB: '故意四壞', HBP: '觸身保送', PB: '捕逸', '1B': '一壘安打', '2B': '二壘安打', '3B': '三壘安打', HR: '全壘打', GO: '滾地出局', FO: '飛球出局', LO: '平飛出局', PO: '內野高飛', GDP: '雙殺打', FC: '野手選擇', E: '失誤上壘', SF: '高飛犧牲打', SH: '犧牲短打', SB: '盜壘成功', CS: '盜壘失敗', WP: '暴投', BK: '投手犯規' };
