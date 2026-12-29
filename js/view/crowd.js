// 觀眾：單一 InstancedMesh，頂點著色器負責起身、跳躍、揮加油棒；配色與動作依主客隊與攻守連動
import * as THREE from '../vendor/three.module.min.js';
import { TEAMS } from '../data.js';
import { rgb } from './build.js';
import { RNG, clamp } from '../util.js';

function fanGeo(low) {
  const p = [], n = [], a = [], ix = []; // a：0 身體 1 頭 2 頭髮 3 左臂 4 右臂 5 左棒 6 右棒 7 褲
  const add = (g, part, m) => { g.applyMatrix4(m); const P = g.attributes.position, N = g.attributes.normal, o = p.length / 3; for (let i = 0; i < P.count; i++) { p.push(P.getX(i), P.getY(i), P.getZ(i)); n.push(N.getX(i), N.getY(i), N.getZ(i)); a.push(part); } if (g.index) for (let i = 0; i < g.index.count; i++) ix.push(o + g.index.getX(i)); else for (let i = 0; i < P.count; i++) ix.push(o + i); };
  const M = (x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
  add(new THREE.CylinderGeometry(0.13, 0.2, 0.44, low ? 5 : 7, 1, true), 0, M(0, 0.48, 0, 1, 1, 0.78));
  if (!low) add(new THREE.BoxGeometry(0.34, 0.16, 0.42), 7, M(0, 0.2, 0.12)); add(new THREE.SphereGeometry(0.21, low ? 6 : 8, low ? 4 : 5), 1, M(0, 0.92, 0.01)); add(new THREE.SphereGeometry(0.232, low ? 6 : 8, low ? 2 : 3, 0, 6.2832, 0, 1.45), 2, M(0, 0.945, -0.025));
  for (const s of [1, -1]) { add(new THREE.BoxGeometry(0.085, 0.36, 0.085), s > 0 ? 3 : 4, M(s * 0.215, 0.5, 0)); add(new THREE.BoxGeometry(0.075, 0.42, 0.075), s > 0 ? 5 : 6, M(s * 0.215, 0.16, 0)); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(a, 1)); g.setIndex(ix); return g;
}
const SKIN = ['#F3C9A5', '#E9BC95', '#DDA87E', '#FBDCC0'], HAIR = ['#17161B', '#221C1C', '#2B211E', '#4A3226', '#17161B'], CASUAL = ['#F2F4F5', '#2C3A4B', '#D8C7A6', '#7D8B98', '#C85A4A', '#3E6A8E', '#5C7F5A', '#E3B24A', '#1F2329', '#C9D6DE'];
const isDark = (c) => c === '#1D1E2A' || c === '#1B1B22';

export class Crowd {
  constructor(st, { home, away, fill = 0.7, max = 4200, playoff = false, low = false, seed = 5 } = {}) {
    const rng = new RNG(seed), rz = Object.values(st.stage || {}), S = st.seats.filter((s) => !rz.some((q) => { const dx = s.x - q.x, dz = s.z - q.z, f = dx * Math.sin(q.ry) + dz * Math.cos(q.ry), l = dx * Math.cos(q.ry) - dz * Math.sin(q.ry); return Math.abs(l) < 7.6 && f > -4.4 && f < 3; })), H = TEAMS[home], A = TEAMS[away]; const pic = []; const total = S.length, want = Math.min(max, Math.round(total * fill)); const ord = rng.shuffle(S.map((_, i) => i));
    // 前排與應援區優先坐滿
    ord.sort((a, b) => key(S[a]) - key(S[b])); function key(s) { return s.row * 0.05 + (s.z0 === 'up' ? 1.2 : s.z0 === 'in' ? 0 : 0.45) + ((s.x * 13.7 + s.z * 7.3) % 1 + 1) % 1 * 1.5; }
    const n = Math.min(want, total), sel = ord.slice(0, n); const pos = new Float32Array(n * 4), c1 = new Float32Array(n * 3), c2 = new Float32Array(n * 3), c3 = new Float32Array(n * 3), c4 = new Float32Array(n * 3), mis = new Float32Array(n * 4);
    sel.forEach((si, i) => {
      const s = S[si]; let side; // 0 主 1 客 0.5 中立
      const left = s.x < 0; const r = rng.next(); if (s.z0 === 'ofL') side = r < 0.84 ? 1 : r < 0.94 ? 0.5 : 0; else if (s.z0 === 'ofR') side = r < 0.72 ? 0 : 0.5; else if (playoff) side = left ? (r < 0.8 ? 1 : 0.5) : r < 0.84 ? 0 : 0.5; else { const th = Math.atan2(s.x, -s.z); const pocket = !st.ofP && left && th > -1.25; const by3 = left && s.z > -36 && s.x < -6; side = pocket || by3 ? (r < (pocket ? 0.8 : 0.64) ? 1 : r < 0.84 ? 0.5 : 0) : r < 0.68 ? 0 : r < 0.72 ? 1 : 0.5; }
      const T = side === 1 ? A : H; let sh; if (side === 0.5) sh = rng.pick(CASUAL); else { const q = rng.next(); sh = side === 0 ? (q < 0.52 ? '#FBFBFA' : q < 0.86 ? T.c1 : T.c2) : q < 0.66 ? T.c1 : q < 0.86 ? '#FBFBFA' : T.c2; }
      const cap = rng.chance(side === 0.5 ? 0.25 : 0.55), st2 = isDark(T.c1) ? T.c2 : T.c1; pos.set([s.x, s.y, s.z, s.r + rng.f(-0.12, 0.12)], i * 4); c1.set(rgb(sh), i * 3); c2.set(rgb(rng.pick(SKIN)), i * 3); c3.set(rgb(cap ? (side === 0.5 ? rng.pick(CASUAL) : T.cap) : rng.pick(HAIR)), i * 3); c4.set(rgb(side === 0.5 ? '#FFFFFF' : rng.chance(0.75) ? st2 : isDark(T.c2) ? '#FFFFFF' : T.c2), i * 3); mis.set([rng.next(), side, side === 0.5 ? 0 : rng.chance(0.62) ? 1 : 0, rng.f(1.14, 1.36)], i * 4); void pic;
    });
    const g = fanGeo(low); g.instanceCount = n; g.setAttribute('iP', new THREE.InstancedBufferAttribute(pos, 4)); g.setAttribute('i1', new THREE.InstancedBufferAttribute(c1, 3)); g.setAttribute('i2', new THREE.InstancedBufferAttribute(c2, 3)); g.setAttribute('i3', new THREE.InstancedBufferAttribute(c3, 3)); g.setAttribute('i4', new THREE.InstancedBufferAttribute(c4, 3)); g.setAttribute('iM', new THREE.InstancedBufferAttribute(mis, 4));
    const L = st.S || {}; const sd = new THREE.Vector3(...(L.sd || [0.3, 1, 0.4])).normalize();
    this.u = { uT: { value: 0 }, uB: { value: 0 }, uC: { value: new THREE.Vector2(0.2, 0.2) }, uE: { value: new THREE.Vector2(0, 0) }, uSd: { value: sd }, uSun: { value: new THREE.Vector3(...rgb(L.sun || '#ffffff')).multiplyScalar((L.si || 2.4) / 3.1) }, uAmb: { value: new THREE.Vector3(...rgb(L.hs || '#dddddd')).multiplyScalar((L.hi || 1.5) / 3.0 * (st.time === 'night' ? 1.55 : st.time === 'dome' ? 1.3 : 1.1)) }, fogColor: { value: new THREE.Color(L.fog || '#8899aa') }, fogNear: { value: 200 }, fogFar: { value: 900 }, uW: { value: -1 }, uK: { value: 0 }, uR: { value: 0 }, uP1: { value: new THREE.Vector4(0, 0, 0, 1) }, uP2: { value: new THREE.Vector4(0, 0, 0, 1) } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: `attribute float part; attribute vec4 iP; attribute vec3 i1,i2,i3,i4; attribute vec4 iM; uniform float uT,uB,uW,uK,uR; uniform vec4 uP1,uP2; uniform vec2 uC,uE; uniform vec3 uSd,uSun,uAmb; uniform float fogNear,fogFar; varying vec3 vC; varying float vF;
void main(){ float sd=iM.x, ch=mix(uC.x,uC.y,iM.y), ex=mix(uE.x,uE.y,iM.y); if(iM.y==.5){ch*=.35; ex=max(uE.x,uE.y)*.7;} float up=smoothstep(.12,.5,ch*1.15-sd*.45); float jump=step(sd*.8,ex); float stand=max(up,jump); 
 vec3 p=position; float beat=uB*3.14159; float ph=(sd-.5)*.55; float bo=abs(sin(beat+ph)); 
 float arm=0.; float clap=0.; if(part>2.5&&part<6.5){ float left=mod(part,2.)>.5?1.:-1.; float rest=.18; float cheerA=mix(2.0,2.85,.5+.5*sin(beat+ph)); float drumA=1.35+.5*sin(beat+ph); float a=mix(rest,mix(drumA,cheerA,step(.35,fract(sd*7.3+uK*.5))),up); a=mix(a,2.75+.25*sin(uT*11.+sd*9.),jump); float wv=uW<0.?0.:exp(-pow((atan(iP.x,-iP.z)-uW)*3.2,2.)); a=mix(a,2.9,wv); stand=max(stand,wv); 
  vec3 q=p-vec3(left*.215,.66,0.); float f=mix(.35,.9,up); float ca=cos(a),sa=sin(a); q=vec3(q.x, q.y*ca, -q.y*sa); float o=left*(1.-abs(sin(beat+ph))*f)*.12*stand; q.x+=o; p=q+vec3(left*.215,.66,0.); if(part>4.5&&(iM.z<.5||stand<.15)) p=vec3(0.,.5,0.); }
 if(part>6.5) p.z=mix(p.z,p.z*.35,stand); float h=stand*.17+bo*.075*up+jump*abs(sin(uT*8.+sd*6.))*.2; float sw=sin(beat*.5+ph*.5)*.07*up; p.x+=sw*p.y; p.y+=h; p*=iM.w; float c=cos(iP.w),s=sin(iP.w); vec3 w=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c)+iP.xyz; vec3 nn=vec3(normal.x*c+normal.z*s,normal.y,-normal.x*s+normal.z*c);
 vec3 col=part<.5?i1:part<1.5?i2:part<2.5?i3:part<4.5?mix(i1,i2,step(position.y,.47)):part<6.5?i4:vec3(.14,.17,.23); float pn=step(fract(sd*13.7),uR); if(pn>.5&&part<4.5&&!(part>.5&&part<1.5)&&!(part>2.5&&position.y<.47)){ float q=fract(sd*41.3); vec3 pc=q<.4?vec3(.86,.9,.95):q<.7?vec3(.95,.78,.16):q<.87?vec3(.2,.45,.78):vec3(.82,.3,.36); col=mix(col,pc,.86); } float l=max(dot(nn,uSd),0.); vC=col*(uAmb*1.05+uSun*l*.95); vec4 mv=viewMatrix*vec4(w,1.); vF=smoothstep(fogNear,fogFar,-mv.z); gl_Position=projectionMatrix*mv; if(dot(vec4(w,1.),uP1)<0.||dot(vec4(w,1.),uP2)<0.) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec3 vC; varying float vF; uniform vec3 fogColor; void main(){ gl_FragColor=vec4(mix(vC,fogColor,vF),1.);\n#include <colorspace_fragment>\n}` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.n = n; this.cheer = [0.2, 0.2]; this.exc = [0, 0]; this.tc = [0.2, 0.2];
  }
  // 天色與雨衣
  setEnv(E) { const u = this.u, k = 1.1 + 0.45 * E.nt; u.uSun.value.set(...E.sun).multiplyScalar(E.si / 3.1); u.uAmb.value.set(...E.hs).multiplyScalar((E.hi / 3) * k); u.uSd.value.copy(E.dir); u.fogColor.value.setRGB(E.fog[0], E.fog[1], E.fog[2], 'srgb-linear'); u.fogNear.value = E.near; u.fogFar.value = E.far; }
  setRain(k) { this.u.uR.value += (k - this.u.uR.value) * 0.02; }
  // 應援熱度（0~1）與爆發（跳起歡呼秒數）
  setCheer(h, a) { this.tc[0] = h; this.tc[1] = a; }
  burst(side, sec = 2.5, k = 1) { this.exc[side] = Math.max(this.exc[side], sec); this.bk = k; }
  wave() { this.wt = 0; }
  update(dt, beat) { const u = this.u; u.uT.value += dt; u.uB.value = beat; for (const i of [0, 1]) { this.cheer[i] += (this.tc[i] - this.cheer[i]) * Math.min(1, dt * 1.6); this.exc[i] = Math.max(0, this.exc[i] - dt); } u.uC.value.set(...this.cheer); u.uE.value.set(clamp(this.exc[0] * 1.4, 0, 1) * (this.bk || 1), clamp(this.exc[1] * 1.4, 0, 1) * (this.bk || 1)); if (this.wt != null) { this.wt += dt; u.uW.value = -3.4 + this.wt * 1.5; if (this.wt > 4.6) { this.wt = null; u.uW.value = -1; } } }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}
