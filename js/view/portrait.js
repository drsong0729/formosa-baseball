// 球員大頭照與全身照：另開小型渲染器離線繪製並快取
import * as THREE from '../vendor/three.module.min.js';
import { Chibi } from './chibi.js';
import * as A from './anim.js';
import { styleOf } from './style.js';
import { kindOf } from './glove.js';

let R = null, S, C, res = (id) => null; const cache = new Map(), Q = []; let busy = false;
export const setResolver = (f) => { res = f; }; export const clearPortraits = () => cache.clear();
function init() { const cv = document.createElement('canvas'); R = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true }); R.outputColorSpace = THREE.SRGBColorSpace; R.setPixelRatio(1); S = new THREE.Scene(); S.add(new THREE.HemisphereLight('#ffffff', '#c8b8a8', 1.75)); const d = new THREE.DirectionalLight('#fff4e2', 2.3); d.position.set(-2.2, 3.4, 4); S.add(d); C = new THREE.PerspectiveCamera(20, 1, 0.1, 30); }
const V = { bust: [[0.32, 1.42, 4.3], [0, 1.3, 0], 15.5], full: [[0.7, 1.35, 6.4], [0, 0.88, 0], 19.5], half: [[0.4, 1.35, 4.8], [0, 1.08, 0], 18.5] };
export function shot(p, { team = p.team, home = true, view = 'bust', w = 160, h = 160, face = 0, pose = null, kind = 'player', key = '' } = {}) {
  const k = [p.id, team, home ? 1 : 0, view, w, h, face, pose, p.num, kind, key, p.lookV || 0].join('_'); if (cache.has(k)) return cache.get(k); if (!R) init(); R.setSize(w, h, false); C.aspect = w / h; const v = V[view]; C.fov = v[2] * (w / h < 0.8 ? 1.18 : 1); C.position.set(...v[0]); C.lookAt(...v[1]); C.updateProjectionMatrix();
  const t = team >= 0 ? team : p.last ?? 0, ch = new Chibi({ look: p.look, kind, team: Math.max(0, t), home, num: p.num, name: p.name, texK: view === 'bust' ? 0.5 : 0.62, head: kind === 'cheer' ? null : 'cap', outline: true }), o = new Float32Array(A.PN); (A.CLIPS[pose || (view === 'bust' ? 'stand' : 'hands')] || A.CLIPS.stand)(0.4, o, 0, { S: styleOf(p).b }); if (pose === 'stance') ch.setBat(true, p.look.bat); ch.apply(o, { bat: pose === 'stance', mirror: pose === 'stance' && p.bats === 'L' ? -1 : 1 }); ch.pose.set(o); ch.face(face); if (kind === 'player' && view !== 'bust' && pose !== 'stance' && pose !== 'trophy') ch.setGlove(true, p.throws === 'L' ? 'R' : 'L', p.look.glove, kindOf(p.pos)); ch.group.rotation.y = pose === 'stance' ? (p.bats === 'L' ? 0.62 : -0.62) : -0.12; if (pose === 'stance') ch.pl = 0; S.add(ch.group); R.setClearColor(0, 0); R.render(S, C); S.remove(ch.group); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(R.domElement, 0, 0); ch.dispose(); cache.set(k, c); if (cache.size > 260) cache.delete(cache.keys().next().value); return c;
}
// 畫面上所有 <canvas data-por="id"> 逐一補上
export function fill(root = document) { for (const c of root.querySelectorAll('canvas[data-por]:not([data-ok])')) { c.dataset.ok = 1; Q.push(c); } if (!busy && Q.length) { busy = true; requestAnimationFrame(step); } }
function step() { const t0 = performance.now(); while (Q.length && performance.now() - t0 < 9) { const c = Q.shift(); if (!c.isConnected) continue; const p = res(c.dataset.por); if (!p?.look) continue; try { const s = shot(p, { team: c.dataset.team != null ? +c.dataset.team : p.team, view: c.dataset.view || 'bust', w: c.width, h: c.height, face: +(c.dataset.face || 0), pose: c.dataset.pose || null, home: c.dataset.away == null }); c.getContext('2d').drawImage(s, 0, 0); } catch (e) { console.warn('portrait', e.message); } } if (Q.length) requestAnimationFrame(step); else busy = false; }
