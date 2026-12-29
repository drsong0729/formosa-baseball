// 比賽規則狀態：好壞球、出局、壘包、比分、責失、勝敗救援、逐場數據。3D 比賽與快速模擬共用。
import { newBat, newPit, newFld } from '../league/player.js';
import { newZ } from '../league/zone.js';

export class GameState {
  // sides: [客隊, 主隊]，各含 { team, order:[{pid,pos}], pitcher, bench:[pid], pen:[pid] }
  constructor({ sides, innings = 9, park = 0, playoff = false, get }) {
    this.get = get; // pid → 球員
    this.sides = sides.map((s) => ({ ...s, order: s.order.map((x) => ({ ...x })), bench: [...(s.bench || [])], pen: [...(s.pen || [])] }));
    this.innings = innings; this.park = park; this.playoff = playoff;
    this.maxInn = playoff ? 99 : innings + 3; this.paH = 0; this.tb = false; // 例行賽最多延長 3 局（9 局制即 12 局）
    this.inn = 1; this.half = 0; this.outs = 0; this.b = 0; this.s = 0;
    this.bases = [null, null, null];
    this.score = [0, 0]; this.line = [[0], []]; this.H = [0, 0]; this.E = [0, 0]; this.lob = [0, 0];
    this.bi = [0, 0];
    this.pit = [this.sides[0].pitcher, this.sides[1].pitcher];
    this.used = [[this.pit[0]], [this.pit[1]]];
    this.entry = {}; this.box = {}; this.rec = null; this.over = false; this.tie = false;
    this.events = []; this.feats = []; this.wx = null; this.called = 0; this.recK = null;
    for (const sd of [0, 1]) {
      for (const o of this.sides[sd].order) { this.bx(o.pid).b.g = 1; this.bx(o.pid).f.pos[o.pos] = 1; }
      const p = this.bx(this.pit[sd]).p; p.g = 1; p.gs = 1; this.bx(this.pit[sd]).f.pos.P = 1;
      this.entry[this.pit[sd]] = { lead: 0, outs: 0, on: 0, inn: 1 };
    }
    this.innErr = 0; // 本半局因失誤多給的出局數
  }
  bx(pid) { return (this.box[pid] ||= { b: newBat(), p: newPit(), f: newFld() }); }
  get bat() { return this.half; }
  get fld() { return 1 - this.half; }
  batter() { return this.sides[this.bat].order[this.bi[this.bat]]; }
  nextBatters(n = 3) { const o = this.sides[this.bat].order, i = this.bi[this.bat]; return Array.from({ length: n }, (_, k) => o[(i + k) % 9]); }
  pitcher() { return this.pit[this.fld]; }
  P(pid) { return this.get(pid); }
  fielderAt(pos) { if (pos === 'P') return this.pitcher(); return this.sides[this.fld].order.find((o) => o.pos === pos)?.pid; }
  pitches(pid = this.pitcher()) { return this.bx(pid).p.np; }

  addPitch(v) { const p = this.bx(this.pitcher()).p; p.np++; if (v) p.topv = Math.max(p.topv, v); }
  ball() { this.b++; return this.b >= 4; }
  strike() { this.s++; return this.s >= 3; }
  foul() { if (this.s < 2) this.s++; }

