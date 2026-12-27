// 球員資料模型：生成、總評、價值、年薪、成長老化
import { clamp } from '../util.js';
import { PITCHES, makeName, TEAMS } from '../data.js';

export const OVR_W = {
  C: { con: 0.22, pow: 0.18, eye: 0.08, spd: 0.02, fld: 0.2, arm: 0.14, lead: 0.16 },
  '1B': { con: 0.34, pow: 0.36, eye: 0.12, spd: 0.04, fld: 0.11, arm: 0.03 },
  '2B': { con: 0.3, pow: 0.16, eye: 0.1, spd: 0.14, fld: 0.24, arm: 0.06 },
  '3B': { con: 0.3, pow: 0.26, eye: 0.1, spd: 0.06, fld: 0.18, arm: 0.1 },
  SS: { con: 0.25, pow: 0.14, eye: 0.08, spd: 0.15, fld: 0.27, arm: 0.11 },
  LF: { con: 0.33, pow: 0.3, eye: 0.1, spd: 0.12, fld: 0.09, arm: 0.06 },
  CF: { con: 0.28, pow: 0.18, eye: 0.09, spd: 0.21, fld: 0.18, arm: 0.06 },
  RF: { con: 0.31, pow: 0.29, eye: 0.1, spd: 0.1, fld: 0.1, arm: 0.1 },
  DH: { con: 0.41, pow: 0.42, eye: 0.15, spd: 0.02 },
};
const PIT_W = {
  SP: { vel: 0.2, ctl: 0.25, stu: 0.27, sta: 0.2, men: 0.08 },
  RP: { vel: 0.29, ctl: 0.24, stu: 0.34, sta: 0.03, men: 0.1 },
  CP: { vel: 0.3, ctl: 0.21, stu: 0.35, sta: 0.01, men: 0.13 },
};
// 各守位平均輪廓
const PROFILE = {
  C: { con: 48, pow: 48, eye: 49, spd: 34, fld: 60, arm: 64, lead: 58 },
  '1B': { con: 57, pow: 62, eye: 53, spd: 34, fld: 52, arm: 42, lead: 10 },
  '2B': { con: 56, pow: 42, eye: 53, spd: 60, fld: 61, arm: 49, lead: 10 },
  '3B': { con: 55, pow: 58, eye: 51, spd: 46, fld: 56, arm: 62, lead: 10 },
  SS: { con: 53, pow: 44, eye: 49, spd: 62, fld: 66, arm: 64, lead: 10 },
  LF: { con: 57, pow: 56, eye: 52, spd: 54, fld: 50, arm: 50, lead: 10 },
  CF: { con: 55, pow: 46, eye: 52, spd: 71, fld: 63, arm: 55, lead: 10 },
  RF: { con: 56, pow: 59, eye: 51, spd: 56, fld: 54, arm: 67, lead: 10 },
  DH: { con: 60, pow: 67, eye: 55, spd: 32, fld: 34, arm: 40, lead: 10 },
  SP: { vel: 55, ctl: 56, stu: 55, sta: 70, men: 54, fld: 50 },
  RP: { vel: 59, ctl: 51, stu: 57, sta: 34, men: 52, fld: 48 },
  CP: { vel: 68, ctl: 54, stu: 65, sta: 28, men: 64, fld: 48 },
};
export const isP = (p) => p.pos === 'P';

export function ovr(p, pos = p.pos) {
  const r = p.r;
  let s = 0, w;
  if (p.pos === 'P') {
    w = PIT_W[p.role] || PIT_W.SP;
    for (const k in w) s += (r[k] || 0) * w[k];
    const rep = p.pit ? p.pit.reduce((a, x) => a + x.lv, 0) / Math.max(3, p.pit.length) : 40;
    s = s * 0.92 + rep * 0.08;
    return clamp(Math.round(52 + (s - 54) * 1.32), 20, 99);
  }
  w = OVR_W[pos] || OVR_W.DH;
  for (const k in w) s += (k === 'fld' ? fldAt(p, pos) : r[k] || 0) * w[k];
  return clamp(Math.round(52 + (s - 55) * 1.42), 20, 99);
}

