// 天氣：每場比賽的天色、風與雨。3D 比賽和快速模擬共用同一份資料
// 風與雨依臺灣各地的季節特性設定：春秋東北季風、五六月梅雨、盛夏海風與午後雷陣雨，海風入夜後減弱
import { RNG, clamp, lerp } from '../util.js';

export const GAME_MIN = 190, FIRST = 17 * 60 + 30; // 17:30 開打，整場約三小時十分
export const STOP_MM = 15; // 每小時雨量到這個程度就暫停比賽
const WAIT_MAX = 90;       // 等超過一個半小時還下不停，就不再等
// az 本壘看向中外野的方位（依空拍實測，與 view/sites.js 的 b 相同）；w [春, 梅雨, 盛夏, 秋] 的 [風從哪個方位來, 平均每秒公尺]；r 比賽時段下雨的機率
const SITE = {
  0: { az: 45, w: [[80, 2.3], [200, 1.9], [310, 2.4], [80, 2.9]], r: [0.26, 0.3, 0.24, 0.22] },   // 臺北士林
  1: { az: 45, w: [[60, 2.5], [220, 2.0], [300, 2.6], [60, 3.1]], r: [0.26, 0.3, 0.22, 0.2] },    // 新北新莊
  2: { az: 330, w: [[40, 3.9], [210, 3.0], [240, 3.2], [40, 5.2]], r: [0.22, 0.26, 0.17, 0.15] },  // 桃園棒球場，近海風大
  3: { az: 48, w: [[350, 1.8], [200, 1.6], [290, 2.1], [0, 2.0]], r: [0.18, 0.26, 0.2, 0.05] },   // 臺中盆地，風小
  4: { az: 166, w: [[320, 3.0], [200, 2.7], [250, 3.1], [350, 3.2]], r: [0.07, 0.26, 0.25, 0.06] }, // 臺南海邊平原
  5: { az: 57, w: [[310, 2.4], [190, 2.3], [260, 2.6], [330, 2.3]], r: [0.07, 0.26, 0.26, 0.07] }, // 高雄
  6: { az: 0, dome: true, w: null, r: null },
  7: { az: 179, w: [[340, 2.0], [200, 1.9], [270, 2.2], [0, 2.2]], r: [0.09, 0.26, 0.24, 0.05] },  // 嘉義
  8: { az: 180, w: [[50, 2.6], [200, 2.2], [150, 2.5], [45, 3.1]], r: [0.18, 0.24, 0.14, 0.22] }, // 花蓮，面向正南，中央山脈在右側
  9: { az: 34, w: [[40, 2.5], [180, 2.1], [120, 2.4], [35, 3.0]], r: [0.14, 0.22, 0.14, 0.18] }, // 臺東
  10: { az: 54, w: [[350, 1.9], [200, 1.8], [280, 2.2], [0, 2.3]], r: [0.1, 0.27, 0.26, 0.05] }, // 雲林斗六，靠近山邊，夏天常有午後雷陣雨
};
const KIND = [[0.72, 0.23, 0.05], [0.36, 0.38, 0.26], [0.26, 0.29, 0.45], [0.66, 0.26, 0.08]]; // 毛毛雨／陣雨／大雨的比例
const SUNSET = { 2: 18 * 60, 3: 18 * 60 + 8, 4: 18 * 60 + 20, 5: 18 * 60 + 34, 6: 18 * 60 + 45, 7: 18 * 60 + 46, 8: 18 * 60 + 28, 9: 17 * 60 + 58, 10: 17 * 60 + 28, 11: 17 * 60 + 8 };
const SUN_AZ = { 2: 262, 3: 271, 4: 281, 5: 290, 6: 295, 7: 294, 8: 286, 9: 274, 10: 262, 11: 252 };
const season = (m) => (m <= 4 ? 0 : m <= 6 ? 1 : m <= 8 ? 2 : 3);
const rad = (a) => (a * Math.PI) / 180;

