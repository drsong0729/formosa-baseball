// 飛出場外的球：界外球、全壘打、彈進看台的二壘安打。比賽換上新球之後，這顆球照樣飛完、在座位間彈跳、停下來
import * as THREE from '../vendor/three.module.min.js';
import { sampleAt } from '../match/field.js';
import { closest } from '../match/hit.js';
import { clamp, lerp } from '../util.js';

const KR = 0.55; // 觀眾席上的玩家被打到的距離（公尺）
export class Strays {
  constructor(v) { this.v = v; this.q = null; this.L = []; this.pool = []; this.on = () => {}; this.onHit = null; }
  // 觀戰時自己坐的位置；球的路線經過這裡就會被打到
  seat() { const v = this.v; return v.seat && v.seatS?.k === v.seat ? v.seatS.p : null; }
  ev(t, d) {
    if (t === 'hit') { const p = d.path, o = p.ev.out; this.q = o || d.fair === false ? { p, o, t0: null, hr: !!(p.ev.hr && d.fair), end: o ? o.end : (p.px.length - 1) / 60 } : null; if (this.q) { this.L.push(this.q); if (this.L.length > 4) this.drop(this.L[0]); } }
    else if ((t === 'foul' || t === 'hr' || t === 'play') && this.q && (t !== 'play' || this.q.p.ev.gr2)) this.q.live = true; // 沒有人接到，球繼續飛
  }
  drop(o) { if (o.m) { o.m.visible = false; this.pool.push(o.m); o.m = null; } const i = this.L.indexOf(o); if (i >= 0) this.L.splice(i, 1); }
  mesh() { const m = this.pool.pop() || new THREE.Mesh(this.v.b.geometry, this.v.b.material); if (!m.parent) this.v.scene.add(m); m.visible = true; return m; }
  time(o) { return this.v.core.t - o.t0; }
  // 正在飛的界外球：給鏡頭用。回傳位置與時間，落地後再停一下才結束
  fly(hold = 0.7) { const o = this.q; if (!o || o.t0 == null || !(o.live || this.v.core.ball.path === o.p)) return null; const tb = this.time(o), e = o.o, land = e ? (e.hit?.t ?? e.end) : o.end; return tb > land + hold || (o.kd && tb > o.kt + 0.2) ? null : { p: sampleAt(o.p, tb), tb, land, o }; }
  // 朝自己飛來的球
  inc() { const o = this.q; return o && o.t0 != null && o.kt != null && !o.kd ? o : null; }
  update(dt) {
    const v = this.v, C = v.core, B = C.ball, W = v.crowd; for (const o of [...this.L]) {
      if (B.path === o.p) o.t0 = B.t0; if (o.t0 == null || (B.path !== o.p && !o.live)) { if (o.t0 != null || o !== this.q) this.drop(o); continue; } const tb = this.time(o), e = o.o, core = B.path === o.p && B.mode === 'path';
      const s = this.seat(); if (e && s && o.sk !== v.seat) { o.sk = v.seat; const c = closest(o.p, s, e.t0, (e.hit?.t ?? e.end) + 0.05); o.kt = c[0] < KR && !(e.net && e.net.t < c[1]) && c[1] > tb ? c[1] : null; }
      if (e?.net && !o.n && tb >= e.net.t) { o.n = true; v.st.netHit(e.net.x, e.net.y, e.net.z, e.net.v); v.dust.puff(e.net.x, e.net.y, e.net.z, 5, '#F4F1E8', 0.3); this.on('net', o, e.net); }
      const seat = e?.hit && !e.net && !/^(field|out|top)$/.test(e.k); if (seat && !o.w && tb > e.hit.t - 0.9) { o.w = true; W.near(e.hit.x, e.hit.y, e.hit.z, e.hit.t - tb); }
      if (e?.hit && !o.h && tb >= e.hit.t) { o.h = true; if (!e.net) this.on(seat ? 'seat' : 'hard', o, e.hit); }
      if (o.kt != null && !o.kd && tb >= o.kt) { o.kd = true; this.onHit?.(o); }
      if (!core || o.kd) { if (o.kd) { if (o.m) o.m.visible = false; } else { const m = (o.m ||= this.mesh()), [x, y, z] = sampleAt(o.p, tb); m.position.set(x, y, z); if (tb < o.end) { m.rotation.x += 13 * dt; m.rotation.z += 3 * dt; } m.scale.setScalar(v.ballK(m.position)); } }
      if (tb > o.end + 2.6) this.drop(o); }
  }
  hide(p) { return this.L.some((o) => o.kd && o.p === p); }
  dispose() { this.L = []; this.q = null; }
}
export const outCam = (v, f) => { // 觀戰：從本壘上方跟著界外球看向看台
  const [x, y, z] = f.p, e = f.o.o, L = e.net || e.hit || e, l = Math.hypot(L.x, L.z) || 1, ux = L.x / l, uz = L.z / l, P = v.port, h = clamp(L.y * 0.5 + 4.2, 5, 9), px = -ux * 4, pz = -uz * 4, u = clamp(f.tb / Math.max(0.4, e.net?.t ?? f.land), 0, 1), tx = lerp(L.x * 0.55, x, 0.35 + 0.65 * u), tz = lerp(L.z * 0.55, z, 0.35 + 0.65 * u), d = Math.hypot(tx - px, y - h, tz - pz) || 1;
  return { p: [px, h, pz], l: [tx, Math.max(1.5, e.net && u >= 1 ? lerp(y, 2.6, 0.5) : lerp(y, L.y + 0.8, u * u)), tz], f: clamp((2 * Math.atan((P ? 4.6 : e.net ? 5 : 5.6) / d) * 180) / Math.PI, e.net ? 17 : 11, 50) };
};
