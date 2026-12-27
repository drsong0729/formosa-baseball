// 啦啦隊與應援團：同一動作的多名成員共用骨架，一次繪製
import * as THREE from '../vendor/three.module.min.js';
import { Chibi, bodyG, toon, outlineMat } from './chibi.js';
import { paintAtlas, AT, drawLogo } from './art.js';
import { VB } from './build.js';
import { TEAMS } from '../data.js';
import * as A from './anim.js';
import { RNG } from '../util.js';

function chorusGeo(kind, looks, spots, det = 0.62) { // 把 N 位成員合併，附上位移與貼圖偏移
  const list = spots.map((s, i) => ({ g: bodyG(kind, looks[i % looks.length], det), s, li: i % looks.length })); let nv = 0, ni = 0; for (const { g } of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const out = new THREE.BufferGeometry(), P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), F = new Float32Array(nv), SI = new Uint8Array(nv * 4), SW = new Float32Array(nv * 4), O = new Float32Array(nv * 4), I = new Uint32Array(ni); let v = 0, k = 0;
  for (const { g, s, li } of list) { const c = g.attributes.position.count; P.set(g.attributes.position.array, v * 3); N.set(g.attributes.normal.array, v * 3); SI.set(g.attributes.skinIndex.array, v * 4); SW.set(g.attributes.skinWeight.array, v * 4); F.set(g.attributes.aFace.array, v); const u = g.attributes.uv.array; for (let i = 0; i < c; i++) { U[(v + i) * 2] = (u[i * 2] + (li % 2)) / 2; U[(v + i) * 2 + 1] = (u[i * 2 + 1] + Math.floor(li / 2)) / 2; O.set([s[0], s[1], s[2], s[3] || 0], (v + i) * 4); } const ix = g.index.array; for (let i = 0; i < ix.length; i++) I[k + i] = ix[i] + v; v += c; k += ix.length; }
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.BufferAttribute(U, 2)); out.setAttribute('aFace', new THREE.BufferAttribute(F, 1)); out.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(SI, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); out.setAttribute('aOff', new THREE.BufferAttribute(O, 4)); out.setIndex(new THREE.BufferAttribute(I, 1)); return out;
}
const patch = (m, key) => { const old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old?.call(m, s, r); s.vertexShader = 'attribute vec4 aOff;\n' + s.vertexShader.replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n { float c0=cos(aOff.w),s0=sin(aOff.w); objectNormal=vec3(objectNormal.x*c0+objectNormal.z*s0,objectNormal.y,-objectNormal.x*s0+objectNormal.z*c0); }').replace('#include <project_vertex>', '{ float c0=cos(aOff.w),s0=sin(aOff.w); transformed=vec3(transformed.x*c0+transformed.z*s0,transformed.y,-transformed.x*s0+transformed.z*c0)+aOff.xyz; }\n#include <project_vertex>').replace('vMapUv.x += aFace * uFace * 0.1875', 'vMapUv.x += aFace * uFace * 0.09375'); }; m.customProgramCacheKey = () => key; return m; };
let outC = null; const outlineC = () => (outC ||= patch(outlineMat().clone(), 'outC'));

export class Chorus {
  constructor(kind, { team, home, spots, looks, texK = 0.5, outline = true }) {
    const cv = document.createElement('canvas'); cv.width = AT.W * texK * 2; cv.height = AT.H * texK * 2; const g = cv.getContext('2d'); looks.slice(0, 4).forEach((l, i) => g.drawImage(paintAtlas({ look: l, k: texK, kind, team, home, num: '', name: '' }), (i % 2) * AT.W * texK, Math.floor(i / 2) * AT.H * texK));
    const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.t = t; const geo = chorusGeo(kind, looks.slice(0, 4), spots); this.geo = geo;
    // 借用 Chibi 的骨架與姿勢邏輯
    this.ch = new Chibi({ look: looks[0], kind, team, home, texK: 0.06, outline: false, head: null, det: 0.62 }); const inner = this.ch.inner; inner.remove(this.ch.mesh); this.ch.mesh.geometry = geo; this.mat = patch(toon({ map: t }), 'chorus1'); this.ch.mat.dispose(); this.ch.mat = this.mat; const sm = new THREE.SkinnedMesh(geo, this.mat); sm.bind(this.ch.skel, new THREE.Matrix4()); sm.frustumCulled = false; inner.add(sm); if (outline) { const o = new THREE.SkinnedMesh(geo, outlineC()); o.bind(this.ch.skel, new THREE.Matrix4()); o.frustumCulled = false; inner.add(o); } inner.scale.set(1, 1, 1); this.group = this.ch.group; this.pl = new A.Player(this.ch);
  }
  update(dt, fn) { this.pl.update(dt, { fn }); }
  face(i) { this.ch.face(i); }
  dispose() { this.t.dispose(); this.geo.dispose(); this.mat.dispose(); this.ch.tex.dispose(); }
}
const fanLook = (rng, i) => ({ skin: rng.i(0, 2), hair: rng.pick([0, 1, 2, 4]), hc: rng.i(0, 3), eye: i, brow: i % 4, mouth: 0, beard: 0, glass: 0, black: 0, h: 1, w: 1, socks: 0, band: 2 });

// 一組應援：啦啦隊、團長、大鼓、小號、旗手
export class Squad {
  constructor(stage, team, { girls = 8, band = true, home = true, texK = 0.5, outline = true, scale = 1.12, seed = 1 } = {}) {
    const rng = new RNG(team * 77 + seed), T = TEAMS[team]; this.team = team; this.g = new THREE.Group(); this.g.position.set(stage.x, stage.y, stage.z); this.g.rotation.y = stage.ry; this.g.scale.setScalar(scale); this.parts = []; this.style = 0; this.lv = 0; this.t = rng.f(0, 5); this.k = 1;
    if (girls) { const sp = []; const n1 = Math.ceil(girls / 2); for (let i = 0; i < girls; i++) { const back = i >= n1, m = back ? girls - n1 : n1, j = back ? i - n1 : i; const c0 = j - (m - 1) / 2; sp.push([c0 * 1.62 + (band && !back ? Math.sign(c0 || 0.01) * 0.55 : 0), 0, back ? -0.7 : 0.25, 0]); }
      const looks = [0, 1, 2, 3].map((i) => ({ skin: i % 3, hair: (i + team) % 4, hc: [0, 3, 1, 4][(i + team) % 4], eye: (i + team) % 6, brow: 1, mouth: 0, socks: 0, band: 2, h: 1, w: 1 })); const c = new Chorus('cheer', { team, home, spots: sp, looks, texK, outline }); this.g.add(c.group); this.girls = c; c.face(1); this.parts.push(c); }
    if (band) { const bz = girls ? -2.35 : -0.4, by = girls ? 0.85 : 0; const looks = [0, 1, 2, 3].map((i) => fanLook(rng, i)); const mk = (spots) => { const c = new Chorus('fan', { team, home, spots, looks, texK: texK * 0.7, outline }); this.g.add(c.group); this.parts.push(c); return c; };
      this.lead = mk([[0, 0, girls ? 0.62 : 0.7, 0]]); this.lead.group.visible = true; this.drum = mk([[-2.1, by, bz, 0], [2.1, by, bz, 0]]); this.horn = mk([[-3.5, by, bz, 0.1], [-4.4, by, bz, 0.1], [3.5, by, bz, -0.1], [4.4, by, bz, -0.1]]); this.flagm = mk([[-5.6, by + 0.38, bz - 0.7, 0], [5.6, by + 0.38, bz - 0.7, 0]]);
      const V = new VB(); for (const s of [-1, 1]) { const x = s * 2.1; for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, b = ((i + 1) / 14) * 6.283, r = 0.36, z = bz + 0.52, y = by + 0.62; const P = (q, zz) => [x + Math.cos(q) * r, y + Math.sin(q) * r, zz]; V.quad(P(a, z - 0.24), P(b, z - 0.24), P(b, z + 0.24), P(a, z + 0.24), i % 2 ? T.c1 : T.c2); V.tri([x, y, z + 0.241], P(a, z + 0.241), P(b, z + 0.241), '#FBF7EE'); V.tri([x, y, z - 0.241], P(b, z - 0.241), P(a, z - 0.241), '#FBF7EE'); } V.rod([x - 0.24, by, bz + 0.52], [x - 0.1, by + 0.3, bz + 0.52], 0.03, '#C9CED2'); V.rod([x + 0.24, by, bz + 0.52], [x + 0.1, by + 0.3, bz + 0.52], 0.03, '#C9CED2'); } for (const [x, a] of [[-3.5, 0.1], [-4.4, 0.1], [3.5, -0.1], [4.4, -0.1]]) { const dx = Math.sin(a), dz = Math.cos(a), y = by + 1.13; V.rod([x + dx * 0.28, y, bz + dz * 0.28], [x + dx * 0.72, y + 0.05, bz + dz * 0.72], 0.028, '#F0C24A', 6); for (let i = 0; i < 8; i++) { const p = (i / 8) * 6.283, q = ((i + 1) / 8) * 6.283, R = 0.1; V.tri([x + dx * 0.68, y + 0.045, bz + dz * 0.68], [x + dx * 0.86 + Math.cos(p) * R, y + 0.07 + Math.sin(p) * R, bz + dz * 0.86], [x + dx * 0.86 + Math.cos(q) * R, y + 0.07 + Math.sin(q) * R, bz + dz * 0.86], '#FFD968'); V.tri([x + dx * 0.68, y + 0.045, bz + dz * 0.68], [x + dx * 0.86 + Math.cos(q) * R, y + 0.07 + Math.sin(q) * R, bz + dz * 0.86], [x + dx * 0.86 + Math.cos(p) * R, y + 0.07 + Math.sin(p) * R, bz + dz * 0.86], '#C9962A'); } } this.g.add(V.mesh()); this.flags = [-5.6, 5.6].map((x, i) => this.mkFlag(T, x, by + 0.38, bz - 0.7, i)); }
  }
  mkFlag(T, x, y, z, i) {
    const cv = document.createElement('canvas'); cv.width = 384; cv.height = 256; const c = cv.getContext('2d'), bg = i ? '#FFFFFF' : T.c1; c.fillStyle = bg; c.fillRect(0, 0, 384, 256); c.fillStyle = i ? T.c1 : T.c2 === '#1B1B22' || T.c2 === '#3A2416' ? '#FFFFFF' : T.c2; c.fillRect(0, 0, 384, 26); c.fillRect(0, 230, 384, 26); drawLogo(c, T.id, 104, 40, 176, { ring: i ? T.c2 : '#FFFFFF' }); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.PlaneGeometry(3.3, 2.2, 14, 5); g.translate(1.68, 3.1, 0); const u = { t: { value: 0 } }; const m = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.18 }); m.onBeforeCompile = (s) => { s.uniforms.uWt = u.t; s.vertexShader = 'uniform float uWt;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float w0=position.x/3.3; transformed.z+=sin(position.x*2.1-uWt*7.)*.24*w0+sin(position.x*1.1+position.y*.8-uWt*4.3)*.22*w0; transformed.y-=w0*w0*.22;'); }; m.customProgramCacheKey = () => 'flag'; const G = new THREE.Group(); G.position.set(x, y + 0.5, z + 0.26); const P = new VB(); P.rod([0, -0.4, 0], [0, 4.25, 0], 0.035, '#E9EDF0', 6); G.add(P.mesh()); G.add(new THREE.Mesh(g, m)); this.g.add(G); return { G, u };
  }
  // level 0 休息 0.5 小聲帶動 1 全力應援；beat 為全域拍點
  update(dt, beat, level) {
    this.t += dt; this.lv += (level - this.lv) * Math.min(1, dt * 3); const on = this.lv > 0.3, b = beat, bar = Math.floor(b / 16); if (this.girls) { this.girls.face(on || Math.floor(this.t / 2.5) % 3 ? 1 : 0); this.girls.update(dt, on ? (o) => A.dance((bar + this.team) % 4, b, o) : (o) => A.idleCheer(this.t, o)); }
    if (this.lead) { this.lead.face(on ? 1 : 0); this.lead.update(dt, on ? (o) => A.leader(b, o) : (o) => A.CLIPS.hands(this.t, o)); this.drum.update(dt, on ? (o) => A.drum(b, o, bar % 2) : (o) => A.drum(0.5, o)); this.horn.update(dt, on ? (o) => A.trumpet(b, o) : (o) => A.idleCheer(this.t, o)); this.flagm.update(dt, (o) => A.flag(on ? b * 0.5 : this.t * 0.25, o)); const a = Math.sin((on ? b * 0.5 : this.t * 0.25) * Math.PI / 2); for (const f of this.flags) { f.u.t.value = this.t; f.G.rotation.z = -a * (on ? 0.5 : 0.12); f.G.rotation.y = a * 0.35; } }
  }
  dispose() { for (const p of this.parts) p.dispose(); }
}