// opt：{ time:'eve'|'day'|'night', rain:'none'|'drizzle'|'heavy', wind:'none'|'out'|'in'|數字 }
export function makeWeather({ park = 0, month = 6, seed = 1, opt = {} } = {}) {
  const S = SITE[park] || SITE[0], m = clamp(month, 2, 11), r = new RNG((seed * 2654435761 + park * 97 + 13) >>> 0), se = season(m), e = [0, 0, 0, 0].map(() => r.f(0, 6.283));
  const d = { park, month: m, dome: !!S.dome, az: S.az, time: S.dome ? 'dome' : opt.time || 'eve', set: SUNSET[m] - (park === 8 || park === 9 ? 5 : 0), sunAz: SUN_AZ[m], ph: e, cloud: r.f(0, 0.55), wind: { dir: 0, spd: 0, fade: 1 }, rain: { k: 'none', p: [] }, delay: 0, base: 0 };
  if (S.dome) return d;
  // 風
  { const [dir, mean] = S.w[se]; let v = mean * clamp(Math.exp(r.n(0, 0.42)), 0.2, 2.3), a = dir + r.n(0, 18 + 34 * clamp(1 - v / 3, 0, 1)); if (opt.wind === 'none') v = 0; else if (opt.wind === 'out' || opt.wind === 'in') { v = r.f(4.2, 7.2); a = S.az + (opt.wind === 'out' ? 180 : 0) + r.f(-16, 16); } d.wind = { dir: ((a % 360) + 360) % 360, spd: Math.min(9, v), fade: opt.wind === 'out' || opt.wind === 'in' ? 1 : [0.85, 0.7, 0.5, 0.95][se] }; }
  // 雨
  let k = opt.rain; if (!k || k === 'auto') k = r.chance(S.r[se]) ? r.wpick(['drizzle', 'shower', 'heavy'], KIND[se]) : 'none';
  const P = [], put = (c, w, p) => P.push([c, w, p]);
  if (k === 'drizzle') { const n = r.i(1, 3); for (let i = 0; i < n; i++) put(r.f(-10, 190), r.f(26, 70), r.f(0.5, 2.3)); if (opt.rain) put(r.f(4, 24), 60, 1.6); }
  if (k === 'shower') { put(r.f(20, 170), r.f(16, 42), r.f(4, 11)); put(r.f(0, 190), r.f(30, 70), r.f(0.5, 2)); }
  if (k === 'heavy') { const pk = r.f(26, 68), w = r.f(11, 58), q = w * Math.sqrt(Math.log(pk / STOP_MM)); put(Math.max(r.f(55, 165), 40 + q), w, pk); put(r.f(20, 190), r.f(30, 70), r.f(0.6, 2.4)); if (opt.rain) { P[0][0] = 46 + q; } d.thunder = se === 1 || se === 2 || r.chance(0.3); }
  d.rain = { k, p: P }; if (k !== 'none') d.cloud = clamp(d.cloud + 0.4, 0, 1); return d;
}

