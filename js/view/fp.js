// 第一人稱視角：鏡頭就是角色的眼睛。高度＝眼睛的高度，方向＝頭實際朝的方向。
// 做法：先決定角色該看哪裡（look），讓他的頭真的轉過去（受頸部極限限制），鏡頭再跟著頭走（fpCam）；頭轉不到的一小段由眼珠補上
import * as THREE from '../vendor/three.module.min.js';
import { BASES } from '../match/field.js';
import { clamp, damp, lerp } from '../util.js';

const E = new THREE.Vector3(), Z = new THREE.Vector3(), NEAR = 0.12, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// 現在用誰的眼睛：[種類, 人物, 核心裡的球員]；沒有適合的人就回到預設視角
function who(v) {
  const c = v.core, S = c.state, m = c.ctl.mode, A = (pid, k = 'player') => { const a = v.cast.map.get(pid + k); return a?.vis && !a.scr ? a : null; }, F = (f) => { const a = f && A(f.pid, f.pos === 'C' ? 'catcher' : 'player'); return a ? ['field', a, f] : null; }, mine = () => { for (const k in c.f) if (c.f[k].pid === c.ctl.pid) return c.f[k]; };
  if (S === 'over' || S === 'wait' || c.hrH) return null; const live = (S === 'inplay' || S === 'post') && c.play && !c.play.dead0, L = v.fpW, D = c.gs.fld === c.ctl.side && m !== 'watch';
  if (D && S === 'inplay' && !live) return F(m === 'solo' ? mine() : c.f.P); // 界外球也要看著球飛出去
  if (live) {
    if (m !== 'watch' && c.gs.fld === c.ctl.side) return F(m === 'solo' ? mine() : c.play.uf || (c.ball.mode === 'held' && c.ball.hold) || c.play.chase || L?.[2]?.pos && L[2] || c.f.P);
    if (m === 'solo') { const r = c.runners.find((q) => q.pid === c.ctl.pid), a = r && A(r.pid); return a ? ['run', a, r] : null; }
    const r = L?.[0] === 'run' && c.runners.includes(L[2]) ? L[2] : c.runners.find((q) => q.isB) || c.runners.filter((q) => !q.done).sort((a, b) => b.u - a.u)[0], a = r && A(r.pid); return a ? ['run', a, r] : null;
  }
  if (c.userPitch()) { const a = A(c.f.P?.pid); return a && ['pitch', a, c.f.P]; } if (c.userCall()) { const a = A(c.f.C?.pid, 'catcher'); return a && ['call', a, c.f.C]; }
  if (m === 'solo' && c.gs.fld === c.ctl.side) return F(mine()); if (m === 'solo' && !c.userBat()) { const r = c.myRunner(), a = r && A(r.pid); return a ? ['run', a, r] : null; }
  const a = c.bat?.pid != null && A(c.bat.pid); return a ? ['bat', a, c.bat] : null;
}
// 打擊與配球時的「進壘窗」：從打者眼睛看，本壘板就在旁邊，看不到好球帶；從捕手眼睛看又太近。所以把好球帶沿著球路往前移，球會穿過窗子再進好球帶
function windowOf(v) {
  const c = v.core, ca = c.userCall(), W = (v.fpZ ||= {}), k = c.f.P?.pid + '/' + c.bat?.pid + v.port + ca; if (W.k === k) return W; W.k = k; const p = v.get(c.gs.pitcher()), arm = p.throws === 'R' ? 1 : -1, mo = p.look?.motion ?? 0, side = [0.5, 0.72, 0.98, 0.85][mo], hy = [1.95, 1.78, 1.35, 0.72][mo], z = ca ? (v.port ? -4.4 : -2.6) : v.port ? -4.6 : -3.4, f = (-0.25 - z) / 16.9, T = 16.9 / (39 * 0.93);
  W.z = z; W.s = 1 - f; W.x = -arm * side * f; W.y = hy * f + 0.5 * 9.81 * T * T * f * (1 - f) * 0.9; return W;
}
export const fpWin = (v) => (v.fpOn && ((v.fpW?.[0] === 'bat' && v.core.userBat()) || v.fpW?.[0] === 'call') ? windowOf(v) : null);
// 角色此刻該看哪裡：[x, y, z, 轉頭快慢]
function look(v, [kind, a, o]) {
  const c = v.core, b = c.ball, S = c.state, P = c.f.P; const ball = (k) => [b.x, Math.max(0.05, b.y), b.z, k];
  if (kind === 'bat') { const W = windowOf(v), wx = W.x, wy = W.y + 0.87 * W.s; if (S === 'flight') { const u = clamp((b.z + 18) / (W.z + 18), 0, 1); return b.z < W.z ? [lerp(b.x, wx, 0.35 + 0.35 * u), lerp(b.y, wy, 0.35 + 0.35 * u), b.z, 9] : [wx, wy, W.z, 9]; } const k = v.port ? 0.5 : 0.42, px = P?.x ?? 0, pz = P?.z ?? -18, q = W.z / pz; return [lerp(px, wx / q, k), lerp(1.55, 1.6 + (wy - 1.6) / q, k), pz, 7]; }
  if (kind === 'pitch') { if (S === 'flight') return b.z > -14 ? [b.x, b.y, Math.min(b.z, 0.8), 14] : [0, 0.95, 0, 12]; if (S !== 'between' && S !== 'post' && (b.mode === 'throw' || (b.mode === 'held' && b.hold && b.hold !== o && b.hold.pos !== 'C'))) return ball(12); return [0, 0.82, 0, 12]; }
  if (kind === 'call') { const W = windowOf(v); return S === 'flight' && b.z > -9 ? [b.x, b.y, Math.min(b.z, -0.9), 14] : [W.x * 0.7, W.y + 0.98 * W.s, W.z, 7]; }
  if (kind === 'field') {
    // 守備時眼睛一路盯著球；只有球在自己手上時，才改看要傳的壘包
    if (b.mode === 'held' && b.hold === o) { const w = c.play?.wind, t = w && w.f === o ? BASES[w.b % 4] : c.play?.leadB != null ? BASES[c.play.leadB % 4] : [0, 0]; return Math.hypot(t[0] - o.x, t[1] - o.z) < 2 ? [0, 1.2, -9, 7] : [t[0], 1.2, t[1], 9]; } if (b.mode === 'none' || b.mode === 'dead') return [P?.x ?? 0, 1.2, P?.z ?? -18, 5]; return ball(S === 'inplay' ? 15 : S === 'flight' ? 12 : S === 'post' ? 11 : 5);
  }
  if (kind === 'run') { // 起跑先看一眼球；球在前方就繼續看，不然看下一個壘包
    if (!c.play || c.play.dead0) return S === 'flight' ? ball(6) : [P?.x ?? 0, 1.4, P?.z ?? -18, 6]; const n = Math.min(4, Math.floor(o.u + 1e-3) + ((o.dir ?? 1) < 0 && o.u % 1 > 0.01 ? 0 : 1)) % 4, [x, z] = BASES[n]; if (o.v < 1.2) return ball(9); const f = Math.abs(wrap(Math.atan2(b.x - a.x, b.z - a.z) - a.r)), lim = v.fpB ? 1.05 : 0.8; v.fpB = f < lim && !(b.y < 0.6 && b.mode === 'held'); return v.fpB ? ball(9) : [x, 0.5, z, 8];
  }
  return ball(9);
}
// 角色更新之前呼叫：把頭轉向目標
export function fpLook(v, dt) {
  const W = v.fpv && !v.cine && !v.replay && !v.script && v.mode !== 'cut' ? who(v) : null; if (!W) { v.fpN = null; if (v.fpA) own(v, null); return; } const L = v.fpW, a = W[1], cut = !v.fpOn || !L || L[1] !== a || !a.ch.gz; v.fpN = W; own(v, a); const g = (a.ch.gz ||= { y: a.r, p: 0 }), e = eye(a), [x, y, z, k] = look(v, W), dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz); if (d < 0.45 && !cut) return;
  const ty = Math.atan2(dx, dz), tp = clamp(Math.atan2(y - e.y, Math.max(0.35, d)), -1.05, 1.15), q = cut ? 1 : 1 - Math.exp(-k * dt), mx = cut ? 9 : 9.5 * dt, over = !cut && y - e.y > d * 1.6 ? clamp(d / 3, 0.08, 1) : 1; /* 球在頭頂正上方時，左右方向不要亂轉 */ g.y += clamp(wrap(ty - g.y) * q * over, -mx, mx); g.p += clamp((tp - g.p) * q, -mx, mx);
}
const eye = (a) => { const H = a.ch.bones[2]; H.updateWorldMatrix(true, false); return E.set(0, 0.335, 0.24).applyMatrix4(H.matrixWorld); };
// 鏡頭放到眼睛上，朝頭的正前方
export function fpCam(v, dt) {
  const W = v.fpN; if (!W || !W[1].vis || W[1].ch.fv !== 'body') return false; const [kind, a, o] = W, c = v.core, S = c.state, P = v.port, L = v.fpW, e = eye(a), cut = !v.fpOn || !L || L[1] !== a || Math.hypot(e.x - v.cp.x, e.z - v.cp.z) > 1.6; /* 人物換位置（例如回到守備點）時直接切過去，不要滑行 */ Z.set(0, 0, 1).transformDirection(a.ch.bones[2].matrixWorld); const live = c.play && !c.play.dead0; v.fpW = W; v.fpOn = true;
  // 頭轉到極限還看不到球時，守備方的視線仍然跟著球走
  const g = a.ch.gz, D = kind === 'field', ev = D ? 7 : kind === 'pitch' ? 0.8 : 0.4, hy = Math.atan2(Z.x, Z.z), hp = Math.asin(clamp(Z.y, -1, 1)), yaw = g ? hy + clamp(wrap(g.y - hy), -ev, ev) : hy, pt = g ? hp + clamp(g.p - hp, D ? -2 : -0.35, D ? 2 : 0.35) : hp; let fov = 60;
  if (kind === 'bat') { v.lastV = 'b'; fov = P ? 64 : 48; } else if (kind === 'pitch') { v.lastV = 'p'; fov = S === 'windup' ? (P ? 28 : 23) : P ? 21 : 16; } else if (kind === 'call') { v.lastV = 'c'; fov = P ? 62 : 46; } else if (kind === 'field') { v.lastV = live || !(c.userPitch() || c.userCall()) ? 't' : c.userPitch() ? 'p' : 'c'; fov = live || S === 'inplay' ? (P ? 76 : 64) : o.pos.endsWith('F') ? 34 : 46; } else { v.lastV = 'r'; fov = live ? (P ? 78 : 66) : P ? 58 : 50; }
  const run = kind === 'field' || kind === 'run', ks = cut ? 1 : 1 - Math.exp(-(kind === 'pitch' ? 9 : run ? 5 : 4) * dt), ky = cut ? 1 : 1 - Math.exp(-(a.pl.name === 'dive' || a.pl.name === 'slide' ? 14 : run ? 6 : 4) * dt), rx = a.g.position.x, rz = a.g.position.z, ka = cut || D ? 1 : 1 - Math.exp(-(kind === 'pitch' || kind === 'bat' ? 26 : 20) * dt); v.fpY = cut ? yaw : v.fpY + clamp(wrap(yaw - v.fpY) * ka, -10 * dt, 10 * dt); v.fpP = cut ? pt : lerp(v.fpP, pt, ka); v.fpX = cut ? e.x - rx : lerp(v.fpX, e.x - rx, ks); v.fpZ2 = cut ? e.z - rz : lerp(v.fpZ2, e.z - rz, ks); v.cp.set(rx + v.fpX, lerp(v.cp.y, e.y, ky), rz + v.fpZ2); /* 人物移動照跟，頭部的細微晃動濾掉，畫面才不會抖 */
  const h = Math.cos(v.fpP) * 20; v.cl.set(v.cp.x + Math.sin(v.fpY) * h, v.cp.y + Math.sin(v.fpP) * 20, v.cp.z + Math.cos(v.fpY) * h); v.fov = cut ? fov : damp(v.fov, fov, 7, dt); v.tp.copy(v.cp); v.tl.copy(v.cl); v.tf = v.fov;
  v.yaw = v.fpY; if (v.cam.near !== NEAR) { v.cam.near = NEAR; v.asp = 0; } return true;
}
function own(v, a) { if (v.fpA === a) { if (a?.sw) a.sw.visible = false; return; } if (v.fpA) { const h = v.fpA.ch; h.own(null); h.gz = null; } v.fpA = a; if (a) { a.ch.own('body'); if (a.sw) a.sw.visible = false; } }
export function fpOff(v) { if (!v.fpOn) return; v.fpOn = false; v.fpW = null; own(v, null); v.cam.near = 0.3; v.asp = 0; v.lastV = 'x'; v.yaw = Math.PI; }
