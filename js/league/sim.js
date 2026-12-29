// 快速模擬引擎：以打席為單位，與 3D 比賽共用 GameState
import { clamp } from '../util.js';
import { GameState } from '../match/state.js';
import { defenseOf } from './lineup.js';
import { ovr } from './player.js';
import { simZone } from './zone.js';
import { PARKS } from '../data.js';
import { Weather } from '../match/weather.js';

const z = (x, m = 55) => (x - m) / 15;
const lg = (p) => Math.log(p / (1 - p));
const sg = (x) => 1 / (1 + Math.exp(-x));

// 投手疲勞：回傳 0（精神飽滿）～1（燃燒殆盡）
export function tired(p, np) {
  const cap = p.role === 'SP' ? 58 + p.r.sta * 0.62 : 14 + p.r.sta * 0.55;
  return clamp((np - cap * 0.72) / (cap * 0.55), 0, 1.4) + clamp((p.fat - 45) / 90, 0, 0.6);
}
export function paProbs(b, p, { np = 0, def = 55, park = 0, sidesBonus = 0, risp = false, wet = 0, out = 0 } = {}) {
  const br = b.r, pr = p.r, t = tired(p, np);
  const bh = b.bats === 'S' ? (p.throws === 'R' ? 'L' : 'R') : b.bats;
  const plat = bh === p.throws ? -0.14 : 0.1;
  const zc = z(br.con) + b.form * 0.08 + plat - clamp((b.fat - 60) / 60, 0, 0.6) + sidesBonus, zp = z(br.pow) + b.form * 0.05, ze = z(br.eye), zs = z(br.spd);
  const men = risp ? z(pr.men, 52) * 0.12 : 0;
  const zv = z(pr.vel, 57) - t * 0.5, zt = z(pr.ctl, 54) - t * 0.9 + men, zu = z(pr.stu, 56) - t * 0.75 + p.form * 0.08 + men;
  const k = sg(lg(0.188) - 0.33 * zc - 0.08 * ze + 0.07 * zp + 0.3 * zu + 0.2 * zv + 0.04 * zt);
  const bb = sg(lg(0.079) + 0.4 * ze + 0.08 * zp - 0.46 * zt - 0.04 * zu + 0.2 * wet);
  const hbp = clamp(0.0095 - 0.002 * zt, 0.003, 0.02);
  const hr = clamp(sg(lg(0.0175) + 0.62 * zp + 0.12 * zc - 0.2 * zu - 0.1 * zt + Math.log(PARKS[park].hr) + clamp(out, -8, 8) * 0.075), 0.002, 0.16);
  const babip = clamp(0.303 + 0.017 * zc + 0.011 * zs + 0.008 * zp - 0.012 * zu - 0.004 * zv - 0.017 * z(def, 57), 0.22, 0.4);
  return { k, bb, hbp, hr, babip, zp, zs };
}

