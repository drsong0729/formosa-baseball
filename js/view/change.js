// 觀眾席視角的攻守交換：守備方跑回休息室準備打擊；打擊方回休息室換上帽子與手套，再跑上場
import { outWay } from './actors.js';
import { moundY } from '../match/field.js';
import * as A from './anim.js';
import { clamp, damp } from '../util.js';

const DOOR = 6.75, LANE = 1.22, V = { P: 5, C: 5.4, '1B': 5.6, '2B': 5.8, SS: 5.8, '3B': 5.6, LF: 7.6, CF: 7.9, RF: 7.6 }, DEL = { CF: 0, LF: 0.3, RF: 0.6, SS: 1, '2B': 1.4, '3B': 1.8, '1B': 2.2, P: 0.9, C: 0.2 };
const WT = 1.42, CS = 1.2, LAND = 0.98 * 1.2; // 抬腿到出手的秒數；人物縮放；跨步後身體往前的距離
// 投捕先就位時的練投：擺好 → 抬腿投球 → 接球 → 回傳 → 走回投手板。last 之後投完手上這一球就結束
class Warm {
  constructor(ch, P, C) { Object.assign(this, { ch, P, C, ph: 'set', t: -0.5, n: 0, last: false, done: false, ft: 9 }); const c = ch.v.core; c.ball.mode = 'held'; c.ball.hold = P.f; c.ball.path = null; ch.v.scrBall = true; this.clip = A.pitchClip(P.a.sty.t, false); }
  to(ph) { this.ph = ph; this.t = 0; }
  hand(a, thr) { const b = a.ch.bones[(thr ? a.lefty : !a.lefty) ? 5 : 8]; b.updateWorldMatrix(true, false); return b.localToWorld(this.ch.v.bv.set(0, -0.1, 0.05)); }
  fly(from, to, arc, T, rc) { const c = this.ch.v.core, h = this.hand(from.a, true); Object.assign(c.ball, { mode: 'throw', a: [h.x, h.y, h.z], b: to, arc, T, t0: c.t, rc, hold: null, x: h.x, y: h.y, z: h.z }); }
  tick(dt) {
    const v = this.ch.v, c = v.core, p = this.P.a, k = this.C.a, fp = this.P.f, fc = this.C.f, s = p.lefty ? -1 : 1; this.t += dt; this.ft += dt; const B = c.ball; if (B.mode === 'throw') c.flyThrow(() => { const f = B.rc; B.mode = 'held'; B.hold = f; f.at = c.t; f.act = f === fc ? 'receive' : 'catch'; this.ch.sfx?.('mitt', f === fc ? 0.8 : 0.35); this.to(f === fc ? 'got' : 'back'); });
    if (this.ph === 'set' && this.t > 0.95) { fp.act = 'windup'; fp.at = c.t; fc.act = 'ready'; this.to('wind'); } else if (this.ph === 'wind' && this.t >= WT) { fp.act = 'follow'; fp.at = c.t; this.ft = 0; this.n++; const r = () => Math.random() - 0.5; this.fly(this.P, [r() * 0.5, 0.75 + r() * 0.5, fc.z - 0.6], 0.1, 0.46 + Math.random() * 0.06, fc); v.wear?.pitch(p.lefty, 0); this.ph = 'fly'; }
    else if (this.ph === 'got' && this.t > 0.6) { fc.act = 'throw'; fc.at = c.t; this.to('ret'); } else if (this.ph === 'ret' && this.t > 0.3 && B.mode === 'held') { this.fly(this.C, [fp.x + 0.1 * s, 1.35, fp.z + 0.45], 1.1, 0.95, fp); this.ph = 'fly2'; } else if (this.ph === 'back' && this.t > 0.45) { fp.act = 'ready'; if (this.last) this.done = true; else this.to('set'); }
    // 投手
    let fn = null; p.pl.mir = s; if (this.ph === 'wind' || this.ft < WT * 0.85) { const u = this.ph === 'wind' ? this.t / WT : 1 + this.ft / WT; if (p.pl.name !== 'pitch') p.pl.play('pitch', { blend: 0.2 }); fn = (o) => this.clip(clamp(u, 0, 3), o); p.r += (0 - p.r) * 0.3; this.out = true; } else { if (this.out) { this.out = false; p.z = fp.z + LAND; p.pl.unshift(p.ch.pose[5]); }
      if (B.mode === 'held' && B.hold === fp && c.t - fp.at < 0.4 && this.ph === 'back') p.pl.play('catch', { blend: 0.06 }); else if (Math.hypot(p.x - fp.x, p.z - fp.z) > 0.08) { p.pl.mir = 1; p.goTo(fp.x, fp.z, 1.8, dt, 0); if (B.mode === 'throw' && B.rc === fp) p.r *= 0.7; } else { p.r += (0 - p.r) * (1 - Math.exp(-9 * dt)); p.pl.play(this.ph === 'set' ? 'pset' : 'hands', { blend: 0.3, arg: { S: p.sty.t, wind: true } }); } }
    p.y = damp(p.y, moundY(p.x, p.z + (fn ? p.ch.pose[5] * CS : 0)), 14, dt); p.update(dt, { fn }); v.cast.gloveTo(p, fp, 'P', dt);
    // 捕手
    let fk = null; k.pl.mir = 1; k.x = fc.x; k.z = fc.z; k.r += (Math.PI - k.r) * 0.3; if (fc.act === 'throw' && c.t - fc.at < 0.8) { k.pl.mir = k.lefty ? -1 : 1; if (k.pl.name !== 'cthrow') k.pl.play('cthrow', { blend: 0.08, restart: true }); } else { if (k.pl.name !== 'cset') k.pl.play('cset', { blend: 0.25 }); fk = (o) => A.catchSet(o, 0, 0, 1, c.t, 0, 0.35); } k.update(dt, { fn: fk }); v.cast.gloveTo(k, fc, 'C', dt); if (B.mode !== 'none') { p.ch.lookTo(B.x, B.y, B.z, 0.15); k.ch.lookTo(B.x, B.y, B.z, 0.2); }
  }
}
export class Change {
  // old：換場前守備的人 [{pos,pid}]；核心已經換到新的半局（core.f 是新守備方，還沒有打者）
  constructor(v, old, done) {
    Object.assign(this, { v, done, t: 0, L: [] }); const c = v.core, K = v.cast, B = v.bench, gs = c.gs; K.gone.clear(); K.bat.hide(); K.mask.hide(); B.w = null; B.lead = B.rush = true; c.ball.mode = 'none'; c.ball.hold = null; c.runners = []; const on = gs.fld, off = gs.bat; this.on = on; this.off = off;
    // 守備方 → 休息室
    for (const o of old) { const a = K.map.get(o.pid + (o.pos === 'C' ? 'catcher' : 'player')); if (!a?.vis) continue; a.ox = a.oz = 0; a.csl = a.csx = 0; a.bg = null; a.gear('field'); a.role = 'chg'; const ld = gs.sides[off].order[gs.bi[off]].pid === o.pid; if (o.pos === 'C') { const p = K.make(o.pid); p.show(false); p.bn = null; } this.L.push({ k: 'home', ph: 'run', a, pid: o.pid, pos: o.pos, sd: off, dl: ld ? 0.1 : 0.15 + Math.random() * 0.7, v: Math.max(ld ? 6.8 : 0, V[o.pos]), w: this.way(a, off, this.L.length) }); }
    // 打擊方 → 換裝 → 守備位置
    let n = 0; for (const pos in c.f) {
      const f = c.f[pos], a = K.make(f.pid), far = a.vis && !a.bn; a.dk && B.offDeck(a, on); a.role = 'chg'; a.ox = a.oz = 0; const q = { k: 'field', a, pid: f.pid, pos, f, sd: on, v: V[pos], dl: DEL[pos], n: n++ };
      if (far) { a.y = 0; q.ph = 'run'; q.v0 = a.gm === 'bat' ? 5.2 : 6.2; q.v *= 1.12; q.w = this.way(a, on, n); q.dl = 0.2; } else { if (!a.vis || !a.bn) { a.show(true); a.bn = { sd: on, s: -5 + n, o: LANE, slot: null, t: 0, T: 9, v: 0 }; B.put(a, on, a.bn); a.r = B.dug[on].ry; } a.bn.far = false; q.ph = 'chg'; } this.L.push(q);
    }
    // 還在場上的跑者或打者，但下個半局不守備（指定打擊）
    const S = new Set(this.L.map((q) => q.a)); for (const o of gs.sides[on].order) { const a = K.map.get(o.pid + 'player'); if (a?.vis && !a.bn && !S.has(a)) { a.dk && B.offDeck(a, on); a.y = 0; a.ox = a.oz = 0; a.role = 'chg'; this.L.push({ k: 'home', ph: 'run', a, pid: o.pid, pos: 'DH', sd: on, dl: 0.3, v: a.gm === 'bat' ? 4 : 5.2, w: this.way(a, on, 3) }); } }
    // 壘指導教練
    this.C = []; const co = v.coach, D = (sd) => B.dug[sd].at(DOOR, -0.7); [['a', 0], ['h', 1]].forEach(([p, sd]) => { for (const b of [1, 3]) { const a = co[p + b], x = b === 1 ? 25.8 : -25.8, z = -17.2, [dx, dz] = D(sd), out = sd === off; a.show(true); a.scr = true; if (out) a.setPos(dx, dz, 0); else a.setPos(x, z, null); this.C.push({ a, x, z, dx, dz, out, dl: out ? 2.5 + b * 0.6 : 0.4, r: b === 1 ? -1.9 : 1.9 }); if (out) a.show(false); } });
    v.script = (dt) => this.tick(dt); v.chg = this;
  }
  way(a, sd, i) { const [dx, dz] = this.v.bench.dug[sd].at(DOOR, -0.7), d = { x: dx, z: dz }, k = (i % 5) - 2; return outWay(a.x, a.z, d).map(([x, z], j, L) => (j === L.length - 1 ? [x, z] : [x + k * 0.8, z + (i % 2 ? 0.7 : -0.4)])); }
  // 沿路線走；到最後一點回傳 true
  go(q, v, dt) { const a = q.a, w = q.w; a.pl.mir = 1; if (w.length > 1) { const [x, z] = w[0], dx = x - a.x, dz = z - a.z, l = Math.hypot(dx, dz) || 1; if (l < 1.3) w.shift(); else a.goTo(a.x + (dx / l) * 9, a.z + (dz / l) * 9, v, dt); return false; } return a.goTo(w[0][0], w[0][1], v, dt) || Math.hypot(w[0][0] - a.x, w[0][1] - a.z) < 0.35; }
  tick(dt) {
    dt = Math.min(0.1, dt) * (this.speed?.() || 1); this.t += dt; const v = this.v, B = v.bench, K = v.cast, use = new Set(); let left = 0; v.core.t += dt; this.fx = this.fz = this.fn = this.nx = this.nz = this.nn = 0;
    for (const q of this.L) {
      if (q.ph === 'end') continue; const a = q.a; use.add(a); use.add(K.make(q.pid)); if (this.wm && (q === this.wm.P || q === this.wm.C)) continue; const see = true, bt = a.gm === 'bat'; if (q.dl > 0 && q.ph !== 'pos') { q.dl -= dt; if (q.k === 'field' && a.bn) { a.pl.mir = 1; if (q.dl < 0.6) a.gear('field'); a.pl.play('hands', { blend: 0.3 }); } else if (!a.bn) a.pl.play('hands', { blend: 0.25 }); a.update(dt, { bat: bt }); if (a.bn) a.sh.position.y = a.y + 0.02; left++; continue; }
      if (q.ph === 'run') { a.y += (0 - a.y) * Math.min(1, 6 * dt); if (this.go(q, q.v0 || q.v, dt)) { q.ph = 'in'; a.y = 0; a.bn = { sd: q.sd, s: DOOR, o: -0.7, slot: null, t: 0, T: 9, v: q.n || 0 }; } a.update(dt, { bat: bt }); }
      else if (q.ph === 'in') { const s = q.k === 'field' ? 3.2 + (q.n % 4) * 0.7 : 4.6; if (B.walk(a, q.sd, s, LANE, 3.4, dt)) { if (q.k === 'field') { q.ph = 'chg'; q.w8 = 1.1; } else { this.seat(q); continue; } } B.pose(a, dt, see, { bat: bt }); }
      else if (q.ph === 'chg') { // 摘下頭盔、放下球棒，戴上帽子與手套；捕手要穿護具
        if (!q.on) { q.on = 1; q.w8 ??= 0.1; if (q.pos === 'C') q.w8 += 0.9; } a.pl.mir = 1; a.pl.play('hands', { blend: 0.25 }); q.w8 -= dt; if (q.w8 < 0.4) a.gear('field'); B.pose(a, dt, see, { bat: a.gm === 'bat' });
        if (q.w8 <= 0) { a.gear('field'); if (q.pos === 'C') { const c = K.make(q.pid, 'catcher'); Object.assign(c, { x: a.x, y: a.y, z: a.z, r: a.r, bn: a.bn, role: 'chg', ox: 0, oz: 0, gpos: 'C', pn: 1 }); a.bn = null; a.show(false); a.role = null; a.gm = null; c.gm = null; c.show(true); c.gear('field'); q.a = c; use.add(c); } else if (a.gpos !== q.pos) { a.gpos = q.pos; a.gm = null; a.gear('field'); } q.ph = 'out'; }
      } else if (q.ph === 'out') { if (B.walk(a, q.sd, DOOR, -0.7, 3.8, dt)) { B.leave(a); q.ph = 'pos'; } else B.pose(a, dt, see); }
      else if (q.ph === 'pos') { const f = q.f, d = Math.hypot(f.x - a.x, f.z - a.z); a.pl.mir = 1; if (a.goTo(f.x, f.z, q.v, dt, f.face)) a.pl.play(q.pos === 'C' ? 'crouch' : q.pos.endsWith('F') ? 'readyof' : 'hands', { blend: 0.3 }); a.y = moundY(a.x, a.z); a.update(dt); q.ok = d < 0.1; if (!q.ok) { left++; this.nx += a.x; this.nz += a.z; this.nn++; } continue; }
      if (q.k === 'home' && q.ph === 'run') { this.fx += a.x; this.fz += a.z; this.fn++; } if (q.k === 'field') left++; a.ch.lx *= 0.9; a.ch.ly *= 0.9;
    }
    B.update(dt, use);
    for (const o of this.C) { const a = o.a; if ((o.dl -= dt) > 0) { if (a.vis) a.pl.play('hands', { blend: 0.3 }); continue; } if (o.out && !o.on) { o.on = 1; a.show(true); } if (o.out) { if (a.goTo(o.x, o.z, 4.2, dt, o.r)) a.pl.play('hands', { blend: 0.3 }); } else if (a.vis && (a.goTo(o.dx, o.dz, 4.2, dt) || Math.hypot(o.dx - a.x, o.dz - a.z) < 0.4)) a.show(false); }
    for (const a of K.map.values()) if (a.vis && !a.keep && !use.has(a) && a.role !== 'bench') a.show(false); const p1 = K.make(this.v.core.gs.sides[this.off].order[this.v.core.gs.bi[this.off]].pid); const all = !left && p1.dk?.ph === 'in', w = this.wm; if (!w && !all) { const P = this.L.find((q) => q.k === 'field' && q.pos === 'P'), C = this.L.find((q) => q.k === 'field' && q.pos === 'C'); if (P?.ok && C?.ok) this.wm = new Warm(this, P, C); }
    if (w) { if (all || this.t > 32) w.last = true; w.tick(dt); if (w.done || this.t > 45) this.finish(); } else if (all || this.t > 32) this.finish(); // 全部就位後，投完手上這一球才開打
  }
  // 交給休息室接手：自己找位子坐，或拿球棒去準備
  seat(q) { const a = q.a; q.ph = 'end'; let p = a; if (q.pos === 'C') { p = this.v.cast.make(q.pid); Object.assign(p, { x: a.x, y: a.y, z: a.z, r: a.r, bn: a.bn, ox: 0, oz: 0, pn: 1 }); a.bn = null; a.role = null; a.gm = null; a.show(false); p.show(true); } p.role = 'bench'; p.pn = 1; }
  // 看台視線：先跟著下場的人，再看休息室門口，最後跟著上場的人；[x, z, 半寬]
  look() { const [dx, dz] = this.v.bench.dug[this.on].at(DOOR, -2), w = 17; if (this.t < 4.2 && this.fn) return [this.fx / this.fn, this.fz / this.fn, w]; if (this.nn > 2 && this.t < 15) { const k = clamp((this.t - 4) / 8, 0, 1); return [dx + (this.nx / this.nn - dx) * k, dz + (this.nz / this.nn - dz) * k, w]; } if (this.t < 9) return [dx * 0.8, dz * 0.8 - 2, w]; return [0, -7.7, null]; }
  finish(skip = false) {
    if (this.dead) return; this.dead = true; const v = this.v, B = v.bench; v.script = null; v.chg = null; v.scrBall = false; for (const k in v.core.f) v.core.f[k].act = 'ready'; B.lead = B.rush = false; if (skip) { v.cast.snap(); for (const a of v.cast.map.values()) if (a.role === 'chg') a.role = null; } else for (const q of this.L) if (q.ph !== 'end') { const a = q.a; if (q.k === 'field') { a.role = 'field'; a.bn = null; } else { if (!a.bn) a.bn = { sd: q.sd, s: DOOR, o: -0.7, slot: null, t: 0, T: 9, far: true }; this.seat(q); } }
    for (const o of this.C) { o.a.scr = false; o.a.setPos(o.x, o.z, o.r); } v.sideShow(); v.seatCut = v.seatCut || skip; this.done();
  }
}
