// 啦啦隊與應援團：同一動作的多名成員共用骨架，一次繪製
import * as THREE from '../vendor/three.module.min.js';
import { Chibi, bodyG, toon } from './chibi.js';
import { paintAtlas, AT, drawLogo } from './art.js';
import { VB } from './build.js';
import { TEAMS } from '../data.js';
import * as A from './anim.js';
import { RNG } from '../util.js';

function chorusGeo(kind, looks, spots, det = 0.62) { // 把 N 位成員合併，附上位移與貼圖偏移
  const list = spots.map((s, i) => ({ g: bodyG(kind, looks[i % looks.length], det), s, li: i % looks.length })); let nv = 0, ni = 0; for (const { g } of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(nv * 3), N = new Int16Array(nv * 4), U = new Uint16Array(nv * 2), F = new Uint8Array(nv * 4), SI = new Uint8Array(nv * 4), SW = new Uint8Array(nv * 4), O = new Float32Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, k = 0;
  for (const { g, s, li } of list) { const A = g.attributes, c = A.position.count, u = A.uv.array, ix = g.index.array; P.set(A.position.array, v * 3); N.set(A.normal.array, v * 4); F.set(A.aFace.array, v * 4); SI.set(A.skinIndex.array, v * 4); SW.set(A.skinWeight.array, v * 4); for (let i = 0; i < c; i++) { U[(v + i) * 2] = (u[i * 2] + (li % 2) * 65535) / 2; U[(v + i) * 2 + 1] = (u[i * 2 + 1] + Math.floor(li / 2) * 65535) / 2; O.set([s[0], s[1], s[2], s[3] || 0], (v + i) * 4); } for (let i = 0; i < ix.length; i++) I[k + i] = ix[i] + v; v += c; k += ix.length; }
  const out = new THREE.BufferGeometry(), set = (n, a, k2, nm) => out.setAttribute(n, new THREE.BufferAttribute(a, k2, nm)); set('position', P, 3); set('normal', N, 4, true); set('uv', U, 2, true); set('aFace', F, 4); set('skinIndex', SI, 4); set('skinWeight', SW, 4, true); set('aOff', O, 4); out.setIndex(new THREE.BufferAttribute(I, 1)); return out;
}
const patch = (m, key, turn = null) => { const old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old?.call(m, s, r); s.uniforms.uTurn = turn || { value: 0 }; s.vertexShader = 'attribute vec4 aOff;\nuniform float uTurn;\n' + s.vertexShader.replace('/*skn*/', '{ float c0=cos(aOff.w+uTurn),s0=sin(aOff.w+uTurn); objectNormal=vec3(objectNormal.x*c0+objectNormal.z*s0,objectNormal.y,-objectNormal.x*s0+objectNormal.z*c0); }').replace('#include <project_vertex>', '{ float c0=cos(aOff.w+uTurn),s0=sin(aOff.w+uTurn); transformed=vec3(transformed.x*c0+transformed.z*s0,transformed.y,-transformed.x*s0+transformed.z*c0)+aOff.xyz; }\n#include <project_vertex>').replace('vMapUv.x += aFace * uFace * 0.1875', 'vMapUv.x += aFace * uFace * 0.09375'); }; m.customProgramCacheKey = () => key; return m; };

export class Chorus {
  constructor(kind, { team, home, spots, looks, texK = 0.5 }) {
    const cv = document.createElement('canvas'); cv.width = AT.W * texK * 2; cv.height = AT.H * texK * 2; const g = cv.getContext('2d'); looks.slice(0, 4).forEach((l, i) => g.drawImage(paintAtlas({ look: l, k: texK, kind, team, home, num: '', name: '' }), (i % 2) * AT.W * texK, Math.floor(i / 2) * AT.H * texK));
    const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.t = t; const geo = chorusGeo(kind, looks.slice(0, 4), spots); this.geo = geo; this.sph = new THREE.Sphere(); const bb = new THREE.Box3().setFromPoints(spots.map((s) => new THREE.Vector3(s[0], s[1] + 1, s[2]))); bb.getBoundingSphere(this.sph); this.sph.radius += 2;
    // 借用 Chibi 的骨架與姿勢邏輯
    this.ch = new Chibi({ look: looks[0], kind, team, home, texK: 0.06, outline: false, head: null, det: 0.62 }); const inner = this.ch.inner; inner.remove(this.ch.mesh); this.ch.mesh.geometry = geo; this.turn = { value: 0 }; this.mat = patch(toon({ map: t }), 'chorus1', this.turn); this.ch.mat.dispose(); this.ch.mat = this.mat; const sm = new THREE.SkinnedMesh(geo, this.mat); sm.bind(this.ch.skel, new THREE.Matrix4()); sm.boundingSphere = this.sph; inner.add(sm); inner.scale.set(1, 1, 1); this.group = this.ch.group; this.pl = new A.Player(this.ch);
  }
  update(dt, fn) { this.pl.update(dt, { fn }); }
  face(i) { this.ch.face(i); }
  dispose() { this.t.dispose(); this.geo.dispose(); this.mat.dispose(); this.ch.tex.dispose(); }
}
const fanLook = (rng, i) => ({ skin: rng.i(0, 2), hair: rng.pick([0, 1, 2, 4]), hc: rng.i(0, 3), eye: i, brow: i % 4, mouth: 0, beard: 0, glass: 0, black: 0, h: 1, w: 1, socks: 0, band: 2 });

