// 觀戰模式的轉播導播：投打特寫、教練表情、觀眾、啦啦隊、預備區。只在 1 倍速、有開過場演出時插入
import { clamp, lerp, smooth } from '../util.js';
import { RUBBER } from '../match/field.js';

const R = Math.random, pick = (L) => L[(R() * L.length) | 0];
export class Director {
  constructor(v) { this.v = v; this.on = () => false; this.cap = () => {}; this.q = []; this.s = null; this.n = 0; this.last = ''; }
  add(k, sd, d) { this.q.push({ k, sd, d: d ?? 2, t: 0, z: R() < 0.5 ? -1 : 1 }); }
  // 事件 → 決定接下來要插哪些鏡頭
  ev(t, d) {
    if (!this.on()) { this.q.length = 0; return; } const C = this.v.core, gs = C.gs, b = gs.bat, f = 1 - b, bad = this.v.bench.bad[f];
    if (t === 'windup' || t === 'half') { this.q.length = 0; return; }
    if (t === 'play') {
      this.q.length = 0; const c = d.code, runs = d.ev?.runs || 0, on = /^([123]B|BB|IBB|HBP)$/.test(c); if (c === 'HR') { this.add('hc', f, 2.6); if (bad >= 2) this.add('pc', f, 2.4); }
      else if (runs) { this.add(R() < 0.5 ? 'fan' : 'cheer', b, 1.9); this.add(bad >= 2 && R() < 0.6 ? 'pc' : 'hc', f, 2.6); if (bad >= 4) this.add(this.q.at(-1).k === 'pc' ? 'hc' : 'pc', f, 2.2); }
      else if (/^K/.test(c)) { this.add('hc', b, 2.6); if (R() < 0.5) this.add(R() < 0.5 ? 'pit' : 'fan', f, 1.8); }
      else if (on) { if (bad >= 2) this.add('pc', f, 2.6); if (bad >= 3 && R() < 0.6) this.add('hc', f, 2.2); if (!this.q.length) this.add(R() < 0.45 ? 'fan' : R() < 0.5 ? 'cheer' : 'run', b, 1.9); }
      else if (d.ev?.po >= 2) { this.add('fan', f, 1.8); this.add('hc', b, 2.4); } else if (R() < 0.45) this.add(pick(['pit', 'fan', 'rail', 'hc']), R() < 0.6 ? f : b, 1.9);
      this.when = 'post'; this.n = 0; return;
    }
    if (t === 'batter') { if (this.when !== 'post' || !this.s) { this.q.length = 0; if (R() < 0.5) { this.add('pit', f, 1.8); this.when = 'between'; } } return; }
    if ((t === 'strike' && !d.k) || t === 'ball' && !d.bb || t === 'foul') { if (++this.n < 2 || R() > 0.62) return; this.n = 0; const L = ['bat', 'bat', 'pit', 'pit', 'deck', 'fan', 'cheer', 'rail', 'hc', 'pc']; if (gs.bases.some(Boolean)) L.push('run', 'run'); let k = pick(L); if (k === this.last) k = pick(L); this.last = k; this.q.length = 0; this.add(k, k === 'pc' ? f : k === 'bat' || k === 'deck' || k === 'run' || k === 'cheer' ? b : k === 'pit' ? f : R() < 0.5 ? b : f, 1.9); this.when = 'between'; }
  }
  skip() { if (!this.s) return false; const C = this.v.core, left = this.q.reduce((a, s) => a + s.d, 0) + this.s.d - this.s.t; C.wait = Math.max(C.st, C.wait - left); this.s = null; this.q.length = 0; return true; }
  cam(port) {
    const v = this.v, C = v.core, now = v.t, dt = clamp(now - (this.t0 ?? now), 0, 0.1); this.t0 = now; const ok = this.on() && (C.state === 'post' || C.state === 'between') && !C.hrH; if (!ok) { if (this.s || this.q.length) { this.s = null; if (C.state !== 'post' && C.state !== 'between') this.q.length = 0; } return null; }
    if (this.s) { this.s.t += dt; if (this.s.t >= this.s.d) this.s = null; }
    if (!this.s && this.q.length && !v.bench.w) { const st = this.go || (this.when === 'post' ? C.state === 'post' && C.st > C.wait - 0.2 : C.state === 'between' && C.st > 0.12); if (st) { if (!this.go) { C.wait = Math.max(C.wait, C.st + 0.15) + this.q.reduce((a, s) => a + s.d, 0); this.go = true; } this.s = this.q.shift(); this.s.cut = true; const T = v.bench.team[this.s.sd]; if (this.s.k === 'hc') this.cap('總教練', T, this.s.d - 0.2); if (this.s.k === 'pc') this.cap('投手教練', T, this.s.d - 0.2); } }
    if (!this.s) { this.go = false; return null; } const s = this.s, r = this.shot(s, port); if (!r) { C.wait -= s.d - s.t; this.s = null; return null; } r.cut = s.cut; s.cut = false; return r;
  }
  shot(s, port) {
    const v = this.v, C = v.core, B = v.bench, u = clamp(s.t / s.d, 0, 1), e = smooth(u), D = B.dug[s.sd], K = B.deck[s.sd];
    if (s.k === 'bat') { const b = C.bat, a = v.cast.map.get(b.pid + 'player'); if (!a?.vis) return null; return { p: [a.x - b.m * lerp(6.4, 5.8, e), 1.75, a.z - lerp(3.4, 2.7, e)], l: [a.x, a.y + 1.42, a.z], f: 21 }; }
    if (s.k === 'pit') { const a = v.cast.fielder('P'); if (!a?.vis) return null; return { p: [a.x + s.z * lerp(3.4, 2.6, e), 2.05, a.z + 7.4], l: [a.x, a.y + 1.45, a.z], f: 21 }; }
    if (s.k === 'run') { const r = C.runners.filter((q) => !q.out && !q.done).at(-1), a = r && v.cast.map.get(r.pid + 'player'); if (!a?.vis) return null; const l = Math.hypot(a.x, a.z + 19.4) || 1; return { p: [a.x - (a.x / l) * 6.5 + s.z * lerp(1.6, 0.8, e), 1.8, a.z - ((a.z + 19.4) / l) * 6.5], l: [a.x, a.y + 1.35, a.z], f: 23 }; }
    if (s.k === 'hc' || s.k === 'pc') { const a = B[s.k][s.sd], q = a.bs.s, [x, z] = D.at(q + s.z * lerp(1.1, 0.5, e), -lerp(4.6, 3.9, e)); return { p: [x, 0.62, z], l: [a.x, 0.55, a.z], f: port ? 25 : 23 }; }
    if (s.k === 'rail') { const o = lerp(-4.6, -1.8, e) * s.z - (s.z < 0 ? 3 : 0), [x, z] = D.at(o, -5.4), [lx, lz] = D.at(o + 0.4, 1); return { p: [x, 1.1, z], l: [lx, 0.42, lz], f: 30 }; }
    if (s.k === 'deck') { const a = [...v.cast.map.values()].find((q) => q.dk?.sd === s.sd && q.dk.ph === 'in'); if (!a) return null; const l = Math.hypot(K.x, K.z) || 1, ux = -K.x / l, uz = -K.z / l; return { p: [K.x + ux * 6 - uz * lerp(-2, -1, e) * s.z, 1.35, K.z + uz * 6 - 1.6], l: [a.x, 1.1, a.z], f: 29 }; }
    if (s.k === 'cheer') { const S = v.st.stage[s.sd ? 'R' : 'L'], f = [Math.sin(S.ry), Math.cos(S.ry)], r = [f[1], -f[0]], a = lerp(-2.6, 1.8, e) * s.z, d = lerp(8.2, 7.2, e); return { p: [S.x + f[0] * d + r[0] * a, S.y + 1.5, S.z + f[1] * d + r[1] * a], l: [S.x + r[0] * a * 0.4, S.y + 1.3, S.z + r[1] * a * 0.4], f: 36 }; }
    if (s.k === 'fan') return { fan: s.sd ? 0 : 1, t: s.t };
    return null;
  }
}
