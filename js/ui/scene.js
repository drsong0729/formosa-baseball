// 特殊情境：從比賽中途開始的一段（每日挑戰只有一個打席；環島是一個半局）
import { newLeague } from '../league/flow.js';
import { newGame } from '../league/league.js';
import { cnNum } from './fmt.js';

const split = (n, k) => { const a = Array(k).fill(0); for (let i = 0; i < n; i++) a[(i * 5 + n * 3) % k]++; return a; };
// o：{h,a,park,time,inn,half,outs,on:[1,1,0],score:[客,主],bi 打者棒次,seed,wind}
export function build(o) {
  const L = o.L || newLeague({ seed: o.seed, games: 30 }), g = { id: 1 + (o.seed % 9000), h: o.h, a: o.a, park: o.park, type: 'R', d: 20, time: o.time || 'night', wo: { time: o.time || 'night', rain: 'none', wind: o.wind || 'none' } }, gs = newGame(L, g, { innings: 9 });
  o.edit?.(L, gs); gs.inn = o.inn; gs.half = o.half; gs.outs = o.outs || 0; gs.score = [...o.score]; const n = o.inn; gs.line = [split(o.score[0], o.half ? n : n - 1), split(o.score[1], n - 1)]; if (!o.half) gs.line[0].push(0); else gs.line[1].push(0); gs.H = o.score.map((s) => s + 3 + (o.seed % 3));
  const b = o.half; gs.bi[b] = o.bi ?? 3; gs.bi[1 - b] = o.seed % 9; const f = 1 - b; if (o.rp !== false) { const cp = gs.sides[f].pen.map((x) => L.players[x]).sort((x, y) => (y.role === 'CP') - (x.role === 'CP') || y.r.stu - x.r.stu)[0]; if (cp) gs.changePitcher(f, cp.id); }
  gs.bases = [0, 1, 2].map((i) => (o.on?.[i] ? { pid: gs.sides[b].order[(gs.bi[b] + 9 - [1, 2, 3].filter((k) => o.on[k - 1]).indexOf(i + 1) - 1) % 9].pid, resp: gs.pitcher(), ue: false } : null)); gs.innErr = 0; for (const s of [0, 1]) for (const e of gs.used[s]) gs.entry[e] = { lead: 0, outs: 0, on: 0, inn: gs.inn }; return { L, g, gs };
}
export const sitText = (o) => { const on = [0, 1, 2].filter((i) => o.on?.[i]), b = on.length === 3 ? '滿壘' : on.length ? on.map((i) => '一二三'[i]).join('') + '壘有人' : '壘上無人', me = o.side, d = o.score[me] - o.score[1 - me]; return `${cnNum?.(o.inn) ?? o.inn}局${o.half ? '下' : '上'}${o.outs ? `${'一兩'[o.outs - 1]}出局` : '無人出局'}，${b}，${d > 0 ? `領先 ${d} 分` : d < 0 ? `落後 ${-d} 分` : '平手'}`; };
export const DIA = (on) => `<svg class="dia" viewBox="0 0 56 40" aria-hidden="true"><rect x="22" y="2" width="13" height="13" transform="rotate(45 28.5 8.5)" class="${on[1] ? 'on' : ''}"/><rect x="38" y="16" width="13" height="13" transform="rotate(45 44.5 22.5)" class="${on[0] ? 'on' : ''}"/><rect x="6" y="16" width="13" height="13" transform="rotate(45 12.5 22.5)" class="${on[2] ? 'on' : ''}"/></svg>`;
// 比賽導演用的情境物件
export class Scene {
  constructor(o) { Object.assign(this, o); this.kind = 'scene'; this.pas = []; this.np = 0; this.seq = []; }
  core(c) { c.keepP = true; }
  init(m) { const h = m.hud, e = document.createElement('div'); e.className = 'qst in'; e.innerHTML = `<b>目標</b><span>${this.goal}</span>`; h.root.append(e); this.e = e; h.call(this.title, 'k', 2.4, this.sub || ''); }
  ev(m, t, d) {
    if (/^(strike|ball|foul)$/.test(t) || (t === 'hit' && d.fair)) { this.np++; this.seq.push(t === 'hit' ? 'X' : t === 'ball' ? 'B' : 'S'); } if (t === 'hit') { this.h = d; if (d.fair) m.photo(0.02, (c) => (this.ph = c)); }
    if (t === 'play') { this.pas.push({ code: d.code, ev: d.ev, np: this.np, h: this.h, pid: d.pid }); if (d.code === 'K') m.photo(0.05, (c) => (this.ph = c)); this.np = 0; this.h = null; }
  }
  check(m, kind) { return this.judge(m, kind); }
  async outro(m, r) { const h = m.hud; h.skip(false); this.e?.classList.add(r.win ? 'ok' : 'no'); m.au.scene?.('over'); m.audio?.jingle(r.win ? 'win' : 'lose', 0.8); if (r.win && m.ctl.side >= 0) { m.view.confetti(m.gs.sides[m.ctl.side].team, 0, -14); } h.call(r.win ? '挑戰成功！' : '差一點點', r.win ? 'big' : 'red', 2.6, r.msg || ''); await m.sleep(2.8); }
}
