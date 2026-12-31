// 休息室與打擊預備區：總教練、投手教練、候補與等待上場的球員，下一棒的準備與上場
import * as THREE from '../vendor/three.module.min.js';
import { drawLogo } from './art.js';
import { TEAMS } from '../data.js';
import { clamp, lerp, damp } from '../util.js';
import { RUBBER } from '../match/field.js';

const angLerp = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };
const FAR = 0.45, LANE = 1.22, SEAT = 2.16, DOOR = 6.75, S = 1.2;
// 位置：r 欄杆旁、b 長椅。s 往本壘方向為正
const SLOTS = { r0: [-6.3, FAR, 'rail'], r1: [-4.7, FAR, 'rail'], r2: [-3.1, FAR, 'rail'], r3: [-1.5, FAR, 'rail'], r4: [0.1, FAR, 'rail'], b0: [-5.5, SEAT, 'sit'], b1: [-3.9, SEAT, 'sit'], b2: [-2.3, SEAT, 'sit'], b3: [-0.7, SEAT, 'sit'], b4: [0.9, SEAT, 'sit'], b5: [2.4, SEAT, 'sit'], b6: [-6.6, SEAT, 'sit'], b7: [-4.7, SEAT, 'sit'], b8: [-1.5, SEAT, 'sit'] };
const PREF = ['r2', 'b3', 'r1', 'b1', 'r4', 'b5', 'r3', 'b0', 'b4', 'r0', 'b2', 'b6', 'b7', 'b8'];
const stepY = (s, o, FL) => (s < 6 ? FL : o <= -0.1 ? 0 : o >= 1.35 ? FL : -clamp((o + 0.1) / 0.3, 0, 5) * 0.176);
const cyl = (r0, r1, h, c, n = 14, o = {}) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n, 1, !!o.open), new THREE.MeshLambertMaterial({ color: c, side: o.open ? THREE.DoubleSide : THREE.FrontSide }));