export function simPA(gs, rng, ctx) { const b = gs.P(gs.batter().pid), r = simPA0(gs, rng, ctx); r.zn = simZone(b, rng, r.code); return r; }
function simPA0(gs, rng, ctx) {
  const o = gs.batter(), b = gs.P(o.pid), pit = gs.P(gs.pitcher());
  const [r1, r2, r3] = gs.bases;
  const pr = paProbs(b, pit, { np: gs.pitches(), def: ctx.def[gs.fld], park: gs.park, sidesBonus: gs.bat === 1 ? 0.04 : -0.03, risp: !!(r2 || r3), wet: ctx.wet || 0, out: ctx.wind ? -ctx.wind[1] : 0 });
  const spd = (r) => z(gs.P(r.pid).r.spd);
  let x = rng.next();
  const np = (m) => clamp(Math.round(rng.n(m, 1.3)), 1, 11);
  const walk = (code) => {
    const adv = [{ from: 0, to: 1 }];
    if (r1) { adv.push({ from: 1, to: 2 }); if (r2) { adv.push({ from: 2, to: 3 }); if (r3) adv.push({ from: 3, to: 4 }); } }
    return { code, adv, np: Math.max(code === 'BB' ? 4 : 1, np(code === 'BB' ? 5.6 : 3)) };
  };
  if ((x -= pr.k) < 0) { const drop = (!r1 || gs.outs === 2) && !r1 && rng.chance(0.012); return { code: 'K', adv: drop ? [{ from: 0, to: 1 }] : [{ from: 0, out: true }], np: Math.max(3, np(4.8)), note: drop ? '不死三振' : '' }; }
  if ((x -= pr.bb) < 0) return walk('BB');
  if ((x -= pr.hbp) < 0) return walk('HBP');
  const n = np(3.3);
  // 犧牲觸擊
  if (gs.outs === 0 && (r1 || r2) && !r3 && ctx.bunt !== false) {
    const close = Math.abs(gs.score[0] - gs.score[1]) <= 2, weak = b.r.pow + b.r.con < 114;
    if (close && weak && rng.chance(0.42)) {
      const adv = rng.chance(0.78) ? [{ from: 0, out: true }] : null;
      if (adv) { if (r1) adv.push({ from: 1, to: 2 }); if (r2) adv.push({ from: 2, to: 3 }); return { code: 'SH', adv, np: n }; }
    }
  }
  if (rng.chance(pr.hr)) {
    const adv = [{ from: 0, to: 4 }]; gs.bases.forEach((r, i) => r && adv.push({ from: i + 1, to: 4 }));
    return { code: 'HR', adv, np: n };
  }
  const two = gs.outs === 2;
  if (rng.chance(pr.babip)) {
    const t3 = clamp(0.018 + 0.014 * pr.zs, 0.002, 0.07), t2 = clamp(0.215 + 0.035 * pr.zp + 0.012 * pr.zs, 0.1, 0.36);
    const y = rng.next(), adv = [];
    if (y < t3) { adv.push({ from: 0, to: 3 }); gs.bases.forEach((r, i) => r && adv.push({ from: i + 1, to: 4 })); return { code: '3B', adv, np: n }; }
    if (y < t3 + t2) {
      adv.push({ from: 0, to: 2 });
      if (r3) adv.push({ from: 3, to: 4 }); if (r2) adv.push({ from: 2, to: 4 });
      if (r1) adv.push({ from: 1, to: rng.chance(clamp(0.38 + 0.1 * spd(r1) + (two ? 0.25 : 0), 0.05, 0.95)) ? 4 : 3 });
      return { code: '2B', adv, np: n };
    }
    adv.push({ from: 0, to: 1 });
    if (r3) adv.push({ from: 3, to: 4 });
    let r2home = false;
    if (r2) { r2home = rng.chance(clamp(0.56 + 0.1 * spd(r2) + (two ? 0.24 : 0), 0.1, 0.97)); adv.push({ from: 2, to: r2home ? 4 : 3 }); }
    if (r1) adv.push({ from: 1, to: (!r2 || r2home) && rng.chance(clamp(0.27 + 0.09 * spd(r1) + (two ? 0.1 : 0), 0.05, 0.7)) ? 3 : 2 });
    return { code: '1B', adv, np: n };
  }
  // 失誤
  const de = z(ctx.def[gs.fld], 57);
  if (rng.chance(clamp((0.021 - 0.006 * de) * (1 + 0.9 * (ctx.wet || 0)), 0.006, 0.07))) {
    const pos = rng.wpick(['SS', '3B', '2B', '1B', 'P', 'LF', 'CF', 'RF', 'C'], [5, 4, 3.4, 1.6, 1, 0.7, 0.5, 0.7, 0.6]);
    const adv = [{ from: 0, to: 1 }];
    if (r3) adv.push({ from: 3, to: 4 }); if (r2) adv.push({ from: 2, to: 3 }); if (r1) adv.push({ from: 1, to: 2 });
    if (r3 && !r1 && !r2) { /* 三壘跑者回來 */ }
    return { code: 'E', adv, err: gs.fielderAt(pos), np: n, fielder: gs.fielderAt(pos) };
  }
  const y = rng.next(), gb = clamp(0.47 - 0.04 * pr.zp, 0.3, 0.6);
  if (y < gb) {
    const pos = rng.wpick(['SS', '2B', '3B', '1B', 'P', 'C'], [30, 27, 20, 13, 8, 2]), f = gs.fielderAt(pos);
    gs.bx(f).f.a++;
    if (r1 && !two && rng.chance(clamp(0.45 - 0.08 * pr.zs + 0.06 * de, 0.15, 0.65))) {
      const adv = [{ from: 0, out: true }, { from: 1, out: true }];
      if (r3 && gs.outs === 0) adv.push({ from: 3, to: 4 }); else if (r3) adv.push({ from: 3, to: 3 });
      if (r2) adv.push({ from: 2, to: gs.outs === 0 && !r3 ? 3 : 3 });
      if (r2 && r3 && gs.outs === 1) adv.pop();
      return { code: 'GDP', adv, np: n, fielder: f, dp: true };
    }
    if (r1 && rng.chance(0.34)) {
      const adv = [{ from: 0, to: 1 }, { from: 1, out: true }];
      if (r3) adv.push({ from: 3, to: two ? 3 : 4 }); if (r2) adv.push({ from: 2, to: 3 });
      if (two) return { code: 'GO', adv: [{ from: 1, out: true }], np: n, fielder: f };
      return { code: 'FC', adv, np: n, fielder: f };
    }
    const adv = [{ from: 0, out: true }];
    if (!two) {
      if (r3 && rng.chance(r1 ? 0.8 : 0.5)) adv.push({ from: 3, to: 4 });
      const r3gone = !r3 || adv.some((a) => a.from === 3);
      if (r2 && r3gone && rng.chance(r1 ? 1 : 0.55)) adv.push({ from: 2, to: 3 });
      const r2gone = !r2 || adv.some((a) => a.from === 2);
      if (r1 && r2gone) adv.push({ from: 1, to: 2 });
    }
    return { code: 'GO', adv, np: n, fielder: f };
  }
  if (y < gb + 0.36) {
    const pos = rng.wpick(['CF', 'LF', 'RF'], [40, 30, 30]), f = gs.fielderAt(pos);
    const adv = [{ from: 0, out: true }]; let code = 'FO';
    if (!two && r3 && rng.chance(clamp(0.6 + 0.1 * spd(r3), 0.3, 0.92))) { adv.push({ from: 3, to: 4 }); code = 'SF'; if (r2 && rng.chance(0.3)) adv.push({ from: 2, to: 3 }); }
    else if (!two && r2 && !r3 && rng.chance(0.18)) adv.push({ from: 2, to: 3 });
    return { code, adv, np: n, fielder: f };
  }
  if (y < gb + 0.44) return { code: 'LO', adv: [{ from: 0, out: true }], np: n, fielder: gs.fielderAt(rng.pick(['SS', '2B', '3B', '1B', 'CF'])) };
  return { code: 'PO', adv: [{ from: 0, out: true }], np: n, fielder: gs.fielderAt(rng.pick(['SS', '2B', '3B', '1B', 'C'])) };
}

