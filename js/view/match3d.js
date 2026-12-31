// 3D 比賽畫面：場景、鏡頭、打擊與投球輔助圖形、開場與賽後儀式、重播
import { pocket } from './glove.js';
import { Atmos, envAt } from './env.js';
import { Rain } from './rain.js';
import { Dust } from './dust.js';
import * as THREE from '../vendor/three.module.min.js';
import { Stadium, SKY } from './stadium.js';
import { Crowd } from './crowd.js';
import { Squad } from './squad.js';
import { Bench } from './bench.js';
import { Director } from './tv.js';
import { seatCam, seatName } from './seats.js';
import { P as PW } from '../ui/power.js';
import { Cast, CS, angLerp, hitOf, solveSwing } from './actors.js';
import { zoneOf, zoneCol, cellAt } from '../league/zone.js';
import { shared } from './chibi.js';
import { prepLod } from './chibi.js';
import { fpCam, fpLook, fpOff, fpWin } from './fp.js';
import './tune.js';

import * as A from './anim.js';
import { plan, planLen, FPS } from './replay.js';
import { Wear } from './wear.js';
import { Strays, outCam } from './stray.js';
import { ZONE, PLATE_Z, BASES, RUBBER, D, polar, pathPos, moundY } from '../match/field.js';
import { PITCHES, TEAMS } from '../data.js';
import { clamp, damp, lerp, mix, smooth, rad, RNG } from '../util.js';

const V3 = THREE.Vector3, ARM = [3, 4, 5, 6, 7, 8], Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(); const armQ = (ch) => { const o = []; for (const i of ARM) ch.bones[i].quaternion.toArray(o, o.length); if (ch.glove) ch.glove.quaternion.toArray(o, 24); return o; }, armSet = (ch, p, q, k) => { ARM.forEach((n, i) => ch.bones[n].quaternion.copy(Q1.fromArray(p, i * 4).slerp(Q2.fromArray(q, i * 4), k))); if (ch.glove && p.length > 24) ch.glove.quaternion.copy(Q1.fromArray(p, 24).slerp(q.length > 24 ? Q2.fromArray(q, 24) : Q1, k)); }; const tick = () => new Promise((r) => setTimeout(r, 0));
export const QUAL = { 0: { px: 1, crowd: 1100, low: 900, walk: 22, tex: 0.36, out: false, det: 0.62, sh: 0 }, 1: { px: 1.5, crowd: 2600, low: 3200, walk: 48, tex: 0.5, out: true, det: 0.8, sh: 0 }, 2: { px: 2, crowd: 3600, low: 6400, walk: 80, tex: 0.62, out: true, det: 1, sh: 1 } };

// 棒球真實半徑約 3.68 公分；太遠時只保證畫面上看得到的最小尺寸
const BALL = 0.0368, BALL_PX = 2.2;
const FP = new THREE.Vector3(), LODPX = [[300, 80], [260, 64], [230, 56]], FRU = new THREE.Frustum(), PMX = new THREE.Matrix4(), SPH = new THREE.Sphere();
let RDR = null;
export function renderer(canvas, q) {
  if (RDR && RDR.domElement === canvas) return RDR; RDR = new THREE.WebGLRenderer({ canvas, antialias: q > 0, powerPreference: q > 1 && PW.chg !== false ? 'high-performance' : 'default' }); RDR.outputColorSpace = THREE.SRGBColorSpace; RDR.shadowMap.enabled = true; RDR.shadowMap.type = THREE.PCFSoftShadowMap; return RDR;
}