const COMP = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
const LV = [[0.08, ''], [1.5, '毛毛雨'], [5, '小雨'], [STOP_MM, '中雨'], [1e9, '大雨']];
export class Weather {
  constructor(d) { this.d = d; }
  // t：開打後經過的分鐘（含暫停）；frac：比賽進度
  at(frac) { const d = this.d; return (d.time === 'eve' ? frac * GAME_MIN : frac * GAME_MIN) + d.delay + d.base; }
  clock(t) { const s = this.d.time === 'day' ? 14 * 60 + 5 : this.d.time === 'night' ? 18 * 60 + 35 : FIRST, m = Math.round(s + t - 0.001); return `${Math.floor(m / 60) % 24}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`; }
  sunRel(t) { const k = this.d.time; return k === 'day' ? -200 + t * 0.35 : k === 'night' ? 120 : FIRST + t - this.d.set; } // 距離日落幾分鐘
  rain(t) { let r = 0; for (const [c, w, k] of this.d.rain.p) { const x = (t - c) / w; if (x > -3.4 && x < 3.4) r += k * Math.exp(-x * x); } if (!r) return 0; r *= 0.88 + 0.12 * Math.sin(t / 3.1 + this.d.ph[0]) + 0.06 * Math.sin(t / 1.3); return r < 0.08 ? 0 : r; }
  level(t) { const r = this.rain(t); return LV.find(([m]) => r < m)[1]; }
  // 濕滑程度 0～1：看目前雨勢，雨停後場地還會濕一陣子
  soak(t) { if (!this.d.rain.p.length) return 0; let s = 0; for (let k = 0; k <= 12; k++) s = Math.max(s, slick(this.rain(t - k * 6)) * Math.exp(-(k * 6) / 34)); return s; }
  wet(t) { return Math.max(slick(this.rain(t)), this.soak(t) * 0.55); }
  wind(t) { // 場內座標的風向量：+x 右外野側、-z 中外野方向
    const d = this.d, w = d.wind; if (d.dome || !w.spd) return [0, 0]; const [a, b, c] = d.ph, r = this.rain(t);
    const v = Math.min(10, w.spd * lerp(1, w.fade, clamp((t - 20) / 130, 0, 1)) * (1 + 0.2 * Math.sin(t / 15 + a) + 0.13 * Math.sin(t / 5.7 + b)) + (r > 6 ? Math.min(3.2, (r - 6) * 0.08) : 0)), to = rad(w.dir + 180 - d.az + 15 * Math.sin(t / 27 + c)); return [Math.sin(to) * v, -Math.cos(to) * v];
  }
  windText(v) { const s = Math.hypot(v[0], v[1]); if (this.d.dome) return { s: 0, t: '室內', l: '室內球場，沒有風' }; if (s < 0.6) return { s, t: '無風', l: '幾乎沒有風' }; const a = (Math.atan2(v[0], -v[1]) * 180) / Math.PI, b = Math.abs(a), rt = a > 0; return { s, a, t: b < 50 ? '順風' : b > 130 ? '逆風' : '側風', l: b < 22 ? '順風，吹向中外野' : b < 70 ? `順風，吹向${rt ? '右' : '左'}外野` : b < 110 ? `側風，由${rt ? '左往右' : '右往左'}吹` : b < 158 ? `逆風，從${rt ? '左' : '右'}外野吹進來` : '逆風，從中外野吹進來' }; }
  get from() { return COMP[Math.round(this.d.wind.dir / 45) % 8] + '風'; }
  force(s) { return s < 0.3 ? 0 : s < 1.6 ? 1 : s < 3.4 ? 2 : s < 5.5 ? 3 : s < 8 ? 4 : 5; } // 蒲福風級
  // 賽前預報
  brief() { const d = this.d; if (d.dome) return '室內球場'; const k = { none: d.cloud > 0.38 ? '多雲' : '晴', drizzle: '有毛毛雨', shower: '有陣雨', heavy: d.thunder ? '可能有雷陣雨' : '可能有大雨' }[d.rain.k], s = d.wind.spd; return `${k}　${s < 0.6 ? '無風' : `${this.from} ${this.force(s)} 級`}`; }
  stop(t) { return this.rain(t) >= STOP_MM; }
  // 從 t 開始暫停：等多久、能不能繼續
  wait(t0) { let dry = 0; for (let m = 1; m <= WAIT_MAX; m++) { dry = this.rain(t0 + m) < 3.5 ? dry + 1 : 0; if (dry >= 6) return { ok: true, min: m + 14 }; } return { ok: false, min: WAIT_MAX }; }
  // 保留比賽改天續打：換一個不下雨的日子，17:30 從中斷處開始
  resumeDay(frac) { const d = this.d; d.rain = { k: 'none', p: [] }; d.cloud *= 0.4; d.delay = 0; d.base = -frac * GAME_MIN; d.susp = (d.susp || 0) + 1; }
}
export const slick = (r) => (r <= 0 ? 0 : clamp((Math.log(1 + r) / Math.log(28)) * 0.95, 0, 1));