// 盜壘判定（打席之間）
export function simSteal(gs, rng) {
  if (gs.outs > 2) return null;
  const [r1, r2, r3] = gs.bases;
  const c = gs.P(gs.fielderAt('C')), arm = z(c.r.arm, 62), pit = gs.P(gs.pitcher());
  const go = (r, from) => {
    const s = z(gs.P(r.pid).r.spd);
    const want = clamp(0.016 + 0.062 * Math.max(0, s) + 0.026 * Math.max(0, s) ** 2, 0, 0.26) * (from === 2 ? 0.22 : 1) * (Math.abs(gs.score[0] - gs.score[1]) > 5 ? 0.3 : 1);
    if (!rng.chance(want)) return null;
    const ok = rng.chance(clamp(0.66 + 0.09 * s - 0.08 * arm - (from === 2 ? 0.03 : 0) - (pit.throws === 'L' && from === 1 ? 0.05 : 0), 0.25, 0.93));
    return gs.running({ adv: [ok ? { from, to: from + 1 } : { from, out: true }], sb: ok ? r.pid : null, cs: ok ? null : r.pid, by: ok ? null : c.id });
  };
  if (r1 && !r2) return go(r1, 1);
  if (r2 && !r3) return go(r2, 2);
  return null;
}

// 先發用球數上限：體力普通約 105 球、最好約 118 球；還在挑戰無安打時多給 15 球
export const starterMax = (gs, side, p) => 96 + p.r.sta * 0.22 + (gs.inn >= 6 && !gs.H[1 - side] ? 15 : 0);
// 換投決策。回傳新投手 pid 或 null
export function pitchingDecision(gs, side, rng, { inningStart = false, force = false } = {}) {
  const sd = gs.sides[side], pid = gs.pit[side], p = gs.P(pid), bx = gs.bx(pid).p;
  const pen = sd.pen.map((x) => gs.P(x)).filter((x) => x && x.inj <= 0 && (x.fat < 62 || gs.playoff && x.fat < 80));
  const t = tired(p, bx.np), last = gs.innings, lead = gs.score[side] - gs.score[1 - side], inn = gs.inn;
  const starter = pid === gs.used[side][0], lim = starter ? starterMax(gs, side, p) : 40 + p.r.sta * 0.16; // 用球數上限：到了就換，不管牛棚累不累
  if (!pen.length) { if (!force && bx.np < lim && t < 0.75) return null; return sd.pen.map((x) => gs.P(x)).filter((x) => x && x.inj <= 0).sort((a, b) => a.fat - b.fat)[0]?.id ?? null; }
  let out = bx.np >= lim;
  if (out) { /* 球數到上限 */ } else if (starter) {
    if (t > 0.62) out = true;
    else if (t > 0.38 && (inningStart || gs.bases.some(Boolean))) out = true;
    else if (bx.r >= 6 || (bx.r >= 4 && inn <= 3 && bx.o < 6)) out = rng.chance(0.7);
    else if (inningStart && inn >= last && lead > 0 && lead <= 3 && bx.np > 82) out = true;
  } else {
    if (t > 0.5) out = true;
    else if (inningStart && bx.o >= 3 && !(inn > last)) out = true;
    else if (bx.r >= 3) out = true;
    else if (inningStart && inn >= last && lead > 0 && lead <= 3 && pid !== sd.cl) out = true;
  }
  if (!out && !force) return null;
  const val = (x) => ovr(x) - x.fat * 0.25;
  const avail = pen.filter((x) => x.role !== 'SP' || pen.length < 3 || inn > last);
  const L = (avail.length ? avail : pen).sort((a, b) => val(b) - val(a));
  const cl = L.find((x) => x.id === sd.cl), su = L.filter((x) => (sd.su || []).includes(x.id)), mid = L.filter((x) => x.id !== sd.cl && !(sd.su || []).includes(x.id));
  if (inn >= last && lead >= 0 && lead <= 3 && cl) return cl.id;
  if (inn >= last - 2 && lead >= -1 && lead <= 3 && su.length) return su[0].id;
  if (mid.length) return (lead < -3 || lead > 5 ? mid[mid.length - 1] : mid[0]).id;
  return (su[0] || cl || L[0]).id;
}