// 在某守位的實際守備力（非本職會打折）
const GRP = { C: 0, '1B': 1, '3B': 2, '2B': 3, SS: 3, LF: 4, RF: 4, CF: 5, DH: 6, P: 7 };
export function fldAt(p, pos) {
  const f = p.r.fld || 30;
  if (pos === 'DH' || pos === p.pos) return f;
  if ((p.pos2 || []).includes(pos)) return f - 4;
  if (pos === 'C' || pos === 'P') return Math.min(f - 42, 18);
  const a = GRP[p.pos], b = GRP[pos];
  if (p.pos === 'P' || p.pos === 'DH') return f - 16;
  if (pos === '1B') return f - 9;
  if (a === b) return f - 6;
  if (pos === 'SS') return f - 20;
  if ((a === 4 || a === 5) && (b === 4 || b === 5)) return b === 5 ? f - 10 : f - 3;
  if (a === 3 && b === 2) return f - 5;
  return f - 14;
}
export const canPlay = (p, pos) => pos === 'DH' || pos === p.pos || (p.pos2 || []).includes(pos);

// 年輕球員的未來價值：預估巔峰能力，再依還要等幾年打折
export function prospect(o, pot, a) { const pk = o + Math.max(0, pot - o) * (a <= 19 ? 0.72 : a <= 22 ? 0.78 : a <= 25 ? 0.85 : 0.9); return (Math.pow(Math.max(0, pk - 38), 2.15) / 6) * 1.12 * Math.pow(0.9, Math.max(0, 26 - a)); }
// 交易／選秀用價值
export function value(p, year = 0) {
  const o = ovr(p), a = p.age;
  let v = Math.pow(Math.max(0, o - 38), 2.15) / 6;
  const af = a <= 22 ? 1.12 : a <= 27 ? 1.18 : a <= 30 ? 1.0 : a <= 32 ? 0.78 : a <= 34 ? 0.55 : a <= 36 ? 0.36 : 0.2;
  v *= af;
  if (a < 28) { const f = prospect(o, p.pot || o, a); v = Math.max(v, f) + Math.min(v, f) * 0.25; }
  if (p.pos === 'P' && p.role === 'RP') v *= 0.82;
  if (p.pos === 'SS' || p.pos === 'C' || p.pos === 'CF') v *= 1.08;
  if (p.inj > 20) v *= 0.8;
  return Math.max(1, Math.round(v));
}

// 建議月薪（新台幣）
export function fairSalary(p) {
  const o = ovr(p);
  let s = 82000 * Math.exp((o - 47) * 0.0735);
  if (p.age >= 33) s *= 0.9;
  s = clamp(s, p.roster === 2 ? 60000 : 100000, 2600000);
  return Math.round(s / 5000) * 5000;
}

export const PHYS = { SKIN: ['#FBDCC0', '#F3C9A5', '#E3B088', '#CB9067', '#A56E48', '#7A4C30'], HAIR: ['#17161B', '#221C1C', '#3A2A22', '#6B4427', '#A9742F', '#D9B45A', '#8B8F98'] };
export function makeLook(rng, origin) {
  const foreign = origin === 'IMP';
  return {
    skin: foreign ? rng.wpick([0, 2, 3, 4, 5], [2, 2, 3, 3, 2]) : rng.wpick([0, 1, 2, 3, 4], [1, 5, 6, 3, 1]),
    hair: rng.wpick([0, 1, 2, 3, 4, 5, 6], [5, 4, 3, 2, 3, 1, foreign ? 2 : 0.4]),
    hc: rng.wpick([0, 1, 2, 3, 4, 5], foreign ? [4, 3, 3, 2, 1, 1] : [10, 6, 2, 1, 0.6, 0.4]),
    eye: rng.i(0, 5), brow: rng.i(0, 3), mouth: rng.i(0, 4),
    beard: rng.wpick([0, 1, 2, 3], foreign ? [3, 2, 2, 3] : [12, 1.6, 1.2, 0.6]),
    glass: rng.chance(0.07) ? 1 : 0, black: rng.chance(0.12) ? 1 : 0,
    h: +clamp(rng.n(1, 0.035), 0.92, 1.1).toFixed(3), w: +clamp(rng.n(1, 0.06), 0.88, 1.18).toFixed(3),
    socks: rng.chance(0.28) ? 1 : 0, stance: rng.i(0, 4), motion: rng.wpick([0, 1, 2, 3], [7, 5, 1.6, 0.6]),
    glove: rng.i(0, 5), bat: rng.i(0, 4), band: rng.i(0, 3),
  };
}

