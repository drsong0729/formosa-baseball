// 場上人物管理：把比賽核心的狀態轉成 3D 動作
import * as THREE from '../vendor/three.module.min.js';
import { Chibi, newSoil, batGeo, toon, BAT_C, outlineMat, SH_Y, partG } from './chibi.js';
import * as A from './anim.js';
import { styleOf } from './style.js';
import { kindOf, pocket } from './glove.js';
import { clamp, lerp, damp, smooth } from '../util.js';
import { tagD, FOOT, MSK } from '../match/core.js';
import { pathPos, BASES, RUBBER, moundY } from '../match/field.js';

// 頭部外形（頭骨座標加 1.05 為身高座標）：半徑含描邊；cat 為戴護網的捕手
const S_ = [], faceR = (y, z, cat) => { let R = y > 1.4 ? 0.385 * Math.sqrt(Math.max(0, 1 - ((y - 1.4) / 0.37) ** 2)) : y > 1.06 ? 0.385 * Math.sqrt(Math.max(0, 1 - ((y - 1.4) / 0.38) ** 2)) : 0; if (cat && z > -0.02 && y > 1.02 && y < 1.47) R = Math.max(R, y < 1.27 ? 0.392 + Math.max(0, y - 1.1) * 0.21 : 0.428 - (y - 1.27) * 0.12); return R; };
const pickPts = (g) => { const P = g.attributes.position, o = [], seen = new Set(); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = [Math.round(x / 0.045), Math.round(y / 0.045), Math.round(z / 0.04)].join(); if (seen.has(k)) continue; seen.add(k); o.push(x, y, z); } return o; };
export const CS = 1.2; // 人物放大倍率
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3b = new THREE.Vector3(), V4 = new THREE.Vector3(), V5 = new THREE.Vector3(), QD = new THREE.Quaternion(), QP = new THREE.Quaternion(), QE = new THREE.Quaternion(), QF = new THREE.Quaternion(), MB = new THREE.Matrix4();
const GQ1 = new THREE.Quaternion(), GQC = new THREE.Quaternion(), GN = new THREE.Vector3(), GF = new THREE.Vector3(), GWN = new THREE.Vector3(), GWF = new THREE.Vector3(), GW = { n: GWN, f: GWF }, GMD = { ready: 1, readyof: 1, getlow: 1, scoop: 1, catch: 1, dive: 1, await: 3 }; // 0 自然垂放 1 球袋朝前 2 捕手指尖朝上 3 仰頭等球
const angLerp = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };
let shTex = null; function shadowTex() { if (shTex) return shTex; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.62)'); r.addColorStop(0.55, 'rgba(0,0,0,.34)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); shTex = new THREE.CanvasTexture(c); return shTex; }
const shG = new THREE.PlaneGeometry(1.5, 1.15).rotateX(-Math.PI / 2);

export class Actor {
  constructor(o) { this.ox = this.oz = 0; this.ch = new Chibi({ scale: CS, ...o }); this.pl = new A.Player(this.ch); this.g = this.ch.group; this.pid = o.pid; this.look = o.look; this.lefty = o.lefty; this.x = 0; this.z = 0; this.r = 0; this.y = 0; this.vis = true; this.sh = new THREE.Mesh(shG, new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); this.sh.renderOrder = 1; this.mood = 0; this.mt = 0; }
  addTo(s) { s.add(this.g); s.add(this.sh); return this; }
  show(v) { this.vis = v; this.g.visible = v; this.sh.visible = v; }
  setPos(x, z, r = null, k = 1) { this.x = lerp(this.x, x, k); this.z = lerp(this.z, z, k); if (r != null) this.r = k === 1 ? r : angLerp(this.r, r, k); }
  gear(mode) { // field / bat / run / bare
    if (this.gm === mode) return; const c = this.ch, L = this.look; if (mode === 'nomask' || (this.gm === 'nomask' && mode === 'field')) { if (mode === 'nomask' && this.gm !== 'field') this.gear('field'); this.gm = mode; c.setHead(mode === 'field' ? 'mask' : 'shell'); return; } this.gm = mode; if (mode === 'field') { c.setHead(c.kind === 'catcher' ? 'mask' : c.kind === 'pump' ? 'mask' : 'cap'); c.setBat(false); if (c.kind !== 'ump' && c.kind !== 'pump') c.setGlove(true, this.lefty ? 'R' : 'L', L.glove, c.kind === 'catcher' ? 'c' : kindOf(this.gpos || this.pos0)); } else if (mode === 'bat') { c.setHead(this.side === 'L' ? 'helmR' : 'helmL'); c.setGlove(false); c.setBat(true, L.bat); } else if (mode === 'run') { c.setHead(this.side === 'L' ? 'helmR' : 'helmL'); c.setGlove(false); c.setBat(false); } else if (mode === 'cap') { c.setHead('cap'); c.setGlove(false); c.setBat(false); } else if (mode === 'bare') { c.setHead(null); c.setGlove(false); c.setBat(false); }
  }
  face(i, sec = 0) { this.ch.face(i); this.mood = i; this.mt = sec; }
  update(dt, o = {}) { if (this.mt > 0) { this.mt -= dt; if (this.mt <= 0) this.ch.face(this.base ?? 0); } if (!this.vis) return; this.pl.update(dt, o); if (this.ch.glove) this.gloveRest(dt);
    this.g.position.set(this.x + this.ox, this.y, this.z + this.oz); this.g.rotation.y = this.r; this.sh.position.set(this.x + this.ox, 0.018 + (Math.hypot(this.x, this.z - RUBBER) < 2.7 ? 0.2 : 0), this.z + this.oz); this.sh.scale.setScalar(clamp(1 - this.y * 0.25, 0.4, 1)); this.sh.rotation.y = this.r; }
  // 沒有要接球時手套的角度：依動作決定掌心朝哪，但不超過前臂旋轉與手腕彎折的極限
  gloveRest(dt) {
    const ch = this.ch, s = ch.gSide, A = ch.arm?.[s]; if (!A) return; const n = this.pl.name, md = ch.kind === 'catcher' && (n === 'crouch' || n === 'receive' || n === 'cset') ? 2 : GMD[n] ?? 0; GQC.copy(ch.bones[0].quaternion).multiply(ch.bones[1].quaternion).invert(); /* 人物座標 → 胸口座標 */
    if (md === 0) { GN.copy(A.n); GF.copy(A.f); } else if (md === 1) { GN.set(0, 0.12, 1).normalize().applyQuaternion(GQC); GF.copy(A.f); } else if (md === 2) { GN.set(0, 0.06, 1).normalize().applyQuaternion(GQC); GF.set(0, 1, 0.12).normalize().applyQuaternion(GQC); } else { GN.set(0, 0.8, 0.6).applyQuaternion(GQC); GF.set(0, 0.7, -0.5).normalize().applyQuaternion(GQC); }
    ch.wrist(s, GN, GF, GQ1, md === 2 ? 74 : md === 3 ? 60 : 30); if (this.gs !== s) { this.gs = s; (this.gq ||= new THREE.Quaternion()).copy(GQ1); } else this.gq.slerp(GQ1, 1 - Math.exp(-15 * dt)); ch.glove.quaternion.copy(this.gq);
  }
  // 走到定點；回傳是否抵達
  goTo(x, z, v, dt, face = null) { const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz); if (d < 0.08) { if (face != null) this.r = angLerp(this.r, face, 1 - Math.exp(-10 * dt)); return true; } const s = Math.min(v, Math.max(1.2, d * 3)), k = Math.min(1, (s * dt) / d); this.x += dx * k; this.z += dz * k; this.r = angLerp(this.r, Math.atan2(dx, dz), 1 - Math.exp(-12 * dt)); this.pl.speed = s; this.pl.play(this.gm === 'bat' ? 'batwalk' : s < 2.6 ? 'walk' : 'run'); return false; }
  dispose() { this.ch.dispose(); this.sh.parent?.remove(this.sh); this.sh.material.dispose(); }
}

// 拋出的球棒
export class LooseBat {
  constructor(scene) { this.g = new THREE.Group(); this.m = toon({ color: BAT_C[0], vertexColors: true }); const a = new THREE.Mesh(batGeo(), this.m), b = new THREE.Mesh(batGeo(), outlineMat()); for (const x of [a, b]) x.position.y = -0.45; this.g.add(a, b); this.g.scale.setScalar(CS); this.g.visible = false; scene.add(this.g); this.on = false; }
  toss(from, dir, col, flip = false) { from.updateWorldMatrix(true, false); from.matrixWorld.decompose(this.g.position, this.g.quaternion, new THREE.Vector3()); this.m.color.set(BAT_C[col % 5]); this.v = new THREE.Vector3(dir * (flip ? 1.2 : 1.8), flip ? 5.8 : 1.5, flip ? 0.4 : 1.4); this.w = new THREE.Vector3(flip ? 14 : 4, 2, flip ? 6 : -5); this.on = true; this.g.visible = true; this.t = 0; }
  update(dt) { if (!this.on) return; this.t += dt; this.v.y -= 9.8 * dt; this.g.position.addScaledVector(this.v, dt); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.w.x * dt, this.w.y * dt, this.w.z * dt)); this.g.quaternion.premultiply(q); if (this.g.position.y < 0.06) { this.g.position.y = 0.06; this.v.y *= -0.3; this.v.x *= 0.5; this.v.z *= 0.5; this.w.multiplyScalar(0.4); if (Math.abs(this.v.y) < 0.5) { this.on = false; const e = new THREE.Euler().setFromQuaternion(this.g.quaternion, 'YXZ'); this.g.quaternion.setFromEuler(new THREE.Euler(Math.PI / 2, e.y, 0, 'YXZ')); this.g.position.y = 0.05; } } }
  hide() { this.g.visible = false; this.on = false; }
}

