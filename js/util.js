// 共用小工具：亂數、數學、格式化
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const rad = (d) => (d * Math.PI) / 180;
export const deg = (r) => (r * 180) / Math.PI;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const hypot = Math.hypot;
export const TAU = Math.PI * 2;

// 可重現的亂數（mulberry32）
export class RNG {
  constructor(seed = Date.now() >>> 0) { this.s = seed >>> 0; }
  next() {
    let t = (this.s += 0x6d2b79f5);
    this.s >>>= 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  f(a = 0, b = 1) { return a + (b - a) * this.next(); }
  i(a, b) { return Math.floor(this.f(a, b + 1)); }
  chance(p) { return this.next() < p; }
  n(mu = 0, sd = 1) {
    let u = 0, v = 0;
    while (u === 0) u = this.next();
    while (v === 0) v = this.next();
    return mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
  }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  wpick(arr, w) {
    let sum = 0;
    const ws = arr.map((x, i) => { const v = Math.max(0, typeof w === 'function' ? w(x, i) : w[i]); sum += v; return v; });
    let r = this.next() * sum;
    for (let i = 0; i < arr.length; i++) { r -= ws[i]; if (r <= 0) return arr[i]; }
    return arr[arr.length - 1];
  }
  shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
}
export const R = new RNG((Date.now() ^ (Math.random() * 1e9)) >>> 0);

// 新台幣格式：1,234,567 → 123萬；上億顯示 1.23億
export function ntd(v, { sign = false, short = true } = {}) {
  const neg = v < 0, a = Math.abs(Math.round(v));
  let s;
  if (!short) s = a.toLocaleString('en-US');
  else if (a >= 1e8) s = trimZero((a / 1e8).toFixed(2)) + '億';
  else if (a >= 1e4) s = trimZero((a / 1e4).toFixed(a >= 1e6 ? 0 : 1)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '萬';
  else s = a.toLocaleString('en-US');
  return (neg ? '-' : sign ? '+' : '') + 'NT$' + s;
}
const trimZero = (s) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);
export const pct3 = (v) => (v >= 1 ? v.toFixed(3) : v.toFixed(3).replace(/^0/, ''));
export const avgOf = (h, ab) => (ab > 0 ? pct3(h / ab) : '.000');
export const ipOf = (outs) => `${Math.floor(outs / 3)}${outs % 3 ? '.' + (outs % 3) : ''}`;
export const eraOf = (er, outs) => (outs > 0 ? ((er * 27) / outs).toFixed(2) : er > 0 ? '∞' : '0.00');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const sum = (arr, f = (x) => x) => arr.reduce((s, x) => s + f(x), 0);
export const by = (f, desc = true) => (a, b) => (desc ? f(b) - f(a) : f(a) - f(b));
export const fmtDate = (d) => `${d.getMonth() + 1}月${d.getDate()}日`;
export const WEEK = '日一二三四五六';
export function mix(c1, c2, t) {
  const a = hex(c1), b = hex(c2);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
export const hex = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const lum = (c) => { const [r, g, b] = hex(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const inkOn = (c) => (lum(c) > 0.36 ? '#10202E' : '#FFFFFF');
