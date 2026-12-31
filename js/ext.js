// 跟著帳號走的收藏資料：每日挑戰、全壘打大賽、環島、卡片、榮譽室、傳承。合併規則在 save.js 的 mergeX
import * as SV from './save.js';
import * as CL from './cloud.js';
import { total } from './achieve.js';

export const X = (k) => (SV.prof().x || {})[k] || {};
export function put(k, id, v) { const p = SV.prof(); ((p.x ||= {})[k] ||= {})[id] = v; p.dirty = 1; SV.putProf(p); CL.mark('*', 5000); return v; }
export const opt = (id, d = null) => X('opt')[id]?.v ?? d;
export const setOpt = (id, v) => put('opt', id, { v, at: Date.now() });
export function rec(k, n = 1) { const p = SV.prof(), r = (p.rec[SV.device()] ||= {}); r[k] = /^mx/.test(k) ? Math.max(r[k] || 0, n) : (r[k] || 0) + n; p.dirty = 1; SV.putProf(p); }
export const best = (k) => total()[k] || 0;
// 以臺灣時間換日
export const today = (d = 0) => new Date(Date.now() + 8 * 36e5 + d * 864e5).toISOString().slice(0, 10);
export const nick = () => opt('nick') || '';
export const cleanNick = (s) => String(s || '').replace(/[\u0000-\u001f<>&"'`\\\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 10);
export const SITE = 'https://drsong0729.github.io/formosa-baseball/';
