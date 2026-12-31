// 場地耗損：標線被踩淡、紅土被滑壘與腳步翻起、投手丘被前跨腳鏟出凹洞。第五局結束整理場地後恢復全新
import * as THREE from '../vendor/three.module.min.js';
import { RUBBER, BASES } from '../match/field.js';
import { onChalk } from './dust.js';
import { clamp } from '../util.js';

const N = 256, SP = 64, CZ = -20, F = 6.4; // 內野大圖 64 公尺見方；本壘與投手丘各一張 6.4 公尺的細圖
const tex = (w) => { const d = new Uint8Array(w * N * 4), t = new THREE.DataTexture(d, w, N, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
const J = (k) => (Math.random() - 0.5) * 2 * k;
export class Wear {
  // u：地面著色器的參數。R 白線磨掉、G 土被翻起、B 散開的石灰
  constructor(u) { this.u = u; this.a = tex(N); this.f = tex(N * 2); u.uWa.value = this.a; u.uWf.value = this.f; u.uWs.value.set(1, 1); this.W = [{ t: this.a, w: N, ox: 0, x: 0, z: CZ, s: SP }, { t: this.f, w: N * 2, ox: 0, x: 0, z: 0, s: F }, { t: this.f, w: N * 2, ox: N, x: 0, z: RUBBER, s: F }]; this.d = new Set(); this.up = 0; this.h = 0; this.n = 0; this.groomed = false; this.st = new Map(); }
  stamp(x, z, rx, rz, a, r, g, b = 0) {
    for (const M of this.W) {
      const c = M.s / N, m = c * 0.75, qx = Math.max(rx, m), qz = Math.max(rz, m), k = (rx * rz) / (qx * qz), R = Math.max(qx, qz), px = (x - M.x) / c + N / 2, pz = (z - M.z) / c + N / 2, e = R / c + 1; if (px < -e || pz < -e || px > N + e || pz > N + e) continue; const ca = Math.cos(a), sa = Math.sin(a), D = M.t.image.data;
      for (let j = Math.max(0, Math.floor(pz - e)); j <= Math.min(N - 1, Math.ceil(pz + e)); j++) for (let i = Math.max(0, Math.floor(px - e)); i <= Math.min(N - 1, Math.ceil(px + e)); i++) { const dx = (i + 0.5 - px) * c, dz = (j + 0.5 - pz) * c, u = (dx * ca - dz * sa) / qx, v = (dx * sa + dz * ca) / qz, l = u * u + v * v; if (l >= 1) continue; const w = (1 - l) * (0.75 + Math.random() * 0.5) * k, o = (j * M.w + M.ox + i) * 4; for (let q = 0; q < 3; q++) { const am = (q === 0 ? r : q === 1 ? g : b) * w; if (am > 0) { const f = (255 - D[o + q]) * Math.min(1, am); D[o + q] += Math.floor(f) + (Math.random() < f % 1 ? 1 : 0); } } }
      this.d.add(M.t);
    }
  }
  foot(x, z, r, k = 1) { this.stamp(x, z, 0.1, 0.17, r, 0.38 * k, 0.13 * k, onChalk(x, z) ? 0.05 * k : 0); }
  // 滑壘、撲壘、撲接留下的長痕
  slide(x, z, r, head) { const c = onChalk(x, z); this.stamp(x, z, head ? 0.32 : 0.24, 0.3, r, 0.55, 0.3, c ? 0.4 : 0); }
  // 一球：投手的前跨腳、後腳，打者與捕手的腳
  pitch(lefty, bx, bz = 0, cz = 1.7) {
    const s = lefty ? -1 : 1, j = () => J(0.05); this.n++; this.stamp(-0.1 * s + j(), RUBBER + 1.74 + j(), 0.17, 0.3, 0.08 * s, 0, 0.06); this.stamp(-0.1 * s + j(), RUBBER + 1.98 + j(), 0.2, 0.12, 0, 0, 0.022); this.stamp(-0.14 * s + j(), RUBBER + 0.24, 0.3, 0.13, 0, 0, 0.05); this.stamp(-0.16 * s + j(), RUBBER + 0.62, 0.1, 0.42, 0.1 * s, 0, 0.022); this.stamp(0.42 * s + j(), RUBBER + 1.7 + j(), 0.16, 0.2, 0, 0, 0.022);
    if (bx) { const c = Math.sign(bx) * 0.98, q = Math.random(); const [lx, lz] = q < 0.4 ? [c - Math.sign(bx) * 0.61, J(0.85)] : q < 0.6 ? [c + J(0.55), 0.87] : q < 0.8 ? [c + J(0.55), -0.97] : [c + Math.sign(bx) * 0.61, J(0.85)]; this.stamp(lx, lz, 0.2, 0.24, J(1.5), 0.42, 0.03, 0.05); const e = Math.random() < 0.5 ? -1 : 1; this.stamp(e * 0.55, 1.75 + J(0.9), 0.16, 0.24, 0, 0.3, 0.03, 0.03); } // 打擊區、捕手區的線被鞋釘刮掉
    if (bx) for (const q of [-0.3, 0.36]) this.stamp(bx + j(), bz + q + j(), 0.2, 0.15, 0, 0.05, q > 0 ? 0.055 : 0.04, 0.004); for (const q of [-0.32, 0.32]) this.stamp(q + j(), cz + j(), 0.13, 0.2, 0, 0.045, 0.035);
  }
  // 沒有播出來的半局：補上差不多的耗損
  half() { for (let i = 0; i < 15; i++) this.pitch(Math.random() < 0.3, Math.random() < 0.65 ? -0.98 : 0.98); for (let i = 0; i < 4; i++) { const s = Math.random() < 0.7 ? 1 : -1; for (let d = 1; d < 27; d += 0.9) this.foot(s * d * 0.707 + J(0.3), -d * 0.707 + J(0.3), 0.78 * s); } for (const [x, z] of [[8, -30], [-8, -30], [15, -21], [-15, -21]]) for (let i = 0; i < 12; i++) this.foot(x + J(1.2), z + J(1.2), J(3)); if (Math.random() < 0.4) { const [x, z] = BASES[2] || [0, -38.8]; for (let i = 0; i < 12; i++) this.slide(x + 1.6 - i * 0.13, z + 1.6 - i * 0.13, -2.36, false); } }
  reset() { this.a.image.data.fill(0); this.f.image.data.fill(0); this.a.needsUpdate = this.f.needsUpdate = true; this.u.uWs.value.set(1, 1); this.d.clear(); this.n = 0; }
  groom() { this.reset(); this.groomed = true; this.h = 10; }
  update(dt, gs, actors) {
    const h = (gs.inn - 1) * 2 + gs.half; if (!this.groomed && gs.innings >= 7 && h >= 10) this.groom(); if (h > this.h) { for (let i = this.h; i < h; i++) { if (this.n < 5) this.half(); this.n = 0; } this.h = h; }
    if (actors) for (const a of actors) { if (!a.vis || a.y > 0.4) { this.st.delete(a); continue; } let s = this.st.get(a); if (!s) this.st.set(a, (s = { x: a.x, z: a.z, k: 1 })); const d = Math.hypot(a.x - s.x, a.z - s.z); if (d > 4) { s.x = a.x; s.z = a.z; continue; } const n = a.pl.name; if (n === 'slide' || n === 'dive') { if (d > 0.14) { s.x = a.x; s.z = a.z; const f = n === 'dive' ? 0.5 : 0.1; this.slide(a.x + Math.sin(a.r) * f, a.z + Math.cos(a.r) * f, a.r, n === 'dive'); } } else if (d > 0.7) { const r = Math.atan2(a.x - s.x, a.z - s.z); s.x = a.x; s.z = a.z; s.k = -s.k; this.foot(a.x + Math.cos(r) * 0.11 * s.k, a.z - Math.sin(r) * 0.11 * s.k, r); } }
    if ((this.up -= dt) < 0 && this.d.size) { this.up = 0.3; for (const t of this.d) t.needsUpdate = true; this.d.clear(); }
  }
  dispose() { this.a.dispose(); this.f.dispose(); }
}
// 著色器：讀耗損圖
export const WEAR = `uniform sampler2D uWa,uWf; uniform vec2 uWs;
vec3 wearC(vec2 p){ vec2 a=(p-vec2(0.,${CZ}.))/${SP}.+.5; if(a.x<=0.||a.x>=1.||a.y<=0.||a.y>=1.) return vec3(0.); vec2 b=p/${F}+.5,m=(p-vec2(0.,${RUBBER.toFixed(3)}))/${F}+.5; vec3 t; if(b.x>.005&&b.x<.995&&b.y>.005&&b.y<.995) t=texture2D(uWf,vec2(b.x*.5,b.y)).rgb; else if(m.x>.005&&m.x<.995&&m.y>.005&&m.y<.995) t=texture2D(uWf,vec2(.5+m.x*.5,m.y)).rgb; else t=texture2D(uWa,a).rgb; return t*uWs.xyx; }
// 被翻起的土：凹下去的地方偏深，邊緣堆起來的土偏亮
vec3 soilW(vec3 di,vec2 p,float g,float w){ if(g<.01) return di; float n=h21(floor(p*46.))*.5+vn2(p*17.)*.5; float e=max(.045,w); float gx=wearC(p+vec2(e,0.)).g-wearC(p-vec2(e,0.)).g, gz=wearC(p+vec2(0.,e)).g-wearC(p-vec2(0.,e)).g; float s=clamp((gx*.7+gz)*1.1*(1.-smoothstep(.1,.5,w)),-.4,.4); return di*(1.-g*(.24+.34*n))*(1.+s)+di*g*.1*step(.8,n); }
`;