export function makePitches(rng, r, role) {
  const n = role === 'SP' ? rng.wpick([3, 4, 5], [2, 5, 3]) : rng.wpick([2, 3, 4], [4, 5, 1]);
  const keys = ['FF'];
  if (rng.chance(0.42)) keys.push('FT');
  const pool = ['SL', 'CH', 'CU', 'FS', 'FC', 'ST', 'KN', 'SC'];
  const w = { SL: 10, CH: 8, CU: 7, FS: 5, FC: 5, ST: 3, KN: 0.25, SC: 0.5 };
  while (keys.length < n) { const k = rng.wpick(pool, (x) => (keys.includes(x) ? 0 : w[x])); keys.push(k); }
  return keys.map((t, i) => ({ t, lv: clamp(Math.round((i === 0 ? r.vel * 0.5 + r.stu * 0.5 : r.stu) + rng.n(i === 0 ? 2 : -3, 7)), 15, 95) }));
}

let _id = 1;
export const setNextId = (n) => { _id = n; };
export const getNextId = () => _id;

export function createPlayer(rng, o = {}) {
  const pos = o.pos || rng.pick(['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']);
  const role = pos === 'P' ? o.role || rng.wpick(['SP', 'RP', 'CP'], [5, 6, 1]) : undefined;
  const prof = PROFILE[pos === 'P' ? role : pos];
  const age = o.age ?? rng.i(20, 34);
  const lvl = o.lvl ?? 0; // 整體水準位移
  const bias = o.team >= 0 ? TEAMS[o.team].bias : {};
  const r = {};
  const tal = rng.n(0, o.sd ?? 5.5);
  for (const k in prof) {
    let v = prof[k] + lvl + tal * (k === 'spd' || k === 'arm' || k === 'sta' ? 0.35 : 1) + rng.n(0, 7.5) + (bias[k] || 0) * 0.6;
    if (k === 'spd' || k === 'vel') v -= Math.max(0, age - 29) * 1.1;
    if (k === 'eye' || k === 'ctl' || k === 'men' || k === 'lead') v += (age - 26) * 0.55;
    if (k === 'lead' && pos !== 'C') v = 10;
    r[k] = clamp(Math.round(v), 12, 97);
  }
  const origin = o.origin || rng.wpick(['HS', 'UNI', 'AMA', 'RET'], [4, 5, 2, 0.8]);
  const lefty = pos === 'P' ? rng.chance(0.27) : pos === '1B' ? rng.chance(0.35) : pos === 'LF' || pos === 'CF' || pos === 'RF' ? rng.chance(0.3) : false;
  const throws = lefty ? 'L' : 'R';
  const bats = lefty ? (rng.chance(0.92) ? 'L' : 'R') : rng.wpick(['R', 'L', 'S'], pos === 'C' || pos === '3B' ? [8, 2, 0.4] : [6, 3.4, 0.6]);
  const p = {
    id: _id++, name: o.name || makeName(rng, origin), num: o.num ?? 0, team: o.team ?? -1, pos, age, bats, throws, r,
    origin, years: o.years ?? Math.max(0, age - (origin === 'HS' ? 19 : origin === 'UNI' ? 23 : 25)), roster: o.roster ?? 1,
    look: o.look || makeLook(rng, origin), inj: 0, fat: 0, form: Math.round(rng.n(0, 1)), aw: [], hist: [], xp: {},
  };
  if (pos === 'P') { p.role = role; p.pit = makePitches(rng, r, role); }
  else {
    p.pos2 = [];
    const alt = { C: ['1B'], '1B': ['LF', '3B'], '2B': ['SS', '3B'], '3B': ['1B', '2B'], SS: ['2B', '3B'], LF: ['RF', '1B'], CF: ['LF', 'RF'], RF: ['LF', 'CF'], DH: ['1B', 'LF'] }[pos];
    for (const a of alt) if (rng.chance(0.4) && !(lefty && (a === '2B' || a === '3B' || a === 'SS'))) p.pos2.push(a);
  }
  const ov = ovr(p);
  const room = age <= 19 ? 24 : age <= 21 ? 19 : age <= 23 ? 13 : age <= 25 ? 8 : age <= 27 ? 4 : 0;
  p.pot = clamp(Math.round(ov + Math.max(0, rng.n(room, room * 0.42 + 1))), ov, 97);
  p.sal = o.sal ?? fairSalary(p);
  p.con = o.con ?? rng.i(1, 3);
  p.joined = o.joined ?? 0;
  resetSeason(p);
  return p;
}
export const newBat = () => ({ g: 0, pa: 0, ab: 0, h: 0, d: 0, t: 0, hr: 0, r: 0, rbi: 0, bb: 0, so: 0, sb: 0, cs: 0, hbp: 0, sf: 0, sh: 0, gdp: 0 });
export const newPit = () => ({ g: 0, gs: 0, w: 0, l: 0, sv: 0, hld: 0, o: 0, bf: 0, h: 0, hr: 0, r: 0, er: 0, bb: 0, so: 0, np: 0, hbp: 0, qs: 0, cg: 0, sho: 0, topv: 0, ab: 0, d: 0, t: 0, sf: 0, sb: 0, cs: 0 });
export const newFld = () => ({ po: 0, a: 0, e: 0, dp: 0, hi: 0, pos: {} });
export function resetSeason(p) { p.b = newBat(); p.p = p.pos === 'P' ? newPit() : null; p.f = newFld(); }