  // 記錄一個打席結果。adv：[{from:0打者|1|2|3, to:1..4, out:true, noRun}]，依先後順序
  play({ code, adv = [], err = null, fielder = null, np = 0, rbi = null, dp = false, note = '', force3 = false, zn = null }) {
    const bs = this.bat, fs = this.fld, me = this.batter(), pp = this.pitcher();
    const bb = this.bx(me.pid).b, pb = this.bx(pp).p;
    if (np) pb.np += np;
    pb.bf++; bb.pa++;
    const hit = code === '1B' || code === '2B' || code === '3B' || code === 'HR';
    const noAB = code === 'BB' || code === 'IBB' || code === 'HBP' || code === 'SF' || code === 'SH';
    if (!noAB) { bb.ab++; pb.ab++; if (zn != null && zn >= 0) { const z = (this.bx(me.pid).z ||= newZ()); z[zn]++; if (hit) z[zn + 9]++; } }
    if (hit) { bb.h++; pb.h++; this.H[bs]++; if (code === '2B') { bb.d++; pb.d++; } if (code === '3B') { bb.t++; pb.t++; } if (code === 'HR') { bb.hr++; pb.hr++; } }
    if (code === 'BB' || code === 'IBB') { bb.bb++; pb.bb++; }
    if (code === 'HBP') { bb.hbp++; pb.hbp++; }
    if (code === 'K') { bb.so++; pb.so++; }
    if (code === 'SF') { bb.sf++; pb.sf++; }
    if (code === 'SH') bb.sh++;
    if (code === 'GDP') bb.gdp++;
    if (err) { this.E[fs]++; this.bx(err).f.e++; }
    if (dp || code === 'GDP') { if (fielder) this.bx(fielder).f.dp++; }
    const o0 = this.outs, res = this._move(adv, { code, err, force3, pid: me.pid }); this.paH++;
    const runs = res.runs;
    let rb = rbi;
    if (rb == null) rb = err && !hit ? 0 : code === 'GDP' ? 0 : runs.length;
    bb.rbi += rb;
    this.b = this.s = 0;
    const ev = { inn: this.inn, half: this.half, pid: me.pid, code, runs: runs.length, outs: this.outs, po: this.outs - o0, score: [...this.score], note, fielder, rbi: rb, pit: pp, err };
    this.events.push(ev);
    this.bi[bs] = (this.bi[bs] + 1) % 9;
    return ev;
  }
  // 非打席事件：盜壘、暴投等
  running({ adv, sb = null, cs = null, wp = false, pb = false, by = null, bk = false }) {
    const pq = this.bx(this.pitcher()).p; if (sb) for (const x of [].concat(sb)) { this.bx(x).b.sb++; pq.sb++; }
    if (cs) for (const x of [].concat(cs)) { this.bx(x).b.cs++; pq.cs++; }
    if (by) this.bx(by).f.a++;
    if (pb) for (const a of adv) { const q = this.bases[a.from - 1]; if (q && a.to >= 4) q.ue = true; }
    const r = this._move(adv, { code: bk ? 'BK' : pb ? 'PB' : wp ? 'WP' : sb ? 'SB' : 'CS', pid: null });
    this.events.push({ inn: this.inn, half: this.half, pid: [].concat(sb || cs || [null])[0], code: bk ? 'BK' : pb ? 'PB' : wp ? 'WP' : cs ? 'CS' : 'SB', runs: r.runs.length, outs: this.outs, score: [...this.score], rbi: 0, pit: this.pitcher() });
    return r;
  }
  _move(adv, { code, err, pid }) {
    const nb = [...this.bases], runs = [];
    const pp = this.pitcher(), pb = this.bx(pp).p;
    const order = [...adv].sort((a, b) => b.from - a.from);
    for (const m of order) {
      let rn = m.from === 0 ? { pid, resp: pp, ue: !!err && !/B$|HR|HBP/.test(code) } : this.bases[m.from - 1];
      if (!rn) continue;
      if (m.from > 0) nb[m.from - 1] = null;
      if (m.out) { this.outs++; pb.o++; continue; }
      if (m.to >= 4) { if (!m.noRun) runs.push(rn); } else m._rn = rn;
    }
    for (const m of order) if (m._rn) { nb[m.to - 1] = m._rn; delete m._rn; }
    if (err && this.outs < 3) this.innErr++;
    this.bases = nb;
    // 再見得分只計到超前的那一分；打出牆外的全壘打全部計分
    if (this.half === 1 && this.inn >= this.innings && code !== 'HR') { const need = this.score[0] - this.score[1] + 1; if (need > 0 && runs.length > need) runs.length = need; }
    for (const rn of runs) this._run(rn, code, err);
    return { runs };
  }
  _run(rn, code, err) {
    const bs = this.bat, fs = this.fld, before = this.score[bs] - this.score[fs];
    this.score[bs]++;
    this.line[bs][this.inn - 1] = (this.line[bs][this.inn - 1] || 0) + 1;
    this.bx(rn.pid).b.r++;
    const rp = this.bx(rn.resp).p;
    rp.r++;
    const ue = rn.ue || (err && code !== 'HR' && code !== '1B' && code !== '2B' && code !== '3B') || this.outs + this.innErr >= 3 + (code === 'HR' ? 1 : 0);
    if (!ue) rp.er++;
    if (before === 0) this.rec = { side: bs, wp: this.pit[bs], lp: rn.resp };
    else if (before === -1) this.rec = null;
  }
  halfOver() { return this.outs >= 3; }
  // 再見得分或主隊領先免打
  checkOver() {
    if (this.over) return true;
    const last = this.inn >= this.innings;
    if (this.half === 1 && last && this.score[1] > this.score[0]) return this._end();
    if (this.outs >= 3 && last) {
      if (this.half === 0 && this.score[1] > this.score[0]) return this._end();
      if (this.half === 1 && this.score[0] !== this.score[1]) return this._end();
      if (this.half === 1 && this.inn >= this.maxInn) { this.tie = true; return this._end(); }
    }
    return false;
  }
  nextHalf() {
    this.lob[this.bat] += this.bases.filter(Boolean).length;
    this.outs = 0; this.b = this.s = 0; this.bases = [null, null, null]; this.innErr = 0;
    if (this.half === 0) { this.half = 1; } else { this.half = 0; this.inn++; this.recK = this.rec && { ...this.rec }; }
    this.line[this.half][this.inn - 1] ??= 0; this.paH = 0;
    // 例行賽延長賽採突破僵局制：前一棒次的球員站上二壘，得分不算投手責失
    this.tb = !this.playoff && this.inn > this.innings; if (this.tb) this.bases[1] = { pid: this.sides[this.bat].order[(this.bi[this.bat] + 8) % 9].pid, resp: this.pitcher(), ue: true };
  }
  changePitcher(side, pid) {
    if (pid === this.pit[side]) return;
    const lead = this.score[side] - this.score[1 - side];
    this.pit[side] = pid; this.used[side].push(pid);
    this.sides[side].pen = this.sides[side].pen.filter((x) => x !== pid);
    const p = this.bx(pid).p; p.g = 1; this.bx(pid).f.pos.P = 1;
    this.entry[pid] = { lead, outs: this.totalOuts(side), on: this.bases.filter(Boolean).length, inn: this.inn };
  }
  totalOuts(side) { return this.used[side].reduce((s, x) => s + this.bx(x).p.o, 0); }
  // 換人：代打／代跑／守備替補，取代同一棒次
  substitute(side, idx, pid, pos) {
    const o = this.sides[side].order[idx], old = o.pid;
    o.pid = pid; if (pos) o.pos = pos;
    this.sides[side].bench = this.sides[side].bench.filter((x) => x !== pid);
    this.bx(pid).b.g = 1; this.bx(pid).f.pos[o.pos] = (this.bx(pid).f.pos[o.pos] || 0) + 1;
    if (this.bat === side) for (const r of this.bases) if (r && r.pid === old) r.pid = pid;
    return old;
  }
  swapPos(side, i, j) { const o = this.sides[side].order; [o[i].pos, o[j].pos] = [o[j].pos, o[i].pos]; }
  // ── 因雨中止：依中華職棒規則補述 1.02 ──
  // 滿五局（五局上打完或五局下打到一半，後攻領先或平手也算）就成為正式比賽；局數較短的比賽按比例換算
  get full5() { return Math.max(1, Math.round((this.innings * 5) / 9)); }
  official() { const n = this.full5, [a, h] = this.score; if (this.inn !== n) return this.inn > n; if (this.half === 1) return this.outs >= 3 || h >= a; return this.outs >= 3 && h >= a; }
  // 裁定比賽：殘局不算，以前一局的結果為準；後攻在該局下半已經領先或追平則照算
  preview() { const [a, h] = this.score, done = this.outs >= 3, keep = this.half === 1 ? done || h >= a : done && h >= a, n = keep ? this.inn : this.inn - 1; return { n, s: keep ? [a, h] : this.line.map((l) => l.slice(0, n).reduce((x, y) => x + (y || 0), 0)) }; }
  callGame() {
    const [a, h] = this.score, done = this.outs >= 3, keep = this.half === 1 ? done || h >= a : done && h >= a, n = keep ? this.inn : this.inn - 1; this.called = n;
    if (!keep) { for (const s of [0, 1]) { this.line[s].length = Math.min(this.line[s].length, n); this.score[s] = this.line[s].reduce((x, y) => x + (y || 0), 0); } this.rec = this.recK; }
    return this._end();
  }
  _end() {
    this.over = true;
    const [a, h] = this.score, u = this.innings / 9;
    const min5 = Math.round(this.called && this.called <= this.full5 ? u * 12 : u * 15);
    for (const sd of [0, 1]) {
      const st = this.used[sd][0], p = this.bx(st).p;
      if (this.used[sd].length === 1) { p.cg = 1; if (this.score[1 - sd] === 0) p.sho = 1; }
      if (p.o >= Math.round((this.innings / 9) * 18) && p.er <= 3) p.qs = 1;
    }
    if (a === h) { this.tie = true; this.result = { win: -1 }; return true; }
    const ws = a > h ? 0 : 1;
    let wp = this.rec?.wp, lp = this.rec?.lp;
    if (wp == null || this.rec.side !== ws) { wp = this.used[ws][this.used[ws].length - 1]; }
    if (lp == null || this.rec?.side !== ws) lp = this.used[1 - ws][0];
    if (wp === this.used[ws][0] && this.bx(wp).p.o < min5 && this.used[ws].length > 1) {
      wp = this.used[ws].slice(1).sort((x, y) => (this.bx(y).p.o - this.bx(y).p.r * 2) - (this.bx(x).p.o - this.bx(x).p.r * 2))[0];
    }
    this.bx(wp).p.w = 1; this.bx(lp).p.l = 1;
    const fin = this.used[ws][this.used[ws].length - 1];
    let sv = null;
    if (fin !== wp) {
      const e = this.entry[fin], o = this.bx(fin).p.o;
      if (o >= 1 && e.lead > 0 && ((e.lead <= 3 && o >= 3) || e.lead <= e.on + 2 || o >= 9)) { sv = fin; this.bx(fin).p.sv = 1; }
    }
    for (const x of this.used[ws].slice(1, -1)) {
      const e = this.entry[x];
      if (x !== wp && x !== sv && e.lead > 0 && e.lead <= 3 && this.bx(x).p.o >= 1 && this.bx(x).p.r < e.lead) this.bx(x).p.hld = 1;
    }
    for (const x of this.used[1 - ws].slice(1, -1)) {
      const e = this.entry[x];
      if (x !== lp && e.lead > 0 && e.lead <= 3 && this.bx(x).p.o >= 1 && this.bx(x).p.r < e.lead) this.bx(x).p.hld = 1;
    }
    this.result = { win: ws, wp, lp, sv, mvp: this.pickMvp(ws) };
    return true;
  }
  pickMvp(ws) {
    let best = null, bv = -1;
    const sd = this.sides[ws];
    for (const pid of new Set([...sd.order.map((o) => o.pid), ...this.used[ws]])) {
      const { b, p } = this.bx(pid);
      let v = b.h * 1.2 + b.d * 0.8 + b.t * 1.6 + b.hr * 3 + b.rbi * 1.4 + b.r * 0.6 + b.sb * 0.6 + b.bb * 0.3;
      v += p.o * 0.32 + p.so * 0.22 - p.er * 1.6 - p.h * 0.12 + (p.w ? 1 : 0) + (p.sv ? 1.4 : 0);
      const last = this.events[this.events.length - 1];
      if (last && last.pid === pid && last.runs && this.half === 1) v += 3;
      if (v > bv) { bv = v; best = pid; }
    }
    return best;
  }
  serialize() { const { get, ...rest } = this; return JSON.parse(JSON.stringify(rest)); }
}
