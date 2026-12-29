// 打擊冷熱區：好球帶九宮格，一律用主審視角（0 左上、2 右上、8 右下）
// 每位打者存 z＝[各格打數×9, 各格安打×9]。電腦球員沒有數據時，依名字決定天生的冷熱分布；玩家自創角色只看實際數據
import { clamp, RNG } from '../util.js';
import { ZONE } from '../match/field.js';

export const newZ = () => new Array(18).fill(0);
export const addZ = (a, b) => { const o = a || newZ(); if (b) for (let i = 0; i < 18; i++) o[i] = (o[i] || 0) + (b[i] || 0); return o; };
// 位置 → 格子；超出好球帶太多回傳 -1
export function zoneAt(x, y, m = 0.1) {
  const { hw, y0, y1 } = ZONE; if (Math.abs(x) > hw + m || y < y0 - m || y > y1 + m) return -1;
  return clamp(Math.floor(((y1 - y) / (y1 - y0)) * 3), 0, 2) * 3 + clamp(Math.floor(((x + hw) / (hw * 2)) * 3), 0, 2);
}
export const cellAt = (i) => [((i % 3) - 1) * ((ZONE.hw * 2) / 3), ZONE.y1 - ((Math.floor(i / 3) + 0.5) * (ZONE.y1 - ZONE.y0)) / 3];
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const TC = new WeakMap();
// 天生的冷熱傾向 -1～1，九格平均約為 0
export function tendOf(p) {
  let t = TC.get(p); if (t) return t; const r = new RNG(hash(`${p.name}|${p.bats}`)); for (let i = 0; i < 4; i++) r.next();
  const a = Array.from({ length: 9 }, (_, i) => r.n(0, 0.62) + (i === 4 ? 0.4 : i % 2 ? 0.1 : -0.12)), b = a.map((v, i) => { const c = i % 3, w = Math.floor(i / 3), n = []; if (c) n.push(a[i - 1]); if (c < 2) n.push(a[i + 1]); if (w) n.push(a[i - 3]); if (w < 2) n.push(a[i + 3]); return v * 0.68 + (n.reduce((x, y) => x + y, 0) / n.length) * 0.32; }), m = b.reduce((x, y) => x + y, 0) / 9;
  t = b.map((v) => clamp((v - m) * 1.45, -1, 1)); TC.set(p, t); return t;
}
export const isOwn = (p) => !!(p.custom || p.user);
const base = (p) => 0.185 + ((p.r?.con ?? 50) / 99) * 0.152;
const K = 14; // 天生傾向相當於多少打數的份量
// 每格 {ab, h, avg}；avg 為 null 代表沒有數據
export function zoneOf(p, live = null) {
  const z = p.z || [], t = isOwn(p) ? null : tendOf(p), m = base(p);
  return Array.from({ length: 9 }, (_, i) => { const ab = (z[i] || 0) + (live?.[i] || 0), h = (z[i + 9] || 0) + (live?.[i + 9] || 0); return { ab, h, avg: t ? ((m + t[i] * 0.105) * K + h) / (K + ab) : ab ? h / ab : null }; });
}
// 配球用：每格相對這位打者自己平均的強弱 -1（冷）～1（熱）
export function heatOf(p, live = null) {
  const Z = zoneOf(p, live); if (!isOwn(p)) { const m = Z.reduce((a, c) => a + c.avg, 0) / 9; return Z.map((c) => clamp((c.avg - m) / 0.095, -1, 1)); }
  const ab = Z.reduce((a, c) => a + c.ab, 0), h = Z.reduce((a, c) => a + c.h, 0), m = (h + 1.56) / (ab + 6); return Z.map((c) => clamp(((c.h + m * 5) / (c.ab + 5) - m) / 0.1, -1, 1));
}
// 顏色：打擊率越高越紅、越低越藍；沒有數據透明
export function zoneCol(avg, k = 1) {
  if (avg == null) return 'transparent'; const t = clamp((avg - 0.262) / 0.13, -1, 1), a = Math.abs(t), c = t >= 0 ? [226, 52, 40] : [44, 112, 226], w = [236, 232, 222], q = Math.min(1, 0.25 + a * 0.85);
  return `rgba(${c.map((v, i) => Math.round(w[i] + (v - w[i]) * q)).join(',')},${((0.34 + a * 0.56) * k).toFixed(3)})`;
}
// 快速模擬的打席：依冷熱區推估最後一球進到哪一格
export function simZone(p, rng, code) {
  if (/^(BB|IBB|HBP|SH|SF)$/.test(code)) return null; const hit = /^([123]B|HR)$/.test(code); if (rng.chance(code === 'K' ? 0.36 : hit ? 0.06 : 0.14)) return null; const t = tendOf(p), W = [0.95, 0.75, 0.95, 1.05, 0.85, 1.05, 1.25, 1.05, 1.25];
  return rng.wpick([0, 1, 2, 3, 4, 5, 6, 7, 8], W.map((w, i) => w * Math.exp(-0.5 * t[i]) * (hit ? 1 + 0.45 * t[i] : 1 - 0.18 * t[i])));
}
