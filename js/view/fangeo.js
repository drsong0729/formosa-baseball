// 觀眾造型的幾何：依髮型與帽子分成幾種，每種各畫一批（InstancedMesh）
// 頂點屬性 a = (部位, 顏色槽, 片段著色種類, 沿手臂或棒子的位置 0~1)
//   部位：0 身體 1 頭 3 左臂 4 右臂 5 左棒 6 右棒 7 大腿 8 相機 9 毛巾
//   顏色槽：0 上衣 1 膚色 2 頭髮 3 帽子 4 加油棒 5 褲子 6 副色 7 黑 8 鏡頭白 9 金屬 10 上臂袖子 11 前臂（長袖或皮膚）
//   片段種類：0 平塗 1 臉 2 上衣花樣 3 頭髮 4 毛巾 5 帽子
import * as THREE from '../vendor/three.module.min.js';

const M = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const sph = (r, w, h, a0 = 0, a1 = 6.28319, t0 = 0, t1 = 3.14159) => new THREE.SphereGeometry(r, w, h, a0, a1, t0, t1), BACK = 3.14159; // 球面 phi：正面在 1.5708，背面在 4.7124

class Fan {
  constructor() { this.p = []; this.n = []; this.a = []; this.i = []; }
  add(g, part, slot, m = null, kind = 0) { if (m) g.applyMatrix4(m); const P = g.attributes.position, N = g.attributes.normal, o = this.p.length / 3; for (let i = 0; i < P.count; i++) { this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.a.push(part, slot, kind, 0); } if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(o + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(o + i); return this; }
  // 沿長度的管：R 為 [位置, 半徑, 顏色槽]，實際位置在著色器決定
  tube(part, R, seg) { const o = this.p.length / 3; for (const [t, r, s] of R) for (let j = 0; j < seg; j++) { const q = (j / seg) * 6.28319; this.p.push(Math.cos(q) * r, 0, Math.sin(q) * r); this.n.push(Math.cos(q), 0, Math.sin(q)); this.a.push(part, s, 0, t); } for (let k = 0; k < R.length - 1; k++) for (let j = 0; j < seg; j++) { const a = o + k * seg + j, b = o + k * seg + ((j + 1) % seg), c = a + seg, d = b + seg; this.i.push(a, c, b, b, c, d); } for (let j = 1; j < seg - 1; j++) { const e = o + (R.length - 1) * seg; this.i.push(e, e + j + 1, e + j); } return this; }
  lathe(L, seg, part, slot, kind, sz) { const o = this.p.length / 3; L.forEach(([y, r], k) => { const a = L[Math.max(0, k - 1)], b = L[Math.min(L.length - 1, k + 1)], ny = -(b[1] - a[1]), nr = b[0] - a[0], q = Math.hypot(ny, nr) || 1; for (let j = 0; j <= seg; j++) { const t = (j / seg) * 6.28319, s = Math.sin(t), c = Math.cos(t); this.p.push(s * r, y, c * r * sz); this.n.push((s * nr) / q, ny / q, (c * nr) / q); this.a.push(part, slot, kind, 0); } }); for (let k = 0; k < L.length - 1; k++) for (let j = 0; j < seg; j++) { const a = o + k * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; this.i.push(a, b, c, b, d, c); } return this; }
  build() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(this.a, 4)); g.setIndex(this.i); return g; }
}

