// 逆轉時刻：比賽尾聲、比分接近而且追分的一方有機會時，心跳、觀眾、鏡頭一起收緊；真的逆轉就有專屬演出
import { Cine, cam, mkP } from '../view/cine.js';
import { TEAMS } from '../data.js';
import { clamp, lerp, smooth } from '../util.js';

export class Clutch {
  constructor(m) { this.m = m; this.on = false; this.k = 0; this.hb = 0; this.e = document.createElement('div'); this.e.className = 'clv'; this.e.hidden = true; m.hud.root.prepend(this.e); }
  // 逆轉時刻的條件：最後兩局、落後 1～3 分，而且壘上加打者足以追平
  need() { const g = this.m.core.gs, b = g.bat, D = g.score[1 - b] - g.score[b], on = g.bases.filter(Boolean).length; if (g.inn < Math.max(1, g.innings - 1)) return false; return D > 0 ? D <= on + 1 && (g.inn >= g.innings || on > 0) : D === 0 && g.inn >= g.innings && (g.bases[1] || g.bases[2] || g.half === 1 && on > 0); }
  ev(t, d) {
    const m = this.m, g = m.core.gs; if (m.sim || m.kk) return this.set(false);
    if (t === 'half') this.low = false; if (t === 'batter') { this.sc = [...g.score]; if (g.score[g.bat] < g.score[1 - g.bat]) this.low = true; const y = this.need(); if (y && !this.on) { this.set(true); const D = g.score[1 - g.bat] - g.score[g.bat]; m.hud.call('逆轉時刻', 'k', 2, D ? `${TEAMS[m.hud.T[g.bat]].nick}落後 ${D} 分，${g.outs} 出局` : `平手，${TEAMS[m.hud.T[g.bat]].nick}只差一分`); m.au.crowd?.('roar1', g.bat === 1 ? 0 : 1, 0.9); } else if (!y) this.set(false); }
    if (t === 'half' || t === 'over') this.set(false);
    if (t === 'play' && this.sc) { const b = d.ev.half, a = this.sc, s = g.score; if (this.low && a[b] <= a[1 - b] && s[b] > s[1 - b] && d.ev.runs && g.inn >= Math.max(1, g.innings - 1) && !m.gm) this.show = m.view.seat || m.opt.cut === false ? null : () => this.play(b, d.pid, g.over); }
  }
  set(v) { if (this.on === v) return; this.on = v; this.m.core.nerve.clu = v ? 1 : 0; this.e.hidden = !v; this.m.view.clu = v ? 1 : 0; if (!v) this.m.view.cluK = 0; }
  tick(dt) {
    if (!this.on) return; const m = this.m, c = m.core, S = c.state, live = (S === 'ready' || S === 'windup' || S === 'between') && !m.view.cine && !m.view.replay && !m.paused; this.e.style.opacity = live ? 1 : 0.25; m.view.cluK = clamp((m.view.cluK || 0) + (S === 'ready' || S === 'windup' ? dt / 5 : -dt * 2), 0, 1); if (!live || c.userPitch()) return; // 自己投球時本來就有心跳
    if ((this.hb -= dt) <= 0) { this.hb = S === 'windup' ? 0.52 : 0.72; m.au.thump?.(0.5); } if ((this.cr = (this.cr || 0) - dt) <= 0) { this.cr = 5.5 + Math.random() * 3; m.au.crowd?.(Math.random() < 0.5 ? 'roar1' : 'oh', c.gs.bat === 1 ? 0 : 1, 0.55); }
  }
  // 逆轉成功：主角被隊友包圍，滿場彩帶
  async play(b, pid, over) {
    const m = this.m, g = m.core.gs, T = TEAMS[g.sides[b].team], p = m.get(pid); this.set(false); m.hud.hideLower(); m.hud.e.call.className = 'call'; const wd = b === 1 ? 0 : 1;
    await m.cine((v, info, cb) => new Cine(v, [
      { d: 2.4, cap: { k: 'brawl', t: '大逆轉！', s: `${T.full} ${g.score[b]}：${g.score[1 - b]}` }, on: (x) => { v.confetti(g.sides[b].team, 0, -8); v.crowd.mood(wd, 3, 9, 1, 6); v.crowd.mood(1 - wd, 5, 8, 0.9, 6); m.au.crowd?.('roar3', wd, 1.25); m.audio?.jingle('hrfan', 0.9); const o = g.sides[b].order.map((q) => q.pid).filter((q) => q !== pid).slice(0, 7), h = mkP(v, pid, 0, -6, 0, 'cap'); h.face(3); h.pl.play('joy', { blend: 0.1 }); x.all = [h, ...o.map((q, i) => { const a = (i / 7) * 5.4 - 2.7, k = mkP(v, q, Math.sin(a + Math.PI) * 5.5, -6 + Math.cos(a + Math.PI) * 5.5, 0, 'cap'); k.a = a + Math.PI; k.face(3); return k; })]; },
        up: (t, dt, u, x, cut) => { x.all.forEach((a, i) => { if (!i) { a.pl.play('joy'); return; } const tx = Math.sin(a.a) * 1.25, tz = -6 + Math.cos(a.a) * 1.25; if (a.goTo(tx, tz, 6.2, dt, a.a + Math.PI)) a.pl.play(i % 2 ? 'joy' : 'clap', { blend: 0.2 }); }); const q = lerp(-0.5, 0.35, smooth(u)); cam(v, [Math.sin(q) * lerp(7, 5.4, u), lerp(3.4, 2, u), -6 + Math.cos(q) * lerp(7, 5.4, u)], [0, 1.1, -6], v.port ? 50 : 40, 0.6, 60, cut); } },
      { d: 2.6, cap: { k: 'brawl', t: p.name, s: '扭轉戰局的一棒' }, on: () => { m.au.sfx?.('fire', 0.8); }, up: (t, dt, u, x, cut) => { x.all.forEach((a, i) => a.pl.play(i % 2 || !i ? 'joy' : 'clap')); const q = lerp(0.5, 0.05, u); cam(v, [Math.sin(q) * 4.5, 1.5, -6 + Math.cos(q) * 4.5], [0, 1.35, -6], 32, 0.5, 60, cut); }, end: (x) => { x.all.forEach((a) => a.show(false)); x.all = []; } },
    ], cb), { over });
    if (m.on) m.au.scene('play');
  }
  end() { this.m.core.nerve.clu = 0; }
}
