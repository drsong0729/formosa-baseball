// 單場 MVP 頒獎：本壘與投手丘中間搭簡易舞台，六隊各自的背板，啦啦隊在兩側，和 MVP 一起跳舞
import * as THREE from '../vendor/three.module.min.js';
import { TEAMS, GAME, SPONSORS } from '../data.js';
import { VB } from './build.js';
import { drawLogo, FONT, NUMF } from './art.js';
import { Chorus } from './squad.js';
import * as A from './anim.js';
import { clamp, inkOn, lerp, mix, RNG, smooth } from '../util.js';

const W = 1200, H = 680, TAU = Math.PI * 2;
// 背板底圖：每隊一種
const ART = [
  (c, T) => { // 藍鵲：長尾羽往上掃
    const g = c.createLinearGradient(0, H, W, 0); g.addColorStop(0, T.dark); g.addColorStop(0.55, T.c1); g.addColorStop(1, '#5B97FF'); c.fillStyle = g; c.fillRect(0, 0, W, H); for (let i = 0; i < 9; i++) { const x = -260 + i * 190, w = 34 + (i % 3) * 10; for (const [k, col] of [[0, '#FFFFFF'], [1, i % 2 ? T.c2 : '#BFD6FF']]) { c.globalAlpha = k ? 0.85 : 0.22; c.fillStyle = col; c.beginPath(); c.moveTo(x, H + 20); c.bezierCurveTo(x + 120, H * 0.66, x + 240, H * 0.4, x + 520, -30); c.lineTo(x + 520 + (k ? 9 : w), -30); c.bezierCurveTo(x + 250 + (k ? 9 : w), H * 0.44, x + 140 + (k ? 9 : w), H * 0.7, x + (k ? 9 : w), H + 20); c.fill(); } } c.globalAlpha = 1;
  },
  (c, T) => { // 鐵牛：鐵板、鉚釘與牛角
    c.fillStyle = T.c1; c.fillRect(0, 0, W, H); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const x = i * 240, y = j * 227, g = c.createLinearGradient(x, y, x + 240, y + 227); g.addColorStop(0, mix(T.c1, '#FFFFFF', 0.1)); g.addColorStop(1, T.dark); c.globalAlpha = 0.55; c.fillStyle = (i + j) % 2 ? g : T.c1; c.fillRect(x + 4, y + 4, 232, 219); c.globalAlpha = 1; c.fillStyle = T.c2; for (const [a, b] of [[18, 18], [222, 18], [18, 209], [222, 209]]) { c.beginPath(); c.arc(x + a, y + b, 6.5, 0, TAU); c.fill(); } }
    c.fillStyle = T.c2; for (const s of [-1, 1]) { c.save(); c.translate(W / 2, 0); c.scale(s, 1); c.beginPath(); c.moveTo(330, 650); c.bezierCurveTo(560, 610, 660, 380, 520, 120); c.bezierCurveTo(590, 360, 500, 500, 330, 540); c.fill(); c.restore(); }
  },
  (c, T) => { // 石虎：斑紋與爪痕
    c.fillStyle = T.c1; c.fillRect(0, 0, W, H); const r = new RNG(22); c.fillStyle = T.c2; for (let i = 0; i < 110; i++) { const x = r.f(0, W), y = r.f(0, H), a = r.f(0, 3.1), w = r.f(16, 34); c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.ellipse(0, 0, w, w * 0.52, 0, 0, TAU); c.fill(); c.fillStyle = mix(T.c1, T.c2, 0.35); c.beginPath(); c.ellipse(w * 0.1, 0, w * 0.5, w * 0.22, 0, 0, TAU); c.fill(); c.fillStyle = T.c2; c.restore(); } c.fillStyle = '#FFF3D6'; for (let i = 0; i < 3; i++) for (const s of [0, 1]) { const x = s ? W - 210 + i * 58 : 40 + i * 58; c.beginPath(); c.moveTo(x + 46, 40); c.quadraticCurveTo(x + 6, 330, x - 26, 640); c.quadraticCurveTo(x + 40, 340, x + 46, 40); c.fill(); }
  },
  (c, T) => { // 黑熊：夜空裡的月牙 V
    const g = c.createRadialGradient(W / 2, 260, 40, W / 2, 260, 760); g.addColorStop(0, '#3B2A66'); g.addColorStop(0.5, T.c1); g.addColorStop(1, '#0B0B12'); c.fillStyle = g; c.fillRect(0, 0, W, H); const r = new RNG(9); c.fillStyle = '#FFFFFF'; for (let i = 0; i < 120; i++) { c.globalAlpha = r.f(0.25, 0.9); c.beginPath(); c.arc(r.f(0, W), r.f(0, H), r.f(0.8, 2.6), 0, TAU); c.fill(); } c.globalAlpha = 1; for (const [k, col] of [[1.12, T.c2], [1, '#F6F2FF']]) { c.save(); c.translate(W / 2, 40); c.scale(k, k); c.fillStyle = col; c.beginPath(); c.moveTo(-560, 20); c.quadraticCurveTo(-240, 210, 0, 560); c.quadraticCurveTo(240, 210, 560, 20); c.quadraticCurveTo(300, 330, 0, 640); c.quadraticCurveTo(-300, 330, -560, 20); c.fill(); c.restore(); }
  },
  (c, T) => { // 琵鷺：鹽田的夕陽
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#FF9BB8'); g.addColorStop(0.5, T.c1); g.addColorStop(1, T.dark); c.fillStyle = g; c.fillRect(0, 0, W, H); c.fillStyle = '#FFE3A8'; c.beginPath(); c.arc(W / 2, 330, 250, 0, TAU); c.fill(); c.fillStyle = T.dark; c.globalAlpha = 0.55; c.fillRect(0, 430, W, 250); c.globalAlpha = 0.8; c.fillStyle = '#FFC1D3'; for (let i = 0; i < 13; i++) { const y = 446 + i * 18, w = 300 + Math.sin(i * 1.7) * 150; c.fillRect(W / 2 - w / 2 + Math.sin(i * 2.3) * 40, y, w, 5); } c.globalAlpha = 1; c.strokeStyle = '#FFFFFF'; c.lineWidth = 9; c.lineCap = 'round'; for (const [x, y, s] of [[150, 130, 1.2], [300, 80, 0.8], [250, 210, 0.7], [1040, 120, 1.2], [900, 76, 0.8], [960, 214, 0.7]]) { c.beginPath(); c.moveTo(x - 62 * s, y - 14 * s); c.quadraticCurveTo(x - 24 * s, y - 34 * s, x, y); c.quadraticCurveTo(x + 24 * s, y - 34 * s, x + 62 * s, y - 14 * s); c.stroke(); }
  },
  (c, T) => { // 鬼頭刀：一層一層的海浪
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, T.c2); g.addColorStop(0.34, '#7FD66A'); g.addColorStop(0.36, T.c1); g.addColorStop(1, T.dark); c.fillStyle = g; c.fillRect(0, 0, W, H); const L = ['#38C7B4', T.c1, '#018578', '#04635C', T.dark]; L.forEach((col, k) => { const y0 = 210 + k * 98; c.fillStyle = col; c.beginPath(); c.moveTo(0, H); c.lineTo(0, y0); for (let x = 0; x <= W; x += 150) { c.quadraticCurveTo(x + 40 + (k % 2) * 20, y0 - 74, x + 100, y0 - 30); c.quadraticCurveTo(x + 118, y0 + 8, x + 150, y0); } c.lineTo(W, H); c.fill(); c.strokeStyle = '#E9FFF9'; c.globalAlpha = 0.5; c.lineWidth = 4; c.stroke(); c.globalAlpha = 1; });
  },
];
const tex = (w, h, fn) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; fn(cv.getContext('2d')); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export function boardArt(c, team) {
  const T = TEAMS[team]; ART[team](c, T); const pl = team === 3 ? '#15121F' : T.dark; // 中間字牌
  c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 24; c.shadowOffsetY = 7; c.fillStyle = '#FFFFFF'; c.beginPath(); c.roundRect(216, 24, 768, 232, 28); c.fill(); c.restore(); c.fillStyle = pl; c.beginPath(); c.roundRect(227, 35, 746, 210, 20); c.fill(); c.fillStyle = team === 3 ? T.c2 : T.c1; c.fillRect(227, 190, 746, 42);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#FFFFFF'; c.font = `900 136px ${FONT}`; c.fillText('單場 MVP', 600, 117, 690); c.font = `900 29px ${FONT}`; c.fillStyle = inkOn(team === 3 ? T.c2 : T.c1); c.fillText(`${T.full}　${GAME.league}`, 600, 212, 690);
  for (const x of [54, 950]) { c.save(); c.globalAlpha = 0.92; c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(x + 98, 420, 122, 0, TAU); c.fill(); c.restore(); drawLogo(c, team, x + 6, 326, 184); }
  c.fillStyle = '#FFFFFF'; c.fillRect(0, 588, W, 92); c.fillStyle = '#1D2833'; c.font = `900 38px ${FONT}`; for (let i = 0; i < 4; i++) c.fillText(SPONSORS[(team * 2 + i * 3) % SPONSORS.length], 150 + i * 300, 636, 270);
}
// 整組舞台：g 放進場景，用完 dispose
export class MvpStage {
  constructor(scene, team, home, texK) {
    const T = TEAMS[team], g = (this.g = new THREE.Group()), V = new VB(), light = team === 3 ? T.c2 : T.c1; this.scene = scene; this.team = team; g.position.set(0, 0, -9.4); this.y = 0.34;
    V.box(0, 0.17, 0.1, 6.0, 0.34, 2.9, '#2B3138', 0, '#B9C2CA'); V.box(0, 0.345, 0.1, 5.7, 0.012, 2.6, '#E9EDF0'); V.box(3.3, 0.085, 0.2, 0.6, 0.17, 1.3, '#59626B', 0, '#AEB7BF'); // 台面與側邊踏階
    for (const x of [-2.95, 2.95]) { V.rod([x, 0, -1.28], [x, 3.62, -1.28], 0.055, '#D5DADE', 6); V.rod([x, 0.03, -2.2], [x, 2.5, -1.3], 0.035, '#9AA4AC', 5); } V.rod([-2.95, 3.6, -1.28], [2.95, 3.6, -1.28], 0.055, '#D5DADE', 6);
    for (const s of [-1, 1]) { V.rod([s * 4.05, 0, -1.5], [s * 4.05, 3.05, -1.5], 0.04, '#D5DADE', 5); V.box(s * 4.05, 0.04, -1.5, 1.2, 0.08, 0.5, '#3A424A'); } g.add(V.mesh());
    const lit = (t) => new THREE.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.34 }), put = (t, w, h, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit(t)); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; };
    put(tex(W, H, (c) => boardArt(c, team)), 5.75, 3.25, 0, 1.96, -1.2); put(tex(1024, 60, (c) => { c.fillStyle = light; c.fillRect(0, 0, 1024, 60); c.fillStyle = inkOn(light); c.font = `900 38px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i < 4; i++) c.fillText(i % 2 ? '單場 MVP' : T.full, 128 + i * 256, 31, 240); }), 6.0, 0.34, 0, 0.17, 1.556);
    const flag = tex(256, 620, (c) => { const q = c.createLinearGradient(0, 0, 0, 620); q.addColorStop(0, T.c1); q.addColorStop(1, T.dark); c.fillStyle = q; c.fillRect(0, 0, 256, 620); c.fillStyle = light; c.fillRect(0, 0, 256, 16); c.fillRect(0, 604, 256, 16); drawLogo(c, team, 38, 48, 180, { ring: '#FFFFFF' }); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#FFFFFF'; const s = [...T.nick], k = Math.min(108, 300 / s.length); c.font = `900 ${k}px ${FONT}`; s.forEach((ch, i) => c.fillText(ch, 128, 296 + i * k * 1.04)); c.font = `800 38px ${NUMF}`; c.fillText(T.en, 128, 576, 230); }); for (const s of [-1, 1]) put(flag, 1.16, 2.8, s * 4.05, 1.62, -1.46, 0);
    // 獎牌架：台上靠邊的大字板
    const V2 = new VB(); V2.rod([-2.1, 0.34, -0.72], [-2.1, 1.2, -0.72], 0.03, '#9AA4AC', 5); V2.box(-2.1, 0.36, -0.72, 0.5, 0.04, 0.4, '#3A424A'); g.add(V2.mesh()); put(tex(512, 320, (c) => { c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, 512, 320); c.fillStyle = light; c.fillRect(0, 0, 512, 74); c.fillRect(0, 300, 512, 20); c.fillStyle = inkOn(light); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 40px ${FONT}`; c.fillText(T.full, 256, 39); c.fillStyle = '#1D2833'; c.font = `900 76px ${FONT}`; c.fillText('單場 MVP', 256, 150, 470); c.font = `900 40px ${FONT}`; c.fillText('獎金', 256, 236); drawLogo(c, team, 40, 206, 80); drawLogo(c, team, 392, 206, 80); }), 1.3, 0.82, -2.1, 1.42, -0.68, 0.14);
    // 兩側啦啦隊
    const looks = [0, 1, 2, 3].map((i) => ({ skin: i % 3, hair: (i + team) % 4, hc: [0, 3, 1, 4][(i + team) % 4], eye: (i + team) % 6, brow: 1, mouth: 0, socks: 0, band: 2, h: 1, w: 1 })), sp = []; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) sp.push([s * (3.25 + (i % 2) * 1.05 + (i > 1 ? 0.5 : 0)), 0, i > 1 ? -0.35 : 0.85, 0]); this.girls = new Chorus('cheer', { team, home, spots: sp, looks, texK }); this.girls.group.scale.setScalar(1.13); this.girls.face(1); g.add(this.girls.group); scene.add(g);
  }
  update(dt, beat, style) { this.girls.update(dt, (o) => A.dance(style, beat, o)); }
  dispose() { this.scene.remove(this.g); this.girls.dispose(); this.g.traverse((o) => { o.geometry?.dispose?.(); o.material?.map?.dispose?.(); }); }
}
A.CLIPS.mvpdance = (t, o, v, a) => A.dance(a.style(), a.beat(), o);
// 頒獎的四個鏡頭；mk 建立球員、cam 設定鏡頭
export function mvpShots(v, pid, side, { mk, cam }) {
  const team = v.core.gs.sides[side].team; let S = null; const Z = -9.4, bt = () => v.beat, sty = () => (Math.floor(v.beat / 16) + team) % 4, H0 = 0.35, top = (x) => H0 * smooth(clamp((3.75 - x) / 0.7, 0, 1));
  const on = (x) => { if (S) return; S = new MvpStage(v.scene, team, side === 1, v.q > 0 ? 0.5 : 0.36); const a = (x.m = mk(v, pid, 5.6, Z + 0.25, -Math.PI / 2)); a.face(1); a.arg = { beat: bt, style: sty }; x.all = [a]; x.cf = 0; };
  const step = (x, dt) => { S.update(dt, v.beat, sty()); x.m.y = top(x.m.x); }, dance = (x) => { const a = x.m; a.r = Math.atan2(Math.sin(a.r), Math.cos(a.r)) * 0.86; a.x += (0 - a.x) * 0.1; a.pl.play('mvpdance', { blend: 0.25, arg: a.arg }); }, conf = () => v.confetti(team, 0, -9), port = () => v.port;
  return { shots: [
    { d: 4.4, cap: { k: 'mvp', side }, on: (x) => { on(x); v.cineLv = side ? 1 : 0.35; v.cineLvA = side ? 0.35 : 1; v.crowd.burst(side ? 0 : 1, 6); }, up: (t, dt, u, x, cut) => { const a = x.m; if (t > 0.2 && a.goTo(0, Z + 0.35, 2.5, dt, 0)) a.pl.play('wave', { blend: 0.2 }); step(x, dt); const e = smooth(u); cam(v, [lerp(3.6, 0.4, e), lerp(5.2, 2.3, e), lerp(5.4, 1.4, e)], [0, lerp(1.2, 1.5, e), Z], 42, 0.8, 60, cut); } },
    { d: 4.6, on: () => conf(), up: (t, dt, u, x, cut) => { dance(x); step(x, dt); const q = lerp(-0.42, 0.34, smooth(u)), k = port() ? 9.4 : 7.6; cam(v, [Math.sin(q) * k, lerp(1.5, 2.0, u), Z + Math.cos(q) * k], [0, 1.5, Z], 41, 0.74, 60, cut); } },
    { d: 3.4, cap: null, up: (t, dt, u, x, cut) => { dance(x); step(x, dt); const s = lerp(1.5, -0.7, smooth(u)); cam(v, [s, 1.35, Z + 4.4], [0.1, 1.72, Z + 0.3], 31, 0.5, 60, cut); } },
    { d: 3.4, up: (t, dt, u, x, cut) => { dance(x); step(x, dt); const e = smooth(u); cam(v, [lerp(-6.9, -5.0, e), 1.5, Z + lerp(3.4, 4.5, e)], [lerp(-1.6, -0.2, e), 1.35, Z + 0.4], 38, 0.62, 60, cut); } },
    { d: 3.6, on: () => { conf(); v.crowd.burst(side ? 0 : 1, 5); }, up: (t, dt, u, x, cut) => { if (t < 2.3) dance(x); else { x.m.face(1); x.m.pl.play('joy', { blend: 0.2 }); } step(x, dt); const e = smooth(u); cam(v, [0, lerp(1.7, 3.4, e), Z + lerp(6.4, 11.6, e)], [0, lerp(1.6, 1.4, e), Z], 44, 0.8, 60, cut); }, end: (x) => { x.all.forEach((a) => { a.y = 0; a.show(false); }); x.all = []; } },
  ], kill: () => { S?.dispose(); S = null; } };
}
