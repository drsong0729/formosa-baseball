// 每位球員自己的打擊與投球習慣：由球員編號固定產生，生涯中不會變
import { RNG, clamp } from '../util.js';

const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const memo = new Map();
const z = (v, m = 55, s = 18) => clamp(((v ?? m) - m) / s, -1.6, 1.6);

export function styleOf(p) {
  const key = p.id + '/' + (p.look?.stance ?? 0) + (p.look?.motion ?? 0); const old = memo.get(key); if (old) return old;
  const g = new RNG(hash('sty' + p.id)), look = p.look || {}, st = (look.stance ?? 0) % 5, mo = (look.motion ?? 0) % 4, pw = z(p.r?.pow), cn = z(p.r?.con), sp = z(p.r?.spd);
  const b = {
    id: p.id, st,
    w: g.f(-0.045, 0.075) - cn * 0.01,             // 站距
    cr: g.f(-0.02, 0.055),                          // 蹲低
    op: g.f(-0.09, 0.09),                           // 開放／關閉站姿
    hy: g.f(-0.09, 0.08), hx: g.f(-0.05, 0.06), hz: g.f(-0.01, 0.06), // 握棒位置
    tx: g.f(-0.4, 0.4), tz: g.f(-0.28, 0.32),       // 球棒傾斜
    lean: g.f(-6, 7),
    wg: g.wpick([0, 1, 2, 3, 4], [4, 3, 2, 2, 2]), ws: g.f(2.2, 5.2), wa: g.f(0.5, 1.5), // 晃棒方式、速度、幅度
    sw: g.f(0.2, 1.4), kb: g.f(0, 1),               // 身體搖晃、膝蓋律動
    lk: g.wpick([0, 1, 2, 3, 4], [4, Math.max(0.4, 2.6 + pw * 1.4), 2.2, Math.max(0.4, 1.8 + cn * 0.9), 1.6]), lh: g.f(0.75, 1.3), // 抬腿方式與高度
    fin: g.wpick([0, 1, 2, 3], [4, Math.max(0.5, 2.6 + pw * 0.8), Math.max(0.4, 1.6 + cn * 0.6), 2]), // 收棒
    up: g.f(-5, 7) + pw * 2, tq: g.f(0.85, 1.2), str: g.f(-0.03, 0.05) + pw * 0.01, rit: g.i(0, 4), mir: sp > 0.6 ? 1 : 0,
  };
  const t = {
    id: p.id + '/' + mo,
    arm: mo === 0 ? g.f(0, 0.55) : mo === 1 ? g.f(0.6, 1.5) : mo === 2 ? g.f(1.75, 2.2) : g.f(2.75, 3),
    wu: g.wpick([0, 1, 2, 3], [3, 3, 2.2, 1.8]),     // 揮臂準備：直接抬腿／後撤步／舉手過眉／低位收手
    lh: g.f(0.78, 1.28), kx: g.f(0, 1) ** 1.6, tw: g.f(0, 1) ** 2 * 42, tp: g.f(0, 0.055), // 抬腿高度、伸腿、扭轉、頂點停頓
    hs: g.f(-0.1, 0.13), dr: g.f(-0.015, 0.05), sc: g.f(-0.09, 0.09), fo: g.f(0, 1), gl: g.f(0, 1), hd: g.f(-8, 9), tl: g.f(-6, 7), sg: g.i(0, 2), rk: g.f(0.6, 1.4),
  };
  const S = { id: p.id, b, t }; memo.set(key, S); return S;
}
