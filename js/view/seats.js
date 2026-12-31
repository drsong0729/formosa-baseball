// 觀戰的觀眾席視角：位置取自每座球場實際的看台座位，視線跟著比賽走
import { BASES, RUBBER } from '../match/field.js';
import { clamp, damp, lerp } from '../util.js';

const RD = 0.86, H = Math.hypot, deg = (r) => (r * 180) / Math.PI;
// [代號, 選單上的名稱, 按鈕上的短名稱, 分組]
export const SEATS = [['h0', '下層看台', '本壘後方', 'h'], ['u0', '上層看台', '本壘上層', 'h'], ['1a', '髮香區', '一壘髮香', '1'], ['1b', '靠近本壘', '一壘近本', '1'], ['1c', '靠近一壘', '近一壘', '1'], ['u1', '上層看台', '一壘上層', '1'], ['3a', '髮香區', '三壘髮香', '3'], ['3b', '靠近本壘', '三壘近本', '3'], ['3c', '靠近三壘', '近三壘', '3'], ['u3', '上層看台', '三壘上層', '3'], ['lf', '左外野', '左外野', 'o'], ['rf', '右外野', '右外野', 'o']];
export const SEAT_G = [['h', '本壘後方'], ['1', '一壘側'], ['3', '三壘側'], ['o', '外野']];
export const seatName = (k) => SEATS.find((s) => s[0] === k)?.[2];

// 座位的位置：沿著看台取一點，站在那一排的階面上。沒有上層看台的球場用後段的座位；沒有外野座位的用外野草坡
export function seatPos(st, key) {
  const path = st.path, uM = (path.length - 1) / 2, d1 = st.dugAt(1), d3 = st.dugAt(-1), low = st.stands.find((s) => s.zone === 'in'), up = st.stands.find((s) => s.zone === 'up' && s.P.includes(path[Math.round(uM)])), eye = 1.55;
  const at = (S, i, row, e = eye) => { const p0 = path[clamp(Math.round(i), 0, path.length - 1)], P = S.P; let p = p0; if (!P.includes(p0)) p = P.reduce((a, b) => (Math.abs(b.i - p0.i) < Math.abs(a.i - p0.i) ? b : a)); const r = clamp(row, 0, S.rows - 1), o = S.o0 + (r + 0.5) * RD; return [p.x + p.nx * o, S.y0 + r * S.rise + e, p.z + p.nz * o]; };
  const near = (b, d) => { const [x, z] = BASES[b], s = Math.sign(d - uM); let k = d + s * 10, bd = 1e9; path.forEach((p, i) => { if ((i - d) * s < 10) return; const q = H(p.x - x, p.z - z); if (q < bd) { bd = q; k = i; } }); return k; };
  if (key[0] === 'u') { const i = key === 'u0' ? uM : lerp(uM, key === 'u1' ? d1 : d3, 0.92); return up ? at(up, i, 2) : at(low, i, Math.round(low.rows * 0.62), 1.7); }
  if (key === 'h0') return at(low, uM, 6); if (key === '1a' || key === '3a') return at(low, key === '1a' ? d1 : d3, 3, 1.75);
  if (key === '1b' || key === '3b') { const d = key === '1b' ? d1 : d3; return at(low, lerp(uM, d - Math.sign(d - uM) * 5, 0.6), 6); } if (key === '1c') return at(low, near(1, d1), 9); if (key === '3c') return at(low, near(3, d3), 9);
  // 外野：避開客隊應援台
  const z = key === 'rf' ? 'ofR' : 'ofL', S = st.stands.find((s) => s.zone === z); if (S) { const n = S.P.length - 1, p = S.P[Math.round(n * (key === 'rf' ? 0.5 : 0.24))], r = Math.min(4, S.rows - 1), o = S.o0 + (r + 0.5) * RD; return [p.x + p.nx * o, S.y0 + r * S.rise + eye, p.z + p.nz * o]; }
  const F = st.fpath, p = F[Math.round((F.length - 1) * (key === 'rf' ? 0.27 : 0.73))]; return [p.x + p.nx * 4.2, Math.max(2.17 + eye, st.park.wall + 1), p.z + p.nz * 4.2];
}