// 一組應援：啦啦隊、團長、大鼓、小號、旗手
export class Squad {
  constructor(stage, team, { girls = 8, band = true, home = true, texK = 0.5, scale = 1.12, seed = 1 } = {}) {
    const rng = new RNG(team * 77 + seed), T = TEAMS[team]; this.team = team; this.g = new THREE.Group(); this.g.position.set(stage.x, stage.y, stage.z); this.g.rotation.y = stage.ry; this.g.scale.setScalar(scale); this.parts = []; this.style = 0; this.lv = 0; this.t = rng.f(0, 5); this.k = 1;
    if (girls) { const sp = []; const n1 = Math.ceil(girls / 2); for (let i = 0; i < girls; i++) { const back = i >= n1, m = back ? girls - n1 : n1, j = back ? i - n1 : i; const c0 = j - (m - 1) / 2; sp.push([c0 * 1.62 + (band && !back ? Math.sign(c0 || 0.01) * 0.55 : 0), 0, back ? -0.7 : 0.25, 0]); }
      const looks = [0, 1, 2, 3].map((i) => ({ skin: i % 3, hair: (i + team) % 4, hc: [0, 3, 1, 4][(i + team) % 4], eye: (i + team) % 6, brow: 1, mouth: 0, socks: 0, band: 2, h: 1, w: 1 })); const c = new Chorus('cheer', { team, home, spots: sp, looks, texK }); this.g.add(c.group); this.girls = c; c.face(1); this.parts.push(c); }
    if (band) { // 樂手與旗手站在看台的座位排上，每個人的腳都落在實際的階面；沒有後方看台的應援台就站在台面上
      const looks = [0, 1, 2, 3].map((i) => fanLook(rng, i)), mk = (spots) => { const c = new Chorus('fan', { team, home, spots, looks, texK: texK * 0.7 }); this.g.add(c.group); this.parts.push(c); return c; };
      const F = (x, row, flat) => (stage.foot && (girls || flat == null) ? stage.foot(x, row, scale) : [x, 0, flat ?? -1.2, 0]), D = [-2.1, 2.1].map((x) => F(x, 3, -0.4)), H = [-3.5, -4.4, 3.5, 4.4].map((x) => F(x, 3, -0.4)), G = [-5.6, 5.6].map((x) => F(x, girls ? 4 : 0));
      this.lead = mk([[0, 0, girls ? 0.62 : 0.7, 0]]); this.lead.group.visible = true; this.drum = mk(D); this.horn = mk(H.map(([x, y, z, r], i) => [x, y, z, r + (i < 2 ? 0.1 : -0.1)])); this.flagm = mk(G);
      const V = new VB(); for (const [X, Y, Z, a] of D) { const c = Math.cos(a), s = Math.sin(a), W = (x, y, z) => [X + x * c + z * s, Y + y, Z - x * s + z * c]; for (let i = 0; i < 14; i++) { const p = (i / 14) * 6.283, q = ((i + 1) / 14) * 6.283, r = 0.36, P = (t, z) => W(Math.cos(t) * r, 0.62 + Math.sin(t) * r, 0.52 + z); V.quad(P(p, -0.24), P(q, -0.24), P(q, 0.24), P(p, 0.24), i % 2 ? T.c1 : T.c2); V.tri(W(0, 0.62, 0.761), P(p, 0.241), P(q, 0.241), '#FBF7EE'); V.tri(W(0, 0.62, 0.279), P(q, -0.241), P(p, -0.241), '#FBF7EE'); } for (const m of [-1, 1]) V.rod(W(m * 0.24, 0, 0.52), W(m * 0.1, 0.3, 0.52), 0.03, '#C9CED2'); }
      H.forEach(([X, Y, Z, r0], i0) => { const a = r0 + (i0 < 2 ? 0.1 : -0.1), dx = Math.sin(a), dz = Math.cos(a), y = Y + 1.13; V.rod([X + dx * 0.28, y, Z + dz * 0.28], [X + dx * 0.72, y + 0.05, Z + dz * 0.72], 0.028, '#F0C24A', 6); for (let i = 0; i < 8; i++) { const R = 0.1, o = [X + dx * 0.68, y + 0.045, Z + dz * 0.68], P = (t) => [X + dx * 0.86 + Math.cos(t) * R, y + 0.07 + Math.sin(t) * R, Z + dz * 0.86], p = P((i / 8) * 6.283), q = P(((i + 1) / 8) * 6.283); V.tri(o, p, q, '#FFD968'); V.tri(o, q, p, '#C9962A'); } }); this.g.add(V.mesh()); this.flags = G.map(([x, y, z], i) => this.mkFlag(T, x, y, z, i)); }
  }
  mkFlag(T, x, y, z, i) {
    const cv = document.createElement('canvas'); cv.width = 384; cv.height = 256; const c = cv.getContext('2d'), bg = i ? '#FFFFFF' : T.c1; c.fillStyle = bg; c.fillRect(0, 0, 384, 256); c.fillStyle = i ? T.c1 : T.c2 === '#1B1B22' || T.c2 === '#3A2416' ? '#FFFFFF' : T.c2; c.fillRect(0, 0, 384, 26); c.fillRect(0, 230, 384, 26); drawLogo(c, T.id, 104, 40, 176, { ring: i ? T.c2 : '#FFFFFF' }); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.PlaneGeometry(3.3, 2.2, 14, 5); g.translate(1.68, 3.1, 0); const u = { t: { value: 0 } }; const m = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.18 }); m.onBeforeCompile = (s) => { s.uniforms.uWt = u.t; s.vertexShader = 'uniform float uWt;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float w0=position.x/3.3; transformed.z+=sin(position.x*2.1-uWt*7.)*.24*w0+sin(position.x*1.1+position.y*.8-uWt*4.3)*.22*w0; transformed.y-=w0*w0*.22;'); }; m.customProgramCacheKey = () => 'flag'; const G = new THREE.Group(); G.position.set(x, y + 0.5, z + 0.26); const P = new VB(); P.rod([0, -0.4, 0], [0, 4.25, 0], 0.035, '#E9EDF0', 6); G.add(P.mesh()); G.add(new THREE.Mesh(g, m)); this.g.add(G); return { G, u };
  }
  // 整隊換位置：依實際移動速度走路或小跑步，身體轉向前進方向；停下來再轉回正面接著跳
  move(x, z, ry, dt) {
    const g = this.g, M = (this.mv ||= { k: 0, ph: 0, v: 0, d: 0, first: true }), vx = (x - g.position.x) / Math.max(dt, 1e-3), vz = (z - g.position.z) / Math.max(dt, 1e-3), v = M.first || dt <= 0 ? 0 : Math.hypot(vx, vz); M.first = false; g.position.x = x; g.position.z = z; g.rotation.y = ry; if (v > 14) return;
    M.v += (v - M.v) * Math.min(1, dt * 14); const go = M.v > 0.35, a = Math.atan2(vx, vz) - ry, q = go ? Math.atan2(Math.sin(a - M.d), Math.cos(a - M.d)) : -Math.atan2(Math.sin(M.d), Math.cos(M.d)); M.d += q * (1 - Math.exp(-(go ? 12 : 8) * dt)); M.k += ((go ? 1 : 0) - M.k) * (1 - Math.exp(-10 * dt)); if (this.girls) this.girls.turn.value = M.d; const w = M.v / 1.25; M.ph += dt * (w < 1.9 ? 2.6 + w * 3.3 : 5 + w * 1.5);
  }
  // level 0 休息 0.5 小聲帶動 1 全力應援；beat 為全域拍點
  // vis：這個方向有沒有在鏡頭裡，沒有就只走時間，不算動作
  update(dt, beat, level, vis = true) {
    this.t += dt; this.lv += (level - this.lv) * Math.min(1, dt * 3); if (this.girls && !this.mv) { const w = this.back ? Math.PI : 0, u = this.girls.turn; u.value += (w - u.value) * Math.min(1, dt * 5); if (this.lead) this.lead.turn.value = u.value; } /* 髮香區的視角：轉過來面對看台 */ if (!vis) return; const on = this.lv > 0.3, b = beat, bar = Math.floor(b / 16); if (this.girls) { this.girls.face(on || Math.floor(this.t / 2.5) % 3 ? 1 : 0); const M = this.mv, fn = on ? (o) => A.dance((bar + this.team) % 4, b, o) : (o) => A.idleCheer(this.t, o); this.girls.update(dt, M && M.k > 0.01 ? (o) => { fn(o); const q = (this.tmp ||= new Float32Array(o.length)); if (M.v / 1.25 < 1.9) A.CLIPS.walk(M.ph, q); else A.CLIPS.run(M.ph, q, Math.min(7, 2.4 + M.v)); for (let i = 0; i < o.length; i++) o[i] += (q[i] - o[i]) * M.k; } : fn); }
    if (this.lead) { this.lead.face(on ? 1 : 0); this.lead.update(dt, on ? (o) => A.leader(b, o) : (o) => A.CLIPS.hands(this.t, o)); this.drum.update(dt, on ? (o) => A.drum(b, o, bar % 2) : (o) => A.drum(0.5, o)); this.horn.update(dt, on ? (o) => A.trumpet(b, o) : (o) => A.idleCheer(this.t, o)); this.flagm.update(dt, (o) => A.flag(on ? b * 0.5 : this.t * 0.25, o)); const a = Math.sin((on ? b * 0.5 : this.t * 0.25) * Math.PI / 2); for (const f of this.flags) { f.u.t.value = this.t; f.G.rotation.z = -a * (on ? 0.5 : 0.12); f.G.rotation.y = a * 0.35; } }
  }
  dispose() { for (const p of this.parts) p.dispose(); }
}