export const addStats = (a, b) => { for (const k in b) if (typeof b[k] === 'number') a[k] = k === 'topv' ? Math.max(a[k] || 0, b[k]) : (a[k] || 0) + b[k]; return a; };
export const obp = (b) => { const d = b.ab + b.bb + b.hbp + b.sf; return d ? (b.h + b.bb + b.hbp) / d : 0; };
export const slg = (b) => (b.ab ? (b.h + b.d + 2 * b.t + 3 * b.hr) / b.ab : 0);
export const ops = (b) => obp(b) + slg(b);
export const era = (s) => (s.o ? (s.er * 27) / s.o : s.er ? 99 : 0);
export const whip = (s) => (s.o ? ((s.h + s.bb) * 3) / s.o : 0);
export function career(p, withCur = true) {
  const b = newBat(), s = newPit(), f = newFld();
  for (const h of p.hist) { if (h.b) addStats(b, h.b); if (h.p) addStats(s, h.p); if (h.f) addStats(f, h.f); }
  if (withCur) { addStats(b, p.b); if (p.p) addStats(s, p.p); addStats(f, p.f); }
  return { b, p: s, f };
}

// 簡化版 WAR，供獎項、名人堂與球探評價使用
export function warOf(p, b, s, f, lg) {
  let w = 0;
  if (b && b.pa > 0 && p.pos !== 'P') {
    const sg = b.h - b.d - b.t - b.hr;
    const den = b.ab + b.bb + b.sf + b.hbp || 1;
    const woba = (0.7 * b.bb + 0.73 * b.hbp + 0.89 * sg + 1.27 * b.d + 1.62 * b.t + 2.1 * b.hr) / den;
    const posAdj = { C: 11, SS: 7, '2B': 3, CF: 3, '3B': 2, LF: -6, RF: -6, '1B': -10, DH: -15 }[p.pos] || 0;
    const runs = ((woba - (lg?.woba || 0.325)) / 1.2) * b.pa + (b.sb * 0.2 - b.cs * 0.42) + ((p.r.fld || 50) - 55) * 0.22 * (b.pa / 500) - (f?.e || 0) * 0.35;
    w += (runs + ((posAdj + 19) * b.pa) / 600) / 9.5;
  }
  if (s && s.o > 0) {
    const ip = s.o / 3;
    const fip = (13 * s.hr + 3 * (s.bb + s.hbp) - 2 * s.so) / ip + (lg?.fipc || 3.2);
    const ra = 0.55 * ((s.er * 9) / ip) + 0.45 * fip;
    const rep = (lg?.era || 3.9) + (s.gs > s.g * 0.5 ? 1.15 : 0.6);
    w += (((rep - ra) / 9) * ip) / 9.5 + s.sv * 0.018 + s.hld * 0.01;
  }
  return w;
}