// 離開頭上的捕手面罩：拿在手上、飛出去落地、躺在地上等人來撿
const MC = [0, 0.21, 0.2], ease = (t) => smooth(clamp(t, 0, 1)), MQ = new THREE.Quaternion(), MQ2 = new THREE.Quaternion(), ME = new THREE.Euler();
export class LooseMask {
  constructor(scene) { this.g = new THREE.Group(); const q = new THREE.Group(); q.position.set(-MC[0], -MC[1], -MC[2]); this.a = new THREE.Mesh(partG('cage'), outlineMat()); this.b = new THREE.Mesh(partG('cage'), outlineMat()); this.b.castShadow = true; q.add(this.a, this.b); this.g.add(q); this.g.scale.setScalar(CS); this.g.visible = false; scene.add(this.g); this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.h = new THREE.Vector3(); }
  hide() { this.g.visible = false; }
  hand(a) { const b = a.ch.bones[a.lefty ? 5 : 8]; b.updateWorldMatrix(true, false); return this.h.set(0, -0.13, 0.07).applyMatrix4(b.matrixWorld); }
  face(a) { const H = a.ch.bones[2]; H.updateWorldMatrix(true, false); H.getWorldQuaternion(MQ); return V5.set(...MC).applyMatrix4(H.matrixWorld); }
  update(a, m, t, puff) {
    const g = this.g, on = m && !(m.ph === 'off' && t < 0.1) && !(m.ph === 'wear' && t > 0.46); g.visible = !!on; if (!on) { this.rel = null; return; } this.b.material = a.ch.mat; this.a.visible = !!a.ch.out;
    const RY = 0.125, rest = MQ2.setFromEuler(ME.set(-1.42, m.a * 2.4, 0.16, 'YXZ')), gy = moundY(m.x, m.z) + RY;
    if (m.ph === 'off' && t < MSK.off) { const f = this.face(a), k = ease((t - 0.1) / 0.1); g.position.copy(f).lerp(this.hand(a), k); g.quaternion.copy(MQ); this.p.copy(g.position); this.q.copy(g.quaternion); this.rel = t; this.hit = false; return; }
    if (m.ph === 'off' && this.rel != null) { const u = (t - MSK.off) / MSK.fly; if (u < 1) { g.position.set(lerp(this.p.x, m.x, u), lerp(this.p.y, gy, u) + 4 * 0.32 * u * (1 - u), lerp(this.p.z, m.z, u)); g.quaternion.copy(this.q).slerp(rest, ease(u)); MQ.setFromEuler(ME.set(-6.283 * u, 0, 0)); g.quaternion.multiply(MQ); return; } if (!this.hit) { this.hit = true; puff?.(m.x, m.z); } const v = (u - 1) / 0.45; g.position.set(m.x, gy + (v < 1 ? 4 * 0.09 * v * (1 - v) : 0), m.z); g.quaternion.copy(rest); if (v < 1) { MQ.setFromEuler(ME.set(0, 0, Math.sin(v * 6.28) * 0.35 * (1 - v))); g.quaternion.multiply(MQ); } return; }
    if (m.ph === 'pick' && t > 0.34) { this.face(a); const k = ease((t - 0.34) / 0.36); g.position.set(m.x, gy, m.z).lerp(this.hand(a), ease((t - 0.34) / 0.08)); g.quaternion.copy(rest).slerp(MQ, k); return; }
    if (m.ph === 'wear') { const f = this.face(a), k = ease((t - 0.18) / 0.26); g.position.copy(this.hand(a)).lerp(f, k); g.quaternion.copy(MQ); return; }
    g.position.set(m.x, gy, m.z); g.quaternion.copy(rest);
  }
}
// 出局跑者走回休息室的路線：先離開到界外，再沿著場邊走，要到對側就從本壘後方繞，不穿過場內
export function outWay(x, z, d) {
  const W = [], sd = Math.sign(d.x) || 1, r = Math.hypot(x, z); let s = Math.abs(x) < 3 ? sd : Math.sign(x);
  if (r > 9) { if (z < -27 || (Math.abs(x) < 13 && z < -16)) { s = Math.abs(x) < 9 ? sd : s; W.push([s * 25.5, -29]); } const L = (Math.abs(x) - z) / 2; W.push([s * (Math.min(L, 22) + 6), -Math.min(L, 22) + 6]); }
  else if (Math.abs(x) < 6 && z < 1) W.push([s * 4.6, 2.2]);
  if (s !== sd) W.push([s * 8.5, 8], [0, 9.6], [sd * 8.5, 8]); W.push([d.x, d.z]); return W;
}
// 持球野手身邊有沒碰壘、正在跑的跑者：回傳要觸殺的位置
const tagOf = (C, f) => { if (C.state !== 'inplay' || C.ball.hold !== f || C.ball.mode !== 'held' || f.act === 'throw' || f.act === 'dive' || f.act === 'run' && Math.hypot(f.vx, f.vz) > 3) return null; for (const r of C.runners) { if (r.done || r.isB && r.u < 1 || r.out && C.t - r.at > 0.4 || !(r.v > 1 || r.sl)) continue; if (!r.out && r.tb != null && Math.abs(r.u - r.tb) < 0.03) continue; const d = tagD(r, f); if (d > 1.5) continue; const [x, z] = pathPos(r.u + ((r.dir || 1) * 0.35) / 27.43), e = Math.hypot(x - f.x, z - f.z) || 1, k = Math.min(1, 0.85 / e); return [f.x + (x - f.x) * k, r.sl ? 0.32 : 0.8, f.z + (z - f.z) * k]; } return null; };
// 擊球點換成打者的人物座標；球棒中心線在球後方約一個球棒加球的半徑
export const hitOf = (B) => { const h = [(B.z - (B.hit[2] + 0.075)) / CS, B.hit[1] / CS, Math.abs(B.hit[0] - B.x) / CS]; h.fx = B.fx; return h; };
// 每次揮棒先算一次：手長、身體碰撞都考慮進去之後，要往哪邊調整才會讓棒身剛好通過擊球點
export function solveSwing(a, B) {
  const ch = a.ch, mir = B.m === -1 ? 1 : -1, F = [0, 0, 0, 0, 0, 0], o = new Float32Array(A.PN), kp = Float32Array.from(ch.pose), lx = ch.lx, ly = ch.ly; B.fx = null; if (!ch.bat) return; const h0 = hitOf(B); h0.fx = F;
  for (let i = 0; i < 9; i++) { A.swingPose(1, h0, o, B.kind, a.sty.b); ch.apply(o, { bat: true, mirror: mir }); V2.set(0, 1, 0).applyQuaternion(ch.bat.quaternion); V1.set(h0[0] * mir, h0[1], h0[2]).sub(ch.bat.position); const t = clamp(V1.dot(V2), 0.42, 0.78); V1.addScaledVector(V2, -t); const e = [V1.x * mir, V1.y, V1.z]; if (Math.hypot(...e) < 0.006) break; for (let j = 0; j < 3; j++) { F[j] = clamp(F[j] + e[j] * 0.6, -0.4, 0.4); F[j + 3] = clamp(F[j + 3] + e[j] * 0.55, j === 1 ? -0.16 : -0.24, j === 1 ? 0.06 : 0.24); } }
  B.fx = F; if (B.sep) missGap(a, B, mir, o); ch.lx = lx; ch.ly = ly; ch.apply(kp, { bat: true, mirror: mir });
}
// 揮空：沿著球通過本壘前後的時間，逐點量球棒和球的距離，太近就把揮棒高度移開，畫面上不會出現球穿過球棒
const SG = new THREE.Vector3(), SV = new THREE.Vector3(), SW2 = new THREE.Vector3();
function missGap(a, B, mir, o) {
  const ch = a.ch, need = 0.137, e = B.sep.e, vz = 16.9 / e.T, t0 = e.t0 + e.T * (15.9 / 16.9); let bd, by, bt;
  const at = (t) => { const p = B.sep.at(t), q = (t - B.at) / B.th, u = q < 1 ? q : 1 + ((q - 1) * B.th) / 0.15; if (u < 0.3 || u > 3.4) return; A.swingPose(u, hitOf(B), o, B.kind, a.sty.b); ch.apply(o, { bat: true, mirror: mir }); SV.set(((B.z - p[2]) / CS) * mir, p[1] / CS, Math.abs(p[0] - B.x) / CS); SW2.set(0, 1, 0).applyQuaternion(ch.bat.quaternion); SG.copy(SV).sub(ch.bat.position); const k = clamp(SG.dot(SW2), 0, 0.88); SG.addScaledVector(SW2, -k); const d = SG.length(); if (d < bd) { bd = d; by = SG.y; bt = t; } };
  for (let it = 0; it < 4; it++) { bd = 9; by = 0; const n = 10, h = 1.9 / vz / n; for (let i = 0; i <= n; i++) at(t0 + i * h); if (bd < 0.4) { const c = bt; for (const f of [-0.6, -0.3, 0.3, 0.6]) at(c + f * h); } if (bd >= need) return; const dir = it || Math.abs(by) < 0.02 ? (B.sep.up ? 1 : -1) : -Math.sign(by); B.sep.up = dir > 0; B.hit[1] = clamp(B.hit[1] + dir * (need - bd + 0.025) * CS, 0.2, 1.9); }
}
// 該用腳踩壘包的野手：等傳球、接到球、或自己跑去踩壘。回傳 [壘包, 伸展程度]
const bagOf = (C, f) => {
  if (C.state !== 'inplay' || !C.play || f.act === 'throw' || f.act === 'dive' || f.act === 'fumble') return null; const P = C.play, B = C.ball, near = (b) => Math.hypot(BASES[b % 4][0] - f.x, BASES[b % 4][1] - f.z); let b = null, k = 0.12;
  if (B.mode === 'throw' && B.rc === f && P.thrB >= 1) { b = P.thrB; k = clamp(1 - (B.T - (C.t - B.t0) - 0.12) / 0.3, 0.12, 1); } else if (B.mode === 'held' && B.hold === f) { b = P.runB ?? [1, 2, 3, 4].find((x) => near(x) < FOOT); k = P.runB ? 0.35 : 0.85; } else if (f.role === 'cover' && Math.hypot(f.vx, f.vz) < 0.7) b = f.cb;
  return b && near(b) < FOOT + 0.04 && C.forceAt(b) ? [b, k] : null;
};
// 汗珠：掛在頭上，從帽沿下沿著臉滑到下巴再滴落。k 是流汗程度，擦完汗會停幾秒
let swG = null, swM = null;
function sweat(a, k, dt, wipe) {
  if (!a.sw) { if (k < 0.08) return; if (!swG) { swG = new THREE.SphereGeometry(1, 10, 8); const p = swG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0) { const q = 1 - y * 0.82; p.setXYZ(i, p.getX(i) * q, y * 1.75, p.getZ(i) * q); } } swG.computeVertexNormals(); swM = new THREE.MeshPhongMaterial({ color: '#BFE4FA', emissive: '#5FA6D6', emissiveIntensity: 0.35, shininess: 120, specular: '#ffffff', transparent: true, opacity: 0.92 }); }
    a.sw = new THREE.Group(); a.swp = [[-0.95, 0], [0.88, 0.35], [-0.5, 0.62], [1.2, 0.8], [0.42, 0.18], [-1.25, 0.47]]; for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(swG, swM); a.sw.add(m); } a.ch.bones[2].add(a.sw); a.swk = 0; a.sww = 0; }
  if (wipe) a.sww = 3.2; else if (a.sww > 0) a.sww -= dt; a.swk = damp(a.swk, a.sww > 0 ? 0 : k, a.sww > 0 ? 5 : 1.4, dt); a.sw.visible = a.swk > 0.05; if (!a.sw.visible) return; a.swt = (a.swt || 0) + dt * (0.34 + a.swk * 0.3); const n = 1.5 + a.swk * 4.5;
  a.sw.children.forEach((m, i) => { const [th, o] = a.swp[i], u = (a.swt + o) % 1, on = clamp(n - i, 0, 1), s = u < 0.12 ? u / 0.12 : u > 0.9 ? (1 - u) / 0.1 : 1, f = clamp((u - 0.78) / 0.22, 0, 1), y = 0.03 - 0.25 * smooth(Math.min(1, u / 0.78)), R = 0.312, r = Math.sqrt(Math.max(0.01, R * R - y * y)); m.position.set(Math.sin(th) * r, 0.302 + y - f * f * 0.3, Math.cos(th) * r); m.scale.setScalar(0.021 * on * s * (0.85 + a.swk * 0.35)); m.visible = on * s > 0.02; });
}
export class Cast {
  constructor(scene, core, { get, colors, texK = 0.5, outline = true, shadow = false, det = 1 }) { Object.assign(this, { scene, core, get, texK, outline, shadow, det }); this.map = new Map(); this.sides = core.gs.sides; this.bat = new LooseBat(scene); this.mask = new LooseMask(scene); this.gone = new Map(); this.soil = new Map(); this.v3 = new THREE.Vector3(); }
  // 弄髒：k 是髒的部位與程度 [胸臂, 膝腿, 右臀側, 臀後]，dirt 在紅土上還是草皮上
  dirty(pid, k, dirt, max = 1) { const S = this.soil.get(pid); if (!S) return; const v = dirt ? S.a.value : S.b.value; ['x', 'y', 'z', 'w'].forEach((c, i) => { if (k[i]) v[c] = Math.max(v[c], Math.min(max, v[c] + k[i])); }); }
  make(pid, kind = 'player') { const k = pid + kind; if (this.map.has(k)) return this.map.get(k); const p = this.get(pid), t = this.sideTeam(pid), home = t === this.sides[1].team; const a = new Actor({ pid, look: p.look, lefty: p.throws === 'L', kind, team: t, home, num: p.num, name: p.name, texK: this.texK, outline: this.outline, shadow: this.shadow, det: this.det, soil: this.soil.get(pid) || (this.soil.set(pid, newSoil(Number(pid) || 1)), this.soil.get(pid)) }).addTo(this.scene); a.sty = styleOf(p); a.pos0 = p.pos; a.show(false); this.map.set(k, a); return a; }
  sideTeam(pid) { for (const s of [0, 1]) if (this.core.gs.used[s].includes(pid) || this.core.gs.sides[s].order.some((o) => o.pid === pid)) return this.core.gs.sides[s].team; return this.get(pid).team; }
  extra(id, o) { if (this.map.has(id)) return this.map.get(id); const a = new Actor({ pid: null, texK: this.texK, outline: this.outline, det: this.det, ...o }).addTo(this.scene); this.map.set(id, a); return a; }
  fielder(pos) { const f = this.core.f[pos]; if (!f) return null; return this.make(f.pid, pos === 'C' ? 'catcher' : 'player'); }
  // 切換場面（快轉結束、換到守備）時，所有人直接就定位：跑者已經站在壘上，不會從別處跑過來
  snap() { this.gone.clear(); this.bat.hide(); this.mask.hide(); for (const [k, a] of this.map) if (!a.keep && typeof k === 'string' && !k.startsWith('x_')) { a.show(false); a.role = null; a.gm = null; a.lr = null; a.sk = null; a.bg = null; a.rt = 9; a.ox = a.oz = 0; a.csx = a.csl = 0; if (a.dk) this.bench?.offDeck(a, a.dk.sd); } if (this.bench) this.bench.w = null; }
  preload() { const L = []; for (const s of [0, 1]) { for (const o of this.core.gs.sides[s].order) { L.push([o.pid, 'player']); if (o.pos === 'C') L.push([o.pid, 'catcher']); } L.push([this.core.gs.pit[s], 'player']); } return L; }