export class Match3D {
  constructor({ canvas, core, get, time = 'night', q = 1, retired = [], fill = 0.75, playoff = false }) {
    this.core = core; this.get = get; this.q = q; this.Q = QUAL[q]; this.time = time; this.playoff = playoff; this.fill = fill; this.retired = retired;
    this.r = renderer(canvas, q); this.r.shadowMap.enabled = !!this.Q.sh; this.clip = [0, 1].map(() => new THREE.Plane(new V3(0, 1, 0), 1e5)); this.r.localClippingEnabled = false; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(32, 16 / 9, 0.3, 1700); this.cp = new V3(0, 30, 60); this.cl = new V3(0, 0, -30); this.fov = 40; this.tp = this.cp.clone(); this.tl = this.cl.clone(); this.tf = 40; this.ck = 6; this.mode = ''; this.shake = 0; this.beat = 0; this.t = 0; this.pxs = Math.min(devicePixelRatio || 1, this.Q.px); this.resize(); this.rng = new RNG(9); this.fx = []; this.marks = []; this.rec = []; this.recOn = true;
  }
  async load(prog = () => {}) {
    const c = this.core, gs = c.gs, [aw, hm] = gs.sides.map((s) => s.team); this.home = hm; this.away = aw; prog(0.05, '整理場地'); await tick();
    this.st = new Stadium(c.park, c.F, { time: this.time, q: this.q, home: hm, away: aw, retired: this.retired }); this.scene.add(this.st.g); c.F.env = this.st.solid(); this.st.g.children.forEach((g, i) => { if (i) g.traverse((o) => { for (const m of [].concat(o.material || [])) if (!m.isShaderMaterial) m.clippingPlanes = this.clip; }); }); const S = SKY.dome, out = this.st.time !== 'dome'; if (out) { this.at = new Atmos(this.scene, this.st); this.wm = c.wmin(); } else { this.scene.fog = new THREE.Fog(S.fog, 200, 900); this.scene.background = new THREE.Color(S.hor); shared.rim.value = S.rim; }
    if (!out) this.scene.add(new THREE.HemisphereLight(S.hs, S.hg, S.hi)); const sun = (this.sun = out ? this.at.sun : new THREE.DirectionalLight(S.sun, S.si)); this.sd = out ? this.at.dir : new V3(...S.sd).normalize(); sun.position.copy(this.sd).multiplyScalar(90); if (!out) this.scene.add(sun, sun.target); if (this.Q.sh) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.near = 10; sun.shadow.camera.far = 220; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; this.shR = 0; }
    prog(0.3, '觀眾進場'); await tick(); this.crowd = new Crowd(this.st, { home: hm, away: aw, fill: this.fill, max: this.Q.crowd, low: this.Q.low, walk: this.Q.walk, q: this.q }); if (this.seat) { this.crowd.u.uNr.value = 2.3; if (this.st.netP) this.st.netP.visible = false; } this.scene.add(this.crowd.mesh); if (out) { this.rain = new Rain(this.scene, this.q); this.sky(0, true); }
    prog(0.42, '應援團就位'); await tick(); const o = { texK: this.q > 0 ? 0.5 : 0.36, outline: this.Q.out }; this.sq = [new Squad(this.st.stage.R, hm, { girls: this.q ? 8 : 6, ...o }), new Squad(this.st.stage.L, aw, { girls: this.q ? 8 : 6, home: false, ...o }), new Squad(this.st.stage.A, aw, { girls: 0, home: false, ...o })]; /* 一壘側主隊、三壘側客隊 */ for (const s of this.sq) { this.scene.add(s.g); await tick(); }
    this.cast = new Cast(this.scene, c, { get: this.get, texK: this.Q.tex, outline: this.Q.out, shadow: !!this.Q.sh, det: this.Q.det }); this.cast.onMask = (x, z) => this.puff(x, z, 4); this.cast.dugPos = (sd) => this.st.dug[sd === 1 ? 'R' : 'L'].ex; this.cast.onWipe = (a) => { const s = a.lefty ? -1 : 1, c = Math.cos(a.r), q = Math.sin(a.r); this.dust.puff(a.x - s * 0.34 * c + 0.35 * q, a.y + 1.5, a.z + s * 0.34 * q + 0.35 * c, 4, '#DDF2FF', 0.22); }; /* 甩掉汗水 */ const L = this.cast.preload(); for (let i = 0; i < L.length; i++) { this.cast.make(...L[i]); if (i % 3 === 2) { prog(0.5 + (0.4 * i) / L.length, '球員熱身'); await tick(); } }
    { const [d, g] = this.st.tone; shared.clay.value.set(mix(d, '#6B3A1E', 0.22)); shared.turf.value.set(mix(mix(g, '#5A4A26', 0.45), '#20260F', 0.12)); } // 髒污的顏色跟著球場的紅土與草皮
    { const B = (this.bench = this.cast.bench = new Bench({ scene: this.scene, core: c, st: this.st, cast: this.cast, q: this.q, home: hm, away: aw, vis: (x, y, z, r) => { SPH.center.set(x, y, z); SPH.radius = r; return FRU.intersectsSphere(SPH); } })); for (const s of [0, 1]) for (const p of B.who(s)) { this.cast.make(p); await tick(); } B.onSpray = (h, p) => this.dust.add(lerp(h.x, p.x, 0.2), lerp(h.y, p.y, 0.2), lerp(h.z, p.z, 0.2), (p.x - h.x) * 2.4, (p.y - h.y) * 2.4 + 0.1, (p.z - h.z) * 2.4, '#FFFFFF', 0.03, 0.17, 0.42, 0.42, 0.1); B.onDrop = () => this.onDrop?.(); }
    if (c.ctl.mode === 'watch') this.tv = new Director(this); this.str = new Strays(this); this.wear = new Wear(this.st.gu);
    this.crew(); this.overlay(); this.ballM(); prog(0.94, '調整鏡頭'); await tick(); this.bindCore(); this.board(); this.setCam('intro', true); this.r.compile(this.scene, this.cam); if (c.ctl.mode !== 'watch') { const M = new Set(); this.warmL = []; this.st.g.traverse((o) => { if (o.material?.clippingPlanes && !M.has(o.material)) { M.add(o.material); this.warmL.push(o); } }); } prog(1, '完成');
  }
  // 裁判、壘上指導教練
  crew() {
    const lk = (s, h) => ({ skin: s % 4, hair: h, hc: 0, eye: s, brow: 1, mouth: 1, beard: s === 1 ? 2 : 0, glass: s === 2 ? 1 : 0, black: 0, h: 1.02, w: 1.05, socks: 0, band: 1 }); const U = (k, x, z, r, kind = 'ump', s = 0) => { const a = this.cast.extra('x_u' + k, { look: lk(s, s % 3), kind, team: this.home, home: true, head: 'cap' }); a.keep = true; a.gear('field'); a.setPos(x, z, r); a.hx = x; a.hz = z; a.hr = r; return a; };
    this.ump = { C: U('C', 0.28, 2.75, Math.PI, 'pump', 0), 1: U(1, 23.4, -25, Math.atan2(-23, 5), 'ump', 1), 2: U(2, -7.5, -46.5, Math.atan2(7, 30), 'ump', 2), 3: U(3, -23.4, -25, Math.atan2(23, 5), 'ump', 3) }; this.uact = {};
    const ck = (k, x, z, r, t, s) => { const a = this.cast.extra('x_c' + k, { look: { ...lk(s, 1), beard: s % 2 }, kind: 'player', team: t, home: t === this.home, num: 70 + s * 7, name: '', head: 'cap' }); a.keep = true; a.gear('cap'); a.setPos(x, z, r); return a; }; this.coach = { a1: ck('a1', 25.8, -17.2, -1.9, this.away, 1), a3: ck('a3', -25.8, -17.2, 1.9, this.away, 2), h1: ck('h1', 25.8, -17.2, -1.9, this.home, 3), h3: ck('h3', -25.8, -17.2, 1.9, this.home, 4) }; this.sideShow();
  }
  sideShow() { const b = this.core.gs.bat; this.coach.a1.show(b === 0); this.coach.a3.show(b === 0); this.coach.h1.show(b === 1); this.coach.h3.show(b === 1); }
  call(who, name, sec) { const a = this.ump[who]; if (!a) return; this.uact[who] = { n: name, t: sec }; a.pl.play(name, { restart: true, blend: 0.08 }); }
  // ── 球與輔助圖形 ────────────────────────────
  ballM() {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 128, 64); g.strokeStyle = '#D8232A'; g.lineWidth = 3.4; for (const o of [0, 64]) { g.beginPath(); for (let x = 0; x <= 64; x += 4) { const y = 32 + Math.sin((x / 64) * Math.PI) * (o ? -22 : 22); x ? g.lineTo(x + o, y) : g.moveTo(x + o, y); } g.stroke(); } const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; this.b = new THREE.Mesh(new THREE.SphereGeometry(BALL, 16, 12), new THREE.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveIntensity: 0.34 })); this.scene.add(this.b);
    const n = 18, tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); tg.setAttribute('a', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n * 2 }, (_, i) => 1 - Math.floor(i / 2) / (n - 1))), 1)); const ix = []; for (let i = 0; i < n - 1; i++) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } tg.setIndex(ix); this.trail = new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color('#ffffff') }, o: { value: 0.5 } }, vertexShader: 'attribute float a; varying float v; void main(){v=a; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v; uniform vec3 c; uniform float o; void main(){gl_FragColor=vec4(c,v*v*o);}' })); this.trail.frustumCulled = false; this.scene.add(this.trail); this.tpts = Array.from({ length: n }, () => new V3()); this.tn = n;
    this.bsh = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.4, depthWrite: false })); this.scene.add(this.bsh);
    const rg = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2); this.land = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: '#FFD21F', transparent: true, opacity: 0.85, depthWrite: false })); this.land.position.y = 0.05; this.land.visible = false; this.scene.add(this.land); this.meR = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#38E07B', transparent: true, opacity: 0.9, depthWrite: false })); this.meR.position.y = 0.045; this.meR.visible = false; this.scene.add(this.meR);
    this.bv = new V3(); this.mkBag(); this.dust = new Dust(this.scene, this.q, this.core.F);
    const cN = 260, cg = new THREE.PlaneGeometry(0.34, 0.2); this.conf = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), cN); this.conf.frustumCulled = false; this.conf.visible = false; this.scene.add(this.conf); this.cfT = 0;
  }
  // 止滑粉袋：平常躺在投手丘後方；投手用的時候跟著手、拋接、再丟回地上
  mkBag() {
    const m = (this.bag = new THREE.Group()), w = new THREE.MeshLambertMaterial({ color: '#F6F3EA', emissive: '#7d7a70' }), a = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), w), k = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.03, 0.06, 10), w), t = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.009, 6, 12), new THREE.MeshLambertMaterial({ color: '#C62828' })); a.scale.set(1, 0.62, 1); k.position.y = 0.075; t.rotation.x = Math.PI / 2; t.position.y = 0.052; m.add(a, k, t); this.scene.add(m);
  }
  bagUpdate(dt) {
    const c = this.core, R = c.ros, m = this.bag, b = c.bagP; if (!m) return; const rest = (x, z) => { m.position.set(x, moundY(x, z) + 0.055, z); m.rotation.set(0.12, x * 9, 0.1); }; const p = c.f?.P, a = p && this.cast.map.get(p.pid + 'player');
    if (!R || !a?.vis || R.ph === 'go' || (R.ph === 'pick' && R.t < 0.34)) { rest(b[0], b[1]); return; }
    const bn = a.ch.bones[a.lefty ? 5 : 8]; bn.updateWorldMatrix(true, false); const h = this.bv.set(0, -0.1, 0.05).applyMatrix4(bn.matrixWorld);
    if (R.ph === 'pick') { m.position.copy(h); return; }
    if (R.ph === 'toss') { const q = (R.t % 0.5) / 0.5, u = clamp((q - 0.12) / 0.72, 0, 1), y = 4 * u * (1 - u) * 0.34; m.position.set(h.x, h.y + 0.05 + y, h.z); m.rotation.x += dt * (y > 0.01 ? 9 : 0); if (q < 0.1 && this.bq > 0.5) this.powder(h.x, h.y, h.z, 3); this.bq = q; return; }
    const u = (R.t - 0.26) / 0.3; if (u < 0) { m.position.copy(h); this.bs = null; return; } const e = R.to || b; this.bs ||= { x: h.x, y: h.y, z: h.z }; const s = this.bs, y1 = moundY(e[0], e[1]) + 0.055, k = Math.min(1, u); if (u < 1) { m.position.set(lerp(s.x, e[0], k), lerp(s.y, y1, k * k), lerp(s.z, e[1], k)); m.rotation.x += dt * 10; this.bd = false; } else { rest(e[0], e[1]); if (!this.bd) { this.bd = true; this.powder(e[0], y1, e[1], 6); } }
  }
  // 剛用過止滑粉：出手時手指彈出白色粉霧，球後面也拖著一小段；k 1→0 逐球變淡
  chalkPuff(e, k) { k *= 1 - 0.7 * clamp((this.core.wet || 0) / 0.6, 0, 1); this.chK = k; this.chT = 0; if (k < 0.05) return; const R = () => Math.random() - 0.5, n = Math.round(3 + 21 * k), z = RUBBER + 1.95; for (let i = 0; i < n; i++) { const f = i / n; this.dust.add(e.x0 + R() * 0.14, e.y0 + R() * 0.14, z + 0.1 + f * 0.5, R() * (0.8 + 2.4 * k), 0.2 + R() * (0.6 + 1.6 * k), 0.8 + f * (1.5 + 3 * k), '#FFFFFF', 0.07, (0.14 + 0.62 * k) * (0.6 + Math.random() * 0.6), 0.45 + 1.1 * k * (0.6 + Math.random() * 0.6), 0.22 + 0.6 * k, 0.2); } }
  chalkTrail(dt) { if (!(this.chK >= 0.05) || this.core.ball.mode !== 'pitch') return; this.chT += dt; const L = 0.06 + 0.16 * this.chK; if (this.chT > L) { this.chK = 0; return; } const p = this.tpts[0], q = this.tpts[1]; for (let i = 0; i < 2; i++) { const u = Math.random(); this.dust.add(lerp(p.x, q.x, u), lerp(p.y, q.y, u), lerp(p.z, q.z, u), (Math.random() - 0.5) * 0.4, 0.15, 1.5, '#FFFFFF', 0.05, 0.1 + 0.14 * this.chK, 0.35 + 0.25 * this.chK, 0.5 * this.chK * (1 - this.chT / L), 0.2); } }
  powder(x, y, z, n) { this.dust.puff(x, y, z, n, '#FFFFFF', 0.45); }
  puff(x, z, n = 5, c = '#C98E66') { const g = !this.core.F.isDirt(x, z), wet = this.core.wet || 0; if (wet > 0.45) this.dust.burst(x, z, 0, 0, Math.ceil(n * 0.7), wet, 0.6); else this.dust.puff(x, 0.08, z, n, g && c === '#C98E66' ? '#8DB267' : c); }
  // 滑壘、撲壘、撲接：看身體實際滑動的速度揚塵，直播與重播共用
  skid(a, k, x, z, r, dt) {
    const S = (a.sk ||= { t: -1, x, z, v: 0 }); if (!k || dt <= 0) { S.t = -1; S.x = x; S.z = z; S.v = 0; return; } if (S.t < 0) { S.t = 0; S.x = x; S.z = z; S.v = 0; S.pk = 0; S.b = 0; }
    const vx = (x - S.x) / dt, vz = (z - S.z) / dt, v = Math.hypot(vx, vz), t0 = S.t; S.x = x; S.z = z; if (v > 14) return; S.t += dt; S.v = damp(S.v, v, 18, dt); S.pk = Math.max(S.pk, S.v); const head = k === 'dive', hit = head ? 0.17 : 0.1, dx = Math.sin(r), dz = Math.cos(r), f = head ? 0.75 : -0.1, wet = this.core.wet || 0, D = this.dust;
    const sh = head ? Math.min(1, S.t / 0.16) * 0.62 : -0.12; a.sh.position.x = x + dx * sh; a.sh.position.z = z + dz * sh; /* 影子跟著趴下的身體往前移 */
    if (t0 < hit && S.t >= hit && !this.replay && a.pid != null) { const dt0 = this.core.F.isDirt(x + dx * f, z + dz * f), m = (0.85 + Math.random() * 0.35) * (1 + wet * 0.5) * (dt0 ? 1 : /art|dome/.test(this.core.park.turf) ? 0.4 : 0.85); this.cast.dirty(a.pid, head ? [0.5 * m, 0.42 * m, 0, 0] : [0, 0.08 * m, 0.55 * m, 0.45 * m], dt0); }
    if (t0 < hit && S.t >= hit) D.burst(x + dx * f, z + dz * f, dx, dz, this.q ? 22 : 11, wet, 1.15);
    if (S.t >= hit * 0.7 && S.t < 1.05 && S.v > 0.8) D.slide(x + dx * (f + 0.25), z + dz * (f + 0.25), v > 0.5 ? vx : dx * S.v, v > 0.5 ? vz : dz * S.v, dt, wet, head);
    if (!S.b && S.t > hit && S.pk > 2.6 && S.v < 1.3) { S.b = 1; D.burst(x + dx * (head ? 0.9 : 0.6), z + dz * (head ? 0.9 : 0.6), dx * 0.8, dz * 0.8, this.q ? 18 : 9, wet, 1.2); }
  }
  confetti(team, x = 0, z = -30) { const T = TEAMS[team], cs = [T.c1, T.c2, '#FFFFFF', '#FFD21F'].map((c) => new THREE.Color(c)); this.cf = Array.from({ length: this.conf.count }, (_, i) => { this.conf.setColorAt(i, cs[i % 4]); return { x: x + (Math.random() - 0.5) * 60, y: 16 + Math.random() * 22, z: z + (Math.random() - 0.5) * 60, r: Math.random() * 6, s: 1 + Math.random(), p: Math.random() * 6 }; }); this.conf.instanceColor.needsUpdate = true; this.conf.visible = true; this.cfT = 9; }
  overlay() {
    const G = (this.ov = new THREE.Group()); G.position.z = PLATE_Z; this.scene.add(G); const lm = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, depthWrite: false }); this.bars = []; const bar = (x, y, w, h, m) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, y, 0); q.renderOrder = 20; G.add(q); q.vt = w < h; this.bars.push(q); return q; };
    const { hw, y0, y1 } = ZONE, W = hw * 2, H = y1 - y0, a = lm('#FFFFFF', 0.9), b = lm('#FFFFFF', 0.34), t = 0.014; this.zm = [a, b]; bar(0, y0, W + t, t, a); bar(0, y1, W + t, t, a); bar(-hw, y0 + H / 2, t, H, a); bar(hw, y0 + H / 2, t, H, a); for (const i of [1, 2]) { bar(-hw + (W * i) / 3, y0 + H / 2, t * 0.6, H, b); bar(0, y0 + (H * i) / 3, W, t * 0.6, b); }
    // 冷熱區：自己投球或配球時，把打者的冷熱區直接鋪在好球帶上
    this.hz = new THREE.Group(); G.add(this.hz); for (let i = 0; i < 9; i++) { const [x, y] = cellAt(i), q = new THREE.Mesh(new THREE.PlaneGeometry(W / 3 - 0.012, H / 3 - 0.012), lm('#FFFFFF', 0)); q.position.set(x, y, -0.002); q.renderOrder = 18; this.hz.add(q); }
    this.sgR = new THREE.Mesh(new THREE.RingGeometry(0.052, 0.066, 4), lm('#FFFFFF', 0.95)); this.sgR.renderOrder = 22; G.add(this.sgR);
    // 打擊游標
    const pc = (this.pci = new THREE.Group()); G.add(pc); const ring = (r0, r1, c, o, seg = 44) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, seg), lm(c, o)); m.renderOrder = 22; return m; }; this.pciA = ring(0.93, 1, '#FFD21F', 0.95); this.pciB = ring(0.4, 0.46, '#FFD21F', 0.75); const dot = new THREE.Mesh(new THREE.CircleGeometry(0.014, 14), lm('#FFFFFF', 0.95)); dot.renderOrder = 23; pc.add(this.pciA, this.pciB, dot);
    // 進壘點提示與投球目標
    this.mark = new THREE.Group(); G.add(this.mark); this.mkO = ring(0.88, 1, '#FF5A4E', 0.95); this.mkI = new THREE.Mesh(new THREE.CircleGeometry(1, 24), lm('#FF5A4E', 0.35)); this.mkI.renderOrder = 21; this.mkD = new THREE.Mesh(new THREE.CircleGeometry(BALL, 18), lm('#FFFFFF', 1)); this.mkD.renderOrder = 23; this.mkT = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.02), lm('#FFFFFF', 0.55)); this.mkT.renderOrder = 21; this.mkT.visible = false; G.add(this.mkT); this.mark.add(this.mkO, this.mkI, this.mkD); this.mark.visible = false;
    this.tgt = new THREE.Group(); G.add(this.tgt); this.tgA = ring(0.86, 1, '#38E07B', 0.95); this.tgM = ring(0.93, 1, '#FFFFFF', 0.95); this.tgD = new THREE.Mesh(new THREE.CircleGeometry(0.018, 14), lm('#38E07B', 1)); this.tgD.renderOrder = 23; this.tgt.add(this.tgA, this.tgM, this.tgD); this.brk = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.014), lm('#FFFFFF', 0.7)); this.brk.renderOrder = 21; G.add(this.brk); this.last = new THREE.Group(); G.add(this.last); this.ov.visible = false;
  }
  // 打者換人或有新數據時更新冷熱區顏色
  heat() {
    const c = this.core, o = c.gs.batter(), z = c.gs.box[o.pid]?.z, k = o.pid + '_' + (z ? z.reduce((a, b) => a + b, 0) : 0); if (k === this.hzk) return; this.hzk = k; const Z = zoneOf(this.get(o.pid), z);
    this.hz.children.forEach((q, i) => { const m = /rgba\((\d+),(\d+),(\d+),([\d.]+)\)/.exec(zoneCol(Z[i].avg)); q.visible = !!m; if (m) { q.material.color.setRGB(m[1] / 255, m[2] / 255, m[3] / 255, THREE.SRGBColorSpace); q.material.opacity = +m[4] * 0.5; } });
  }
  showLast() { // 最近進壘點
    const L = this.last; while (L.children.length) { const c = L.children.pop(); c.geometry.dispose(); c.material.dispose(); L.remove(c); } const r = this.core.recent.slice(-1); const col = { K: '#FFD21F', S: '#FF8A3D', B: '#3FD06C', F: '#FFFFFF', H: '#FF4B6E' }; for (const p of r) for (const [g, c, o, z] of [[new THREE.CircleGeometry(0.074, 28), '#0E1B2C', 0.75, 24], [new THREE.RingGeometry(0.05, 0.07, 28), col[p.r], 1, 25], [new THREE.CircleGeometry(BALL, 20), '#FFFFFF', 1, 26]]) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, depthWrite: false })); m.position.set(p.x, p.y, 0); m.renderOrder = z; L.add(m); } this.lastT0 = this.t;
  }
  // ── 核心事件 ───────────────────────────────
  bindCore() {
    this.off = this.core.on((t, d) => {
      const c = this.core, gs = c.gs, bt = gs.bat === 1 ? 0 : 1, ft = 1 - bt; // 觀眾 side：0 主 1 客
      if (t === 'hit' && d.fair !== undefined) { this.touchPt(d); this.stamp('hit', { d }); } else if (t === 'out' || t === 'field' || t === 'run' || t === 'throw' || t === 'recv' || t === 'land') this.stamp(t, d); if (t === 'pickoff') this.recReset(); if (t === 'play') this.cast.code = d.code; if (t === 'batter') this.cast.code = null;
      if (t === 'half') { this.sideShow(); this.board(); } if (t === 'batter') { this.board(); this.setCam('auto'); this.last.clear?.(); }
      if (t === 'strike' || t === 'ball' || t === 'foul' || t === 'hit' || t === 'hbp') this.showLast();
      if (t === 'release' && !c.fast) { let B = null, K = null; for (const a of this.cast.map.values()) if (a.vis) { if (a.gm === 'bat' && Math.abs(a.x) < 1.8 && Math.abs(a.z) < 1.4) B = a; } K = this.cast.fielder('C'); this.wear.pitch(c.get(c.f.P.pid).throws === 'L', B?.x, B?.z, K ? K.z : 1.7); }
      if (t === 'windup') { this.setCam('pitch'); this.recReset(); } if (t === 'release') this.chalkPuff(c.exe, c.puffK || 0); if (t === 'release') for (const p of this.tpts) p.set(c.exe.x0, c.exe.y0, RUBBER + 1.95);
      if (t === 'strike') { this.call('C', d.k && !d.drop ? 'uk3' : 'uk', d.k ? 1.6 : 1.1); this.board(); if (d.k && !d.drop) { this.st.setRibbon('三振！', gs.sides[gs.fld].team, true); } }
      if (t === 'ball') { this.board(); } if (t === 'hit') { if (d.fair) this.shake = d.ev > 40 ? 0.22 : 0.1; const L = d.path.ev.land, dead = !d.fair && (d.la <= 12 || c.F.beyondFoul(L.x, L.z) || d.path.ev.hr); this.setCam(!dead ? 'ball' : c.ctl.mode === 'watch' && !this.seat && d.path.ev.out && d.la > 14 ? 'out' : 'pitch'); this.hitD = d; } if (t === 'foul') { this.call('C', 'ufoul', 1.2); this.board(); }
      if (t === 'land') this.puff(d.x, d.z, 4, c.F.isDirt(d.x, d.z) ? '#C98E66' : '#7FB56A'); if (t === 'out') { const w = d.how === 'air' ? (d.pos === 'LF' || d.pos === '3B' || d.pos === 'SS' ? 3 : d.pos === 'CF' ? 2 : 1) : d.base === 4 ? 'C' : d.base || 1; this.call(w, 'uout', 1.3); if (d.how !== 'air' && d.base !== 1) { const [x, z] = BASES[(d.base || 0) % 4]; this.puff(x, z, 6); } this.board(gs.outs + (c.play?.outs.length || 0)); if (d.dive) this.hi = 1; }
      if (t === 'touch') { this.tch = d; } if (t === 'tagmiss') { this.call(c.play?.cover?.[4] === c.ball.hold ? 'C' : 2, 'usafe', 1.2); } if (t === 'run') { if (d.close) this.call('C', 'usafe', 1.2); } if (t === 'safe') this.call(d.base, 'usafe', 1.3); if (t === 'sb') this.call(d.base || 2, 'usafe', 1.3);
      if (t === 'hr') { this.setCam('hr'); const ht = gs.sides[gs.bat].team; this.after(d.t, () => { this.crowd.mood(bt, 3, 10, 1, 4); this.crowd.mood(ft, 5, 8, 0.9, 4); this.call(2, 'uhr', 5); this.st.setBoard({ msg: '全壘打！', sub: `${Math.round(d.dist)} 公尺`, team: ht }); this.st.setRibbon('全壘打！！', ht, true); this.bdH = 6; }); this.after(d.t, () => this.confetti(gs.sides[gs.bat === 1 ? 1 : 0].team, 0, -20)); }
      if (t === 'hit') this.hitS = false; if (t === 'safehit') { this.hitS = true; }
      if (t === 'play') { if (d.code !== 'HR') this.board(); if (d.ev.runs && d.code !== 'HR') { this.st.setBoard({ msg: '得分！', team: gs.sides[gs.half].team }); this.bdH = 2.2; } this.moods(d); }
      if (t === 'over') this.board(); this.fans(t, d, bt, ft); this.str.ev(t, d); this.bench.ev(t, d); this.tv?.ev(t, d); this.soilEv(t, d);
    });
  }
  // 跪地擋球、低身處理滾地球也會慢慢弄髒膝蓋
  soilEv(t, d) {
    const c = this.core, C = c.f.C, K = this.cast; if ((t === 'strike' || t === 'ball' || t === 'foul') && C && K.fielder('C')?.ckn > 0.4) K.dirty(C.pid, [0, 0.035, 0, 0], true, 0.55); if ((t === 'wp' || t === 'pb') && C) K.dirty(C.pid, [0.14, 0.2, 0, 0], true, 0.8);
    if (t === 'field' && !d.dive && c.ball.y < 0.6) { const f = c.f[d.pos]; if (f && Math.random() < 0.4) K.dirty(f.pid, [0, 0.09, 0, 0], c.F.isDirt(f.x, f.z), 0.45); }
  }
  // 觀眾的反應：bt 進攻方、ft 守備方球迷（0 主 1 客）。心情 1 驚訝期待 2 開心 3 瘋狂 4 失望 5 哀傷；最後兩個參數是反應人數比例與優先序
  // 兩好球應援：守備方的應援團跟著動，球迷接話時一起喊
  chant2(k, ft, sec) { this.dcV = { ft, t: sec + 0.4 }; if (/^(miss|kout|dp|kohim|kolong)/.test(k)) this.crowd.mood(ft, 2, Math.min(sec, 1.7), k === 'miss' || k[2] === 'h' ? 0.55 : 0.7, 0); }
  fans(t, d, bt, ft) {
    const w = this.crowd, gs = this.core.gs, late = gs.inn >= gs.innings - 1 ? 0.15 : 0, on = gs.bases[1] || gs.bases[2] ? 0.15 : 0, M = (s, k, sec, r = 1, p = 1) => w.mood(s, k, sec, Math.min(1, r + late + on), p);
    if (t === 'strike') { if (d.k && !d.drop) { M(ft, 2, 3, 0.9); M(bt, 4, 3.4, 0.8); } else if (d.drop) { M(bt, 1, 2, 0.6); M(ft, 1, 2, 0.6); } else { M(ft, 2, 1.5, gs.s === 2 ? 0.5 : 0.3, 0); M(bt, 4, 1.3, gs.s === 2 ? 0.35 : 0.18, 0); } }
    if (t === 'ball') { if (d.bb) { M(bt, 2, 2.6, 0.75); M(ft, 5, 3.2, 0.65); } else if (gs.b === 3) M(bt, 2, 1.2, 0.25, 0); }
    if (t === 'hbp') { M(bt, 4, 2.6, 0.7); M(ft, 5, 3, 0.55); } if (t === 'brush') { M(bt, 1, 1.4, 0.5); M(ft, 1, 1.2, 0.35); }
    if (t === 'hit') { const far = d.dist > 60 || d.ev > 34; if (d.fair) { M(bt, 1, 7, far ? 1 : 0.7, 1); M(ft, 1, 7, far ? 0.9 : 0.55, 1); } else if (d.dist > 40) { M(bt, 1, 1.8, 0.5); M(ft, 1, 1.8, 0.4); } }
    if (t === 'foul' && w.md[bt].k === 1) { M(bt, 4, 1.2, 0.3, 1); M(ft, 0, 0, 0, 1); }
    if (t === 'wall') M(ft, 5, 2.5, 0.7); if (t === 'safehit') { M(bt, 2, 3, 0.95); M(ft, 4, 3, 0.75); }
    if (t === 'field' && d.dive) { M(ft, 3, 2.2, 0.8, 2); M(bt, 1, 1.4, 0.8); } if (t === 'out') { if (d.dive) { M(ft, 3, 3.8, 1, 2); M(bt, 4, 3.4, 0.9, 2); } else { M(ft, 2, 2.4, 0.8); M(bt, 4, 2.8, 0.7); } }
    if (t === 'tagmiss' || t === 'sb' || t === 'safe') { M(bt, 2, 2.4, 0.8); M(ft, 4, 2.4, 0.6); } if (t === 'stealGo') { M(bt, 1, 2, 0.6); M(ft, 1, 2, 0.5); } if (t === 'cs' || t === 'pickout') { M(ft, 2, 2.6, 0.85); M(bt, 4, 2.8, 0.75); }
    if (t === 'run') { M(bt, 3, 3.8, 1, 3); M(ft, 5, 4.2, 0.9, 3); } if (t === 'error' || t === 'wp' || t === 'pb' || t === 'balk') { M(ft, 5, 3.6, 0.85, 2); M(bt, 2, 2.6, 0.85, 2); }
    if (t === 'play' && d.code !== 'HR' && !d.ev.runs) { if (/^[23]B$/.test(d.code)) { M(bt, 3, 3, 0.95, 2); M(ft, 4, 3.4, 0.85, 2); } else if (d.ev.po >= 2) { M(ft, 3, 3.6, 1, 2); M(bt, 5, 3.4, 0.8, 2); } }
    if (t === 'over' && gs.result) { const q = gs.result.win; if (q === 0 || q === 1) { w.mood(q === 1 ? 0 : 1, 3, 14, 1, 5); w.mood(q === 1 ? 1 : 0, 5, 12, 0.85, 5); } }
  }
  moods(d) { const c = this.core, good = /^[123]B$|HR|BB|SF/.test(d.code); const b = this.cast.map.get(d.pid + 'player'); b?.face(good ? 1 : 3, 2.6); for (const k in c.f) { const a = this.cast.fielder(k); a?.face(good ? (d.ev.runs ? 3 : 0) : 1, 2.2); } }
  board(outs = null) {
    const gs = this.core.gs, o = gs.batter(), b = this.get(o.pid), p = this.get(gs.pitcher()), bx = gs.box[o.pid]?.b || {}; const h = b.b.h + (bx.h || 0), ab = b.b.ab + (bx.ab || 0), px = gs.box[p.id]?.p || {}; const er = (p.p?.er || 0) + (px.er || 0), ou = (p.p?.o || 0) + (px.o || 0);
    this.bdD = { line: gs.line, H: gs.H, E: gs.E, score: gs.score, inn: gs.inn, half: gs.half, bat: { num: b.num, name: b.name, avg: ab ? (h / ab).toFixed(3).replace(/^0/, '') : '.---', hr: b.b.hr + (bx.hr || 0), rbi: b.b.rbi + (bx.rbi || 0) }, pit: { num: p.num, name: p.name, np: gs.pitches(), era: ou ? ((er * 27) / ou).toFixed(2) : '0.00' }, b: gs.b, s: gs.s, o: outs ?? gs.outs }; if (!(this.bdH > 0)) this.st.setBoard(this.bdD);
  }
  after(sec, fn) { this.fx.push({ t: sec, fn }); }

  // ── 鏡頭 ─────────────────────────────────
  resize() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(this.pxs); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.port = w / h < 0.9; this.vw = w; this.vh = h; }
  fovFor(f, hm = 0.62) { const a = this.cam.aspect, h = Math.tan(rad(f / 2)) * 1.78, need = (h * hm) / a; return (2 * Math.atan(Math.max(Math.tan(rad(f / 2)), need)) * 180) / Math.PI; }
  setCam(m, cut = false) { if (this.lock && !cut) return; if (this.cine && m !== 'cine') return; const same = this.mode === m; this.mode = m; this.mt = 0; if (cut || !same) this.camFor(m, cut); }
  look(p, l, f, k = 6, cut = false) { this.tp.set(...p); this.tl.set(...l); this.tf = f; this.ck = k; if (cut) { this.cp.copy(this.tp); this.cl.copy(this.tl); this.fov = f; } }
  camFor(m, cut) {
    const c = this.core, P = this.port; if (m === 'auto') m = 'pitch';
    if (m === 'pitch') {
      if (c.ctl.mode === 'solo' && (this.tpf() || this.rpf())) return; if (c.userBat()) { const s = c.bat?.m || -1; this.look([P ? s * 0.16 : -s * 0.1, P ? 2.3 : 2.05, P ? 8.4 : 7.2], [P ? s * 0.2 : -s * 0.05, P ? 1.02 : 1.0, -8], this.fovFor(P ? 22 : 25, P ? 0.56 : 0.42), 9, cut || this.lastV !== 'b'); this.lastV = 'b'; }
      else if (c.userCall()) { this.look([0, 2.75, P ? 8.4 : 7.6], [0, 0.95, -5], this.fovFor(25, 0.42), 9, cut || this.lastV !== 'c'); this.lastV = 'c'; }
      else if (c.userPitch()) { const l = this.get(c.gs.pitcher()).throws === 'L' ? -1 : 1; this.look([l * 2.9, 4.3, RUBBER - 25], [l * 0.36, 0.98, 0], this.fovFor(P ? 7.2 : 5.9, P ? 0.3 : 0.5), 9, cut || this.lastV !== 'p'); this.lastV = 'p'; }
      else { this.look([P ? 11 : 13.5, 10.6, -110], [P ? 0.75 : 0.95, P ? 1.3 : 1.12, -6], this.fovFor(P ? 5.1 : 3.9, 0.42), 9, cut || this.lastV !== 'tv'); this.lastV = 'tv'; }
    }
    if ((m === 'ball' || m === 'pitch') && this.tpf()) return;
    if ((m === 'ball' || m === 'hr') && this.lastV === 'r' && this.rpf()) return; // 自己在壘上：維持跑者視角，視線跟球
    if (m === 'ball' || m === 'hr') { if (this.lastV === 'tv' || this.lastV === 'p' || this.lastV === 'r') { this.cp.set(0, 13, 24); this.cl.set(0, 1, -14); this.fov = 40; } this.lastV = 'x'; this.ck = 5; }
  }
  // 玩家操作的守備員：單人模式的內外野手全程跟在背後；全隊模式為追球中的那位
  tpf() {
    const c = this.core, t = c.ctl; if (t.mode === 'watch' || c.gs.fld !== t.side || c.state === 'over') return null;
    if (t.mode === 'solo') { let f = null; for (const k in c.f) if (c.f[k].pid === t.pid) f = c.f[k]; if (!f) return null; if (f.pos !== 'P' && f.pos !== 'C') return f; return c.state === 'inplay' && c.play && (c.play.chase === f || c.ball.hold === f) && c.play.kind === 'bip' ? f : null; }
    if (this.fcam === 'wide' || c.state !== 'inplay' || c.play?.kind !== 'bip') return null; return c.play.uf || c.play.chase || null;
  }
  // 單人模式：自己在壘上時，鏡頭跟在跑者背後看投打對決
  rpf() { const c = this.core, r = c.ctl.mode === 'solo' && c.gs.bat === c.ctl.side ? c.myRunner() : null; if (!r || c.userBat() || (r.isB && r.u < 1) || c.state === 'over') return null; return r; }
  // 目前要跟的跑者：出局或得分後，這一球結束前停在原地繼續看球
  rnow() {
    const c = this.core; if (c.ctl.mode !== 'solo' || c.state === 'over') return null; const r = this.rpf(); if (r) return r; if (this.lastV !== 'r' || (c.state !== 'inplay' && c.state !== 'post') || this.mode === 'hr') return null; return c.runners.find((q) => q.pid === this.rpid && (q.out || q.done)) || null;
  }
  runThird(r, dt) {
    const c = this.core, b = c.ball, P = this.port, a = this.cast.map.get(r.pid + 'player'), cut = this.lastV !== 'r' || this.rpid !== r.pid; this.lastV = 'r'; this.rpid = r.pid;
    if (r.out || r.done) { this.rw ||= [a?.x ?? 0, a?.z ?? 0]; } else { const q = pathPos(Math.min(4, r.u)); this.rw = a?.vis ? [a.x, a.z] : q; } const [x, z] = this.rw;
    // 視線目標：投球時看投打對決；球打出去就一直看球；盜壘看下一個壘包
    const nb = BASES[Math.min(4, Math.floor(r.u + 1e-3) + 1) % 4], hr2 = this.mode === 'hr' && this.mt > (c.play?.path?.ev.hr?.t ?? 3) + 1.2, live = c.state === 'inplay', eye = (live && c.play?.kind === 'bip' && !hr2) || (this.mode === 'ball' || (this.mode === 'hr' && !hr2)) && (c.play ? c.play.kind === 'bip' || c.play.kind === 'hr' || this.mode === 'hr' : this.rk === 'eye'), go = !eye && (hr2 || (r.v > 1.5 && (r.stealing || r.goal > r.u + 0.02)));
    let fx = 0, fy = 1.1, fz = -9.5; if (eye) { if (b.mode !== 'none' || !this.rf) { fx = b.x; fy = b.y; fz = b.z; } else [fx, fy, fz] = this.rf; } else if (go) { fx = nb[0]; fz = nb[1]; fy = 0.9; } else if (live && (c.play?.wp || c.play?.kind === 'loose')) { fx = b.x * 0.5; fz = b.z * 0.45 - 3; } else if (live && c.play?.kind === 'pick') { fx = b.x * 0.4; fz = lerp(-9.5, b.z, 0.4); }
    this.rk = eye ? 'eye' : ''; this.rf = [fx, fy, fz]; const ds = Math.hypot(fx - x, fz - z); let want = ds > (eye ? 2.6 : 1.5) ? Math.atan2(fx - x, fz - z) : this.ry ?? Math.atan2(-x, -9.5 - z); if (cut || this.ry == null) this.ry = want;
    const dy = Math.atan2(Math.sin(want - this.ry), Math.cos(want - this.ry)), mx = (eye ? 5.6 : 3.4) * dt; this.ry += clamp(dy * (1 - Math.exp(-(eye ? 8 : 5) * dt)), -mx, mx);
    const sx = Math.sin(this.ry), sz = Math.cos(this.ry), F = c.F, k0 = P ? 7.6 : 7, off = (P ? 0.75 : 1.5) * (x < -6 ? -1 : 1) * (eye ? 0.75 : 1); this.ro = cut ? off : damp(this.ro ?? off, off, 3, dt);
    const el = Math.atan2(fy - 2.2, Math.max(4, ds + k0)), up = eye ? clamp(el, 0, 0.75) : 0, h0 = lerp(P ? 3.1 : 2.9, 1.3, clamp(up / 0.45, 0, 1)); this.rh = cut ? h0 : damp(this.rh, h0, 5, dt); let k = k0; const out = (px, pz) => { const th = (Math.atan2(px, -pz) * 180) / Math.PI, R = Math.hypot(px, pz); return Math.abs(th) <= 45 ? R > F.fence(th) - 0.9 : F.beyondFoul(px * 1.03, pz * 1.03); };
    for (let i = 0; i < 8 && k > 3 && out(x - sx * k, z - sz * k); i++) k -= 0.5; this.rd = cut ? k : damp(this.rd, k, 5, dt);
    const px = x - sx * this.rd - sz * this.ro, pz = z - sz * this.rd + sx * this.ro, q = Math.max(ds, 6), ax = x + sx * q - px, az = z + sz * q - pz, l = Math.hypot(ax, az) || 1, raw = Math.atan2(fy - this.rh, Math.max(5, ds + k0)), ph = eye ? clamp(raw > 0 ? raw * 0.72 : raw - 0.02, -0.2, 0.62) : raw - 0.055; this.rph = cut ? ph : damp(this.rph, ph, eye ? 9 : 5, dt); const cp = Math.cos(this.rph) * 20;
    const n = (P ? 41 : 39) + (eye ? 6 + clamp(this.rph / 0.45, 0, 1) * 9 : 0); this.rn = cut ? n : damp(this.rn, n, 4, dt); this.look([px, this.rh, pz], [px + (ax / l) * cp, this.rh + Math.sin(this.rph) * 20, pz + (az / l) * cp], this.fovFor(this.rn, 0.62), 30, cut); this.yaw = this.ry;
  }
  third(f, dt, pre) {
    const c = this.core, b = c.ball, P = this.port, of = f.pos.endsWith('F'), cut = this.lastV !== 't' || this.tpid !== f.pid, home = Math.atan2(-f.x, -f.z); this.lastV = 't'; this.tpid = f.pid;
    let want = home; if (!pre) { let tx = b.x, tz = b.z; const own = b.mode === 'held' && b.hold === f, w = c.play?.wind; if (own) [tx, tz] = w && w.f === f ? BASES[w.b % 4] : [0, -16]; const d = Math.hypot(tx - f.x, tz - f.z); want = d > (own ? 2 : b.y > 3.5 ? 15 : 6.5) ? Math.atan2(tx - f.x, tz - f.z) : this.w3 ?? home; }
    if (cut) this.y3 = pre ? home : want; this.w3 = want; const dy = Math.atan2(Math.sin(want - this.y3), Math.cos(want - this.y3)), mx = (pre ? 1.6 : 3.2) * dt; this.y3 += clamp(dy * (1 - Math.exp(-6 * dt)), -mx, mx);
    const sx = Math.sin(this.y3), sz = Math.cos(this.y3), F = c.F, off = P ? 0.45 : pre ? (of ? 1.9 : 1.25) : 0.7; let dist = pre ? (of ? 14 : 10) : of ? 10 : 7.8, h = pre ? (of ? 3.5 : 3.1) : 3.3; const out = (x, z) => { const th = (Math.atan2(x, -z) * 180) / Math.PI, r = Math.hypot(x, z); return Math.abs(th) <= 45 ? r > F.fence(th) - 0.9 : F.beyondFoul(x * 1.03, z * 1.03); };
    let wl = false; if (pre) for (let i = 0; i < 12 && dist > 3.4 && out(f.x - sx * dist, f.z - sz * dist); i++) { dist -= 0.9; h += 0.12; } else if (out(f.x - sx * dist, f.z - sz * dist)) { wl = true; h += of ? 0.7 : 0.3; } // 背後就是牆：鏡頭照樣退到牆外，把守備員身後的牆和看台切掉不畫，視線不會被擋住
    if (wl) { this.clipOn = true; this.clip.forEach((q, i) => { const a = this.y3 + (i ? 0.56 : -0.56), nx = Math.sin(a), nz = Math.cos(a); q.normal.set(nx, 0, nz); q.constant = -(nx * (f.x - sx * 0.62) + nz * (f.z - sz * 0.62)); }); }
    this.d3 = cut ? dist : damp(this.d3, dist, 5, dt); this.h3 = cut ? h : damp(this.h3, h, 5, dt);
    const px = f.x - sx * this.d3 - sz * off, pz = f.z - sz * this.d3 + sx * off, el = Math.atan2(b.y - this.h3, Math.max(4, Math.hypot(b.x - px, b.z - pz))), phi = pre ? (of ? -0.088 : -0.112) : b.mode === 'held' ? -0.13 : clamp(el * 0.55 - 0.11, -0.17, 0.27); let n = pre ? (of ? 21 : 27) : of ? 41 : 46, ph = phi; if (of && !pre && b.mode !== 'held') { // 人和球都要在畫面裡：算出兩者的仰角，視角不夠就拉大，再不夠以球為主
      const dep = Math.atan2(0.7 - this.h3, this.d3), up = Math.atan2(b.y - this.h3, Math.max(2.5, Math.hypot(b.x - px, b.z - pz))), rg = (v) => (v * Math.PI) / 180, mg = rg(P ? 5 : 7), need = (Math.max(up, dep) - Math.min(up, dep)) + mg * 2, mx = rg(P ? 82 : 72), hv = Math.min(mx, Math.max(rg(n), need)); if (hv > rg(n) + 0.01) { n = (hv * 180) / Math.PI; ph = need <= mx ? (up + dep) / 2 : up + mg - hv / 2; } else ph = clamp(phi, up + mg - hv / 2, Math.max(up + mg - hv / 2, dep - mg + hv / 2)); }
    this.n3 = cut ? n : damp(this.n3 ?? n, n, 6, dt); n = this.n3; this.p3 = cut ? ph : damp(this.p3, ph, 7, dt);
     this.look([px, this.h3, pz], [px + sx * 20 * Math.cos(this.p3), this.h3 + 20 * Math.sin(this.p3), pz + sz * 20 * Math.cos(this.p3)], this.fovFor(P ? n * 1.08 : n, pre ? 0.4 : 0.52), pre && !cut ? 7 : 14, cut); this.yaw = this.y3;
  }
  // 壘上攻防特寫：球回傳、跑者搶壘時，鏡頭拉近到那個壘包
  // 守備員背後的牆、看台與觀眾：鏡頭退到牆外時不畫
  wallCut() { const on = this.clipOn; if (!on && !this.cutWas) return; this.cutWas = on; this.r.localClippingEnabled = on; if (!on) for (const q of this.clip) { q.normal.set(0, 1, 0); q.constant = 1e5; } const u = this.crowd.u; [u.uP1, u.uP2].forEach((k, i) => k.value.set(...this.clip[i].normal.toArray(), this.clip[i].constant)); for (const s of this.sq) s.g.visible = !on || s.g.position.distanceTo(this.cp) > 26; }
  // 觀眾特寫：side 0 主 1 客，t 是這個鏡頭開始幾秒
  fanCam(side, t) {
    const L = this.crowd.spots[side]; if (!L?.length) return false; const F = (this.fcm ||= {}), cut = F.side !== side || t < F.t - 0.2 || this.t - F.at > 0.5; if (cut) { F.s = L[(Math.random() * L.length) | 0]; F.d = Math.random() < 0.5 ? 1 : -1; } F.side = side; F.t = t; F.at = this.t;
    const s = F.s, fx = Math.sin(s.r), fz = Math.cos(s.r), a = F.d * lerp(-0.9, 0.9, clamp(t / 2, 0, 1)), k = this.port ? 5.5 : 6.6, sad = this.crowd.md[side].k > 3; this.look([s.x + fx * k + fz * a, s.y + (sad ? 1.15 : 1.7), s.z + fz * k - fx * a], [s.x + fz * a * 0.55, s.y + 1.05, s.z - fx * a * 0.55], this.fovFor(31, 0.6), 60, cut); this.lastV = 'x'; return true;
  }
  baseCam(dt) {
    const c = this.core, b = c.ball, P = this.port; let q = null; if (b.mode !== 'path') for (const r of c.runners) { if (r.out && c.t - r.at > 0.9) continue; if (r.sl && c.t - r.sl.t < 1.3) { q = { r, b: r.sl.b }; break; } if (r.out || r.done || r.v < 2 || r.goal % 1) continue; const d = Math.sign(r.goal - r.u); if (!d) continue; const nb = d > 0 ? Math.floor(r.u + 1e-4) + 1 : Math.ceil(r.u - 1e-4) - 1, rem = Math.abs(nb - r.u) * 27.43; if (nb >= 1 && !(r.isB && nb === 1) && rem < 13 && c.closePlay(nb)) { q = { r, b: nb }; break; } }
    if (!q) { this.bcT = 0; return false; } this.bcT = (this.bcT || 0) + dt; const [bx, bz] = BASES[q.b % 4], a = this.cast.map.get(q.r.pid + 'player'), ax = a ? a.x : bx, az = a ? a.z : bz, cx = 0, cz = -D, dx = cx - bx, dz = cz - bz, l = Math.hypot(dx, dz) || 1, nx = dx / l, nz = dz / l, s = P ? 0 : 3.2, k = P ? 11 : 9.5;
    this.tp.set(bx + nx * k - nz * s, 3.5, bz + nz * k + nx * s); this.tl.set(lerp(bx, ax, 0.4), 0.8, lerp(bz, az, 0.4)); this.tf = this.fovFor(34, 0.6); this.ck = 9; this.lastV = 'x'; this.yaw = Math.PI; return true;
  }
  camUpdate(dt) {
    this.clipOn = false;
    const c = this.core, b = c.ball, P = this.port; this.mt += dt; const wu = !this.cine && !this.replay ? this.bench.cam(P) || this.tv?.cam(P) : null; if (wu) { this.fpN = null; if (wu.fan != null) { if (wu.cut) this.fcm = null; this.fanCam(wu.fan, wu.t); } else this.look(wu.p, wu.l, this.fovFor(wu.f, 0.6), 60, wu.cut); this.wuOn = true; } else if (this.wuOn) { this.wuOn = false; this.lastV = ''; if (!this.cine && !this.replay) { this.mode = 'pitch'; this.camFor('pitch', true); } }
    if (this.seat) { if (!this.cine && !this.replay) { seatCam(this, dt); return this.camSet(); } this.seatCut = true; }
    if (this.fpN && fpCam(this, dt)) return this.camSet(); const was = this.fpOn; fpOff(this); if (was && !this.cine && !this.replay) this.camFor(this.mode === 'auto' ? 'pitch' : this.mode, true);
    if (!this.cine && !wu) {
      if (this.replay) { /* 重播鏡頭由 playReplay 決定 */ }
      else if (c.hrH && c.state === 'post') { // 全壘打回本壘：從內野往本壘看，打者跑進來、隊友圍上去
        const H = c.hrH, T = c.t - H.t, u = smooth(clamp(T / 6.5, 0, 1)), a = this.cast.map.get(H.pid + 'player'), hx = a ? a.x : -8, hz = a ? a.z : -8, in0 = H.at == null, k = P ? 1.3 : 1; if (this.hhc !== H) { this.hhc = H; this.hrCam = true; } const w = in0 ? (P ? 0.72 : 0.5) : 0; this.tp.set(lerp(9.4, 6.4, u) * k, lerp(2.4, 1.9, u), lerp(-3.4, -2.2, u) * k); this.tl.set(hx * w, 1.05, hz * w); this.tf = this.fovFor(in0 ? 36 : 28, 0.62); this.ck = this.hrCam ? 60 : 5; if (this.hrCam) { this.cp.copy(this.tp); this.cl.copy(this.tl); this.fov = this.tf; this.hrCam = false; } this.lastV = 'x';
      }
      else if (this.mode === 'out') { const f = this.str.fly(0.8); if (!f || c.state === 'ready' || c.state === 'windup') { if (c.state !== 'inplay' || f) { this.mode = 'pitch'; this.lastV = 'x'; this.camFor('pitch', true); } } else if (f.tb > 0.3) { const o = outCam(this, f), cut = this.lastV !== 'o'; this.lastV = 'o'; this.look(o.p, o.l, this.fovFor(o.f, 0.9), 8, cut); } } // 觀戰：跟著飛進看台的界外球
      else if (this.mode === 'pitch' && c.play?.dead0 && !this.tpf()) { const rr = this.rpf(); if (rr) this.runThird(rr, dt); else this.camFor('pitch', false); }
      else if (this.mode === 'ball' && c.state === 'post' && c.next === 'pitch' && !c.play && c.st > 0.12) { this.mode = 'pitch'; if (this.rpf()) this.runThird(this.rpf(), dt); else { this.lastV = 'x'; this.camFor('pitch', true); } }
      else if (c.state === 'inplay' || ((this.mode === 'ball' || this.mode === 'hr') && c.state === 'post')) {
        const me = this.mode === 'hr' ? null : this.tpf();
        const rr = me ? null : this.rnow(), keep = rr && (this.lastV === 'r' || (c.state === 'inplay' && c.play && c.play.kind !== 'bip'));
        if (keep) this.runThird(rr, dt);
        else if (this.mode === 'hr') { const T = c.hrT ?? 3; if (this.mt < T + 1.1) { const x = b.x, z = b.z, r = Math.hypot(x, z) || 1; this.tp.set(x * 0.42 + (x / r) * 2, 6 + b.y * 0.55, z * 0.42 + 16); const zu = smooth(clamp((this.mt - T + 1.5) / 1.4, 0, 1)); this.tl.set(x, Math.max(2, b.y * 0.92) + 3.4 * zu, z); this.tf = this.fovFor(lerp(38, 21, zu), 0.55); this.ck = 5; } /* 快落地時拉近，看得到球掉進看台 */ else if (this.mt < T + 3.5 && !rr && this.fanCam(this.mt < T + 2.5 ? (c.gs.bat === 1 ? 0 : 1) : c.gs.bat === 1 ? 1 : 0, this.mt - T - (this.mt < T + 2.5 ? 1.1 : 2.5))) { this.hrCut = false; } else { const r = c.runners.find((q) => q.isB), a = r && this.cast.map.get(r.pid + 'player'); if (a) { const s = Math.sin(this.mt * 0.25); this.tp.set(a.x * 0.6 + s * 6, 3.4, a.z * 0.55 + 9); this.tl.set(a.x, 1.5, a.z); this.tf = this.fovFor(25, 0.5); this.ck = this.hrCut ? 4 : 60; this.hrCut = true; } } }
        else if (me && c.state === 'inplay') this.third(me, dt, false);
        else if (this.lastV === 't' && c.state === 'post' && c.ctl.mode === 'team') { /* 停在最後的守備鏡頭 */ }
        else if (me) this.third(me, dt, false);
        else if (this.baseCam(dt)) { /* 壘包特寫 */ }
        else { const f = c.play?.chase || (b.mode === 'held' ? b.hold : null); const fx = f ? lerp(b.x, f.x, 0.35) : b.x, fz = f ? lerp(b.z, f.z, 0.35) : b.z, dist = Math.hypot(fx, fz), h = lerp(11, 23, clamp(dist / 100, 0, 1)) * (P ? 1.12 : 1); this.tp.set(fx * 0.5, h, fz * 0.42 + lerp(16, 21, clamp(dist / 100, 0, 1))); this.tl.set(fx * 0.92, clamp(b.y * 0.28, 0, 6), fz * 0.94 - 1); this.tf = this.fovFor(38, 0.62); this.ck = 4.2; this.yaw = Math.PI; if (this.lastV === 't') { this.lastV = 'x'; } }
      } else if (this.mode !== 'cut') { const me = c.ctl.mode === 'solo' ? this.tpf() : null, rr = me ? null : this.rpf(); this.hrCut = false; if (me) this.third(me, dt, true); else if (rr) this.runThird(rr, dt); else if (c.state !== 'post' || this.lastV === 't') this.camFor('pitch', false); }
    }
    const k = 1 - Math.exp(-this.ck * dt); this.cp.lerp(this.tp, k); this.cl.lerp(this.tl, k); this.fov = lerp(this.fov, this.tf * (this.cluK > 0 && !this.cine && !this.replay ? 1 - 0.1 * smooth(this.cluK) : 1), k); if (this.shake > 0.001) { this.shake *= Math.exp(-7 * dt); } this.camSet();
  }
  // 切換視角：預設／第一人稱
  setView(m) { this.fpv = m === 'fp'; const s = seatName(m) ? m : null; if (s !== this.seat) { this.seat = s; this.seatCut = true; if (!this.crowd) return; this.crowd.u.uNr.value = s ? 2.3 : 0; if (this.st.netP) this.st.netP.visible = !s; if (!s) { this.lastV = ''; if (!this.cine && !this.replay) this.camFor(this.mode === 'auto' ? 'pitch' : this.mode, true); } } }
  // 觀戰時被球打到：頭往後一仰，整個人倒下去
  knock() { this.kn = this.t; }
  knocked() { const t = this.t - this.kn, u = smooth(clamp((t - 0.12) / 0.95, 0, 1)), w = Math.exp(-t * 3.2) * Math.sin(t * 21) * 0.13; this.cam.position.y -= 0.85 * u; this.cam.rotateX(0.55 * u + Math.exp(-t * 7) * 0.25 + w * 0.5); this.cam.rotateZ(-0.95 * u + w); }
  camSet() {
    const s = this.shake * (this.fpOn ? 0 : 0.25); this.cam.position.set(this.cp.x + (Math.random() - 0.5) * s, this.cp.y + (Math.random() - 0.5) * s, this.cp.z); this.cam.lookAt(this.cl); if (this.kn != null) this.knocked(); if (Math.abs(this.cam.fov - this.fov) > 0.01 || this.asp !== this.cam.aspect) { this.cam.fov = this.fov; this.asp = this.cam.aspect; this.cam.updateProjectionMatrix(); }
  }
  // ── 每幀 ────────────────────────────────
  // 天色、雨勢與旗幟：跟著比賽時間慢慢變
  sky(dt, now = false) {
    const c = this.core; if (!this.at) return; const w = c.wx, d = w.d, tm = c.wmin(), df = tm - this.wm; this.wm = now || Math.abs(df) > 45 || df < -2 ? tm : this.wm + df * Math.min(1, dt * (this.lapse ? 6 : 0.4)); const mm = w.rain(this.wm), wd = c.fixW || w.wind(this.wm); this.wv = wd;
    const fl = this.rain.update(dt, mm, wd, this.cam.position, this.at.E?.nt || 0, d.thunder, (s) => this.onThunder?.(s)); this.rain.focus(this.cl.x * 0.6 + this.cp.x * 0.4, this.cl.z * 0.6 + this.cp.z * 0.4); this.st.setWind(wd); this.st.setWet(this.dry ? 0 : w.soak(this.wm)); this.crowd?.setRain(mm > 0.3 ? clamp(0.25 + mm * 0.09, 0, 0.92) : 0);
    this.ek = (this.ek || 0) - dt; if (now || this.ek <= 0) { this.ek = 0.12; this.at.apply(envAt(w.sunRel(this.wm), { cloud: d.cloud, mm: this.rain.mm, saz: d.sunAz - d.az }), this.crowd); } if (fl !== this.at.fl) this.at.flash(fl);
  }
  frame(dt, audioBeat = null) {
    this.sky(dt);
    dt = Math.min(dt, 0.1); this.t += dt; const c = this.core; this.beat = audioBeat ?? this.beat + dt * 2.2; this.st.update(this.t);
    for (let i = this.fx.length - 1; i >= 0; i--) { const f = this.fx[i]; f.t -= dt; if (f.t <= 0) { this.fx.splice(i, 1); f.fn(); } } if (this.bdH > 0) { this.bdH -= dt; if (this.bdH <= 0) { this.st.setBoard(this.bdD); this.st.setRibbon(TEAMS[this.home].slogan, this.home); } }
    if (this.replay) { this.fpN = null; fpOff(this); this.playReplay(dt); } else {
      this.cast.wk = this.port ? 0.75 : 1.6; this.cast.port = this.port; fpLook(this, dt); this.cast.eye = c.userCall() && this.lastV === 'c' && !this.fpN ? this.cp : null; { const q = this.cine === 'sim' || this.cine === 'cut'; if (this.cast.quiet && !q) this.cast.snap(); this.cast.quiet = q; } if (!this.script) this.cast.update(dt * (this.tscale || 1)); else { this.cast.mask.hide(); const q = this.chg; this.script(dt); if (!q) this.bench.idle(dt); } this.crewUpdate(dt); this.ballUpdate(dt); this.str.update(dt); if (!this.script) for (const a of this.cast.map.values()) if (a.vis) this.skid(a, a.pl.name === 'dive' || a.pl.name === 'slide' ? a.pl.name : '', a.x, a.z, a.r, dt * (this.tscale || 1)); this.wear.update(dt, c.gs, this.script || this.cine || this.replay || c.fast ? null : this.cast.map.values()); this.dustUpdate(dt * (this.tscale || 1)); if (this.recOn) this.record(dt);
    }
    const bh = c.gs.bat === 1, act = !this.cine ? 1 : this.cineLv ?? 0.4, lead = c.state !== 'over'; let h = lead ? (bh ? act : 0.12) : this.cineLv ?? 0.6, a = lead ? (bh ? 0.12 : act) : this.cineLvA ?? 0.4; if (this.dcV && (this.dcV.t -= dt) <= 0) this.dcV = null; if (this.dcV && !this.cine) { if (this.dcV.ft === 0) h = 1; else a = 1; } { const S = c.state, b = c.ball, fl = !this.cine && (S === 'flight' || S === 'inplay' || S === 'post'); this.crowd.watch(fl ? b.x : 0, fl ? b.y : 1.3, fl ? b.z : S === 'windup' ? -18 : -8); } this.crowd.setCheer(0.2 + h * 0.75, 0.2 + a * 0.75); this.crowd.update(dt, this.beat);
    if (this.cfT > 0) { this.cfT -= dt; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); this.cf.forEach((p, i) => { p.y -= dt * (1.6 + p.s); p.x += Math.sin(this.t * 1.7 + p.p) * dt * 1.4; e.set(p.r + this.t * 3 * p.s, p.p, this.t * 2); M.compose(new V3(p.x, p.y, p.z), q.setFromEuler(e), new V3(1, 1, 1)); this.conf.setMatrixAt(i, M); }); this.conf.instanceMatrix.needsUpdate = true; if (this.cfT <= 0) this.conf.visible = false; }
    this.veil(); this.overlayUpdate(dt); this.camUpdate(dt); this.wallCut(); this.inView(dt, h, a); if (this.Q.sh) { const f = this.cl, ck = Math.hypot(this.cp.x - f.x, this.cp.z - f.z); const cx = c.state === 'inplay' ? c.ball.x : lerp(f.x, 0, 0.6), cz = c.state === 'inplay' ? c.ball.z : clamp(f.z, -40, 0); const R = c.state === 'inplay' ? 34 : 24;  this.sun.target.position.set(cx * 0.7, 0, c.state === 'inplay' ? cz * 0.75 : -10); this.sun.position.copy(this.sun.target.position).addScaledVector(this.sd, 90); if (this.shR !== R) { this.shR = R; const s = this.sun.shadow.camera; s.left = -R; s.right = R; s.top = R; s.bottom = -R; s.updateProjectionMatrix(); } }
    if (this.warmL?.length && (c.state === 'between' || c.state === 'ready')) this.warm(this.warmL.pop()); if (this.Q.sh) { const R = this.r.shadowMap; R.autoUpdate = false; this.sf = (this.sf || 0) + 1; R.needsUpdate = this.sf < 4 || (this.tfps || 60) < 45 || this.sf % 2 === 0; } /* 影子每兩格算一次 */ this.r.render(this.scene, this.cam); this.perf(dt);
  }
  // 牆邊切面用的著色程式：趁投球之間一格準備一個，不拖慢載入，追球時也不會頓
  warm(o) {
    const k = (this.wcam ||= new THREE.PerspectiveCamera(60, 1, 0.3, 2000)); if (!this.wlit) { this.wlit = 1; k.layers.set(9); this.scene.traverse((q) => { if (q.isLight) q.layers.enable(9); }); } const f = o.frustumCulled; o.layers.enable(9); o.frustumCulled = false; this.r.localClippingEnabled = true; this.r.render(this.scene, k); this.r.localClippingEnabled = !!this.cutWas; o.frustumCulled = f; o.layers.disable(9);
  }
  // 鏡頭定位之後：觀眾分格、應援團、球員依畫面大小決定要不要畫、畫多細
  inView(dt, h, a) {
    const vh = this.vh * this.pxs, cam = this.cam, K = vh / Math.tan(rad(cam.fov / 2)), [t0, t1] = LODPX[this.q]; this.crowd.cull(cam, vh); FRU.setFromProjectionMatrix(PMX.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    { const q = this.seat && !this.cine && !this.replay; this.sq[0].back = q && this.seat === '1a'; this.sq[1].back = q && this.seat === '3a'; for (const s of this.sq) for (const f of s.flags || []) f.G.visible = !q || f.G.getWorldPosition(FP).distanceTo(this.cp) > 13; } /* 大旗太靠近就先不畫，免得擋住整個畫面 */ this.sq.forEach((s, i) => { SPH.center.copy(s.g.position); SPH.radius = 10; s.update(dt, this.beat, i ? a : h, s.g.visible && FRU.intersectsSphere(SPH)); });
    for (const q of this.cast.map.values()) { if (!q.g.visible) continue; const p = K / Math.max(0.5, cam.position.distanceTo(q.g.position)), l = q.ch.ld, u = l === 0 ? 0.88 : 1, w = l < 2 ? 0.88 : 1; q.ch.lod(p > t0 * u ? 0 : p > t1 * w ? 1 : 2); } prepLod();
  }
  // 實際張數跟不上目標就降解析度與觀眾細節；60 張與 30 張的時段分開計
  perf(dt) {
    const g = this.tfps || 60, hi = g > 44, A = ((this.pa ||= {})[hi] ||= { f: 0, t: 0 }); A.f++; A.t += dt; if (A.t <= 2.4) return; const f = A.f / A.t, lo = hi ? 27 : g * 0.82, cap = this.pxCap(); this.fps = f; A.f = A.t = 0;
    if (f < lo && this.pxs > 0.7) { this.pxs = Math.max(0.65, this.pxs * 0.85); this.resize(); } else if (f < lo * 0.92 && !this.cine) { this.crowd.tune(1.3); this.st.lite(); } else if (!hi || f < g * 0.95) return; else if (this.crowd.bias > 1) this.crowd.tune(1 / 1.3); else if (this.pxs < cap * 0.98) { this.pxs = Math.min(cap, this.pxs * 1.07); this.resize(); }
  }
  pxCap() { return Math.min(devicePixelRatio || 1, this.lowP ? Math.min(1.1, this.Q.px) : this.Q.px); }
  // 最省電：解析度再降一級
  power(on) { if (this.lowP === on) return; const had = this.lowP != null; this.lowP = on; const c = this.pxCap(); if (this.pxs > c || had) { this.pxs = c; this.resize(); } }
  // 打擊與配球視角：隱藏會擋住好球帶的主審與捕手
  veil() { const near = new Set(), thin = new Set(), c = this.core, S = c.state, on = !this.cine && !this.replay && !this.wuOn && (S === 'between' || S === 'ready' || S === 'windup' || S === 'flight' || (S === 'inplay' && c.play?.dead0 && this.mode === 'pitch') || (S === 'post' && this.mode === 'pitch')), hb = on && c.userBat() && !this.fpN, hc = on && c.userCall() && !this.fpN; const u = this.ump.C; u.g.visible = u.sh.visible = u.vis && !(hb || hc || (this.fpN && this.fpN[0] === 'call')); for (const k of [1, 2, 3]) { const q = this.ump[k], nr = !this.cine && !this.replay && this.lastV === 't' && Math.hypot(q.x - this.cp.x, q.z - this.cp.z) < 9.5 && k === 2; const n2 = !this.cine && !this.replay && this.lastV === 'r' && Math.hypot(q.x - this.cp.x, q.z - this.cp.z) < 8; q.g.visible = q.sh.visible = q.vis && !nr && !n2; } if (!this.cine && !this.replay) { const R = this.lastV === 'r'; for (const k in this.coach) { const q = this.coach[k]; if (q.vis) q.g.visible = q.sh.visible = !(R && Math.hypot(q.x - this.cp.x, q.z - this.cp.z) < 8); } if (R) for (const k in c.f) { const q = this.cast.map.get(c.f[k].pid + (k === 'C' ? 'catcher' : 'player')); if (!q?.vis) continue; const ex = q.x - this.cp.x, ez = q.z - this.cp.z, eL = Math.hypot(ex, ez); if (eL < 2.6) near.add(q); else if (this.rw && k !== 'C') { const rx = this.rw[0] - this.cp.x, rz = this.rw[1] - this.cp.z, rl = Math.hypot(rx, rz) || 1, al = (ex * rx + ez * rz) / rl; if (al > 0 && al < rl - 0.15 && Math.abs(ex * rz - ez * rx) / rl < 1.15) thin.add(q); } } }
    for (const q of this.cast.map.values()) { const h = near.has(q), g = thin.has(q); if (h) { q.hid = true; q.g.visible = q.sh.visible = false; } else if (q.hid) { q.hid = false; if (!this.replay) q.g.visible = q.sh.visible = q.vis; } if (!!q.gh !== g) { q.gh = g; const m = q.ch.mat; m.transparent = g; m.opacity = g ? 0.28 : 1; m.needsUpdate = true; q.ch.outline(!g); if (q.ch.glove) q.ch.glove.visible = !g; } } const a = this.cast.fielder('C'); if (a && a.vis) { a.g.visible = a.sh.visible = !hb; const m = a.ch.mat, o = hc ? 0.3 : 1; if (m.opacity !== o) { m.transparent = o < 1; m.opacity = o; m.needsUpdate = true; } a.ch.outline(!hc); if (a.ch.glove) a.ch.glove.visible = true; /* 自己當捕手：身體透明，手套照樣看得到 */ } }
  crewUpdate(dt) {
    const c = this.core, live = c.state === 'windup' || c.state === 'flight' || c.state === 'inplay'; for (const k in this.ump) { const a = this.ump[k]; if (a.scr) { a.update(dt); continue; } const u = this.uact[k]; if (u && (u.t -= dt) > 0) { /* 手勢中 */ } else { if (u) delete this.uact[k]; a.pl.play(live ? (k === 'C' ? 'ump' : 'ump') : 'umps', { blend: 0.25 }); const hh = c.hrH && k === 'C'; a.setPos(hh ? 4.6 : a.hx, hh ? 4.8 : a.hz, hh ? Math.atan2(-4.6, -4.8) : a.hr, hh ? 1 : 0.2); } if (c.state === 'inplay') a.ch.lookTo(c.ball.x, c.ball.y, c.ball.z, 0.1); else { a.ch.lx *= 0.9; a.ch.ly *= 0.9; } a.update(dt); }
    for (const k in this.coach) { const a = this.coach[k]; if (!a.vis || a.scr) { if (a.scr) a.update(dt); continue; } const run = c.state === 'inplay' && c.runners.some((r) => !r.out && r.goal > r.u); a.pl.play(run && k.endsWith('3') ? 'uhr' : live ? 'ready' : this.crowd.exc[0] + this.crowd.exc[1] > 0.4 ? 'clap' : 'hands', { blend: 0.3 }); a.update(dt); }
  }
  // 遠處的球放大一點點，至少看得到
  ballK(p) { return Math.max(1, ((this.mode === 'out' ? 1.8 : 1) * BALL_PX * this.cp.distanceTo(p) * Math.tan(rad(this.cam.fov / 2))) / (this.vh / 2) / BALL); }
  ballUpdate(dt) {
    this.bagUpdate(dt);
    const c = this.core, b = c.ball, m = this.b; let vis = true, x = b.x, y = b.y, z = b.z; if (b.mode === 'held' || b.mode === 'none' || b.mode === 'dead') { const f = b.hold || c.f.P; const a = f && this.cast.map.get(f.pid + (f.pos === 'C' ? 'catcher' : 'player')); if (a && a.vis) { const h = (f.act === 'throw' && c.t > f.at - 0.1) || (f.pos === 'P' && f.act === 'windup' && c.st > c.windT * 0.6); const bone = !h && a.ch.glove ? a.ch.glove : a.ch.bones[h ? (a.lefty ? 5 : 8) : a.lefty ? 8 : 5]; bone.updateWorldMatrix(true, false); const v = (h || !a.ch.glove ? new V3(0, -0.09, 0.02) : new V3(...pocket(a.ch.gKind))).applyMatrix4(bone.matrixWorld); this.hb = [a, bone]; x = v.x; y = v.y; z = v.z; } else vis = false; if (c.state === 'ready' || c.state === 'between' || b.mode === 'none' || (f?.pos === 'C' && this.lastV === 'b' && !this.replay)) vis = false; }
    if (b.mode === 'held' && vis) { if (this.hm !== b.hold) { this.hm = b.hold; const q = this.lb; this.hs = q && Math.hypot(q[0] - x, q[1] - y, q[2] - z) < 1.5 ? { q, t: 0 } : null; } if (this.hs) { const u = smooth(Math.min(1, (this.hs.t += dt) / 0.09)), q = this.hs.q; x = lerp(q[0], x, u); y = lerp(q[1], y, u); z = lerp(q[2], z, u); if (u >= 1) this.hs = null; } } else { this.hm = null; this.lb = [x, y, z]; }
    if (b.mode === 'throw' && this.pm === 'held') this.relOff = { d: [m.position.x - x, m.position.y - y, m.position.z - z], t: 0 }; this.pm = b.mode; if (this.relOff) { if (b.mode !== 'throw' || Math.hypot(...this.relOff.d) > 1.6 || (this.relOff.t += dt) > 0.15) this.relOff = null; else { const u = 1 - this.relOff.t / 0.15; x += this.relOff.d[0] * u; y += this.relOff.d[1] * u; z += this.relOff.d[2] * u; } } // 從投球的手離開
    if (b.mode === 'path' && this.str?.hide(b.path)) vis = false; if (this.script) vis = !!this.scrBall; m.visible = vis; m.position.set(x, y, z); const spd = b.mode === 'pitch' ? 26 : 14; m.rotation.x += spd * dt; m.rotation.z += 3 * dt; const far = this.cp.distanceTo(m.position); const minR = ((this.mode === 'out' ? 1.8 : 1) * BALL_PX * far * Math.tan(rad(this.cam.fov / 2))) / (this.vh / 2), bs = b.mode === 'held' ? 1 : Math.max(1, minR / BALL); m.scale.setScalar(bs); this.bsh.visible = vis && y < 30 && b.mode !== 'held'; this.bsh.position.set(x, 0.03, z); this.bsh.scale.setScalar(clamp((bs * BALL * 1.5) / 0.13, 0.42, 2.4));
    const T = this.tpts, on = vis && (b.mode === 'pitch' || b.mode === 'path' || b.mode === 'throw'); if (on) { for (let i = T.length - 1; i > 0; i--) T[i].lerp(T[i - 1], b.mode === 'pitch' ? 0.55 : 0.6); T[0].set(x, y, z); } this.trail.visible = on; if (on) { const p = this.trail.geometry.attributes.position, cd = new V3().subVectors(this.cp, T[0]).normalize(), w = BALL * bs * (b.mode === 'pitch' ? 0.9 : 1.05), s = new V3(); for (let i = 0; i < T.length; i++) { const d = new V3().subVectors(T[Math.max(0, i - 1)], T[Math.min(T.length - 1, i + 1)]); s.crossVectors(d, cd).normalize().multiplyScalar(w * (1 - i / T.length)); p.setXYZ(i * 2, T[i].x + s.x, T[i].y + s.y, T[i].z + s.z); p.setXYZ(i * 2 + 1, T[i].x - s.x, T[i].y - s.y, T[i].z - s.z); } p.needsUpdate = true; this.trail.material.uniforms.c.value.set(b.mode === 'pitch' && !c.userBat() ? PITCHES[c.pitch?.t]?.col || '#ffffff' : '#ffffff'); }
  }
  overlayUpdate() {
    const c = this.core, ub = c.userBat(), up = c.userPitch() || c.userCall(), S = c.state, pre = S === 'between' || S === 'ready' || S === 'windup' || S === 'flight', show = !this.cine && !this.replay && !this.wuOn && (ub || up) && (pre || (S === 'inplay' && c.play?.dead0) || (S === 'post' && !c.play && (c.next === 'pitch' || c.next === 'batter'))); this.ov.visible = show; const inp = S === 'inplay' && c.play; { const R = this.replay, q = R?.shots[R.k]; if (q?.zone) this.kZone(R, q); else if (this.krb && !q?.seg) this.krb.visible = this.kbd.visible = false; if (!q?.zone && this.kbd) this.kbd.visible = false; }
    if (show) {
      const zk = this.lastV === 'p' ? 2 : 1; if (zk !== this.zk) { this.zk = zk; for (const q of this.bars) q.scale.set(q.vt ? zk : 1, q.vt ? 1 : zk, 1); }
      const s = this.vside(), W = fpWin(this); this.ov.position.set(W ? W.x : 0, W ? W.y : 0, W ? W.z : PLATE_Z); this.ov.scale.set(W ? W.s : 1, W ? W.s : 1, 1); this.ov.rotation.y = s > 0 ? 0 : Math.PI; const mx = s; // 從投手側看時左右鏡像
      this.hz.visible = up; if (up) { this.hz.scale.x = mx; this.heat(); } this.sgR.visible = c.userPitch() && S === 'ready' && !!c.sug; if (this.sgR.visible) { this.sgR.position.set(c.sug.x * mx, c.sug.y, 0); this.sgR.scale.setScalar(1 + 0.08 * Math.sin(this.t * 5)); }
      this.pci.visible = ub && !c.bunt; if (ub) { const b = this.get(c.gs.batter().pid), rx = 0.12 + 0.075 * (b.r.con / 99), ry = 0.085 + 0.045 * (b.r.con / 99); this.pci.position.set(c.cur.x, c.cur.y, 0); this.pciA.scale.set(rx, ry, 1); this.pciB.scale.set(rx, ry, 1); }
      const e = c.pitch, inF = S === 'flight' && ub; this.mark.visible = this.mkT.visible = false;
      if (inF && e) { // 出手瞬間就有預測落點，跟著球路移動；到本壘時停在實際進壘點
        const k = clamp((c.t - e.t0) / e.T, 0, 1), [x, y] = c.predict(e, k), [x0, y0] = c.predict(e, 0), L = Math.hypot(x - x0, y - y0); this.mark.visible = true; this.mark.position.set(x, y, 0); this.mkO.scale.setScalar(0.062 + (0.1 + c.dv.ring) * (1 - k) ** 1.3); this.mkI.scale.setScalar(0.055); if (L > 0.03) { this.mkT.visible = true; this.mkT.scale.x = L; this.mkT.rotation.z = Math.atan2(y - y0, x - x0); this.mkT.position.set((x + x0) / 2, (y + y0) / 2, 0); }
      }
      this.tgt.visible = up && (S === 'ready' || S === 'windup' || S === 'between'); this.brk.visible = false; if (this.tgt.visible) { const ax = (S === 'windup' ? c.sel?.x ?? c.aim.x : c.aim.x) * mx, ay = S === 'windup' ? c.sel?.y ?? c.aim.y : c.aim.y; this.tgt.position.set(ax, ay, 0); const p = this.get(c.gs.pitcher()), sd = lerp(0.2, 0.062, p.r.ctl / 99); this.tgA.scale.setScalar(0.05 + sd * 0.55); if (c.meter) { const k = c.meter.t / c.meter.T, r = Math.abs(1 - k) * 0.5 + 0.05 + sd * 0.55; this.tgM.visible = true; this.tgM.scale.setScalar(r); this.tgM.material.color.set(Math.abs(1 - k) < 0.05 * c.dv.meter ? '#38E07B' : Math.abs(1 - k) < 0.12 * c.dv.meter ? '#FFD21F' : '#FFFFFF'); } else this.tgM.visible = false; const t = PITCHES[c.selT] || PITCHES[p.pit[0].t], arm = p.throws === 'R' ? 1 : -1, bx = -arm * t.bx * mx, by = t.by, L = Math.hypot(bx, by); if (S === 'ready' && L > 0.03) { this.brk.visible = true; this.brk.scale.x = L; this.brk.rotation.z = Math.atan2(by, bx); this.brk.position.set(ax - bx / 2, ay - by / 2, 0); } }
      const pop = 1 + 1.1 * Math.max(0, 1 - (this.t - (this.lastT0 ?? -9)) / 0.22); for (const q of this.last.children) { q.position.x = (this.core.recent.at(-1)?.x || 0) * mx; q.scale.setScalar(pop); } this.last.visible = S !== 'flight' && S !== 'windup';
    }
    // 守備標示
    const land = inp && c.play.kind === 'bip' && !c.play.landed && c.ball.mode === 'path' && c.play.path.ev.apex > 3.5; this.land.visible = !!land && !this.replay; if (land) { const E = c.play.path.ev.land; this.land.position.set(E.x, 0.06, E.z); const k = 1.1 + Math.sin(this.t * 9) * 0.14; this.land.scale.setScalar(k); this.land.material.color.set(c.play.path.ev.fair ? '#FFD21F' : '#FFFFFF'); }
    const uf = inp ? Object.values(c.f).find((f) => c.isUserF(f)) : null; this.meR.visible = !!uf && !this.replay; if (uf) this.meR.position.set(uf.x, 0.05, uf.z); const mr = !inp && c.ctl.mode === 'solo' && !this.cine ? Object.values(c.f).find((f) => f.pid === c.ctl.pid) : null; if (mr && c.gs.fld === c.ctl.side && !c.userPitch()) { this.meR.visible = true; this.meR.position.set(mr.x, 0.05, mr.z); }
  }
  // 螢幕座標 → 好球帶平面
  toPlate(px, py) { const v = new V3((px / this.vw) * 2 - 1, -(py / this.vh) * 2 + 1, 0.5).unproject(this.cam).sub(this.cam.position).normalize(); const W = fpWin(this), k = ((W ? W.z : PLATE_Z) - this.cam.position.z) / v.z, x = this.cam.position.x + v.x * k, y = this.cam.position.y + v.y * k; return W ? [(x - W.x) / W.s, (y - W.y) / W.s] : [x, y]; }
  // 鏡頭在本壘後方看投手（1）或從投手丘看本壘（-1）
  vside() { return this.cl.z < this.cp.z ? 1 : -1; }
  toScreen(x, y, z) { const v = new V3(x, y, z).project(this.cam); return [((v.x + 1) / 2) * this.vw, ((1 - v.y) / 2) * this.vh, v.z < 1]; }
  camYaw() { const d = new V3().subVectors(this.cl, this.cp); return Math.atan2(d.x, d.z); }

  // ── 重播 ────────────────────────────────
  recReset() { this.rec = []; this.recT = 0; this.marks = []; }
  // 球碰到球棒的那一刻：多存一格，球就在接觸點、球棒也剛好揮到那裡，重播時一定看得到碰撞
  touchPt(d) {
    const L = this.rec.at(-1), B = this.core.bat, a = this.cast.map.get(B.pid + 'player'); if (!L || !d.pt || !this.recOn || this.script || this.rec.length > 540) return; const f = { ...L, t: L.t + 1 / FPS, ct: this.core.hitAt ?? this.core.t, b: [...d.pt, true, false], h: null, a: L.a.map((w) => w) }, i = f.a.findIndex((w) => w[0] === a);
    if (i >= 0 && B.act === 'swing' && B.hit?.length > 2) { if (!B.fx) solveSwing(a, B); const w = [...f.a[i]], o = new Float32Array(A.PN); A.swingPose(1, hitOf(B), o, B.kind, a.sty.b); w[1] = B.x; w[3] = B.z; w[4] = B.m === -1 ? Math.PI / 2 : -Math.PI / 2; w[5] = o; w[6] = B.m === -1 ? 1 : -1; w[7] = true; f.a[i] = w; } this.rec.push(f); this.recC = (this.recC || 0) + 1 / FPS; this.recT = 0;
  }
  stamp(k, d = {}) { this.marks.push({ i: Math.max(0, this.rec.length - (k === 'hit' ? 1 : 0)), k, ...d }); }
  record(dt) {
    const c = this.core, S = c.state, lim = this.mode === 'hr' ? (c.hrT || 4) + 1 : 1.3; if (!(S === 'flight' || (S === 'windup' && c.st > c.windT - 0.32) || S === 'inplay' || (S === 'post' && c.st < lim)) || this.script) return; this.recT = (this.recT || 0) + dt; if (this.recT < 1 / FPS) return; this.recT = this.recT > 0.08 ? 0 : this.recT - 1 / FPS; if (this.rec.length > 560) return;
    for (const q of this.cast.map.values()) if (q.vis && q.role === 'field' && (q.hop || 0) > 0.2) { const m = this.marks.find((x) => x.k === 'jump' && x.ac === q && this.rec.length - x.i < 24); if (!m) this.stamp('jump', { ac: q, h: q.hop, top: this.rec.length }); else if (q.hop > m.h) { m.h = q.hop; m.top = this.rec.length; } }
    this.recC = (this.recC || 0) + Math.max(dt, 1 / FPS); const w = this.cast.bat.g, bp = this.b.visible || !this.rec.length ? this.b.position : { x: this.rec.at(-1).b[0], y: this.rec.at(-1).b[1], z: this.rec.at(-1).b[2] }, f = { t: this.recC, ct: c.t, b: [bp.x, bp.y, bp.z, this.b.visible, c.ball.mode === 'held'], h: null, m: this.cast.mask.g.visible ? [...this.cast.mask.g.position.toArray(), ...this.cast.mask.g.quaternion.toArray()] : null, a: [], w: w.visible ? [w.position.x, w.position.y, w.position.z, w.quaternion.x, w.quaternion.y, w.quaternion.z, w.quaternion.w] : null }; for (const a of this.cast.map.values()) if (a.vis) f.a.push([a, a.g.position.x, a.g.position.y, a.g.position.z, a.r, Float32Array.from(a.ch.pose), a.pl.mir, a.ch.hasBat && !!a.ch.bat?.visible, a.pl.name === 'dive' || a.pl.name === 'slide' ? a.pl.name : '', a.gm, a.ch.lx, a.ch.ly, a.gw > 0.02 || a.mh > 0.02 ? armQ(a.ch) : null, a.ch.fx || 0]); if (c.ball.mode === 'held' && this.b.visible && this.hb) { const [a, bone] = this.hb, l = bone.worldToLocal(this.b.position.clone()); f.h = [a, bone, l]; } this.rec.push(f);
  }
  // 依事件組一段多機位重播；回傳秒數，0 表示沒有可播的
  replayOf(kind, info, on = {}) { if (this.rec.length < 24 || this.replay) return 0; const shots = plan(this, kind, info).filter((q) => q.b - q.a > 3); if (!shots.length) return 0; this.replay = { shots, k: 0, i: shots[0].a, cut: true, ...on }; this.lock = true; this.conf0 = this.conf.visible; this.conf.visible = false; this.dust.clear(); on.shot?.(shots[0]); return planLen(shots); }
  // 三振重播：依比賽時間走，回傳 true 表示整段播完
  kStep(R, q, dt) {
    if (R.ts == null || R.tk !== R.k) { R.ts = 0; R.tk = R.k; R.mt = R.sf = false; } else R.ts += dt; if (R.ts >= q.dur) { R.k++; if (R.k >= R.shots.length) { this.endReplay(); return true; } q = R.shots[R.k]; R.ts = 0; R.tk = R.k; R.cut = true; R.mt = R.sf = false; R.shot?.(q); }
    let t = R.ts, ct = q.seg[0][0]; for (const [a, b, d] of q.seg) { if (t <= d) { ct = a + ((b - a) * t) / d; break; } t -= d; ct = b; } R.ct = ct; const X = this.rec; let j = clamp(Math.floor(R.i) || 0, 0, X.length - 2); if (X[j].ct > ct) j = 0; while (j < X.length - 2 && X[j + 1].ct <= ct) j++; R.i = j + clamp((ct - X[j].ct) / Math.max(1e-4, X[j + 1].ct - X[j].ct), 0, 0.999); if (q.sw && !R.sf && ct >= q.e.t0 + q.e.T - 0.05) { R.sf = true; R.hit?.(); } if (!R.mt && ct >= q.te) { R.mt = true; R.mitt?.(); } return false;
  }
  // 球的位置直接由球路算；進了手套就跟著手套
  kBall(R, q) {
    const e = q.e, b = this.b, s = (R.ct - e.t0) / e.T; if (s < 0) return; b.visible = true; if (R.ct <= q.te) { b.position.set(...this.core.pitchPos(e, s)); return; } const a = this.cast.fielder('C'), g = a?.ch.glove; if (g) { g.updateWorldMatrix(true, false); const w = new V3(...pocket(a.ch.gKind)).applyMatrix4(g.matrixWorld), k = clamp((R.ct - q.te) / 0.03, 0, 1), p = this.core.pitchPos(e, 1.066); b.position.set(lerp(p[0], w.x, k), lerp(p[1], w.y, k), lerp(p[2], w.z, k)); }
  }
  // 球路：追球與側面是短短的尾跡，主審後上方把整條軌跡留在畫面上
  kTrace(R, q) {
    const e = q.e, N = 64; if (!this.krb) { const g = new THREE.BufferGeometry(), ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('a', new THREE.BufferAttribute(new Float32Array(N * 2), 1)); g.setAttribute('e', new THREE.BufferAttribute(new Float32Array(Array.from({ length: N * 2 }, (_, i) => (i % 2 ? -1 : 1))), 1)); for (let i = 0; i < N - 1; i++) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } g.setIndex(ix); this.krb = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color() } }, vertexShader: 'attribute float a,e; varying float v,w; void main(){v=a; w=e; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v,w; uniform vec3 c; void main(){ float k=smoothstep(.3,.5,abs(w)); gl_FragColor=vec4(mix(vec3(1.),c,k),min(v,1.)); \n#include <colorspace_fragment>\n }' })); this.krb.frustumCulled = false; this.krb.renderOrder = 19; this.scene.add(this.krb); this.kbd = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true, opacity: 0.95 }), 12); this.kbd.frustumCulled = false; this.kbd.renderOrder = 21; this.scene.add(this.kbd); }
    const full = q.trace > 1, t1 = Math.min(R.ct, q.te), t0 = Math.max(e.t0, t1 - q.trace), on = t1 > e.t0 + 0.004; this.krb.visible = on; this.kbd.visible = on && full; if (!on) return; const p = this.krb.geometry.attributes.position, al = this.krb.geometry.attributes.a, P = [], D2 = new V3(), S2 = new V3(), W = new V3(); for (let i = 0; i < N; i++) P.push(new V3(...this.core.pitchPos(e, (t0 + ((t1 - t0) * i) / (N - 1) - e.t0) / e.T)));
    const px = (v) => (this.cp.distanceTo(v) * Math.tan(rad(this.fov / 2))) / (this.vh / 2); for (let i = 0; i < N; i++) { D2.subVectors(P[Math.min(N - 1, i + 1)], P[Math.max(0, i - 1)]); W.subVectors(this.cp, P[i]); S2.crossVectors(D2, W).normalize().multiplyScalar(full ? Math.max(0.034, px(P[i]) * 4.2) : Math.max(0.026, px(P[i]) * 2) * (i / N)); p.setXYZ(i * 2, P[i].x + S2.x, P[i].y + S2.y, P[i].z + S2.z); p.setXYZ(i * 2 + 1, P[i].x - S2.x, P[i].y - S2.y, P[i].z - S2.z); const o = full ? 0.72 + 0.28 * (i / N) : (0.8 * i) / N; al.setX(i * 2, o); al.setX(i * 2 + 1, o); } p.needsUpdate = al.needsUpdate = true; this.krb.material.depthTest = !full; this.krb.material.uniforms.c.value.set(PITCHES[e.t]?.col || '#ffffff');
    if (full) { const M = (this.kM ||= new THREE.Matrix4()); for (let i = 0; i < 12; i++) { const s = (i + 0.5) / 12, t = e.t0 + s * e.T, v = new V3(...this.core.pitchPos(e, s)), r = t <= t1 ? Math.max(0.036, px(v) * 4.4) : 0; M.makeScale(r, r, r).setPosition(v); this.kbd.setMatrixAt(i, M); } this.kbd.instanceMatrix.needsUpdate = true; }
  }
  kZone(R, q) { // 重播時的好球帶與實際進壘點
    this.ov.visible = true; this.ov.rotation.y = 0; this.ov.position.set(0, 0, PLATE_Z); this.ov.scale.set(1, 1, 1); for (const o of [this.hz, this.pci, this.tgt, this.brk, this.last, this.sgR, this.mkT]) o.visible = false; if (this.zk !== 1.6) { this.zk = 1.6; for (const b of this.bars) b.scale.set(b.vt ? 1.6 : 1, b.vt ? 1 : 1.6, 1); } const hit = R.ct >= q.e.t0 + q.e.T, k = clamp((R.ct - q.e.t0 - q.e.T) / 0.03, 0, 1); this.mark.visible = hit; if (hit) { this.mark.position.set(q.e.x, q.e.y, 0); this.mkO.scale.setScalar(0.105 + 0.14 * (1 - k)); this.mkI.scale.setScalar(0.09); }
  }
  playReplay(dt) {
    const R = this.replay; let q = R.shots[R.k]; if (q.seg && this.kStep(R, q, dt)) return; q = R.shots[R.k]; const i0 = R.i; if (!q.seg) R.i += dt * FPS * q.sp; if (q.hitAt != null && i0 < q.hitAt && R.i >= q.hitAt) R.hit?.(); const left = q.seg ? q.dur - R.ts : (q.b - R.i) / (FPS * q.sp); if (R.k === R.shots.length - 1 && left < 0.26 && !R.w) { R.w = true; R.wipe?.(); }
    if (!q.seg && R.i >= q.b) { R.k++; if (R.k >= R.shots.length) { this.endReplay(); return; } q = R.shots[R.k]; R.i = q.a; R.cut = true; R.shot?.(q); }
    const n = this.rec.length - 1, F = this.rec[Math.min(n, Math.floor(R.i))], N2 = this.rec[Math.min(n, Math.floor(R.i) + 1)], k = R.i % 1, seen = new Set(), pp = (this.rp ||= new Float32Array(A.PN));
    for (const w of F.a) { const [a, x, y, z, r, Q, mir, bat, air, gm, lx, ly, aq, fx] = w; seen.add(a); if (a.ch.fx !== fx) a.ch.face(fx); a.g.visible = a.sh.visible = true; a.gear(gm); let e = N2.a.find((o) => o[0] === a) || w; if (Math.hypot(e[1] - x, e[3] - z) > 1.2) e = w; a.g.position.set(lerp(x, e[1], k), lerp(y, e[2], k), lerp(z, e[3], k)); a.g.rotation.y = angLerp(r, e[4], k); a.sh.position.set(a.g.position.x, a.sh.position.y, a.g.position.z); for (let i = 0; i < A.PN; i++) pp[i] = lerp(Q[i], e[5][i], k); if (a.ch.bat) a.ch.bat.visible = bat; a.ch.lx = lx; a.ch.ly = ly; a.ch.apply(pp, { bat, mirror: mir, air: !!air }); if (a.ch.glove) { a.ch.glove.quaternion.identity(); } if (aq) armSet(a.ch, aq, e[12] || aq, k); if (q !== R.sq) a.sk = null; this.skid(a, air, a.g.position.x, a.g.position.z, a.g.rotation.y, dt * q.sp); } if (q !== R.sq) { R.sq = q; this.dust.clear(); } this.dustUpdate(dt * q.sp); for (const a of this.cast.map.values()) if (!seen.has(a)) { a.g.visible = a.sh.visible = false; }
    { const M = this.cast.mask.g, m = F.m, e = N2.m || m; M.visible = !!m; if (m) { M.position.set(lerp(m[0], e[0], k), lerp(m[1], e[1], k), lerp(m[2], e[2], k)); M.quaternion.set(m[3], m[4], m[5], m[6]).slerp(Q1.set(e[3], e[4], e[5], e[6]), k); } }
    const W = this.cast.bat.g; W.visible = !!F.w; if (F.w) { W.position.set(F.w[0], F.w[1], F.w[2]); W.quaternion.set(F.w[3], F.w[4], F.w[5], F.w[6]); }
    const b = this.b, far = Math.hypot(F.b[0] - N2.b[0], F.b[1] - N2.b[1], F.b[2] - N2.b[2]) > 3.5; b.visible = F.b[3]; const hw = (H) => { H[1].updateWorldMatrix(true, false); const v = H[1].localToWorld(H[2].clone()); return [v.x, v.y, v.z]; }; if (F.h || N2.h) { const p0 = F.h ? hw(F.h) : F.b, p1 = N2.h ? hw(N2.h) : N2.b, s = Math.hypot(p0[0] - p1[0], p0[1] - p1[1], p0[2] - p1[2]) > 3.5 ? 0 : k; b.position.set(lerp(p0[0], p1[0], s), lerp(p0[1], p1[1], s), lerp(p0[2], p1[2], s)); } else b.position.set(far ? F.b[0] : lerp(F.b[0], N2.b[0], k), far ? F.b[1] : lerp(F.b[1], N2.b[1], k), far ? F.b[2] : lerp(F.b[2], N2.b[2], k)); b.rotation.x += dt * 14 * q.sp; this.trail.visible = false; if (q.seg) this.kBall(R, q);
    if (q.fan) { if (R.fk !== R.k) { R.fk = R.k; this.crowd.mood(q.fan[0], q.fan[1], 3.2, 1, 5); } R.ft = R.cut ? 0 : (R.ft || 0) + dt; this.fanCam(q.fan[0], R.ft); R.cut = false; this.bsh.visible = false; return; }
    const c = q.cam(this, b.position, smooth(q.seg ? clamp(R.ts / q.dur, 0, 1) : (R.i - q.a) / (q.b - q.a))), fv = this.fovFor(c.f, 0.62); this.look(c.p, c.l, fv, c.k || 60, R.cut); R.cut = false; this.lastV = 'x'; const mr = (BALL_PX * 1.5 * this.cp.distanceTo(b.position) * Math.tan(rad(fv / 2))) / (this.vh / 2); b.scale.setScalar(F.b[4] && !q.seg ? 1 : Math.max(1, mr / BALL)); if (q.seg) this.kTrace(R, q); this.bsh.visible = b.visible && !F.b[4]; this.bsh.position.set(b.position.x, 0.03, b.position.z);
  }
  dustUpdate(dt) { this.chalkTrail(dt); const E = this.at?.E; if (E) this.dust.li.value = clamp((E.hi * 0.85 + E.si * 0.62) / Math.PI, 0.28, 1.05); else this.dust.li.value = 0.92; this.dust.update(dt, this.wv || undefined); }
  endReplay() {
    const R = this.replay; if (!R) return; this.replay = null; this.lock = false; this.conf.visible = !!this.conf0 && this.cfT > 0; for (const a of this.cast.map.values()) { a.g.visible = a.sh.visible = a.vis; if (a.ch.bat) a.ch.bat.visible = !!a.ch.hasBat; a.ch.face(a.mt > 0 ? a.mood : a.base ?? 0); } this.cast.bat.g.visible = false; this.cast.bat.on = false; this.lastV = '';
    if (this.mode === 'hr') { const L = this.core.runners.filter((r) => r.trot).sort((a, b) => b.u - a.u); L.forEach((r) => { if (r.done) return; r.delay = 0; if (!r.isB) { r.u = 4; r.done = true; r.tS = r.at = this.core.t; return; } r.u = Math.max(r.u, 3.42); const a = this.cast.map.get(r.pid + 'player'), [x, z] = pathPos(Math.min(4, r.u)); if (a) { a.gear('run'); a.show(true); a.setPos(x, z, Math.atan2(-x, -z)); a.ox = a.oz = 0; } }); this.hrCut = false; } R.done?.();
  }
  dispose() { this.off?.(); this.wear?.dispose(); this.cast.dispose(); this.crowd.dispose(); for (const s of this.sq) s.dispose(); this.st.dispose(); this.scene.traverse((o) => { o.geometry?.dispose?.(); }); this.r.renderLists.dispose(); }
}
export { polar, D, smooth, damp, CS, A };