// 季後自然成長／老化
const AGE_D = { 17: 3.4, 18: 3.4, 19: 3.2, 20: 2.9, 21: 2.6, 22: 2.3, 23: 2.0, 24: 1.6, 25: 1.0, 26: 0.5, 27: 0.1, 28: -0.3, 29: -0.7, 30: -1.1, 31: -1.6, 32: -2.1, 33: -2.7, 34: -3.3, 35: -3.9, 36: -4.5, 37: -5.2 };
const LATE = { eye: 1.6, ctl: 1.5, men: 1.6, lead: 1.8 };
const EARLY = { spd: -1.1, vel: -0.9, sta: -0.4, arm: -0.3 };
export function agePlayer(p, rng, bonus = 0) {
  const before = ovr(p), old = { ...p.r };
  const base = AGE_D[clamp(p.age, 17, 37)];
  let g = base;
  if (base > 0) g *= clamp((p.pot - before) / 9, 0.05, 1.6);
  g += bonus + rng.n(0, 1.15);
  for (const k in p.r) {
    if (k === 'lead' && p.pos !== 'C') continue;
    let d = g + rng.n(0, 1.5);
    if (p.age >= 28) d += (LATE[k] || 0) + (EARLY[k] || 0);
    if (p.age < 25 && k === 'spd') d *= 0.4;
    p.r[k] = clamp(Math.round(p.r[k] + d), 10, 99);
  }
  if (p.pit) for (const x of p.pit) x.lv = clamp(Math.round(x.lv + g * 0.9 + rng.n(0, 1.8)), 10, 99);
  p.age++;
  p.pot = Math.max(ovr(p), p.pot - (p.age > 25 ? 1 : 0));
  return { before, after: ovr(p), old };
}
export const grade = (v) => (v >= 90 ? 'S' : v >= 80 ? 'A' : v >= 70 ? 'B' : v >= 60 ? 'C' : v >= 50 ? 'D' : v >= 40 ? 'E' : 'F');
export const kmh = (vel) => Math.round(118 + vel * 0.44);
export const pitName = (t) => PITCHES[t]?.n || t;

// 某位投手投某個球種的平均轉速：看球威、球種熟練度與球速（球速越快轉越快）
export function spinOf(p, t, lv = p.pit?.find((x) => x.t === t)?.lv ?? 45) { const d = PITCHES[t], k = ((p.r.stu - 55) * 0.0023 + (lv - 55) * 0.0017) * d.rk; return d.rpm * (1 + k) * Math.pow(kmh(p.r.vel) / kmh(57), 0.55); }