export const HR = 0.205, HY = 0.915; // 頭的半徑與高度
const HAIR = {
  // 短髮：頭殼往後傾，露出額頭與耳朵
  short(F, d) { F.add(sph(0.222, d ? 12 : 7, d ? 5 : 3, 0, 6.28319, 0, 1.62), 1, 2, M(0, HY + 0.012, -0.012, 1, 1, 1, -0.5), 3); if (d) F.add(sph(0.075, 6, 4), 1, 2, M(0.05, HY + 0.165, 0.12, 1.5, 0.6, 0.8, 0.5, 0, -0.25), 3); },
  // 抓翹短髮
  spiky(F, d) { this.short(F, 0); for (const [x, z, a, b] of [[-0.11, 0.08, 0.5, 0.45], [0, 0.12, 0.75, 0], [0.11, 0.08, 0.5, -0.45], [-0.06, -0.02, 0, 0.25], [0.07, -0.02, 0, -0.25], [0, -0.12, -0.5, 0]]) F.add(new THREE.ConeGeometry(0.062, 0.15, d ? 5 : 4, 1, true), 1, 2, M(x, HY + 0.215 - Math.abs(x) * 0.35, z, 1, 1, 1, a, 0, b), 3); },
  // 鮑伯頭：後面到脖子，前面齊瀏海
  bob(F, d) { F.add(sph(0.226, d ? 12 : 8, d ? 4 : 3, 0, 6.28319, 0, 1.1), 1, 2, M(0, HY + 0.008, -0.008), 3); F.add(sph(0.236, d ? 10 : 6, 3, BACK - 0.35, BACK + 0.7, 1.0, 1.35), 1, 2, M(0, HY, -0.01, 1.02, 1, 1.02), 3); },
  // 長髮：披到背後
  long(F, d) { this.bob(F, d); F.lathe([[0.42, 0.1], [0.55, 0.15], [0.74, 0.165], [0.86, 0.15]], d ? 8 : 5, 1, 2, 3, 0.42); const n = F.p.length / 3, c = 4 * ((d ? 8 : 5) + 1); for (let i = n - c; i < n; i++) F.p[i * 3 + 2] -= 0.135; },
  // 馬尾
  pony(F, d) { F.add(sph(0.223, d ? 12 : 8, d ? 5 : 3, 0, 6.28319, 0, 1.6), 1, 2, M(0, HY + 0.012, -0.012, 1, 1, 1, -0.42), 3); F.add(sph(0.08, d ? 7 : 5, d ? 6 : 4), 1, 2, M(0, HY - 0.02, -0.28, 0.95, 2.1, 0.9, 0.35), 3); if (d) F.add(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 6, 1, true), 1, 6, M(0, HY + 0.1, -0.225, 1, 1, 1, -0.9)); },
  // 丸子頭
  bun(F, d) { F.add(sph(0.223, d ? 12 : 8, d ? 5 : 3, 0, 6.28319, 0, 1.6), 1, 2, M(0, HY + 0.012, -0.012, 1, 1, 1, -0.42), 3); F.add(sph(0.092, 8, 6), 1, 2, M(0, HY + 0.235, -0.08), 3); },
  // 雙馬尾
  twin(F, d) { F.add(sph(0.223, d ? 12 : 8, d ? 5 : 3, 0, 6.28319, 0, 1.6), 1, 2, M(0, HY + 0.012, -0.012, 1, 1, 1, -0.42), 3); for (const s of [1, -1]) F.add(sph(0.07, 7, 5), 1, 2, M(s * 0.235, HY - 0.05, -0.05, 0.9, 1.9, 0.9, 0, 0, s * 0.22), 3); },
  // 捲髮
  curly(F, d) { for (const [x, y, z, r] of [[0, 0.15, -0.02, 0.15], [0.13, 0.1, -0.02, 0.125], [-0.13, 0.1, -0.02, 0.125], [0.1, 0.0, -0.13, 0.13], [-0.1, 0.0, -0.13, 0.13], [0, 0.07, -0.16, 0.14], [0.08, 0.17, 0.09, 0.09], [-0.08, 0.17, 0.09, 0.09]].slice(0, d ? 8 : 6)) F.add(new THREE.IcosahedronGeometry(r, d ? 1 : 0), 1, 2, M(x, HY + y, z), 3); },
  // 頂上稀疏：只有後腦與兩側
  bald(F) { F.add(sph(0.219, 10, 3, BACK - 0.45, BACK + 0.9, 1.2, 0.85), 1, 2, M(0, HY, -0.006), 3); },
  // 棒球帽
  cap(F, d) { F.add(sph(0.226, d ? 12 : 7, d ? 5 : 3, 0, 6.28319, 0, 1.52), 1, 3, M(0, HY + 0.03, -0.006), 5); F.add(sph(0.2, d ? 9 : 6, 2, -0.2, BACK + 0.4, 0, 1.5708), 1, 3, M(0, HY + 0.038, 0.095, 0.98, 0.2, 1.1, 0.16)); F.add(sph(0.215, d ? 9 : 6, 2, BACK - 0.2, BACK + 0.4, 1.4, 0.62), 1, 2, M(0, HY, -0.012), 3); },
  // 棒球帽加長髮
  caplong(F, d) { this.cap(F, d); F.lathe([[0.45, 0.1], [0.58, 0.145], [0.76, 0.17], [0.9, 0.19]], d ? 8 : 5, 1, 2, 3, 0.45); const c = 4 * ((d ? 8 : 5) + 1), n = F.p.length / 3; for (let i = n - c; i < n; i++) F.p[i * 3 + 2] -= 0.125; },
  // 漁夫帽
  bucket(F, d) { F.lathe([[HY + 0.02, 0.31], [HY + 0.085, 0.235], [HY + 0.2, 0.2], [HY + 0.235, 0.16], [HY + 0.24, 0.001]], d ? 12 : 8, 1, 3, 5, 1); F.add(sph(0.23, d ? 9 : 6, 2, BACK - 0.3, BACK + 0.6, 1.3, 0.9), 1, 2, M(0, HY, -0.01), 3); },
};
export const KINDS = Object.keys(HAIR);

