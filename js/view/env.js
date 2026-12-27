// 天色：依距離日落的分鐘數，連續算出天空、日光、霧與燈光；陰雨時整體轉灰
import * as THREE from '../vendor/three.module.min.js';
import { rgb } from './build.js';
import { clamp, lerp, smooth } from '../util.js';
import { shared } from './chibi.js';

const K = [ // t 距離日落（分）
  { t: -200, top: '#2F86D6', hor: '#BFE3F4', sun: '#FFF3DC', si: 2.7, hs: '#D8ECFF', hg: '#93835F', hi: 1.55, fog: '#C4DEEC', rim: 0.3, nt: 0, wm: 0, sk: 0.6, tint: [1, 1, 1] },
  { t: -75, top: '#3E88CC', hor: '#DCE6E2', sun: '#FFEBC8', si: 2.7, hs: '#D8E8FA', hg: '#93835F', hi: 1.52, fog: '#D2DEDF', rim: 0.32, nt: 0, wm: 0.15, sk: 0.7, tint: [1, 0.97, 0.92] },
  { t: -32, top: '#4878BC', hor: '#F6D6A4', sun: '#FFDCA6', si: 2.6, hs: '#D6D8EE', hg: '#94795A', hi: 1.5, fog: '#E2CDB0', rim: 0.36, nt: 0.08, wm: 0.6, sk: 0.95, tint: [1, 0.86, 0.7] },
  { t: -6, top: '#42569C', hor: '#F8A468', sun: '#FFC68C', si: 2.35, hs: '#CDC2E6', hg: '#8C6C56', hi: 1.45, fog: '#DBA088', rim: 0.44, nt: 0.34, wm: 1, sk: 1, tint: [0.72, 0.52, 0.52] },
  { t: 12, top: '#2E3E7C', hor: '#D9785F', sun: '#FFD0AC', si: 2.25, hs: '#BDB2DE', hg: '#7E6A62', hi: 1.42, fog: '#A07484', rim: 0.47, nt: 0.62, wm: 1, sk: 0.55, tint: [0.42, 0.33, 0.44] },
  { t: 27, top: '#18265A', hor: '#7A5C8A', sun: '#EFE6EE', si: 2.4, hs: '#B0B6E0', hg: '#727070', hi: 1.38, fog: '#4C4C76', rim: 0.49, nt: 0.85, wm: 0.7, sk: 0.18, tint: [0.21, 0.2, 0.34] },
  { t: 45, top: '#0B1538', hor: '#36426F', sun: '#F2F5FF', si: 2.52, hs: '#B7C8EA', hg: '#6F7B70', hi: 1.36, fog: '#243259', rim: 0.5, nt: 1, wm: 0.2, sk: 0, tint: [0.12, 0.14, 0.27] },
  { t: 75, top: '#070D22', hor: '#24365E', sun: '#F4F8FF', si: 2.55, hs: '#B9CBEA', hg: '#6F7D70', hi: 1.35, fog: '#1A2848', rim: 0.5, nt: 1, wm: 0, sk: 0, tint: [0.09, 0.11, 0.22] },
];
const C3 = ['top', 'hor', 'sun', 'hs', 'hg', 'fog'], N1 = ['si', 'hi', 'rim', 'nt', 'wm', 'sk'], LAMP = new THREE.Vector3(0.35, 1, 0.5).normalize(), mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const GD = [rgb('#8792A0'), rgb('#B4BCC4')], GN = [rgb('#121826'), rgb('#2A3142')];
export const FIXED = { day: -200, dusk: 4, night: 120 };
// rel 距離日落分鐘；cloud 雲量；mm 時雨量；saz 太陽相對中外野的方位（度）
export function envAt(rel, { cloud = 0.25, mm = 0, saz = 250 } = {}) {
  let i = 0; while (i < K.length - 2 && rel > K[i + 1].t) i++; const a = K[i], b = K[i + 1], k = clamp((rel - a.t) / (b.t - a.t), 0, 1), E = {}; for (const n of C3) E[n] = mix3(rgb(a[n]), rgb(b[n]), k); for (const n of N1) E[n] = lerp(a[n], b[n], k); E.tint = mix3(a.tint, b.tint, k);
  const ov = clamp(Math.max(0, cloud - 0.55) * 1.1 + (mm > 0 ? 0.42 + Math.log(1 + mm) * 0.17 : 0), 0, 1), st = clamp((mm - 4) / 26, 0, 1); E.ov = ov; E.cloud = cloud; E.mm = mm;
  E.top = mix3(E.top, mix3(GD[0], GN[0], E.nt), ov * 0.92); E.hor = mix3(E.hor, mix3(GD[1], GN[1], E.nt), ov * 0.85); E.fog = mix3(E.fog, mix3(rgb('#AAB3BB'), rgb('#232A3A'), E.nt), ov * 0.9); E.sun = mix3(E.sun, rgb('#E6ECF4'), ov * 0.8); E.si *= 1 - ov * lerp(0.38, 0.08, E.nt); E.hi *= 1 + ov * 0.08; E.sk *= 1 - ov; E.wm *= 1 - ov; const g = lerp(1, 0.82, ov); E.tint = [E.tint[0] * g * lerp(1, 0.94, ov), E.tint[1] * g, E.tint[2] * g * lerp(1, 1.06, ov)];
  E.near = lerp(200, 70, st); E.far = lerp(900, 420, st * 0.9); E.lamp = smooth(clamp((rel + 40) / 26, 0, 1)); if (ov > 0.5) E.lamp = Math.max(E.lamp, (ov - 0.5) * 1.6);
  const el = clamp(-rel * 0.21, -6, 58), z = (saz * Math.PI) / 180, c = Math.cos((el * Math.PI) / 180); E.disc = new THREE.Vector3(Math.sin(z) * c, Math.sin((el * Math.PI) / 180), -Math.cos(z) * c).normalize(); // 天上看到的太陽
  const s = new THREE.Vector3(Math.sin(z), 0, -Math.cos(z)).multiplyScalar(0.86); s.y = clamp(Math.tan((Math.max(el, 24) * Math.PI) / 180), 0.5, 1.4); E.dir = s.normalize().lerp(LAMP, smooth(clamp((rel + 14) / 34, 0, 1))).normalize(); return E;
}
const put = (c, a) => c.setRGB(a[0], a[1], a[2], THREE.LinearSRGBColorSpace);
// 把算好的天色套到場景的燈光、霧、球場、觀眾
export class Atmos {
  constructor(scene, st) { this.scene = scene; this.st = st; this.h = new THREE.HemisphereLight(); this.sun = new THREE.DirectionalLight(); this.dir = new THREE.Vector3(0, 1, 0); scene.add(this.h, this.sun, this.sun.target); scene.fog = new THREE.Fog('#888', 200, 900); scene.background = new THREE.Color(); this.fl = 0; }
  apply(E, crowd) {
    this.E = E; put(this.h.color, E.hs); put(this.h.groundColor, E.hg); this.h.intensity = E.hi; put(this.sun.color, E.sun); this.sun.intensity = E.si; this.dir.copy(E.dir); this.sun.position.copy(E.dir).multiplyScalar(90); const f = this.scene.fog; put(f.color, E.fog); f.near = E.near; f.far = E.far; put(this.scene.background, E.hor); shared.rim.value = E.rim; this.st.setEnv(E); crowd?.setEnv(E); this.flash(this.fl);
  }
  flash(k) { this.fl = k; if (!this.E) return; this.h.intensity = this.E.hi + k * 2.6; const s = this.st.skyM; if (s) s.uniforms.fl.value = k; } // 閃電
}