function weightMesh(c) { // 圓筒中空的加重塊
  const p = [[0.05, -0.075], [0.076, -0.07], [0.08, -0.05], [0.08, 0.05], [0.076, 0.07], [0.05, 0.075], [0.047, 0], [0.05, -0.075]].map(([r, y]) => new THREE.Vector2(r, y)), g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.LatheGeometry(p, 18), new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }))); const b = cyl(0.0815, 0.0815, 0.03, '#F4F4F0', 18, { open: true }); g.add(b); return g;
}
function canMesh(c) { // 止滑噴霧罐
  const g = new THREE.Group(), a = cyl(0.042, 0.042, 0.19, c), b = cyl(0.043, 0.043, 0.07, '#FFFFFF'), d = cyl(0.026, 0.04, 0.03, '#C9CED2'), e = cyl(0.016, 0.018, 0.035, '#1C1F26', 8); a.position.y = 0.095; b.position.y = 0.1; d.position.y = 0.205; e.position.y = 0.237; g.add(a, b, d, e); return g;
}
function matMesh(team) {
  const T = TEAMS[team], c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.translate(128, 128); g.beginPath(); g.arc(0, 0, 126, 0, 7); g.fillStyle = '#FFFFFF'; g.fill(); g.beginPath(); g.arc(0, 0, 114, 0, 7); g.fillStyle = T.dark; g.fill(); g.beginPath(); g.arc(0, 0, 104, 0, 7); g.fillStyle = T.c1; g.fill(); g.translate(-128, -128); drawLogo(g, team, 56, 56, 144, { ring: '#FFFFFF' });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.CircleGeometry(1.15, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.receiveShadow = true; m.position.y = 0.014; return m;
}

export class Bench {
  constructor({ scene, core, st, cast, q = 2, home, away, vis }) {
    Object.assign(this, { scene, core, st, cast, q, vis }); this.team = [away, home]; this.dug = [st.dug.L, st.dug.R]; this.nSub = q > 1 ? 5 : q ? 4 : 2; this.hc = []; this.pc = []; this.deck = []; this.rx = [null, null]; this.see = [true, true]; this.w = null; this.bad = [0, 0]; this.on = true; this.ln = [null, null];
    for (const sd of [0, 1]) { this.staff(sd); this.circle(sd); }
  }
  staff(sd) {
    const t = this.team[sd], lk = (o) => ({ skin: 1, hair: 1, hc: 0, eye: 0, brow: 0, mouth: 1, beard: 0, glass: 0, black: 0, h: 1, w: 1.08, socks: 0, band: 1, worry: 1, ...o }), mk = (id, look, num) => { const a = this.cast.extra(id + sd, { look, kind: 'player', team: t, home: sd === 1, num, name: '', head: 'cap', shadow: false }); a.keep = true; a.st = id; a.gear('cap'); a.show(true); return a; };
    const h = mk('x_hc', lk({ hc: 6, beard: [0, 2, 0, 3, 1, 2][t], skin: 1 + (t % 2), eye: t % 6, brow: 2, w: 1.12, glass: t % 3 === 1 ? 1 : 0 }), 80 + t), p = mk('x_pc', lk({ hair: 2, eye: (t + 3) % 6, glass: t % 3 === 1 ? 0 : 1, brow: 0, beard: t % 2 ? 2 : 0 }), 70 + t); this.hc[sd] = h; this.pc[sd] = p; h.bs = { s: 3.5, o: FAR, t: 0, k: 'crossed' }; p.bs = { s: 1.9, o: 0.56, t: 0, wr: 0, k: 0 };
    // 筆記本夾在左手，筆在右手
    const B = new THREE.Group(), T = TEAMS[t]; const cov = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.016, 0.26), new THREE.MeshLambertMaterial({ color: T.c1 })), pg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.012, 0.24), new THREE.MeshLambertMaterial({ color: '#FFFFFF' })); pg.position.y = 0.012; B.add(cov, pg); for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.002, 0.006), new THREE.MeshBasicMaterial({ color: '#7C8894' })); l.position.set(0, 0.019, -0.085 + i * 0.04); B.add(l); } p.nb = B; p.ch.inner.add(B); const pen = cyl(0.009, 0.006, 0.15, '#1C2A44', 6); p.pen = pen; p.ch.inner.add(pen);
  }
  circle(sd) {
    const D = this.dug[sd], [dx, dz] = D.door, l = Math.hypot(dx, dz), k = 12.6 / l, x = dx * k, z = Math.max(0.6, dz * k), g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(-x, -z); g.add(matMesh(this.team[sd])); const T = TEAMS[this.team[sd]];
    const cans = ['#1D7A4C', '#C2342D'].map((c, i) => { const m = canMesh(c); m.scale.setScalar(1.3); m.position.set(-0.72 - i * 0.2, 0.015, -1.12 + i * 0.12); g.add(m); return m; }); const ws = [T.c1 === '#1D1E2A' ? T.c2 : T.c1, '#23262E', '#D8A21F'].map((c, i) => { const m = weightMesh(c), H = [[0.55, 0.1, -1.18, 0], [0.86, 0.1, -1.0, 0], [0.72, 0.1, -1.36, 1]][i]; m.scale.setScalar(S); m.home = H; g.add(m); this.rest(m); return m; });
    this.scene.add(g); this.deck[sd] = { x, z, g, cans, ws, yaw: Math.atan2(-x, RUBBER - z), wt: null };
  }
  rest(m) { const [x, y, z, l] = m.home; m.position.set(x, l ? 0.097 : y, z); m.rotation.set(l ? Math.PI / 2 : 0, l ? 0.7 : 0, 0, 'YXZ'); m.scale.setScalar(S); m.sl = null; }
  // 把加重塊套到球棒上／收回
  take(sd, a) { const D = this.deck[sd]; if (D.wt || !a.ch.bat) return; const m = D.ws[(a.pid ?? 0) % 3]; D.wt = { m, a }; a.ch.bat.add(m); m.position.set(0, 0.56, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(1); m.sl = null; }
  putBack(sd) { const D = this.deck[sd], w = D.wt; if (!w) return; D.wt = null; D.g.add(w.m); this.rest(w.m); }
  // 敲棒：加重塊順著棒身往下滑，掉到地上
  slide(sd, t) {
    const D = this.deck[sd], w = D.wt; if (!w) return; const m = w.m, y = t < 0.4 ? 0.56 : t < 0.56 ? 0.56 - ((t - 0.4) / 0.16) * 0.12 : t < 0.67 ? 0.44 : 0.44 - 0.5 * 9 * (t - 0.67) ** 2 * 1.6; if (y > 0.07) { m.position.set(0, y, 0); return; }
    const b = w.a.ch.bat; b.updateWorldMatrix(true, false); const p = b.localToWorld(new THREE.Vector3(0, 0, 0)); D.wt = null; D.g.add(m); D.g.updateWorldMatrix(true, false); D.g.worldToLocal(p); m.position.set(p.x, 0.1, p.z); m.rotation.set(0, 0.4, 0); m.scale.setScalar(S); this.onDrop?.(D.x, D.z);
  }
  reset() { for (const sd of [0, 1]) { this.putBack(sd); for (const m of this.deck[sd].ws) if (m.parent === this.deck[sd].g) this.rest(m); for (const c of this.deck[sd].cans) c.visible = true; } }
  sideOf(pid) { const C = this.core, b = this.cast.get(pid), p = this.cast.get(C.gs.pitcher()); return b.bats === 'S' ? (p?.throws === 'R' ? 'L' : 'R') : b.bats; }
  // 這隊現在休息室裡該有誰
  who(sd) { const gs = this.core.gs, L = [], add = (p) => p != null && !L.includes(p) && L.push(p), s = gs.sides[sd]; for (const o of s.order) add(o.pid); add(gs.pit[sd]); let n = 0; for (const p of s.bench) if (n < this.nSub && !L.includes(p)) { add(p); n++; } return L; }
  nextUp(sd, k = 1) { const C = this.core, O = C.gs.sides[sd].order; if (this.lead) return O[(C.gs.bi[sd] + k - 1) % O.length]?.pid; /* 攻守交換中：第一棒先去預備 */ let i = C.gs.bat === sd ? O.findIndex((o) => o.pid === C.bat?.pid) : -1; if (i < 0) i = (C.gs.bi?.[sd] ?? 0) - (C.gs.bat === sd ? 0 : 1); return O[(((i + k) % O.length) + O.length) % O.length]?.pid; }

  // ── 每幀（由 Cast.update 呼叫；use 是場上正在用的人） ─────────
  update(dt, use) {
    const C = this.core, gs = C.gs, cast = this.cast; if (!this.on) return; if (this.hk !== gs.inn * 2 + gs.half) { this.hk = gs.inn * 2 + gs.half; this.reset(); this.bad = [0, 0]; }
    for (const sd of [0, 1]) {
      const D = this.dug[sd]; this.see[sd] = this.vis(D.x, 0, D.z, 8.6) || this.vis(D.door[0], 0, D.door[1], 3); const R = this.rx[sd]; if (R && (R.t -= dt) <= 0) this.rx[sd] = null; const bat = gs.bat === sd && C.state !== 'over' && !C.hrH, dk = bat ? this.nextUp(sd) : null, hole = bat ? this.nextUp(sd, 2) : null;
      for (const pid of this.who(sd)) {
        const a = cast.make(pid); if (!this.rush && C.f.C?.pid === pid && gs.fld === sd) { if (a.vis && a.role === 'bench') { a.show(false); a.bn = null; } continue; } /* 正在蹲捕的人不會同時坐在休息室 */ if (use.has(a)) { if (this.rush) continue; if (a.bn) this.leave(a); if (a.dk && a !== this.w?.a) this.offDeck(a, sd); continue; } if (cast.gone.has(a)) continue; if (a.vis && (a.role === 'bat' || a.role === 'run') && !a.bn && !a.dk) continue;
        use.add(a); if (pid === dk) { this.prep(a, sd, dt); continue; } if (a.dk) { this.offDeck(a, sd); a.bn = { sd, s: DOOR, o: -0.6, slot: null, t: 0, T: 9, far: true }; }
        this.sitter(a, sd, dt, pid === hole);
      }
      this.coaches(sd, dt);
    }
  }
  // 演出進行中只更新教練
  idle(dt) { if (!this.on) return; for (const sd of [0, 1]) { const D = this.dug[sd]; this.see[sd] = this.vis(D.x, 0, D.z, 8.6); this.coaches(sd, dt); } }
  leave(a) { a.bn = null; a.y = 0; }
  offDeck(a, sd) { a.dk = null; if (this.deck[sd].wt?.a === a) this.putBack(sd); for (const c of this.deck[sd].cans) c.visible = true; if (a.can) { a.can.parent?.remove(a.can); a.can = null; } }
  // 走到休息室門口的人：接手，讓他走下階梯進去
  enter(a) { const sd = this.core.gs.sides[0].team === a.ch.o.team ? 0 : 1; if (!this.on || !this.who(sd).includes(a.pid)) return false; a.role = 'bench'; a.bn = { sd, s: DOOR, o: -0.7, slot: null, t: 0, T: 9, far: true }; return true; }
  pick(a, sd, not = null) { const h = (Number(a.pid) || 0) % PREF.length; const used = new Set(); for (const p of this.who(sd)) { const q = this.cast.map.get(p + 'player'); if (q && q !== a && q.bn?.sd === sd && q.bn.slot) used.add(q.bn.slot); } for (let i = 0; i < PREF.length; i++) { const k = PREF[(i + h) % PREF.length]; if (k !== not && !used.has(k)) return k; } return 'b2'; }
  put(a, sd, b) { const D = this.dug[sd], [x, z] = D.at(b.s, b.o); a.x = x; a.z = z; a.y = stepY(b.s, b.o, D.FL); }
  // 在休息室裡走動：先走到中間走道，再沿著走道，再走到位置
  walk(a, sd, ts, to, v, dt) {
    const b = a.bn || a.bs, x0 = a.x, z0 = a.z, ds = ts - b.s, dO = to - b.o; if (Math.abs(ds) < 0.05 && Math.abs(dO) < 0.05) return true;
    if (a.bn && !this.rush && Math.abs(ds) > 0.3) { const L = this.ln[sd], T = this.core.t; if (L && L.a !== a && T - L.t < 0.25 && T >= L.t && L.a.vis) { a.pl.mir = 1; a.pl.play(b.o > 1.9 ? 'sit' : a.gm === 'bat' ? 'odrest' : 'hands', { blend: 0.3, arg: { v: b.v || 0 } }); a.r = angLerp(a.r, this.dug[sd].ry, 1 - Math.exp(-5 * dt)); return false; } this.ln[sd] = { a, t: T }; } // 走道一次只過一個人，不會互相穿過
    const st = v * dt, mv = (k, t) => { const d = t - b[k]; b[k] += clamp(d, -st, st); }; if (Math.abs(ds) > 0.3 && Math.abs(b.o - LANE) > 0.08) mv('o', LANE); else if (Math.abs(ds) > 0.04) { mv('s', ts); if (Math.abs(ds) < 0.6) mv('o', lerp(b.o, to, 0.4)); } else mv('o', to);
    this.put(a, sd, b); const dx = a.x - x0, dz = a.z - z0; if (Math.hypot(dx, dz) > 1e-4) a.r = angLerp(a.r, Math.atan2(dx, dz), 1 - Math.exp(-10 * dt)); a.pl.speed = v; a.pl.mir = 1; a.pl.play(a.gm === 'bat' ? 'batwalk' : 'walk', { blend: 0.18 }); return false;
  }
  pose(a, dt, see, o = {}) { if (see || !(a.pn > 1)) { a.pn = (a.pn || 0) + 1; a.update(dt, o); a.sh.position.y = a.y + 0.02; } else { a.g.position.set(a.x, a.y, a.z); a.g.rotation.y = a.r; a.sh.position.set(a.x, a.y + 0.02, a.z); if (a.mt > 0) { a.mt -= dt; if (a.mt <= 0) a.ch.face(a.base ?? 0); } } }
  eyes(a, k = 0.12) { const C = this.core, b = C.ball, S0 = C.state, live = S0 === 'flight' || S0 === 'inplay' || S0 === 'post'; if (live && b.mode !== 'none') a.ch.lookTo(b.x, b.y, b.z, k); else if (S0 === 'windup' || S0 === 'ready') a.ch.lookTo(0, 1.6, RUBBER, k); else a.ch.lookTo(C.bat?.x ?? 0, 1.4, 0, k); }
  sitter(a, sd, dt, hole) {
    const D = this.dug[sd], see = this.see[sd]; let b = a.bn; if (!b || b.sd !== sd) { const k = this.pick(a, sd); b = a.bn = { sd, slot: k, s: SLOTS[k][0], o: SLOTS[k][1], t: 0, T: 6 + ((Number(a.pid) || 1) % 13), v: (Number(a.pid) || 0) % 4 }; a.pn = 0; } if (!a.vis) { a.show(true); a.pn = 0; if (b.slot) { b.s = SLOTS[b.slot][0]; b.o = SLOTS[b.slot][1]; } else { b.s = 5.1; b.o = FAR; } } if (b.far) { const [gx, gz] = D.at(DOOR, -0.7); a.role = 'bench'; a.ox = a.oz = 0; a.y = 0; a.pl.mir = 1; if (a.pn && Math.hypot(gx - a.x, gz - a.z) > 0.25) { a.goTo(gx, gz, 3.4, dt); a.ch.lx *= 0.9; a.ch.ly *= 0.9; this.pose(a, dt, see, { bat: a.gm === 'bat' }); return; } b.far = false; b.s = DOOR; b.o = -0.7; } // 還在場上：先走回休息室門口
    if (!a.pn) { this.put(a, sd, b); a.r = D.ry; } a.role = 'bench'; a.ox = a.oz = 0; b.t += dt;
    if (hole) { a.side = this.sideOf(a.pid); a.gear('bat'); b.slot = null; if (this.walk(a, sd, 5.1, FAR, 1.5, dt)) { a.pl.mir = a.side === 'R' ? 1 : -1; a.pl.play('odrest', { blend: 0.3 }); a.r = angLerp(a.r, D.ry, 1 - Math.exp(-6 * dt)); this.eyes(a); } this.pose(a, dt, see, { bat: true }); return; }
    a.gear('cap'); if (!b.slot) { b.slot = this.pick(a, sd); b.t = 0; b.T = 9 + Math.random() * 14; } const L = SLOTS[b.slot]; if (!this.walk(a, sd, L[0], L[1], 1.4, dt)) { b.t = 0; a.ch.lx *= 0.9; a.ch.ly *= 0.9; this.pose(a, dt, see); return; }
    if (b.t > b.T && !this.rx[sd]) { b.slot = this.pick(a, sd, b.slot); b.t = 0; b.T = 10 + Math.random() * 18; b.v = (Math.random() * 4) | 0; return this.pose(a, dt, see); } // 換個地方坐或站
    a.pl.mir = 1; const R = this.rx[sd], late = R && R.T - R.t > ((Number(a.pid) || 0) % 7) * 0.07, sit = L[2] === 'sit'; const want = D.ry + (sit ? 0 : clamp(angD(Math.atan2(this.core.ball.x - a.x, this.core.ball.z - a.z), D.ry), -0.45, 0.45)); a.r = angLerp(a.r, want, 1 - Math.exp(-5 * dt));
    if (R && late && R.k === 'good' && (!sit || R.big)) { const c = ['clapup', 'clap', 'joy', 'pump'][(Number(a.pid) || 0) % (R.big ? 4 : 2)]; a.pl.play(c === 'joy' && !R.big ? 'clapup' : c, { blend: 0.2 }); if (!(a.mt > 0)) a.face(1, R.t + 0.3); } else if (R && late && R.k === 'bad' && !sit) { a.pl.play(b.v % 2 ? 'sad' : 'rail', { blend: 0.35, arg: { v: 1 } }); } else a.pl.play(L[2], { blend: 0.35, arg: { v: b.v } });
    this.eyes(a); this.pose(a, dt, see);
  }
  // 總教練抱胸盯著場上；投手教練邊看邊記
  coaches(sd, dt) {
    const C = this.core, D = this.dug[sd], see = this.see[sd], h = this.hc[sd], p = this.pc[sd], R = this.rx[sd], fld = C.gs.fld === sd;
    if (h.vis && !h.scr) { const b = h.bs; b.t += dt; if (b.t > (b.T || 9)) { b.t = 0; b.T = 7 + Math.random() * 10; b.ts = 3.0 + Math.random() * 1.1; b.k = ['crossed', 'crossed', 'hands', 'crossed'][(Math.random() * 4) | 0]; } if (h.bs.n == null) { b.n = 1; this.put(h, sd, b); h.r = D.ry; }
      if (this.walk(h, sd, b.ts ?? b.s, FAR, 0.9, dt)) { this.put(h, sd, b); const ang = clamp(angD(Math.atan2(C.ball.x - h.x, C.ball.z - h.z), D.ry), -0.6, 0.6); h.r = angLerp(h.r, D.ry + ang, 1 - Math.exp(-4 * dt)); if (h.wor > 0) { h.wor -= dt; h.pl.play(h.wv ? 'worry' : 'crossed', { blend: 0.3, arg: { no: 1, v: 0 } }); if (!(h.mt > 0)) h.face(3, h.wor + 0.4); } else if (R?.k === 'good') { h.pl.play('clap', { blend: 0.25 }); if (!(h.mt > 0)) h.face(1, R.t); } else h.pl.play(b.k, { blend: 0.4, arg: {} }); } this.eyes(h, 0.2); this.pose(h, dt, see); }
    if (p.vis) { const b = p.bs; if (!p.scr) { if (b.n == null) { b.n = 1; b.s = 1.9; b.o = 0.56; } this.put(p, sd, b); p.pl.mir = 1; p.r = angLerp(p.r, D.ry + clamp(angD(Math.atan2(C.ball.x - p.x, C.ball.z - p.z), D.ry), -0.45, 0.45), 1 - Math.exp(-4 * dt)); if (!b.i) { b.i = 1; p.r = D.ry; }
        let nb = true; if (p.wor > 0) { p.wor -= dt; p.pl.play('worry', { blend: 0.3, arg: { v: p.wv || 0 } }); nb = false; if (!(p.mt > 0)) p.face(3, p.wor + 0.4); } else { b.wr = Math.max(0, b.wr - dt); if (!fld && Math.random() < dt * 0.05) b.wr = 1.5; b.k = damp(b.k, b.wr > 0 ? 1 : 0, 7, dt); p.pl.play('note', { blend: 0.3, arg: { k: b.k } }); if (p.pl.arg) p.pl.arg.k = b.k; } if (b.k < 0.5 || !nb) this.eyes(p, 0.18); else { p.ch.lx *= 0.85; p.ch.ly *= 0.85; } this.pose(p, dt, see); p.nb.visible = p.pen.visible = nb; if (nb && see) this.book(p); } else { p.nb.visible = p.pen.visible = false; p.update(dt); } }
  }
  // 筆記本貼著左手掌、筆跟著右手
  book(a) { const ch = a.ch, L = ch.bones[5], R = ch.bones[8], inv = MI.copy(ch.inner.matrixWorld).invert(); ch.inner.updateWorldMatrix(true, false); inv.copy(ch.inner.matrixWorld).invert(); L.updateWorldMatrix(true, false); R.updateWorldMatrix(true, false); const l = V1.set(0, -0.06, 0).applyMatrix4(L.matrixWorld).applyMatrix4(inv), r = V2.set(0, -0.08, 0).applyMatrix4(R.matrixWorld).applyMatrix4(inv); a.nb.position.set(l.x - 0.05, l.y + 0.06, l.z + 0.05); a.nb.rotation.set(0.72, 0.1, 0); a.pen.position.set(r.x + 0.01, r.y + 0.045, r.z + 0.03); a.pen.rotation.set(0.5, 0, -0.45); }

  // ── 打擊預備區 ───────────────────────────
  seq(a) { const h = (Number(a.pid) || 0) % 3; return h === 0 ? [['wt'], ['odwt', 6.8], ['odrest', 2.6], ['spray'], ['odwt', 6.8], ['odrest', 3]] : h === 1 ? [['odrest', 2.2], ['practice', 5.2], ['spray'], ['odrest', 2.4], ['practice', 5.2], ['odrest', 3]] : [['spray'], ['wt'], ['odwt', 10.2], ['odrest', 3], ['odwt', 6.8]]; }
  prep(a, sd, dt, at = false) {
    const K = this.deck[sd]; let k = a.dk; a.side = this.sideOf(a.pid); a.gear('bat'); a.role = 'bench'; a.ox = a.oz = 0;
    if (!k) { if (a.bn && a.vis && !at) k = a.dk = { ph: 'out', t: 0, i: 0, sd }; else if (this.w && this.w.sd === sd && this.w.a !== a && !at) { k = a.dk = { ph: 'out', t: 0, i: 0, sd }; a.bn = { sd, s: 5.1, o: FAR, slot: null, t: 0, T: 9 }; a.show(true); this.put(a, sd, a.bn); a.r = this.dug[sd].ry; a.pn = 0; } else { const Q = this.seq(a); k = a.dk = { ph: 'in', t: 0, i: 0, sd, Q }; a.show(true); a.bn = null; a.x = K.x; a.z = K.z; a.y = 0; a.r = K.yaw; a.pn = 0; if (Q[0][0] === 'wt') { k.i = 1; this.take(sd, a); } } } if (!a.vis) { a.show(true); a.pn = 0; a.x = K.x; a.z = K.z; a.y = 0; a.r = K.yaw; if (k.ph !== 'in') { k.ph = 'in'; k.t = 0; k.i = 0; k.Q = this.seq(a); } }
    const see = this.vis(a.x, 0.9, a.z, 1.6) || this.see[sd]; k.t += dt; a.ch.lx *= 0.92; a.ch.ly *= 0.92;
    if (k.ph === 'out') { if (this.walk(a, sd, DOOR, -0.7, 1.9, dt) || a.bn.o < -0.5) { a.bn = null; k.ph = 'walk'; a.y = 0; } this.pose(a, dt, see, { bat: true }); return; }
    if (k.ph === 'walk') { a.y = 0; a.pl.mir = 1; if (a.goTo(K.x, K.z, 2.3, dt)) { k.ph = 'in'; k.t = 0; k.i = 0; k.Q = this.seq(a); } this.pose(a, dt, see, { bat: true }); return; }
    const C = this.core; if (k.ph === 'in' && C.state === 'post' && C.next === 'batter' && C.st > 0.4 && !C.fast && !this.shots?.()) { k.ph = 'go'; k.t = 0; this.offCan(a, sd); }
    if (k.ph === 'go') { // 沒有上場鏡頭時：前一棒結束就先往本壘走，在打擊區外等
      if (K.wt?.a === a && k.t < 1.15) { a.pl.mir = a.side === 'R' ? 1 : -1; a.pl.play('odtap', { blend: 0.15 }); this.pose(a, dt, see, { bat: true }); this.slide(sd, a.pl.t); return; } if (K.wt?.a === a) this.slide(sd, 9); a.pl.mir = 1; const far = Math.sign(K.x) !== (a.side === 'R' ? -1 : 1); if (a.goTo(far ? Math.sign(K.x) * 2.9 : K.x * 0.36, far ? 4.3 : K.z * 0.36 + 0.5, 3, dt, Math.atan2(-K.x, -1))) a.pl.play('odrest', { blend: 0.25 }); this.pose(a, dt, see, { bat: true }); return;
    }
    const m = a.side === 'R' ? -1 : 1, q = k.Q[k.i], sw = q[0] === 'odwt' || q[0] === 'practice', next = () => { k.t = 0; k.i = k.i + 1 < k.Q.length ? k.i + 1 : k.Q[0][0] === 'wt' ? 1 : 0; }; a.pl.mir = m === -1 ? 1 : -1; a.r = angLerp(a.r, sw ? K.yaw + (m === -1 ? -Math.PI / 2 : Math.PI / 2) : K.yaw + (m === -1 ? -0.5 : 0.5), 1 - Math.exp(-6 * dt)); a.x = damp(a.x, K.x, 6, dt); a.z = damp(a.z, K.z, 6, dt); a.y = 0;
    if (q[0] === 'wt') { if (K.wt) next(); else { a.pl.play('odpick', { blend: 0.15 }); if (k.t > 0.5) this.take(sd, a); if (k.t > 0.98) next(); } }
    else if (q[0] === 'spray') this.spray(a, sd, k, next);
    else { a.pl.play(q[0], { blend: 0.25, arg: { S: a.sty.b } }); if (q[0] === 'odrest') a.ch.lookTo(0, 1.5, RUBBER, 0.12); if (k.t > q[1]) next(); }
    this.pose(a, dt, see, { bat: true }); if (a.can && see) this.hold(a);
  }
  // 拿起噴罐、搖一搖、噴握把、放回去
  spray(a, sd, k, next) {
    const c = this.deck[sd].cans[(Number(a.pid) || 0) % 2], T = k.t; if (T < 0.95) a.pl.play('odpick', { blend: 0.15 }); else if (T < 3.9) a.pl.play('odspray', { blend: 0.2 }); else if (T < 4.85) a.pl.play('odpick', { blend: 0.15 }); else { a.pl.play('odrest', { blend: 0.2 }); next(); }
    const have = T > 0.5 && T < 4.35; if (have && !a.can) { c.visible = false; a.can = c.clone(); a.can.visible = true; a.can.scale.setScalar(1.15); a.ch.inner.add(a.can); } else if (!have && a.can) { a.can.parent?.remove(a.can); a.can = null; c.visible = true; }
    if (T > 1.6 && T < 3.7 && a.can && (k.pf = (k.pf || 0) - 1) < 0) { k.pf = 2; a.ch.bat.updateWorldMatrix(true, false); const p = a.ch.bat.localToWorld(V1.set(0, 0.14, 0)), h = a.can.localToWorld(V2.set(0, 0.24, 0)); this.onSpray?.(h, p); }
  }
  hold(a) { const ch = a.ch, H = ch.bones[a.pl.mir === 1 ? 5 : 8]; ch.inner.updateWorldMatrix(true, false); MI.copy(ch.inner.matrixWorld).invert(); H.updateWorldMatrix(true, false); const p = V1.set(0, -0.07, 0.03).applyMatrix4(H.matrixWorld).applyMatrix4(MI); a.can.position.set(p.x, p.y - 0.08, p.z + 0.03); a.can.rotation.set(0.1, 0, 0); }

  // ── 上場：預備區 → 打擊區 ─────────────────────
  // Cast 的打者分支先問這裡；回傳 true 表示這一格由這裡控制
  walkIn(a, B, dt) {
    const C = this.core; let w = this.w; if (!this.on) return false;
    if (C.state === 'between' && B.pid !== this.wp && C.st < C.wait - 0.2) { // 新打者
      this.wp = B.pid; const sd = C.gs.bat, sh = !C.fast && !!this.shots?.(); if (!a.dk && sh) { a.bn = null; this.prep(a, sd, 0, true); }
      if (a.dk) { const k = a.dk, wt = this.deck[sd].wt?.a === a && k.ph === 'in'; if (this.deck[sd].wt?.a === a && !wt) this.putBack(sd); const far = Math.sign(this.deck[sd].x) !== B.m; w = this.w = { a, B, sd, t: 0, wt, sh, A: wt ? 2.7 : 2.1, b: far ? 3.3 : 2.0, ph: 0, far, pt: this.route(sd, B, far) }; this.offCan(a, sd); a.dk = null; a.bn = null; a.role = 'bat'; a.rt = 9; if (sh) C.wait = Math.max(C.wait, C.st + w.A + w.b + 0.8); else { if (wt && C.wait - C.st < 2.4) { this.putBack(sd); w.wt = false; } if (far && !C.fast) C.wait = Math.max(C.wait, C.st + 2.7); } }
    }
    if (!w || w.a !== a) return false; if (w.B !== B || C.state !== 'between' || !a.vis) { this.end(w); return false; }
    w.t += dt; a.y = 0; a.gear('bat'); const m = B.m, K = this.deck[w.sd], tx = B.x + m * 0.45, tz = B.z + 0.1; let v = 2.05; const T = w.t;
    if (w.sh && w.ph === 0 && T >= w.A) { w.ph = 1; if (w.far) { a.x = Math.sign(K.x) * 1.15; a.z = 4.35; w.pt.shift(); } else { const d = Math.hypot(K.x - tx, K.z - tz) || 1; a.x = tx + ((K.x - tx) / d) * 3.5; a.z = tz + ((K.z - tz) / d) * 3.5; } a.r = Math.atan2(w.pt[0][0] - a.x, w.pt[0][1] - a.z); if (w.wt) this.putBack(w.sd); w.wt = false; }
    if (w.wt && T < 1.15) { a.pl.mir = m === -1 ? 1 : -1; a.r = angLerp(a.r, K.yaw + (m === -1 ? -0.5 : 0.5) * 0.6, 1 - Math.exp(-8 * dt)); a.pl.play('odtap', { blend: 0.15 }); a.update(dt, { bat: true }); this.slide(w.sd, a.pl.t); return true; }
    if (w.wt) { this.slide(w.sd, 9); w.wt = false; } a.pl.mir = 1; const L = w.pt, left = L.reduce((q, p, i) => q + Math.hypot(p[0] - (i ? L[i - 1][0] : a.x), p[1] - (i ? L[i - 1][1] : a.z)), 0); if (!w.sh) v = clamp(left / Math.max(0.3, C.wait - C.st - 0.45), 2, 6.4); else if (w.far && w.ph) v = 2.75; let ok = false; if (L.length > 1) { const [px, pz] = L[0], dx = px - a.x, dz = pz - a.z, l = Math.hypot(dx, dz) || 1; if (l < 0.55) L.shift(); else a.goTo(a.x + (dx / l) * 9, a.z + (dz / l) * 9, v, dt); } else ok = a.goTo(tx, tz, v, dt); a.update(dt, { bat: true }); a.ch.lx *= 0.9; a.ch.ly *= 0.9; if (ok || (w.sh && T >= w.A + w.b)) { this.end(w); a.rt = 0; } return true;
  }
  // 從預備區到打擊區的路線：要到另一側時，從主審後方繞過去
  route(sd, B, far) { const s = Math.sign(this.deck[sd].x), e = [B.x + B.m * 0.45, B.z + 0.1]; return far ? [[s * 1.5, 4.35], [-s * 1.35, 4.35], [-s * 2.1, 2.6], [-s * 1.95, 0.9], e] : [e]; }
  offCan(a, sd) { if (a.can) { a.can.parent?.remove(a.can); a.can = null; } for (const c of this.deck[sd].cans) c.visible = true; }
  end(w) { if (this.deck[w.sd].wt?.a === w.a) this.putBack(w.sd); if (this.w === w) this.w = null; }
  // 點一下跳過上場鏡頭
  skip() { const w = this.w, C = this.core; if (!w?.sh || C.state !== 'between') return false; const a = w.a, B = w.B; this.end(w); a.setPos(B.x + B.m * 0.6, B.z + 0.2, null); a.rt = 0; C.wait = Math.min(C.wait, C.st + 0.6); return true; }
  // 上場的兩個鏡頭；沒有就回傳 null
  cam(port) {
    const w = this.w; if (!w?.sh || this.core.state !== 'between') return null; const a = w.a, K = this.deck[w.sd], l = Math.hypot(K.x, K.z) || 1, ux = -K.x / l, uz = -K.z / l, cut = w.ck !== w.ph; w.ck = w.ph;
    if (w.ph === 0) { const u = clamp(w.t / w.A, 0, 1), s = w.sd ? -1 : 1, k = port ? 7.4 : 6.9; return { p: [K.x + ux * k - uz * 1.7 * s, lerp(1.0, 1.35, u), K.z + uz * k + ux * 1.7 * s], l: [lerp(K.x, a.x, 0.8), 1.15, lerp(K.z, a.z, 0.8)], f: 36, cut }; }
    const u = clamp((w.t - w.A) / w.b, 0, 1); if (w.far) return { p: [(w.sd ? -1 : 1) * lerp(0.4, -1.2, u), lerp(1.75, 1.55, u), lerp(-5.6, -4.6, u)], l: [lerp(a.x, w.B.x, 0.25), 1.15, lerp(a.z, w.B.z, 0.3)], f: 34, cut }; return { p: [(w.sd ? -1 : 1) * lerp(2.5, 1.9, u), lerp(1.25, 1.55, u), lerp(-5.0, -4.3, u)], l: [lerp(w.B.x, a.x, 0.55), 1.12, lerp(w.B.z, a.z, 0.4)], f: 33, cut };
  }

  // ── 場上發生的事 → 休息室的反應 ─────────────────
  ev(t, d) {
    const C = this.core, gs = C.gs, b = gs.bat, f = 1 - b, re = (sd, k, T, big = false) => { this.rx[sd] = { k, t: T, T, big }; }, wr = (sec = 1.8) => { this.pc[f].bs.wr = sec; };
    if (t === 'strike' || t === 'ball' || t === 'foul') wr(1.5 + Math.random()); if (t === 'hit' && d.fair) { wr(0); }
    if (t === 'play') { const c = d.code, on = /^([123]B|HR|BB|IBB|HBP)$/.test(c), run = d.ev?.runs || 0; wr(2.4); if (on || run) this.bad[f] += on ? 1 : 0.5; else this.bad[f] = Math.max(0, this.bad[f] - 1);
      if (run) { re(b, 'good', 4, true); re(f, 'bad', 4); this.fret(f, 'hc', 6); this.fret(f, 'pc', 6, 1); } else if (on) { re(b, 'good', 2.4); if (this.bad[f] >= 2) { this.fret(f, 'pc', 5, this.bad[f] % 2 ? 1 : 0); if (this.bad[f] >= 3) this.fret(f, 'hc', 4.5); } } else if (/^K/.test(c)) { re(f, 'good', 2.4); this.fret(b, 'hc', 4.6); } else { re(f, 'good', 1.8); if (d.ev?.po >= 2) { re(b, 'bad', 3); this.fret(b, 'hc', 5); } } }
    if (t === 'over') { const w = gs.result?.win; if (w === 0 || w === 1) { re(w, 'good', 12, true); re(1 - w, 'bad', 10); this.fret(1 - w, 'hc', 9); } }
  }
  fret(sd, who, sec, v = 0) { const a = this[who][sd]; a.wor = Math.max(a.wor || 0, sec); a.wv = v; }
  dispose() { for (const sd of [0, 1]) this.putBack(sd); }
}
const MI = new THREE.Matrix4(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
const angD = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