  // 每幀：依核心狀態更新
  update(dt, cam) {
    const C = this.core, S = C.state, use = new Set(), ball = C.ball, B0 = C.bat?.side, bp = this.v3.set(ball.x, ball.y, ball.z), live = S === 'windup' || S === 'flight' || S === 'inplay';
    // 守備員
    for (const pos in C.f) {
      const f = C.f[pos], a = this.make(f.pid, pos === 'C' ? 'catcher' : 'player'); use.add(a); a.role = 'field'; this.gone.delete(a); if (!a.vis) { a.show(true); a.setPos(f.x, f.z, f.face); a.pl.play('stand', { blend: 0.001 }); } if (a.gpos !== pos) { a.gpos = pos; if (a.gm === 'field' || a.gm === 'nomask') a.gm = null; } const mk = f.mk, mt = mk ? C.t - mk.t : 0; a.gear(mk && !(mk.ph === 'off' && mt < 0.1) && !(mk.ph === 'wear' && mt > 0.46) ? 'nomask' : 'field'); const pit = a.pl.name === 'pitch'; a.y = damp(a.y, moundY(f.x, f.z + (pit ? a.ch.pose[5] * CS : 0)), 14, dt); if (pos === 'C' && a.csl) { a.x -= a.csl; a.z -= a.cszl || 0; a.csl = a.cszl = 0; } a.setPos(f.x, f.z, f.face, 1 - Math.exp(-22 * dt)); a.r = angLerp(a.r, f.face, 1 - Math.exp(-14 * dt)); a.pl.mir = 1; const sp = Math.hypot(f.vx, f.vz), t = C.t - f.at; let fn = null, tl = 9;
      if (pos === 'P' && (f.act === 'windup' || (f.act === 'follow' && t < 1.5 * C.windT && S !== 'inplay') || (f.act === 'follow' && t < 0.5))) { const u = f.act === 'windup' ? t / C.windT : 1 + t / C.windT, clip = A.pitchClip(a.sty.t, C.windT < 1.3); a.pl.mir = f.lefty ? -1 : 1; if (a.pl.name !== 'pitch') a.pl.play('pitch', { blend: 0.2 }); fn = (o) => clip(clamp(u, 0, 3), o); a.r = angLerp(a.r, 0, 0.3); }
      else if (a.pl.name === 'dive' && f.act !== 'dive' && (a.x = f.x, a.z = f.z, a.pl.unshift(a.ch.pose[5]), false)) void 0;
      else if (pos === 'P' && pit && (a.x = f.x, a.z = f.z, a.pl.unshift(a.ch.pose[5]), false)) void 0;
      else if (pos === 'P' && (f.act === 'listen' || f.act === 'wipe')) { a.pl.mir = f.lefty ? -1 : 1; a.pl.play(f.act === 'listen' ? 'plisten' : 'pwipe', { blend: 0.14, arg: { S: a.sty.t, v: f.av, d: C.pq?.[0]?.d } }); a.pl.t = Math.max(0, t - dt); a.r = angLerp(a.r, 0, 0.2); }
      else if (f.act === 'rosin') { a.pl.mir = f.lefty ? -1 : 1; a.pl.play('r' + (C.ros?.ph || 'drop'), { blend: 0.12, restart: false }); }
      else if (f.act === 'mask' && mk) { a.pl.mir = f.lefty ? -1 : 1; a.pl.play(mk.ph === 'wear' ? 'mwear' : 'rpick', { blend: 0.12 }); a.r = angLerp(a.r, f.face, 0.3); }
      else if (pos === 'C' && (S === 'ready' || S === 'windup' || S === 'flight' || (S === 'between' && f.act !== 'throw' && !mk && sp < 0.3) || (S === 'post' && f.act === 'receive' && t < 0.85))) { // 捕手：手套擺在配球位置，依高低換姿勢、左右移動蹲的位置
        const M = C.mitt(); if (M) { a.mk = true; a.mx = damp(a.mx ?? 0, M[0], 9, dt); a.my = damp(a.my ?? 0.8, clamp(M[1], 0.3, 1.75), 9, dt); } else if (S === 'between') { a.mk = false; a.mx = damp(a.mx ?? 0, 0, 4, dt); a.my = damp(a.my ?? 0.8, 0.86, 4, dt); } if (S !== 'flight' && S !== 'post') a.kl = B0 === 'L' ? -1 : 1;
        const kn = smooth(clamp((0.74 - a.my) / 0.1, 0, 1)), up = smooth(clamp((a.my - 1.02) / 0.34, 0, 1)), hm = smooth(clamp((a.my - 0.52) / 0.24, 0, 1)), sx = clamp(a.mx * 0.95 + 0.1 + hm * 0.15 + up * 0.13, -0.62, 0.8), px = a.csx || 0; a.chm = damp(a.chm || 0, a.mk || S === 'post' ? hm : 0, 9, dt); a.csx = damp(px, a.mk || S === 'post' ? sx : 0, 6, dt); a.ckn = damp(a.ckn || 0, a.mk || S === 'post' ? kn : 0, 9, dt); a.cup = damp(a.cup || 0, a.mk || S === 'post' ? up : 0, 9, dt); const mv = (a.csx - px) / Math.max(dt, 1e-3);
        if (a.pl.name !== 'cset') a.pl.play('cset', { blend: 0.2 }); a.pl.mir = 1; a.r = angLerp(a.r, Math.PI, 0.3); fn = (o) => A.catchSet(o, a.ckn, a.cup, a.kl || 1, C.t, mv, a.chm);
      }
      else if (S === 'inplay' && ball.mode === 'path' && f.ic && (f.act === 'run' || f.act === 'ready') && (tl = f.ic.t - (C.t - ball.t0)) < (f.ic.y > 1.15 && f.ic.air ? 0.7 : 0.42) && tl > -0.15 && Math.hypot(f.x - f.ic.x, f.z - f.ic.z) < 1.5) { a.pl.play(f.ic.y > 1.15 && f.ic.air ? 'await' : 'getlow', { blend: 0.16 }); a.r = angLerp(a.r, Math.atan2(ball.x - f.x, ball.z - f.z), 0.25); }
      else if ((() => { const g = bagOf(C, f); if (g) { a.bg = g; a.bgT = C.t; } else if (a.bg && (C.t - a.bgT > 0.6 || sp > 0.8 || f.act === 'throw' || C.t < a.bgT)) a.bg = null; return a.bg; })()) {
        const [bx, bz] = BASES[a.bg[0] % 4], cx = a.x + a.ox, cz = a.z + a.oz, dx = cx - bx, dz = cz - bz, d = Math.hypot(dx, dz) || 1, e = Math.min(0.15, d), wx = bx + (dx / d) * e - cx, wz = bz + (dz / d) * e - cz, c = Math.cos(a.r), s = Math.sin(a.r); a.pl.mir = 1; a.bk = damp(a.bk || 0, a.bg[1], 13, dt); if (a.pl.name !== 'onfoot') a.pl.play('onfoot', { blend: 0.09 }); fn = (o) => A.bagPose(o, (wx * c - wz * s) / CS, (wx * s + wz * c) / CS, a.bg[0] % 4 ? 0.055 : 0.01, a.bk);
      }
      else if (f.act === 'run' && sp > 0.5) { a.pl.speed = sp; a.pl.play(sp < 2.4 ? 'walk' : 'run', { blend: 0.12 }); }
      else if (f.act === 'throw' && t < 0.8) { const n = pos === 'C' ? 'cthrow' : 'throw'; a.pl.mir = f.lefty ? -1 : 1; if (a.pl.name !== n || t < a.pl.t - 0.3) a.pl.play(n, { blend: 0.08, restart: true }); a.pl.t = Math.max(0, t) - dt; /* 手臂甩出的瞬間＝球離手的瞬間 */ }
      else if (a.tag = tagOf(C, f)) { a.pl.play('getlow', { blend: 0.07 }); }
      else if (f.act === 'catch' && t < 0.7) { const hi = ball.y > 1.9; if (a.pl.name !== 'catch' && a.pl.name !== 'catchhi') a.pl.play(hi ? 'catchhi' : 'catch', { t, blend: 0.05 }); }
      else if ((f.act === 'scoop' || f.act === 'dive' || f.act === 'fumble') && t < (f.act === 'dive' ? 1.5 : 0.6)) a.pl.play(f.act, { t, blend: 0.05 });
      else if (pos === 'C') { a.pl.play(f.act === 'receive' && t < 0.8 ? 'receive' : S === 'over' ? 'stand' : 'crouch'); }
      else if (pos === 'P') { a.pl.mir = f.lefty ? -1 : 1; const wind = !C.gs.bases.some(Boolean); a.pl.play(S === 'ready' ? (C.st < 0.7 ? 'psign' : 'pset') : S === 'between' && C.st > 0.4 && ball.mode !== 'throw' ? 'psign' : live ? 'ready' : 'hands', { blend: 0.3, arg: { S: a.sty.t, wind } }); if (S === 'ready' || S === 'windup' || S === 'flight') a.r = angLerp(a.r, 0, 0.2); }
      else a.pl.play(S === 'windup' || S === 'flight' || S === 'inplay' ? (pos.endsWith('F') ? 'readyof' : 'ready') : 'hands', { blend: 0.25 });
      // 接球的人面向傳球的人；球在別人手上時也看著球
      { const W = C.play?.wind, th = ball.mode === 'throw'; let p = null; if (a.tag && ball.hold === f && f.act !== 'throw') p = a.tag; else if (th && ball.rc === f) p = ball.a; else if (!th && ball.mode === 'held' && ball.hold && ball.hold !== f && (C.ret?.f === ball.hold ? pos === 'P' : S === 'inplay' ? (W ? W.to === f || (!W.to && C.play.cover?.[W.b] === f) || sp < 0.5 : sp < 0.5) : false)) p = [ball.hold.x, 0, ball.hold.z]; else if (ball.hold === f && a.rcP && f.act !== 'throw' && f.act !== 'run' && C.t - a.rcT < 0.35) p = a.rcP; if (th && ball.rc === f) { a.rcP = [ball.a[0], 0, ball.a[2]]; a.rcT = C.t; }
        if (p && f.act !== 'throw' && f.act !== 'dive' && f.act !== 'windup' && f.act !== 'follow' && !(f.act === 'run' && sp > 2.4 && !(th && ball.rc === f && ball.T - (C.t - ball.t0) < 0.25))) { const g = Math.atan2(p[0] - f.x, p[2] - f.z); a.fr = angLerp(a.fr ?? a.r, g, 1 - Math.exp(-16 * dt)); a.r = a.fr; } else a.fr = a.r; }
      if (pos === 'C') { if (a.pl.name !== 'cset') a.csx = damp(a.csx || 0, 0, 7, dt); a.csz = damp(a.csz || 0, a.pl.name === 'cset' ? a.chm * 0.1 : 0, 9, dt); a.x += a.csx; a.z += a.csz; } a.update(dt, { fn }); if (pos === 'C') { a.csl = a.csx; a.cszl = a.csz; } if (pos === 'P') { if ((this.swn = (this.swn || 0) - dt) < 0) { this.swn = 0.35; this.swv = C.nerve.sweat(); } sweat(a, this.swv || 0, dt, f.act === 'wipe' && t > 0.45); if (f.act === 'wipe' && t > 0.86 && a.wpT !== f.at) { a.wpT = f.at; this.onWipe?.(a); } if ((this.swv || 0) > 0.5 && !(a.mt > 0)) a.ch.face(2); else if (a.ch.fx === 2 && !(a.mt > 0) && (this.swv || 0) < 0.4) a.ch.face(a.base ?? 0); }
      const track = (S === 'flight' || S === 'inplay') && f.act !== 'windup'; if (track && f.act !== 'dive' && !(pos === 'P' && fn)) a.ch.lookTo(bp.x, bp.y, bp.z, 0.2); else { a.ch.lx *= 0.9; a.ch.ly *= 0.9; }
      // 手套追球
      this.gloveTo(a, f, pos, dt); if (pos === 'C') { a.mh = 0; if (mk?.ph === 'off' && mt < 0.55 && f.act !== 'throw' && f.act !== 'dive') this.maskHand(a, mt); this.mask.update(a, mk, mt, this.onMask); } this.offFace(a, f);
    }
    // 打者：只要輪到打擊就一定在畫面上。接不到的界外球不算跑壘，留在打擊區
    const B = C.bat, brn = C.runners.find((r) => r.isB), stay = !!C.play?.dead0, onB = brn && !stay; if (B && !onB && S !== 'over') {
      const a = this.make(B.pid); use.add(a); this.gone.delete(a); a.side = B.side; a.y = 0; const m = B.m, face = m === -1 ? Math.PI / 2 : -Math.PI / 2, free = S === 'post' && C.next === 'batter' && this.code && /^(BB|IBB|HBP)$/.test(this.code), wi = this.bench?.walkIn(a, B, dt);
      if (wi) void 0; else if (!a.vis || a.role !== 'bat') { const near = a.vis && Math.hypot(a.x - B.x, a.z - B.z) < 9; a.role = 'bat'; a.show(true); a.gear('bat'); a.rt = 9; if (S === 'between' && C.wait > 1) { a.setPos(B.x + m * (this.wk ?? 1.6), B.z + 0.5, face); a.rt = -1; } else if (!near) a.setPos(B.x, B.z, face); }
      if (wi) { /* 從打擊預備區走過來 */ } else if (free && C.st > 0.55) { // 保送：放下球棒跑上一壘
        if (a.gm === 'bat') { this.bat.toss(a.ch.bat, m, a.look.bat); a.gear('run'); } a.pl.mir = 1; a.goTo(19.2, -19.2, 4.4, dt); a.update(dt); a.ch.lx *= 0.85; a.ch.ly *= 0.85;
      } else {
        a.gear('bat'); a.pl.mir = m === -1 ? 1 : -1; let fn = null; const arg = { S: a.sty.b }, away = Math.hypot(a.x - B.x, a.z - B.z), so = S === 'post' || S === 'between' || S === 'ready' ? C.batOut() : null;
        if (so) { // 沒打出去：站直、鬆開握棒，往後退一小步，再站回打擊位置
          const F = B.off, q = C.t - F.t, k = so === 'hold' ? 1 : so === 'out' ? smooth(clamp(q / 0.5, 0, 1)) : 1 - smooth(clamp((q - 0.5 - F.h) / 0.55, 0, 1)), sg = so === 'hold' ? 0 : Math.sin(Math.PI * k); a.setPos(B.x + m * 0.4 * k, B.z + 0.1 * k, null, 1 - Math.exp(-30 * dt)); a.r = angLerp(a.r, face - m * 0.6 * k, 1 - Math.exp(-10 * dt)); if (a.pl.name !== 'outside') a.pl.play('outside', { blend: 0.3 }); fn = (o) => A.batRest(o, a.sty.b, k, sg, q * 12, F.n, q - 0.35); a.rt = 9;
        }
        else if (B.act === 'swing') { const u = (C.t - B.at) / B.th; if (!B.fx) solveSwing(a, B); const hit = hitOf(B); if (a.pl.name !== 'swing') a.pl.play('swing', { blend: 0.05 }); const uu = u < 1 ? u : 1 + ((u - 1) * B.th) / 0.15; fn = (o) => A.swingPose(clamp(uu, 0, 4), hit, o, B.kind, a.sty.b); }
        else if (B.act === 'bunt') { const y = (B.by ?? C.cur.y) / CS; a.by = a.pl.name === 'bunt' ? damp(a.by ?? y, y, 42, dt) : y; a.pl.play('bunt', { blend: 0.12, arg: { y: a.by } }); }
        else if (B.act === 'hurt') a.pl.play('hurt', { blend: 0.05 });
        else if (B.act === 'dodge' && C.t - B.at < 0.95) a.pl.play('dodge', { blend: 0.05 });
        else if (S === 'post' && C.next === 'batter' && !free) { a.pl.play('sad', { blend: 0.3 }); }
        else if (away > 0.15 && S !== 'flight' && !(S === 'windup' && C.st > 0.35)) { a.pl.mir = 1; a.goTo(B.x, B.z, away > 2.4 ? 5.5 : 2.5, dt); a.rt = 0; }
        else if (S === 'windup' && C.st > C.windT * 0.5) { const u = clamp((C.st - C.windT * 0.5) / (C.windT * 0.5), 0, 1); if (a.pl.name !== 'load') a.pl.play('load', { blend: 0.2 }); fn = (o) => A.loadPose(a.sty.b, u, o); }
        else if (S === 'flight') { if (a.pl.name !== 'load') a.pl.play('load', { blend: 0.1 }); const fl = clamp((C.t - C.pitch.t0) / Math.max(0.2, C.pitch.T * 0.62), 0, 1); fn = (o) => A.loadPose(a.sty.b, 1, o, fl); }
        else if (a.rt >= 0 && a.rt < 1.5 && (S === 'between' || S === 'ready')) { a.rt += dt; if (a.pl.name !== 'ritual') a.pl.play('ritual', { blend: 0.25 }); fn = (o) => A.ritual(a.rt, o, a.sty.b); }
        else a.pl.play('stance', { blend: 0.35, arg });
        if (a.pl.name !== 'walk' && a.pl.name !== 'batwalk' && a.pl.name !== 'run' && a.pl.name !== 'outside') { a.r = angLerp(a.r, face, 1 - Math.exp(-10 * dt)); a.setPos(B.x, B.z, null, 1 - Math.exp(-8 * dt)); }
        a.update(dt, { fn, bat: a.pl.name !== 'hurt' || C.t - B.at < 0.4 }); if (S === 'flight' && B.act !== 'swing') a.ch.lookTo(ball.x, ball.y, ball.z, 0.25); else { a.ch.lx *= 0.85; a.ch.ly *= 0.85; }
      }
    }
    // 跑者
    if (C.hrH) this.hrParty(use, dt); let dn = -1;
    for (const r of C.runners) {
      if (r.done) dn++; if (C.hrH && r.trot) continue; if (r.isB && stay) continue; if (r.out && C.t - (r.at || 0) > 1.1) continue; if (r.done && !r.trot && C.t - (r.tS ?? r.at) > 1.6) continue; const a = this.make(r.pid); this.gone.delete(a); a.y = 0; use.add(a); a.role = 'run'; let u = r.u;
      if (!r.isB && !r.out && !r.done && !r.trot && r.act === 'lead' && r.from < 4 && S !== 'inplay' && S !== 'over') { const [px, pz] = pathPos(r.from); if (!a.vis) { a.show(true); a.setPos(px, pz, Math.atan2(-px, -18.4 - pz)); } if (r.vl != null || Math.hypot(a.x - px, a.z - pz) < 7) { this.leadRun(r, a, S, dt); continue; } }
      if (r.done && C.t - (r.tS ?? r.at) > 0.3 && a.vis) { // 踩過本壘就讓到旁邊，後面的跑者回來才不會疊在一起
        const s = dn % 2 ? -1 : 1, tx = s * (2 + (dn >> 1) * 1.1), tz = 1.5 + (dn >> 1) * 0.9; a.gear('run'); a.pl.mir = 1; if (a.goTo(tx, tz, 3.6, dt, Math.atan2(-tx, -3 - tz))) { a.pl.play(r.ann || r.trot ? 'clapup' : 'hands', { blend: 0.2 }); } a.update(dt); a.ch.lx *= 0.9; a.ch.ly *= 0.9; continue; }
      if (r.vl != null && !r.isB) { r.vo = r.from + r.vl / 27.43 - r.u; r.vl = null; } if (r.vo) { r.vo *= Math.exp(-5 * dt); u += r.vo; if (Math.abs(r.vo) < 1e-4) r.vo = 0; } // 由離壘位置接著起跑，不會瞬移
      let [x, z] = pathPos(Math.min(4, u), r.act === 'run' && r.goal > Math.ceil(u) ? 1.4 : 0); if (r.isB) { const k = clamp(r.u * 7, 0, 1), bx = B.x, bz = B.z; x = lerp(bx, x, k); z = lerp(bz, z, k); } if (!a.vis) { a.show(true); a.side = B?.side; a.setPos(x, z, r.isB ? 0 : Math.atan2(-x, -14 - z)); }
      const swinging = r.isB && r.delay > 0; if (r.isB && r.trot && r.delay > 0) { /* 全壘打：看著球飛 */ }
      if (r.isB && !swinging && a.gm === 'bat') { this.bat.toss(a.ch.bat, B.m, a.look.bat, r.trot); a.gear('run'); } else if (!r.isB) a.gear('run');
      const v = r.trot ? 4.4 : r.v; if (r.trot && !(r.delay > 0) && !r.out) { r.u = Math.min(4, r.u + (dt * C.speed * 4.6) / 27.43); if (r.u >= 4 && !r.done) { r.done = true; r.tS = C.t; r.at = C.t; } } else if (r.trot && r.delay > 0) r.delay -= dt;
      let fn = null; if (swinging) { const uu = 1 + (C.t - B.at - B.th) / 0.15; a.pl.mir = B.m === -1 ? 1 : -1; const hp = B.hit?.length > 2 ? hitOf(B) : null; fn = (o) => A.swingPose(clamp(uu, 0, 4), hp, o, B.kind, a.sty.b); if (a.pl.name !== 'swing') a.pl.play('swing', { blend: 0.02 }); }
      else if (!live && !r.out && !r.done && Math.hypot(x - a.x, z - a.z) > 1.3) { a.pl.mir = 1; a.goTo(x, z, 7.5, dt); a.zm = true; }
      else { a.zm = false; a.pl.mir = 1; const nxt = pathPos(Math.min(4, u + 0.04)), prv = pathPos(Math.max(0, u - 0.04)); const ang = r.dir < 0 ? Math.atan2(prv[0] - x, prv[1] - z) : Math.atan2(nxt[0] - x, nxt[1] - z); const mvg = r.trot ? !r.done : Math.abs(r.goal - r.u) > 0.004 && r.v > 0.6 && !r.out && !r.done;
        const sl = r.sl && C.t - r.sl.t < 1.05 && S !== 'ready'; if (sl) { a.pl.play(r.sl.k === 'head' ? 'dive' : 'slide', { blend: 0.08 }); if (!r.sl.end) r.slA = ang; a.r = angLerp(a.r, r.slA ?? ang, 0.4); } else if (r.out) { a.pl.play('sad', { blend: 0.3 }); } else if (r.done) { if (r.ann) { a.pl.play('joy', { blend: 0.2 }); a.face(1); } else a.pl.play('hands', { blend: 0.25 }); } else if (mvg && r.trot && r.isB) { this.cheerRun(a, r, v, dt); fn = a.hfn; a.r = angLerp(a.r, ang, 1 - Math.exp(-12 * dt)); } else if (mvg) { a.pl.speed = v; a.pl.play('run', { blend: 0.1 }); a.r = angLerp(a.r, ang, 1 - Math.exp(-12 * dt)); } else if (S === 'inplay' && !r.isB && (r.act !== 'stand' || Math.abs(u - Math.round(u)) * 27.43 > 1)) { a.pl.play('lead', { blend: 0.2 }); const bd = Math.hypot(ball.x - x, ball.z - z); a.r = angLerp(a.r, bd > 3 ? Math.atan2(ball.x - x, ball.z - z) : a.r, 1 - Math.exp(-7 * dt)); } else if (S === 'ready' || S === 'windup' || S === 'flight') { a.pl.play('lead', { blend: 0.25 }); a.r = angLerp(a.r, Math.atan2(0 - x, -14 - z), 0.1); } else { a.pl.play('hands', { blend: 0.25 }); a.r = angLerp(a.r, Math.atan2(-x, -10 - z), 0.06); } }
      if (!r.out && !r.done && !a.zm) a.setPos(x, z, null, swinging ? 1 : 1 - Math.exp(-26 * dt)); a.update(dt, { fn, bat: swinging }); if (r.trot && r.delay > 0) a.ch.lookTo(ball.x, ball.y, ball.z, 0.2); else if (S === 'inplay' && !r.sl) a.ch.lookTo(ball.x, ball.y, ball.z, 0.2); else { a.ch.lx *= 0.9; a.ch.ly *= 0.9; }
    }
    this.bat.update(dt); if (S === 'between') this.bat.hide();
    if (!this.quiet) this.bench?.update(dt, use);
    // 出局、得分、被換下的人走回休息室，不會憑空消失
    for (const [k, a] of this.map) if (!use.has(a) && a.vis && !a.keep && typeof k === 'string' && !k.startsWith('x_')) {
      let g = this.gone.get(a); const d = this.dugPos?.(C.gs.sides[0].team === a.ch.o.team ? 0 : 1); if (!g && (a.role === 'bat' || a.role === 'run') && d && !this.quiet) { const k = this.gone.size % 5; g = { t: 0, dl: k * 0.28, w: outWay(a.x, a.z, d).map(([x, z], i, L) => (i === L.length - 1 ? [x, z] : [x + (k - 2) * 0.75, z + (k % 2 ? 0.7 : -0.3)])) }; this.gone.set(a, g); }
      if (!g || g.t > 17 || this.quiet) { this.gone.delete(a); a.show(false); a.role = null; a.gm = null; continue; } g.t += dt; a.pl.mir = 1; if ((g.dl -= dt) > 0) { a.pl.play('hands', { blend: 0.2 }); a.y = 0; a.update(dt, { bat: a.gm === 'bat' }); continue; } a.y = 0; const wp = g.w[0], sp = a.gm === 'bat' ? 3 : 5; let far = false; if (g.w.length > 1) { const dx = wp[0] - a.x, dz = wp[1] - a.z, l = Math.hypot(dx, dz); if (l < 1.2) g.w.shift(); else a.goTo(a.x + (dx / l) * 9, a.z + (dz / l) * 9, sp, dt); } else far = a.goTo(wp[0], wp[1], sp, dt); a.update(dt, { bat: a.gm === 'bat' }); a.ch.lx *= 0.9; a.ch.ly *= 0.9; if (far) { if (this.bench?.enter(a)) this.gone.delete(a); else g.t = 9; }
    }
    // 一起走回休息室的人保持間隔，不會疊在一起
    { const L = [...this.gone.keys()].filter((a) => a.vis); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j]; let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d >= 0.95) continue; if (d < 0.02) { dx = 0.7; dz = 0.7; d = 1; } const q = Math.min(1.6 * dt, (0.95 - Math.min(d, 0.95)) / 2); a.x -= (dx / d) * q; a.z -= (dz / d) * q; b.x += (dx / d) * q; b.z += (dz / d) * q; } }
    this.apart(use, dt);
  }
  // 全壘打打者繞壘：每過一段換一種慶祝動作，每位球員順序不同
  cheerRun(a, r, v, dt) { a.hp = (a.hp || 0) + dt * (5.4 + v * 1.28); a.ht = (a.ht || 0) + dt; const q = Math.floor(r.u * 1.6 + 0.35), g = (q + (Number(a.pid) || 3)) % 5, k = q !== a.hq; a.hq = q; if (a.pl.name !== 'hrtrot' || k) a.pl.play('hrtrot', { blend: 0.22, restart: true }); if (!(a.mt > 0)) a.face(1, 0.5); a.hfn = (o) => A.hrTrot(o, a.hp, v, g, a.ht); }
  // 本壘慶祝：隊友圍成半圈等他，打者跳上本壘板，擊掌、圍上來一起跳
  hrParty(use, dt) {
    const C = this.core, H = C.hrH, n = H.w.length, br = C.runners.find((r) => r.pid === H.pid && r.trot), hero = this.make(H.pid); if (!br) return; const T = C.t - H.t, tA = H.at == null ? -1 : C.t - H.at;
    use.add(hero); this.gone.delete(hero); hero.role = 'run'; hero.gear('run'); hero.pl.mir = 1; if (!hero.vis) hero.show(true); if (H.cut !== 1) { H.cut = 1; const [x, z] = pathPos(br.u); hero.setPos(x, z, Math.atan2(-x, -z)); hero.ox = hero.oz = 0; }
    let fn = null; if (H.at == null) { br.u = Math.min(4, br.u + (dt * C.speed * 4.7) / 27.43); const [x, z] = pathPos(br.u); hero.setPos(x, z, Math.atan2(-x, -z), 1); hero.y = 0; this.cheerRun(hero, br, 4.6, dt); fn = hero.hfn; const d = Math.hypot(x, z); if (d < 2.2) hero.y = Math.sin(clamp(1 - d / 2.2, 0, 1) * Math.PI) * 0.42; if (br.u >= 3.995) { H.at = C.t; br.done = true; hero.y = 0; } }
    else { hero.setPos(0, -0.05, null, 0.3); const k = tA < 0.5 ? 0 : tA < 2.4 ? Math.floor((tA - 0.5) / 0.48) : 9; hero.y = k === 9 ? Math.abs(Math.sin(tA * 5.6)) * 0.24 : 0; const to = k === 9 ? 0 : Math.min(n - 1, k), an = this.spot(to, n, 1.35, true); if (tA >= 0.5 && k !== 9) hero.r = angLerp(hero.r, Math.atan2(an[0], an[1]), 1 - Math.exp(-12 * dt)); else if (k === 9) hero.r = angLerp(hero.r, 1.88, 1 - Math.exp(-5 * dt)); const c = tA < 0.5 ? 'trophy' : k === 9 ? 'joy' : 'high5'; hero.pl.play(c, { blend: 0.12 }); hero.face(1, 0.5); }
    hero.update(dt, { fn }); hero.ch.lx *= 0.85; hero.ch.ly *= 0.85;
    H.w.forEach((pid, i) => {
      const a = this.make(pid); use.add(a); this.gone.delete(a); a.role = 'run'; const ran = C.runners.some((r) => r.pid === pid); a.gear(ran ? 'run' : 'cap'); a.pl.mir = 1; a.y = 0; const R = tA < 0 ? 2.6 : tA < 2.4 ? 1.35 : 1.2, [x, z] = this.spot(i, n, R, tA >= 0); if (!a.vis || a.hz !== H) { a.hz = H; a.show(true); a.setPos(x, z, Math.atan2(-x, -z)); a.ox = a.oz = 0; a.pa = this.spotA(i, n, false); a.pr0 = R; }
      const ta = this.spotA(i, n, tA >= 0), da = ta - a.pa, sp = Math.min(Math.abs(da), 2.3 * dt); a.pa += Math.sign(da) * sp; const rr = Math.max(R, Math.abs(da) > 0.35 ? 1.75 : 0); a.pr0 += clamp(rr - a.pr0, -2.4 * dt, 2.4 * dt); a.x = Math.sin(a.pa) * a.pr0; a.z = Math.cos(a.pa) * a.pr0; // 沿著圓弧走，不會從打者身上穿過去
      const mv = Math.abs(da) > 0.05; a.r = angLerp(a.r, Math.atan2(hero.x - a.x, hero.z - a.z), 1 - Math.exp(-9 * dt)); const turn = tA >= 0.5 && tA < 2.4 && Math.floor((tA - 0.5) / 0.48) === i; a.pl.speed = 2.4; a.pl.play(mv ? 'walk' : tA < 0 ? (i % 3 === 1 ? 'joy' : i % 3 === 2 ? 'clapup' : 'wave') : turn ? 'high5' : tA < 2.4 ? 'clapup' : 'joy', { blend: 0.16 }); a.y = tA > 2.4 ? Math.abs(Math.sin(tA * 5.6 + i * 1.3)) * 0.22 : 0; a.face(1, 0.5); a.update(dt); a.ch.lx *= 0.85; a.ch.ly *= 0.85;
    });
  }
  // 圍在本壘旁的位置：等待時站在本壘後方的弧線上，讓出三壘線；打者踩上本壘後圍成一圈，面向鏡頭那側留空
  spotA(i, n, ring) { const q = (i + 0.5) / Math.max(1, n); return ring ? -3.45 + 4.38 * q : -1.05 + 2.3 * q; }
  spot(i, n, R, ring) { const a = this.spotA(i, n, ring); return [Math.sin(a) * R, Math.cos(a) * R]; }
  // 投球之間的跑者：投手準備時滑步離壘、出手時再往前墊兩步，球進手套後轉身小跑回壘
  leadRun(r, a, S, dt) {
    const C = this.core, L = 27.43, [bx, bz] = BASES[r.from % 4], [ex, ez] = BASES[(r.from + 1) % 4], nx = (ex - bx) / L, nz = (ez - bz) / L, on = 0.14, m = (a.lr ||= { ret: false, tb: 0 }); if (m.pc !== r.from + '/' + C.gs.inn + C.gs.half) { m.pc = r.from + '/' + C.gs.inn + C.gs.half; m.ret = false; }
    if (r.vl == null) { const d = (a.x - bx) * nx + (a.z - bz) * nz; r.vl = a.vis && d > 0 && d < 8 && Math.hypot(a.x - bx - nx * d, a.z - bz - nz * d) < 1.6 ? d : on; r.vv = 0; r.ph = 0; }
    const full = r.lead * (r.from === 3 ? 0.8 : 1), off = !m.ret && (S === 'ready' || S === 'windup' || (S === 'between' && C.st > C.wait - 0.45)), go = off ? full : S === 'flight' ? full + 1.05 : S === 'windup' && m.ret ? r.vl : S === 'post' && C.st < 0.3 ? r.vl : on, d = go - r.vl, P = C.f.P; a.gear('run'); a.pl.mir = 1; a.zm = false;
    if (S === 'flight') { m.ret = true; m.tb = 0; } else if (m.ret && r.vl < on + 0.08 && (m.tb += dt) > 0.4) m.ret = false; // 回到壘包踩穩，才會再次離壘
    const mound = Math.atan2(-a.x, -18.4 - a.z); let turn = mound, tk = 9;
    if (d > 0.05) { const top = S === 'flight' ? 3 : 2.7, v = (r.vv = damp(Math.max(0, r.vv), Math.min(top, Math.sqrt(14 * d) + 0.25), 9, dt)); const q = (((r.ph % 1) + 1) % 1), sv = v * (0.62 + 0.76 * (0.5 - 0.5 * Math.cos(q * 6.283))), st = Math.min(d, sv * dt); r.vl += st; r.ph += st / 0.46; a.pl.play('shuffle', { blend: 0.16, arg: { p: r.ph, k: Math.min(1, r.vl / 1.1) } }); }
    else if (d < -0.05) { const v = -(r.vv = damp(Math.min(0, r.vv), -Math.min(3.7, Math.sqrt(9 * -d) + 0.5), 6, dt)); r.vl += Math.max(d, -v * dt); r.ph = 0; a.pl.speed = v; a.pl.play(v > 2 ? 'run' : 'walk', { blend: 0.16 }); turn = Math.atan2(-nx, -nz); tk = 11; }
    else { r.vv = 0; if (r.ph % 1) r.ph = 0; a.pl.play(r.vl > 0.8 ? 'lead' : 'onbag', { blend: 0.22 }); }
    a.r = angLerp(a.r, turn, 1 - Math.exp(-tk * dt)); a.setPos(bx + nx * r.vl, bz + nz * r.vl, null, 1 - Math.exp(-26 * dt)); a.update(dt);
    const w = C.ball, eye = S === 'flight' || S === 'post' ? [w.x, w.y, w.z] : P ? [P.x, 1.7, P.z] : null; if (eye && Math.abs(Math.atan2(Math.sin(Math.atan2(eye[0] - a.x, eye[2] - a.z) - a.r), Math.cos(Math.atan2(eye[0] - a.x, eye[2] - a.z) - a.r))) < 2) a.ch.lookTo(...eye, 0.16); else { a.ch.lx *= 0.9; a.ch.ly *= 0.9; }
  }
  // 兩個人站太近時，守備員與裁判讓開一點，身體不會互相穿過
  apart(use, dt) {
    const L = []; for (const a of use) if (a.vis && a.role !== 'bench') L.push([a, a.role === 'run' || a.role === 'bat' ? 0 : 1]); for (const k of this.core.state === 'inplay' || this.core.state === 'post' ? ['x_u1', 'x_u2', 'x_u3', 'x_uC'] : ['x_u1', 'x_u2', 'x_u3']) { const a = this.map.get(k); if (a?.vis) L.push([a, 2]); }
    for (const q of L) { q[2] = 0; q[3] = 0; } for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const [a, ma] = L[i], [b, mb] = L[j]; if (!ma && !mb) continue; let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); const R = 0.92; if (d >= R) continue; if (d < 0.03) { dx = 0.7; dz = 0.7; d = 1; } const pen = R - Math.min(d, R); dx /= d; dz /= d; const wa = ma === mb ? 0.5 : ma > mb ? 1 : 0; L[i][2] -= dx * pen * wa; L[i][3] -= dz * pen * wa; L[j][2] += dx * pen * (1 - wa); L[j][3] += dz * pen * (1 - wa); }
    for (const [a, , x, z] of L) { a.ox = damp(a.ox, clamp(x, -0.9, 0.9), 12, dt); a.oz = damp(a.oz, clamp(z, -0.9, 0.9), 12, dt); if (!(Math.abs(a.ox) + Math.abs(a.oz) >= 0.002)) a.ox = a.oz = 0; }
  }
  // 捕手手套的目標點。自己當捕手時，換算成從鏡頭看過去剛好疊在瞄準圈上
  mitAt(a, z) { const e = this.eye; let x = a.mx, y = a.my; if (e) { const k = (e.z - z) / (e.z + 0.25); x = e.x + (x - e.x) * k; y = e.y + (y - e.y) * k; } return [x, Math.max(0.24, y), z]; }
  // 邊跑邊用投球手抓住面罩往旁邊甩掉
  maskHand(a, t) {
    const ch = a.ch, s = a.lefty ? 'L' : 'R', g = a.lefty ? 1 : -1, P = ch.pose, o = a.lefty === (a.pl.mir === -1) ? 15 : 12, k = a.mh = t < 0.1 ? smooth(t / 0.1) : t < 0.34 ? 1 : 1 - smooth((t - 0.34) / 0.21), u = smooth(clamp((t - 0.12) / 0.2, 0, 1)), h = [lerp(g * 0.1, g * 0.52, u), lerp(0.24, 0.16, u) + Math.sin(u * 3.14) * 0.1, lerp(0.4, 0.16, u)]; ch.hand(s, lerp(P[o] * (P[o] * g < 0 ? -1 : 1), h[0], k), lerp(P[o + 1], h[1], k), lerp(P[o + 2], h[2], k), 0, 0, 0.29);
  }
  // 手套不穿過頭盔、護網與臉：把手套外形的取樣點換到頭的座標，有重疊就往前推開
  offFace(a, f) {
    const ch = a.ch, gl = ch.glove; if (!gl || !gl.children[0]) return; const g = gl.children[0].geometry, S = g.userData.pick || (g.userData.pick = pickPts(g)), sx = gl.children[0].scale.x, cat = ch.headN === 'mask', H = ch.bones[2], s = f.lefty ? 'R' : 'L', hb = gl.parent;
    for (let it = 0; it < 3; it++) {
      gl.updateWorldMatrix(true, false); H.updateWorldMatrix(true, false); MB.copy(H.matrixWorld).invert().multiply(gl.matrixWorld); let cx = 0, cz = 0, n = 0, hit = false; for (let i = 0; i < S.length; i += 3) { const q = S_[n] || (S_[n] = new THREE.Vector3()); q.set(S[i] * sx, S[i + 1], S[i + 2]).applyMatrix4(MB); cx += q.x; cz += q.z; n++; } cx /= n; cz /= n; if (Math.hypot(cx, cz) > 0.75) return; let dx = cx * 0.8, dz = Math.max(cz, 0.2) + 0.25; const m = Math.hypot(dx, dz); dx /= m; dz /= m; let push = 0;
      for (let i = 0; i < n; i++) { const q = S_[i], R = faceR(q.y + 1.05, q.z, cat); if (R <= 0) continue; const c = q.x * q.x + q.z * q.z - R * R; if (c >= 0) continue; hit = true; const b = q.x * dx + q.z * dz; push = Math.max(push, -b + Math.sqrt(b * b - c)); }
      if (!hit) return; push = Math.min(push + 0.004, 0.4); gl.getWorldQuaternion(QD); V5.setFromMatrixPosition(hb.matrixWorld); V1.set(dx * push, 0, dz * push).transformDirection(H.matrixWorld).multiplyScalar(push * a.ch.S); V5.add(V1); const sp = ch.bones[1]; V5.applyMatrix4(MB.copy(sp.matrixWorld).invert()); this.gwant(ch, QD); ch.ik(s, V5.x, V5.y - SH_Y, V5.z, 0, 0, GW); ch.wrist(s, GWN, GWF, gl.quaternion, 74);
    }
  }
  // 手套接球：先算出球會到哪裡，提早張開手套伸過去，另一手跟著護球；球進手套後順勢收回
  gloveTo(a, f, pos, dt) {
    const C = this.core, B = C.ball, S = C.state, ch = a.ch; if (!ch.glove) return; let p = null, tl = 9, v = null;
    const tg = B.mode === 'held' && B.hold === f && f.act !== 'throw' ? tagOf(C, f) : null; if (tg) { p = tg; tl = 0; v = [Math.sin(f.face) * -1, -1.2, Math.cos(f.face) * -1]; } // 手套按到跑者身上
    else if (f.act !== 'throw' && f.act !== 'windup' && f.act !== 'rosin' && !(f.stun > C.t)) {
      if (f.pre && f.act === 'dive') { p = f.pre.p; tl = Math.max(0, f.pre.t - C.t); v = f.pre.v; }
      else if (B.mode === 'path' && f.act !== 'dive' && S === 'inplay' && (f.role === 'lunge' || f.role === 'chase' || f.role === 'backup' || f.role === 'cut' || C.isUserF(f))) { const P = B.path, tb = C.t - B.t0, n = P.px.length, i0 = Math.max(0, Math.floor(tb * 60)); let bd = 1.5, k = -1; for (let i = i0; i < Math.min(n - 1, i0 + 32); i++) { if (P.py[i] > 2.6) continue; const q = i / 60 - tb, d = Math.hypot(P.px[i] - f.x - f.vx * q, P.pz[i] - f.z - f.vz * q); if (d < bd) { bd = d; k = i; if (d < 0.56) break; } } if (k >= 0) { p = [P.px[k], P.py[k], P.pz[k]]; tl = k / 60 - tb; v = [P.px[k + 1] - P.px[k], P.py[k + 1] - P.py[k], P.pz[k + 1] - P.pz[k]]; } }
      else if (B.mode === 'throw' && B.rc === f) { p = B.b; tl = B.T - (C.t - B.t0); v = [B.b[0] - B.a[0], B.b[1] - B.a[1] - B.arc * 3, B.b[2] - B.a[2]]; }
      else if (pos === 'C' && (S === 'ready' || S === 'windup') && a.mk) { p = this.mitAt(a, f.z - 0.6); tl = 0; v = [0, -1.5, 34]; }
      else if (pos === 'C' && S === 'flight' && C.pitch) { const e = C.pitch, q = C.pitchPos(e, 1.065), k = smooth(clamp((C.t - e.t0) / Math.max(0.15, e.T * 0.96), 0, 1)), z = f.z - 0.6; const M = a.mk ? this.mitAt(a, z) : q; p = [lerp(M[0], q[0], k), lerp(M[1], Math.max(0.16, q[1]), k), z]; tl = 0; v = [e.bx * 0.4, -2.5, 34]; }
    }
    if (p && tl < 0.5) a.gp = { p, v }; else p = null; const got = B.mode === 'held' && B.hold === f && C.t - (f.act === 'dive' ? f.gt || 0 : f.at) < 0.13 && a.gw > 0.25, want = p ? smooth(clamp(1 - (tl - 0.1) / 0.36, 0, 1)) : 0; a.gw = got ? a.gw : damp(a.gw || 0, want, want > (a.gw || 0) ? 24 : 9, dt); const k = a.gw, G = a.gp;
    if (k < 0.02 || !G) return; const hop = Math.max(0, G.p[1] - 1.72) * (got ? 1 : p ? smooth(clamp(1 - tl / 0.24, 0, 1)) : 0); a.hop = damp(a.hop || 0, hop, hop > (a.hop || 0) ? 30 : 10, dt); if (a.hop > 0.008) a.g.position.y += a.hop; /* 太高的球跳起來接 */
    // 手套方向：球袋迎向來球；腰部以上指尖朝上，低球指尖朝下
    const s = f.lefty ? 'R' : 'L', sg = f.lefty ? -1 : 1, fx = Math.sin(a.r), fz = Math.cos(a.r), n = V1.set(-G.v[0], -G.v[1], -G.v[2]).normalize(); n.x += fx * 0.3; n.y += 0.05; n.z += fz * 0.3; n.normalize(); const up = (pos === 'C' ? clamp((G.p[1] - 0.2) / 0.28, 0, 1) : clamp((G.p[1] - 0.72) / 0.34, 0, 1)) * 2 - 1, F = V2.set(fz * sg * (1 - Math.abs(up)) + fz * sg * 0.12, up, -fx * sg * (1 - Math.abs(up)) - fx * sg * 0.12); F.addScaledVector(n, -F.dot(n)).normalize(); const Y = V3b.copy(F).negate(), X = V4.crossVectors(Y, n).normalize(); QD.setFromRotationMatrix(MB.makeBasis(X, Y, n));
    // 手的位置＝球的位置扣掉球袋到手掌的距離；手套角度先收進手腕極限，再重算一次手的位置
    const sp = ch.bones[1], hb = ch.glove.parent, P = ch.pose, i = s === 'L' ? 12 : 15, o = s === 'L' ? 15 : 12, L = (q, w) => lerp(P[q], w, k), h = V5; this.gwant(ch, QD); QE.copy(ch.glove.quaternion);
    for (let it = 0; it < 2; it++) { h.set(...pocket(ch.gKind)).multiplyScalar(CS).applyQuaternion(QD); h.set(G.p[0] - h.x, G.p[1] - h.y, G.p[2] - h.z); sp.updateWorldMatrix(true, false); h.applyMatrix4(MB.copy(sp.matrixWorld).invert()); h.y -= SH_Y; ch.hand(s, L(i, h.x), L(i + 1, h.y), L(i + 2, h.z), 0, 0, 0.29, GW); ch.wrist(s, GWN, GWF, QF, 72); hb.updateWorldMatrix(true, false); hb.getWorldQuaternion(QP); QD.copy(QP).multiply(QF); } ch.glove.quaternion.copy(QE).slerp(QF, k);
    const two = k * (pos === 'C' ? 0 : f.act === 'dive' ? 0 : 0.86); if (two > 0.02) ch.hand(s === 'L' ? 'R' : 'L', lerp(P[o], h.x - sg * 0.19, two), lerp(P[o + 1], h.y - 0.05, two), lerp(P[o + 2], h.z - 0.03, two), 0, 0, 0.29);
  }
  // 世界座標的手套方向 → 胸口座標的掌心與指尖
  gwant(ch, q) { const sp = ch.bones[1]; sp.updateWorldMatrix(true, false); sp.getWorldQuaternion(QP).invert(); GWN.set(0, 0, 1).applyQuaternion(q).applyQuaternion(QP); GWF.set(0, -1, 0).applyQuaternion(q).applyQuaternion(QP); }
  dispose() { for (const a of this.map.values()) a.dispose(); this.map.clear(); }
}
export { angLerp, BASES };