// 遠處補滿看台用的極簡版：身體、頭、頭髮、兩隻手
function lowGeo() { const F = new Fan(); F.lathe([[0.2, 0.17], [0.6, 0.165], [0.735, 0.06]], 5, 0, 0, 2, 0.74); F.add(sph(HR, 6, 3), 1, 1, M(0, HY, 0), 1); F.add(sph(0.226, 6, 2, 0, 6.28319, 0, 1.5), 1, 2, M(0, HY + 0.02, -0.015, 1, 1, 1, -0.45), 3); for (const p of [3, 4]) F.tube(p, [[0, 0.06, 10], [1.03, 0.046, 1]], 3); return F.build(); }
// 極遠：畫面上不到十個像素高，只剩身體、頭與頭髮的色塊
function dotGeo() { const F = new Fan(); F.lathe([[0.2, 0.19], [0.735, 0.13]], 4, 0, 0, 2, 0.74); F.add(new THREE.OctahedronGeometry(HR * 1.12), 1, 1, M(0, HY, 0)); F.add(sph(0.25, 4, 1, 0, 6.28319, 0, 1.4), 1, 2, M(0, HY + 0.03, -0.02), 3); return F.build(); }
export function fanGeo(kind, lod, photo = false) { if (lod < 0) return lod < -1 ? dotGeo() : lowGeo(); // lod：2 近看細節 1 中距離 0 遠看簡化
  const F = new Fan(), d = lod > 1 ? 1 : 0; F.lathe(lod ? [[0.22, 0.165], [0.34, 0.172], [0.52, 0.17], [0.63, 0.15], [0.7, 0.085], [0.735, 0.058]] : [[0.2, 0.17], [0.52, 0.175], [0.65, 0.14], [0.735, 0.06]], d ? 10 : lod ? 7 : 5, 0, 0, 2, 0.74);
  F.add(sph(HR, d ? 14 : lod ? 9 : 7, d ? 9 : lod ? 6 : 4), 1, 1, M(0, HY, 0, 1, 1, 0.98), 1); if (d) { F.add(new THREE.IcosahedronGeometry(0.03, 0), 1, 1, M(0, HY - 0.028, HR + 0.004)); for (const s of [1, -1]) F.add(new THREE.IcosahedronGeometry(0.042, 0), 1, 1, M(s * (HR + 0.006), HY - 0.02, -0.01, 0.6, 1.15, 0.9)); }
  HAIR[kind].call(HAIR, F, d); const sg = d ? 6 : lod ? 4 : 3;
  for (const p of [3, 4]) { F.tube(p, d ? [[0, 0.058, 10], [0.2, 0.06, 10], [0.4, 0.056, 10], [0.401, 0.044, 11], [0.52, 0.043, 11], [0.86, 0.036, 11], [0.88, 0.05, 1], [0.96, 0.054, 1], [1.05, 0.03, 1]] : lod ? [[0, 0.056, 10], [0.4, 0.056, 10], [0.401, 0.045, 11], [0.52, 0.045, 11], [0.9, 0.045, 1], [1.04, 0.035, 1]] : [[0, 0.06, 10], [0.45, 0.058, 10], [0.451, 0.05, 11], [1.04, 0.046, 1]], sg); }
  if (!photo) { for (const p of [5, 6]) F.tube(p, lod ? [[0, 0.03, 4], [0.1, 0.037, 4], [0.9, 0.037, 4], [1, 0.022, 4]] : [[0, 0.038, 4], [1, 0.034, 4]], d ? 6 : lod ? 4 : 3); const q = new THREE.PlaneGeometry(1, 1, d ? 8 : lod ? 4 : 1, 1); F.add(q, 9, 4, null, 4); }
  if (lod) for (const s of [1, -1]) { F.add(new THREE.BoxGeometry(0.125, 0.13, 0.36), 7, 5, M(s * 0.085, 0.2, 0.15)); F.add(new THREE.BoxGeometry(0.1, 0.2, 0.11), 7, 5, M(s * 0.085, 0.12, 0.275)); F.add(new THREE.BoxGeometry(0.105, 0.05, 0.19), 7, 7, M(s * 0.087, 0.025, 0.305)); }
  if (photo) { // 大砲：機身、長鏡頭、遮光罩、背帶
    const c = (r1, r2, h, z, slot, y = 0.9) => F.add(new THREE.CylinderGeometry(r2, r1, h, 10, 1, false), 8, slot, M(0, y, z + h / 2, 1, 1, 1, 1.5708)); F.add(new THREE.BoxGeometry(0.17, 0.13, 0.09), 8, 7, M(0, 0.905, 0.265)); F.add(new THREE.BoxGeometry(0.07, 0.05, 0.07), 8, 7, M(0, 0.985, 0.265)); F.add(new THREE.BoxGeometry(0.045, 0.14, 0.1), 8, 7, M(-0.085, 0.895, 0.275));
    c(0.05, 0.052, 0.07, 0.31, 7); c(0.056, 0.06, 0.16, 0.38, 8); c(0.063, 0.063, 0.035, 0.45, 7); c(0.064, 0.078, 0.12, 0.54, 8); c(0.08, 0.08, 0.02, 0.655, 9); c(0.084, 0.092, 0.13, 0.675, 7); F.add(new THREE.BoxGeometry(0.035, 0.07, 0.05), 8, 9, M(0, 0.82, 0.46)); F.add(new THREE.BoxGeometry(0.03, 0.42, 0.012), 0, 7, M(0.07, 0.6, 0.125, 1, 1, 1, 0, 0, 0.35));
  }
  return F.build();
}