// 每幀的視線：投打對決時看本壘與投手丘，球打出去就跟著球
export function seatCam(v, dt) {
  const c = v.core, b = c.ball, S = (v.seatS ||= {}), P = v.port, asp = v.cam.aspect; if (S.k !== v.seat) { S.k = v.seat; S.p = seatPos(v.st, v.seat); S.l = null; } const [x, y, z] = S.p, near = v.seat === '1a' || v.seat === '3a'; let tx, ty, tz, w, k = 3.2;
  const fo = v.str?.fly(0.7), inc = v.str?.inc(); /* 飛進看台的界外球；朝自己飛來的球 */
  const act = v.cast.map.get(c.runners.find((q) => q.isB)?.pid + 'player'), hr = v.mode === 'hr' && c.state !== 'between', live = c.state === 'inplay' && c.play && (c.play.kind === 'bip' || c.play.kind === 'hr' || c.play.kind === 'loose' || c.play.steal);
  if (v.chg) { [tx, tz, w] = v.chg.look(); ty = 1; k = 1.6; } else if (hr && v.mt > (c.hrT ?? 3) + 1.3 && act?.vis) { tx = act.x; ty = 1.2; tz = act.z; w = 9; k = 2.6; } else if (c.hrH && c.state === 'post') { tx = 0; ty = 1.2; tz = -1; w = 8; k = 2.6; }
  else if (fo && (fo.o.live || inc)) { [tx, ty, tz] = fo.p; w = inc ? 7 : 11; k = inc ? 13 : 7; }
  else if ((live || hr) && b.mode !== 'none') { const f = c.play?.chase || (b.mode === 'held' ? b.hold : null); tx = f ? lerp(b.x, f.x, 0.25) : b.x; tz = f ? lerp(b.z, f.z, 0.25) : b.z; ty = Math.max(1, b.y * 0.8); w = b.mode === 'path' ? 13 : 10; k = b.mode === 'path' ? 7 : 5; }
  else if (c.state === 'post' && c.st < 1.1 && S.l) { [tx, ty, tz] = S.t; w = S.w; } else { tx = 0; ty = 1.1; tz = RUBBER * 0.42; w = null; }
  S.t = [tx, ty, tz]; S.w = w; const d = Math.max(4, H(tx - x, ty - y, tz - z)); let hv; // hv：水平視角的一半
  if (w == null) { const a1 = Math.atan2(-x, -z), a2 = Math.atan2(-x, RUBBER - z), sp = Math.abs(Math.atan2(Math.sin(a1 - a2), Math.cos(a1 - a2))); hv = Math.max(sp / 2 + Math.atan(5.5 / d), Math.atan(9.5 / d)); } else hv = Math.atan(w / d);
  let f = deg(2 * Math.atan(Math.tan(hv) / asp)); if (w == null) f = Math.max(f * 1.22, v.seat[0] === 'u' ? 19 : v.seat[1] === 'f' ? 14 : 22); f = clamp(f, P ? 26 : near ? 34 : 15, P ? 66 : near ? 47 : 44); if (near && w == null) f = P ? 66 : 47;
  if (!S.l || v.seatCut) { S.l = [tx, ty, tz]; S.f = f; v.seatCut = false; } else { S.l[0] = damp(S.l[0], tx, k, dt); S.l[1] = damp(S.l[1], ty, k, dt); S.l[2] = damp(S.l[2], tz, k, dt); S.f = damp(S.f, f, 2.6, dt); }
  v.cp.set(x, y, z); v.cl.set(S.l[0], S.l[1], S.l[2]); v.tp.copy(v.cp); v.tl.copy(v.cl); v.fov = v.tf = S.f; v.lastV = 's'; v.yaw = Math.PI;
}
