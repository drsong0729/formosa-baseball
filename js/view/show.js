// 開場表演與 5 局下半後的中場表演：主隊啦啦隊，或主隊吉祥物帶動唱
import { Cine, cam } from './cine.js';
import { Squad } from './squad.js';
import { makeMascot, MASCOT } from './mascot.js';
import * as A from './anim.js';
import { TEAMS } from '../data.js';
import { clamp, lerp, smooth } from '../util.js';
import * as THREE from '../vendor/three.module.min.js';
import { toon } from './chibi.js';
import { moundY } from '../match/field.js';
// info：kind 'cheer'｜'mascot'、when 'pre'｜'mid'
export function show(v, info, cb) { return info.when === 'mid' ? mid(v, info, cb) : pre(v, info, cb); }
// 中場：主隊在應援台上表演，場務下場刮土、補土、重新畫線
function mid(v, info, cb) {
  const id = v.home, T = TEAMS[id], m = info.kind === 'mascot', S = v.st.stage.R, f = [Math.sin(S.ry), Math.cos(S.ry)], r = [f[1], -f[0]], at = (a, b, h = 0) => [S.x + f[0] * b + r[0] * a, S.y + h, S.z + f[1] * b + r[1] * a]; let bt = 0, t0 = 0;
  const box = (w, h, d, c, p, g) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon({ color: c })); q.position.set(...p); g.add(q); return q; };
  const tool = (kind) => { const g = new THREE.Group(); if (kind === 'line') { box(0.42, 0.3, 0.5, '#F2F2EE', [0, 0.32, 0.95], g); box(0.46, 0.06, 0.54, '#22384F', [0, 0.49, 0.95], g); for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 12), toon({ color: '#1B1D24' })); w.rotation.z = Math.PI / 2; w.position.set(s * 0.25, 0.13, 0.95); g.add(w); box(0.03, 0.03, 0.75, '#8B97A3', [s * 0.17, 0.66, 0.5], g).rotation.x = 0.55; } } else { const p = box(0.035, 0.035, 1.55, '#C49A62', [0, 0.46, 0.92], g); p.rotation.x = 0.58; if (kind === 'rake') { box(0.95, 0.05, 0.07, '#8B97A3', [0, 0.05, 1.56], g); for (let i = 0; i < 10; i++) box(0.018, 0.09, 0.02, '#8B97A3', [-0.43 + i * 0.095, 0.03, 1.58], g); } else box(0.26, 0.03, 0.32, '#8B97A3', [0, 0.05, 1.62], g); } return g; };
  const hold = (o, k, z = 0) => { A.CLIPS.hands(0, o); o[6] = 10 + k * 5; o[12] = 0.09; o[13] = -0.16; o[14] = 0.3 + k * 0.07 + z; o[15] = -0.09; o[16] = -0.24; o[17] = 0.24 + k * 0.07 + z; };
  const spots = [['rake', 13, -27, -2.3], ['rake', 10.4, -30.4, -2.3], ['rake', -12.4, -28.6, 2.3], ['shovel', 0.75, -16.6, Math.PI], ['shovel', -1.15, -0.2, 0.9], ['rake', 1.6, 1.4, 2.6], ['line', 1.3, -1.3, Math.atan2(1, -1)]];
  const setup = (x) => {
    v.cineLv = 1; v.cineLvA = 0.4; for (const k in v.coach) v.coach[k].show(false); for (const k in v.ump) v.ump[k].show(false); v.sq[0].lead.group.visible = false; x.m = makeMascot(v.scene, id); x.sh = x.m.sh; v.crowd.wave();
    x.cr = spots.map(([k, px, pz, pr], i) => { const a = v.cast.extra('x_w' + i, { look: { skin: i % 4, hair: i % 4, hc: 0, eye: i % 5, brow: 1, mouth: 1, beard: 0, glass: 0, black: 0, h: 1, w: 1.02, socks: 0, band: 0 }, kind: 'crew', team: id, home: true, head: 'cap', texK: 0.3 }); a.keep = true; a.gm = 'x'; a.show(true); a.k = k; a.setPos(px, pz, pr); a.hx = px; a.hz = pz; a.hr = pr; a.tool = tool(k); a.g.add(a.tool); a.pf = 0.3 + i * 0.13; return a; });
    x.wear = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#A8603D', transparent: true, opacity: 0.8, depthWrite: false })); x.wear.renderOrder = 2; v.scene.add(x.wear);
  };
  const clean = (x) => { if (!x.m) return; v.sq[0].lead.group.visible = true; v.scene.remove(x.m.g); v.scene.remove(x.m.sh); x.m.dispose(); x.m = null; for (const a of x.cr) { a.g.remove(a.tool); a.show(false); } v.scene.remove(x.wear); x.wear.geometry.dispose(); x.wear.material.dispose(); for (const k in v.ump) v.ump[k].show(true); };
  const stage = (x, dt) => { bt += dt; const b = v.beat || bt * 2.2, a = x.m, c = bt % 7.4; let fn, rr = 0, h = 0; const [px, , pz] = at(m ? 0 : -4.9, m ? 1.25 : 0.5); if (c < 3) fn = (o) => A.dance(1, b, o); else if (c < 3.9) { const u = (c - 3) / 0.9; h = Math.sin(u * Math.PI) * 0.9; rr = smooth(u) * 6.283; fn = (o) => A.CLIPS.joy(0.2, o); } else if (c < 5.6) fn = (o) => A.dance(3, b, o); else fn = (o) => A.CLIPS.wave(bt, o); a.x = px; a.z = pz; a.y = S.y + h; a.r = S.ry + rr; a.update(dt, { fn }); a.sh.position.y = S.y + 0.02; };
  const crew = (x, dt) => { t0 += dt; { const l = x.cr[6]; l.g.visible = l.sh.visible = x.ln === 1; } x.cr.forEach((a, i) => { const s = Math.sin(t0 * 2.6 + i), fx = Math.sin(a.hr), fz = Math.cos(a.hr); a.pf -= dt; if (a.k === 'rake') { const q = (t0 * 0.55 + i * 0.7) % 5; a.x = a.hx - fx * q * 0.55; a.z = a.hz - fz * q * 0.55; a.tool.position.z = s * 0.14; if (a.pf < 0) { a.pf = 0.4; v.dust.puff(a.x + fx * 1.75, 0.04, a.z + fz * 1.75, 2, '#C98258', 0.55); } a.y = moundY(a.x, a.z); a.update(dt, { fn: (o) => hold(o, s) }); } else if (a.k === 'shovel') { const c = (t0 * 0.9 + i * 0.4) % 1.6, up = c < 0.8 ? Math.sin((c / 0.8) * Math.PI) : 0, pat = c >= 0.8 ? Math.abs(Math.sin((c - 0.8) * 11)) * 0.16 : 0; a.tool.rotation.x = -up * 0.42 - pat * 0.5; if (a.pf < 0) { a.pf = 1.6 / 0.9; v.dust.burst(a.x + fx * 1.8, a.z + fz * 1.8, 0, 0, 6, 0, 0.6); } a.y = moundY(a.x, a.z); a.update(dt, { fn: (o) => hold(o, up) }); } });
  };
  const line = (x, u, dt) => { const a = x.cr[6], d = lerp(1.6, 14.5, u), e = 26, q = 0.70711; a.x = (d - 0.95) * q; a.z = -(d - 0.95) * q; a.r = a.hr = Math.atan2(1, -1); a.pl.phase += 0; a.pl.speed = 2; a.pl.play('walk'); a.update(dt); a.pl.play('walk'); if ((a.pf -= dt) < 0) { a.pf = 0.12; v.dust.puff(d * q, 0.05, -d * q, 1, '#FFFFFF', 0.35); } const mid2 = (d + e) / 2; x.wear.position.set(mid2 * q, 0.025, -mid2 * q); x.wear.rotation.set(-Math.PI / 2, 0, Math.PI / 4); x.wear.scale.set(e - d, 0.2, 1); };
  const shot = (d, cap, view) => ({ d, cap, on: (x) => { if (!x.cr) setup(x); }, up: (t, dt, u, x, cut) => { stage(x, dt); crew(x, dt); view(u, cut, x, dt); if (x.cr[6].pf != null && view.ln !== 1) line(x, 0, 0); } });
  const st = (a0, a1, d0, d1, h0, h1, fv) => (u, cut) => { const a = lerp(a0, a1, smooth(u)), p = at(a, lerp(d0, d1, u), lerp(h0, h1, u)), l = at(a * 0.35, 0, 1.25); cam(v, p, l, fv, 0.62, 60, cut); }, k = v.port ? 1.3 : 1;
  const ln = (u, cut, x, dt) => { v.wear?.groom(); x.ln = 1; x.cr[6].g.visible = x.cr[6].sh.visible = true; line(x, u, dt); const a = x.cr[6]; cam(v, [a.x + 4.6, 1.7, a.z - 2.6], [a.x + 0.3, 0.6, a.z - 0.3], 38, 0.6, 60, cut); }; ln.ln = 1;
  const L = [
    shot(4, { k: 'show', t: '中場表演', s: m ? `${T.nick}吉祥物「${MASCOT[id]}」和${T.squad}一起登上應援台` : `${T.squad}登上應援台` }, st(-5, 3.4, 11 * k, 8.6 * k, 1.5, 2.1, 42)),
    shot(3.4, { k: 'show', t: '場務整理場地', s: '刮平內野紅土' }, (u, cut) => { v.wear?.u.uWs.value.setY(1 - 0.6 * u); cam(v, [lerp(6.4, 8.4, u), lerp(2.6, 2.1, u), -22.6], [11, 0.7, -29], 42, 0.66, 60, cut); }),
    shot(3.2, null, m ? st(1.6, -1.4, 6.2 * k, 5.4 * k, 1.3, 1.6, 36) : st(3.2, -2.2, 6 * k, 5.6 * k, 1.2, 1.6, 36)),
    shot(3, { k: 'show', t: '補土', s: '填平投手丘和打擊區的坑洞' }, (u, cut) => { v.wear?.u.uWs.value.setY(0.4 * (1 - u)); u < 0.5 ? cam(v, [lerp(4.4, 3.8, u * 2), 1.9, -13.2], [0.6, 0.7, -17.6], 38, 0.6, 60, cut) : cam(v, [lerp(3.4, 2.4, u), 1.8, -4.6], [0, 0.6, 0.4], 40, 0.62, 60, u < 0.56); }),
    shot(3.4, { k: 'show', t: '重新畫線', s: '用石灰補上邊線' }, ln),
    shot(3.6, { k: 'show', t: '比賽繼續，一起加油！', s: T.slogan }, st(2.6, -1, 7 * k, 10.5 * k, 1.4, 2.6, 42)),
  ];
  L[5].on = () => { v.crowd.burst(0, 5); }; const o = { ...cb, done: () => { clean(ci.ctx); cb.done?.(); } }; let ci = { ctx: {} }; ci = new Cine(v, L, o); return ci;
}
function pre(v, info, cb) {
  const id = v.home, T = TEAMS[id], mid = info.when === 'mid', m = info.kind === 'mascot', head = mid ? '中場表演' : '開場表演';
  const setup = (x) => {
    v.cineLv = 0.9; v.cineLvA = 0.45; for (const k in v.coach) v.coach[k].show(false); for (const k in v.ump) v.ump[k].show(false); const n = v.q ? (m ? 3 : 5) : m ? 2 : 3;
    x.sq = [-1, 1].map((s) => { const q = new Squad({ x: s * 9, y: 0.01, z: -9, ry: 0 }, id, { girls: n, band: false, home: true, seed: 5 + s, scale: 1.12 }); v.scene.add(q.g); q.s = s; return q; }); x.m = makeMascot(v.scene, id); x.m.setPos(0, m ? -26 : -20, 0); x.b = 0; v.crowd.wave();
  };
  const clean = (x) => { if (!x.sq) return; for (const q of x.sq) { v.scene.remove(q.g); q.dispose(); } x.sq = null; v.scene.remove(x.m.g); x.m.dispose(); x.m = null; for (const k in v.ump) v.ump[k].show(true); };
  const D = 15, wx = m ? 4.6 : 3.1, wz = m ? -13.5 : -10;
  const beat = (t) => (v.beat && v.beat !== x0 ? v.beat : t * 2.2); let x0 = v.beat;
  const act = (x, t, dt) => { // t：整段表演的時間
    const b = beat(t); x.sq.forEach((q) => { const s = q.s; let tx, tz, ry = 0; if (t < 2.2) { const u = smooth(t / 2.2); tx = lerp(s * 13, s * wx, u); tz = lerp(-4, wz, u); } else if (t < 6) { tx = s * wx; tz = wz; } else if (t < 8.2 && !m) { const u = smooth((t - 6) / 2.2); tx = lerp(s * wx, -s * wx, u); tz = wz + s * Math.sin(u * Math.PI) * 1.8; } else if (!m) { const u = smooth(clamp((t - 11) / 1.2, 0, 1)); tx = -s * lerp(wx, 2.95, u); tz = wz + lerp(s * 0.0, 0, u); ry = -(-s) * 0.32 * u; } else { const u = smooth(clamp((t - 9) / 1.4, 0, 1)); tx = s * lerp(wx, 3.9, u); tz = lerp(wz, -11.4, u); ry = -s * 0.35 * u; } q.move(tx, tz, ry, dt); q.update(dt, b, 1); });
    const a = x.m; a.y = 0; a.oz = 0; a.g.rotation.x = 0; let fn = null, r = 0; const tz = m ? -9.4 : -13.6; if (t < 2.4) { a.goTo(0, tz, 6.4, dt, 0); if (a.z < tz - 0.1) { a.update(dt); return; } }
    if (t < 4.6) fn = (o) => A.CLIPS.wave(t, o); else if (t < 7.6) fn = (o) => A.dance(1, b, o); else if (t < 8.5) { const u = (t - 7.6) / 0.9, h = Math.sin(u * Math.PI) * 1.05, f = m ? -smooth(u) * 6.283 : 0; a.y = h + 0.85 * (1 - Math.cos(f)); a.oz = -0.85 * Math.sin(f); a.g.rotation.x = f; if (!m) r = smooth(u) * 6.283; fn = (o) => A.CLIPS.joy(0.2, o); if (!x.fl) { x.fl = 1; v.crowd.burst(0, 5); } } else if (t < 10.4) { fn = (o) => A.dance(3, b, o); r = Math.sin(t * 2.4) * 0.5; } else if (t < 12.6) { fn = (o) => A.dance(m ? 2 : 0, b, o); } else { a.y = Math.abs(Math.sin(t * 5.2)) * 0.22; fn = (o) => A.CLIPS.joy(t, o); } a.x = 0; a.z = tz; a.r = r; a.update(dt, { fn });
  };
  const shot = (from, to, cap, view) => ({ d: to - from, cap, on: (x) => { if (!x.sq) setup(x); }, up: (t, dt, u, x, cut) => { act(x, from + t, dt); view(u, cut, x); } });
  const P = v.port, w = P ? 1.35 : 1, C = [0, 1.15, -10.6];
  const L = [
    shot(0, 3.4, { k: 'show', t: head, s: m ? `${T.nick}吉祥物「${MASCOT[id]}」登場` : `${T.squad}　為 ${T.full} 加油` }, (u, cut) => cam(v, [lerp(-7, -2, smooth(u)) * w, lerp(5.2, 2.6, u), lerp(6.5, 1.8, smooth(u)) * w], C, 44, 0.8, 60, cut)),
    shot(3.4, 6, undefined, (u, cut) => (m ? cam(v, [lerp(1.6, -1.2, u), 1.25, -4.6], [0, 1.2, -9.4], 34, 0.55, 60, cut) : cam(v, [lerp(-5.4, 4.6, u), 1.5, -4.2], [lerp(-3.4, 2.8, u), 1.15, -10.2], 38, 0.6, 60, cut))),
    shot(6, 9, null, (u, cut) => cam(v, [lerp(6.5, 3, u) * w, lerp(3.6, 2.4, u), lerp(-1.4, -0.6, u) * w], C, 42, 0.78, 60, cut)),
    shot(9, 11.6, undefined, (u, cut) => (m ? cam(v, [lerp(-2.2, 1.4, u), 1.0, -5.2], [0, 1.25, -9.6], 38, 0.6, 60, cut) : cam(v, [lerp(-3.4, -2.2, u), 1.3, -5.6], [-3, 1.2, -10.2], 36, 0.6, 60, cut))),
    shot(11.6, D, { k: 'show', t: mid ? '下半場，繼續加油！' : T.slogan, s: mid ? '5 局結束　整理場地後比賽繼續' : '比賽即將開始' }, (u, cut) => cam(v, [0, lerp(2.2, 4.4, u), lerp(-1.6, 3.4, smooth(u)) * w], [0, 1.3, -11], 44, 0.8, 60, cut)),
  ];
  L[4].on = ((f) => (x) => { f(x); v.confetti(id, 0, -11); v.crowd.burst(0, 5); })(L[4].on);
  const o = { ...cb, done: () => { clean(ci.ctx); cb.done?.(); } }; let ci = { ctx: {} }; ci = new Cine(v, L, o); return ci;
}
