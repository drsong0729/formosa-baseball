// 賽中小任務：打席開始時偶爾出現一個小目標，達成就有獎金與集點，一場完成 3 個有額外獎勵
import { rec } from '../ext.js';
import { ntd } from './fmt.js';

const hit = (c) => /^([123]B|HR)$/.test(c);
// f(x)：x = { code, ev, np 這個打席幾球, h 最後一次擊球, seq 每球結果, m 打者 -1 右打 }
const BAT = [
  { t: '這個打席擠出保送', w: 1, p: 2, f: (x) => x.code === 'BB' || x.code === 'HBP' },
  { t: '敲出安打', w: 3, p: 1, f: (x) => hit(x.code) },
  { t: '打出二壘安打以上的長打', w: 1.4, p: 2, f: (x) => /^([23]B|HR)$/.test(x.code) },
  { t: '第一球就打進場內', w: 1, p: 2, f: (x) => x.np === 1 && x.h?.fair },
  { t: '推打：把球打到反方向的安打', w: 1.2, p: 2, f: (x) => hit(x.code) && x.h && x.h.sp * x.m < 0 },
  { t: '擊球初速超過 150 公里', w: 1.6, p: 1, f: (x) => x.h?.fair && x.h.ev * 3.6 >= 150 },
  { t: '這個打席不要被三振', w: 1.2, p: 1, f: (x) => x.code !== 'K' },
  { t: '至少看 5 球再結束打席', w: 1, p: 1, f: (x) => x.np >= 5 },
  { t: '把壘上的隊友送回來', w: 4, p: 2, on: (g) => g.bases[1] || g.bases[2], f: (x) => x.ev.runs > 0 },
  { t: '往前推進壘上的跑者，別打成雙殺', w: 2, p: 1, on: (g) => g.bases[0] && g.outs < 2, f: (x) => x.code !== 'GDP' && x.code !== 'K' && x.code !== 'PO' && x.code !== 'LO' && x.code !== 'FC' },
];
const PIT = [
  { t: '三振這位打者', w: 2, p: 1, f: (x) => x.code === 'K' },
  { t: '三球三振！', w: 0.7, p: 3, f: (x) => x.code === 'K' && x.np === 3 },
  { t: '第一球就搶到好球，並讓打者出局', w: 1.6, p: 1, f: (x) => x.seq[0] !== 'B' && x.out },
  { t: '3 球以內解決打者', w: 1.4, p: 2, f: (x) => x.out && x.np <= 3 },
  { t: '讓他打成滾地球出局', w: 1.3, p: 1, f: (x) => /^(GO|GDP|FC)$/.test(x.code) },
  { t: '不投壞球就解決打者', w: 1, p: 2, f: (x) => x.out && !x.seq.includes('B') },
  { t: '製造雙殺打', w: 4, p: 3, on: (g) => g.bases[0] && g.outs < 2, f: (x) => x.ev.po >= 2 },
  { t: '不讓三壘跑者得分', w: 3, p: 1, on: (g) => g.bases[2], f: (x) => !x.ev.runs },
];
export class Quest {
  constructor(m, o) { this.m = m; this.o = o; this.n = 0; this.pts = 0; this.gap = 1; this.cur = null; this.last = -1; this.e = document.createElement('div'); this.e.className = 'qst'; this.e.hidden = true; m.hud.root.append(this.e); }
  ev(t, d) {
    const m = this.m, c = m.core; if (m.sim) { this.drop(); return; } if (t === 'half' || t === 'over') this.drop();
    if (t === 'batter') { this.drop(); this.seq = []; this.h = null; const ub = c.userBat(), up = c.userPitch() || c.userCall(); if (!(ub || up) || m.opt.quest === false) return; if (this.gap-- > 0 && Math.random() > (m.ctl.mode === 'solo' ? 0.6 : 0.3)) return; this.roll(ub); }
    if (!this.cur) return; if (t === 'strike') this.seq.push('S'); if (t === 'ball') this.seq.push('B'); if (t === 'foul') this.seq.push('F'); if (t === 'hit') { this.h = d; if (d.fair) this.seq.push('X'); }
    if (t === 'play') { const q = this.cur, x = { code: d.code, ev: d.ev, np: this.seq.length, h: this.h, seq: this.seq, m: c.bat.m, out: d.ev.po > 0 && !/^FC$/.test(d.code) }; this.cur = null; this.done(q, !!q.f(x)); }
  }
  roll(ub) { const c = this.m.core, A = ub ? BAT : PIT, L = A.filter((q) => q !== this.prev && (!q.on || q.on(c.gs))); let s = L.reduce((a, q) => a + q.w, 0) * Math.random(), q = L[0]; for (const x of L) if ((s -= x.w) <= 0) { q = x; break; } this.cur = this.prev = q; this.gap = this.m.ctl.mode === 'solo' ? 0 : 2; const e = this.e; e.className = 'qst'; e.innerHTML = `<b>任務</b><span>${q.t}</span>`; e.hidden = false; e.getBoundingClientRect(); e.classList.add('in'); }
  drop() { this.cur = null; if (!this.busy) this.e.hidden = true; }
  done(q, ok) {
    const e = this.e, m = this.m; e.classList.add(ok ? 'ok' : 'no'); if (ok) { this.n++; this.pts += q.p; rec('q'); let cash = this.o.cash(q.p * 6000), t = cash ? `　${ntd(cash)}` : ''; if (this.n % 3 === 0) { rec('q3'); const b = this.o.cash(30000); t = `　連續目標達成 3 個！${b ? '加碼 ' + ntd(b) : ''}`; m.audio?.jingle('levelup', 0.5); } else m.au.sfx?.('coin', 0.8); e.innerHTML = `<b>達成</b><span>${q.t}${t}</span>`; } else e.innerHTML = `<b>可惜</b><span>${q.t}</span>`;
    this.busy = 1; m.after(ok ? 3 : 1.8, () => { this.busy = 0; e.hidden = !this.cur; });
  }
}