// 由目前狀態一路模擬到底（或到 stop(gs) 成立）
export function runSim(gs, rng, stop = null) {
  const ctx = { def: [0, 1].map((s) => defenseOf(gs.sides[s].order, gs.get)) };
  let guard = 0;
  const wx = gs.wx && new Weather(gs.wx), wn = () => { if (!wx) return; const t = wx.at(((gs.inn - 1) * 2 + gs.half + gs.outs / 3) / (gs.innings * 2)); ctx.wet = wx.wet(t); ctx.wind = wx.wind(t); return t; };
  while (!gs.over && guard++ < 900) {
    if (stop && stop(gs)) return gs;
    if (wx && (gs.paH === 0 || gs.wx.rain.k === 'heavy')) { const t = wn(); if (gs.inn > 1 && wx.stop(t) && rainOut(gs, wx, t)) break; }
    simStep(gs, rng, ctx);
  }
  if (!gs.over) gs._end();
  return gs;
}
// 雨太大：等雨停繼續、滿五局裁定、不滿五局保留到改天續打。回傳 true 代表比賽到此為止
export function rainOut(gs, wx, t) {
  const w = wx.wait(t); if (w.ok) { gs.wx.delay += w.min; return false; }
  if (gs.official() && !gs.playoff) { gs.callGame(); return true; }
  wx.resumeDay(((gs.inn - 1) * 2 + gs.half + gs.outs / 3) / (gs.innings * 2)); return false;
}
export function simStep(gs, rng, ctx) {
  const inningStart = gs.paH === 0 && gs.outs === 0;
  if (!ctx.noManage?.[gs.fld]) { const np = pitchingDecision(gs, gs.fld, rng, { inningStart }); if (np) gs.changePitcher(gs.fld, np); }
  if (simSteal(gs, rng) && gs.outs >= 3) { if (gs.checkOver()) return null; gs.nextHalf(); return null; }
  if (gs.checkOver()) return null;
  const r = simPA(gs, rng, ctx);
  // 第三個出局數成立時，多餘的推進不算分
  let outs = gs.outs; for (const a of r.adv) if (a.out) outs++;
  if (outs >= 3) for (const a of r.adv) if (a.to === 4 && a.from !== 0) a.noRun = r.code !== 'SF';
  const ev = gs.play(r);
  if (gs.checkOver()) return ev;
  if (gs.halfOver()) gs.nextHalf();
  return ev;
}
export { GameState };
