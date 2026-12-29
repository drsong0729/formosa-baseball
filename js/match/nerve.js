// 投手的緊張感、心跳與投手丘會議。
// 捕手喊暫停和投手溝通，兩次算一次教練暫停；用完三次之後的第四次，投手教練必須上投手丘換投（玩家與電腦相同）
// 規則依中華職棒 2026 比賽辦法與裁判執法手冊：野手暫停、教練暫停各 40 秒；教練暫停一場三次、延長賽加一次；
// 同一局第二次上投手丘必須換投；同一打者不得暫停兩次；換投熱身 90 秒
import { clamp, lerp } from '../util.js';
import { tired, pitchingDecision } from '../league/sim.js';
export const VISIT = 40, WARM = 90;
export class Nerve {
  constructor(core) { this.c = core; this.s = [null, null]; this.tv = [0, 0]; this.cv = [0, 0]; this.log = { c: 0, t: 0, x: 0 }; }
  st(sd = this.c.gs.fld) { const pid = this.c.gs.pit[sd]; let s = this.s[sd]; if (!s || s.pid !== pid) s = this.s[sd] = { pid, shock: 0, panic: false, tr: 0, calm: 0, stage: 0, rl: [], seen: '' }; return s; }
  men(pid) { return clamp((this.c.get(pid)?.r.men ?? 50) / 99, 0.05, 1); }
  // 0 平靜 ～ 1 極度緊張
  tension(sd = this.c.gs.fld) {
    const gs = this.c.gs, s = this.st(sd), m = this.men(s.pid), on = sd === gs.fld ? gs.bases.filter(Boolean).length : 0, close = gs.inn >= gs.innings - 1 && Math.abs(gs.score[0] - gs.score[1]) <= 2 ? 0.07 : 0;
    return clamp(([0, 0.2, 0.42, 0.66][on] + (on && (gs.bases[1] || gs.bases[2]) ? 0.05 : 0) + close) * lerp(1.2, 0.3, m) + s.shock - s.calm, 0, 1);
  }
  bpm() { const c = this.c, p = c.get(c.gs.pitcher()); return Math.round(74 + 92 * this.tension() + 14 * Math.min(1, tired(p, c.gs.pitches()))); }
  label() { const t = this.tension(); return this.st().panic && t > 0.3 ? '慌了' : t < 0.18 ? '平穩' : t < 0.4 ? '有點緊張' : t < 0.65 ? '緊張' : '非常緊張'; }
  stamina() { const c = this.c, p = c.get(c.gs.pitcher()), cap = p.role === 'SP' ? 58 + p.r.sta * 0.62 : 14 + p.r.sta * 0.55; return clamp(1 - c.gs.pitches() / (cap * 1.27) - clamp((p.fat - 45) / 180, 0, 0.3), 0, 1); }
  // 流汗程度 0～1：越緊張、體力越低越明顯
  sweat() { const s = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }; return Math.max(s((this.tension() - 0.3) / 0.45), s((0.5 - this.stamina()) / 0.42)); }
  // 投球計量條變快的倍率
  rush() { return 1 - 0.46 * this.tension(); }
  ev(t, d) {
    const gs = this.c.gs; if (t === 'half') { for (const s of this.s) if (s) { s.tr *= 0.4; s.calm *= 0.5; s.stage1in = null; } return; }
    if (t === 'ball') this.st().tr += 0.17; if (t === 'strike') { const s = this.st(); s.tr = Math.max(0, s.tr - 0.12); } if (t === 'wp') this.st().tr += 0.5;
    if (t !== 'play') return; const s = this.st(), m = this.men(s.pid), k = d.code, r = d.ev?.runs || 0, o = d.ev?.po || (/^(K|GO|FO|LO|PO|SF|SH|FC)$/.test(k) ? 1 : 0);
    s.calm = Math.max(0, s.calm - 0.045); if (/^[123]B$/.test(k)) s.tr += 1; else if (k === 'HR') s.tr += 1.5; else if (k === 'BB' || k === 'HBP') s.tr += 0.55; else if (k === 'E') s.tr += 0.3; if (o) s.tr = Math.max(0, s.tr - 0.85 * o);
    s.rl.push(r); if (s.rl.length > 7) s.rl.shift(); const sum = s.rl.reduce((a, b) => a + b, 0), w = 1.3 - m;
    if (r) { s.shock += r * 0.09 * w; if (sum >= 3) { s.shock += (s.panic ? 0.08 : 0.26) * w; s.panic = true; } s.shock = Math.min(0.72, s.shock); } // 短時間連續失分：慌了，不看壘上人數
    else if (o) { s.shock = Math.max(0, s.shock - (0.05 + 0.09 * m) * o); if (s.shock < 0.1) { s.panic = false; s.rl = []; } } // 沒再失分、一個一個抓出局才慢慢回穩
    void gs;
  }
  reliever(sd) { const c = this.c, gs = c.gs, np = pitchingDecision(gs, sd, c.rng, { force: true }); if (np) return np; const L = gs.sides[sd].pen.map((x) => c.get(x)).filter((x) => x && x.inj <= 0).sort((a, b) => a.fat - b.fat); return L[0]?.id ?? null; }
  lim() { const g = this.c.gs; return 3 + (g.inn > g.innings ? 1 : 0); }
  // 已經用掉幾次教練暫停：教練自己上去的，加上捕手每兩次算一次
  used(sd = this.c.gs.fld) { return this.tv[sd] + Math.floor(this.cv[sd] / 2); }
  // 這一次上去會不會超過次數；超過就是教練上來換投
  over(k, sd) { return this.tv[sd] + (k === 'coach' ? 1 : 0) + Math.floor((this.cv[sd] + (k === 'catcher' ? 1 : 0)) / 2) > this.lim(); }
  // 玩家當捕手時自己喊暫停。同一位打者只能一次
  canCall(sd = this.c.gs.fld) { const c = this.c, g = c.gs, s = this.st(sd); return !g.over && s.seen !== this.pa() && c.ejectP == null && !c.fight; }
  pa() { const g = this.c.gs; return g.inn + '_' + g.half + '_' + g.batter().pid; }
  callVisit() { const g = this.c.gs, sd = g.fld, s = this.st(sd); if (!this.canCall(sd)) return null; let k = 'catcher', np = null; if (this.over(k, sd)) { np = this.reliever(sd); if (np) k = 'change'; else return null; } s.seen = this.pa(); return { k, sd, pid: s.pid, np, mine: true }; }
  // 該不該有人上投手丘：先捕手、再教練、最後換投
  check() {
    const c = this.c, gs = c.gs, sd = gs.fld, s = this.st(sd), id = this.pa(), mine = c.userCall(); if (gs.over || gs.outs >= 3 || s.seen === id || c.ejectP != null || c.fight) return null;
    let k = null; if (s.stage === 0 && s.tr >= (mine ? 4.4 : 2.5)) k = mine ? 'coach' : 'catcher'; /* 捕手是玩家時，要不要上去由玩家決定 */ else if (s.stage === 1 && s.tr >= 2.3) k = 'coach'; else if (s.stage >= 2 && s.tr >= 2.1) k = 'change'; if (!k) return null; if (k !== 'change' && this.over(k, sd)) k = 'change';
    let np = null; if (k === 'change') { np = this.reliever(sd); if (!np) { s.tr = 0.5; return null; } } s.seen = id; return { k, sd, pid: s.pid, np };
  }
  done(m) {
    const c = this.c, s = this.st(m.sd), h = lerp(0.8, 1.2, this.men(s.pid)); if (m.k === 'catcher') { s.stage = Math.max(1, s.stage); s.shock *= 0.6; s.calm = Math.min(0.34, Math.max(0.16, s.calm * 0.7 + 0.13) * h); s.tr = Math.min(s.tr, 0.7); this.cv[m.sd]++; this.log.c++; }
    if (m.k === 'coach') { s.stage = 2; s.shock *= 0.42; s.calm = 0.26 * h; s.tr = 0.5; this.tv[m.sd]++; this.log.t++; }
    if (m.k === 'change') { this.log.x++; if (m.np && c.gs.pit[m.sd] === m.pid) c.changePitcher(m.sd, m.np); }
  }
}
