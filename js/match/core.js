// 比賽核心：投打對決、球的運動、守備與跑壘 AI、玩家操作。完全不依賴畫面，可在背景高速執行。
import { clamp, lerp, hypot, RNG } from '../util.js';
import { PITCHES, PARKS } from '../data.js';
import { closest } from './hit.js';
import { Field, flyPath, integrate, sampleAt, pathPos, BASES, BD, D, RUBBER, PLATE_Z, ZONE, BALL_R, angOf, polar } from './field.js';
import { fldAt, kmh, spinOf } from '../league/player.js';
import { zoneAt, cellAt, heatOf, tendOf, isOwn } from '../league/zone.js';
import { Nerve } from './nerve.js';
import { tired, pitchingDecision, simPA, simSteal } from '../league/sim.js';
import { regOf } from './scout.js';
import { defenseOf } from '../league/lineup.js';
import { Weather, makeWeather } from './weather.js';

const STEP = 1 / 120;
export const REL_Z = RUBBER + 1.95;           // 出手點：投手跨步後手的位置
const FLY_D = Math.abs(REL_Z - PLATE_Z);
// 空氣阻力（質量 145 公克、阻力係數 0.35）：速度每公尺減少的比例。145 公里的球進壘時約剩 131 公里
const DRAG = 0.00617, flyT = (kmhV) => (Math.exp(DRAG * FLY_D) - 1) / (DRAG * (kmhV / 3.6)), FC = (Math.exp(DRAG * FLY_D) - 1) / (DRAG * FLY_D) - 1;
const BS = 1 - 0.47 / FLY_D; // 觸擊：球到球棒前緣的時刻
export const SW = { n: 0.14, p: 0.155, c: 0.13, b: 0 }; // 揮棒到擊球點時間
// 補位時踩在壘包側邊，讓出跑壘線
const bag = (b, o = 0.6) => { const [x, z] = BASES[b % 4], [nx, nz] = BASES[(b + 1) % 4], l = hypot(nx - x, nz - z) || 1; return [x + ((nx - x) / l) * o, z + ((nz - z) / l) * o]; };
export const HOME_POS = { P: [0, RUBBER + 0.35], C: [0, 1.45], '1B': polar(33.5, 36.5), '2B': polar(43.5, 14), SS: polar(44, -14.5), '3B': polar(34, -35), LF: polar(88, -27), CF: polar(97, 0), RF: polar(88, 27) };
// 止滑粉各段秒數：撿起、在手上拋、丟回地上
export const UP = 1.28; // 撲接到站起來的秒數
// 捕手面罩各段秒數：撥開離手、飛到地上、彎腰撿起、戴回頭上
export const MSK = { off: 0.3, fly: 0.55, pick: 0.8, wear: 1.0 };
export const ROS = { pick: 0.78, toss: 1.5, drop: 0.7 };
// 站在壘包旁伸腳踩得到壘包邊緣的距離（人物中心到壘包中心）
export const FOOT = 0.8;
const INF = ['P', 'C', '1B', '2B', '3B', 'SS'], OF = ['LF', 'CF', 'RF'];
const z15 = (x, m = 55) => (x - m) / 15;
export const DIFF = [
  { n: '新秀', slow: 0.442, te: 0.58, loc: 0.55, assist: 0.62, ring: 0.06, ai: -0.35, meter: 1.5 },
  { n: '職業', slow: 0.538, te: 0.78, loc: 0.78, assist: 0.36, ring: 0.1, ai: -0.1, meter: 1.15 },
  { n: '明星', slow: 0.672, te: 1.0, loc: 1.0, assist: 0.14, ring: 0.15, ai: 0.12, meter: 0.95 },
  { n: '傳奇', slow: 0.826, te: 1.16, loc: 1.14, assist: 0, ring: 0.2, ai: 0.32, meter: 0.78 },
  { n: '真實球速', slow: 1, te: 0.86, loc: 0.9, assist: 0.1, ring: 0.14, ai: 0.1, meter: 0.9, real: true }, // 投球、擊球、傳球都是真實速度，沒有慢動作
];
// 擊球點離本壘板前緣的範圍（公尺）：打早一點在更前面，打晚一點比較深
 // 觸擊時球棒所在的位置

const tch = (r, b) => r.tb === b && Math.abs(r.u - b) * BD < 0.75;
// 手套到跑者身體最近處的距離：滑壘時身體往前伸出約 0.6 公尺
export const tagD = (r, h) => { const [x, z] = pathPos(r.u), s = r.sl ? 0.6 : 0.15, q = clamp(r.u + ((r.dir || 1) * s) / BD, 0, 4), [x2, z2] = pathPos(q), dx = x2 - x, dz = z2 - z, l = dx * dx + dz * dz || 1, k = clamp(((h.x - x) * dx + (h.z - z) * dz) / l, 0, 1); return Math.hypot(x + dx * k - h.x, z + dz * k - h.z); };
export class MatchCore {
  constructor({ gs, get, rng, ctl = { mode: 'watch', side: -1 }, diff = 1, assist = true, autoRun = true, wind = null, fast = false }) {
    this.gs = gs; this.get = get; this.rng = rng || new RNG(1); this.ctl = ctl; this.diff = diff; this.dv = DIFF[diff]; this.assistField = assist; this.autoRun = autoRun; this.fast = fast;
    this.park = PARKS[gs.park]; this.F = new Field(this.park);
    this.wx = new Weather(gs.wx ||= makeWeather({ park: gs.park, seed: this.rng.i(1, 1e6), opt: { rain: 'none' } })); this.fixW = wind; this.wind = wind || [0, 0]; this.mm = 0; this.wet = 0; this.wxNow(true);
    this.t = 0; this.state = 'wait'; this.st = 0; this.acc = 0; this.speed = 1; this.ls = [];
    this.f = {}; this.runners = []; this.ball = { mode: 'none', x: 0, y: 1, z: RUBBER, hold: null };
    this.cur = { x: 0, y: 0.87 }; this.aim = { x: 0, y: 0.8 }; this.sel = null; this.lastSp = [0, 0]; this.lastT = [[], []];
    this.rr = new RNG(((gs.seed || 0) + 77) >>> 0); this.bagP = [-0.5, RUBBER - 1.0]; this.ros = null; this.ret = null; this.recent = []; this.bunt = false; this.stealReq = {}; this.mv = { x: 0, z: 0 }; this.preThrow = null; this.usedPO = 0; this.log = [];
    this.meter = null; this.nerve = new Nerve(this); this.moundUI = null; this.pendP = null; this.pc = 0; this.heat = [{ h: 0, c: 0 }, { h: 0, c: 0 }]; this.brawls = 0; this.warn = false; this.fight = null; this.ejectP = null;
  }
  on(fn) { this.ls.push(fn); return () => { this.ls = this.ls.filter((x) => x !== fn); }; }
  emit(type, d = {}) { this.nerve?.ev(type, d); for (const f of this.ls) f(type, d); }
  set(s) { this.state = s; this.st = 0; }
  // ── 天氣：比賽進行到幾點、風多大、場地多濕 ──────────
  frac() { const g = this.gs; return ((g.inn - 1) * 2 + g.half + Math.min(3, g.outs) / 3) / (g.innings * 2); }
  wmin() { return this.wx.at(this.frac()); }
  wxNow(first = false) {
    const w = this.wx, t = this.wmin(), l = w.level(t), wd = this.fixW || w.wind(t); this.wind = wd; this.mm = w.rain(t); this.wet = this.F.wet = w.wet(t); for (const k in this.f) this.wetF(this.f[k]);
    if (first) { this.wxL = l; return; } if (l !== this.wxL) { const up = this.mm > (this.wxM || 0); this.wxL = l; this.emit('wx', { l, up, mm: this.mm }); } this.wxM = this.mm;
  }
  // 雨天守備：手滑、腳步慢、反應慢
  wetF(f) { const w = this.wet, b = (f.dry ||= { spd: f.spd, fld: f.fld, react: f.react }); f.fld = Math.max(5, b.fld - 24 * w); f.spd = b.spd * (1 - 0.07 * w); f.react = b.react + 0.05 * w; return f; }
  // ── 控制權 ───────────────────────────
  userBat() { const c = this.ctl; if (c.mode === 'team') return this.gs.bat === c.side; if (c.mode === 'solo') return this.gs.bat === c.side && this.gs.batter().pid === c.pid; return false; }
  userPitch() { const c = this.ctl; if (c.mode === 'team') return this.gs.fld === c.side; if (c.mode === 'solo') return this.gs.fld === c.side && this.gs.pitcher() === c.pid; return false; }
  userCall() { const c = this.ctl; return c.mode === 'solo' && this.gs.fld === c.side && this.gs.fielderAt('C') === c.pid && this.gs.pitcher() !== c.pid; }
  userRun() { const c = this.ctl; return c.mode === 'team' ? this.gs.bat === c.side : false; }
  myRunner() { const c = this.ctl; return c.mode === 'solo' ? this.runners.find((r) => r.pid === c.pid && !r.out && !r.done) : null; }
  isUserF(f) { const c = this.ctl; if (!f || this.gs.fld !== c.side || this.noField) return false; if (c.mode === 'solo') return f.pid === c.pid; return c.mode === 'team' && this.play && (this.play.uf ? this.play.uf === f : this.play.chase === f); }

  // ── 半局／打席布置 ──────────────────────
  setupHalf() {
    const gs = this.gs; this.f = {}; this.runners = [];
    for (const pos of ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']) {
      const pid = gs.fielderAt(pos); if (pid == null) continue; this.f[pos] = this.mkF(pid, pos);
    }
    this.recent = [];
    this.emit('half', { inn: gs.inn, half: gs.half });
  }
  mkF(pid, pos) {
    const p = this.get(pid), fl = pos === 'P' ? p.r.fld || 45 : fldAt(p, pos), [x, z] = HOME_POS[pos];
    return this.wetF({ pid, pos, x, z, vx: 0, vz: 0, tx: x, tz: z, face: Math.atan2(-x, -z) + (pos === 'C' ? 0 : 0), spd: (5.5 + ((p.r.spd ?? 40) / 99) * 2.6) * (OF.includes(pos) ? 0.925 : 0.97), fld: fl, arm: p.r.arm ?? 52, react: lerp(0.455, 0.265, clamp(fl, 0, 99) / 99) + (OF.includes(pos) ? 0.3 : 0), act: 'ready', at: 0, role: 'idle', stun: 0, lefty: p.throws === 'L' });
  }
  setupPA() {
    this.wxNow();
    const gs = this.gs, o = gs.batter(), b = this.get(o.pid), p = this.get(gs.pitcher());
    if (!this.f.P || this.f.P.pid !== gs.pitcher()) { this.f.P = this.mkF(gs.pitcher(), 'P'); }
    const h = b.bats === 'S' ? (p.throws === 'R' ? 'L' : 'R') : b.bats;
    this.bat = { pid: o.pid, side: h, m: h === 'R' ? -1 : 1, x: h === 'R' ? -0.96 : 0.96, z: -0.35, act: 'stance', at: this.t };
    this.runners = [];
    gs.bases.forEach((r, i) => { if (r) this.runners.push(this.mkR(r.pid, i + 1)); });
    this.play = null; this.hrH = null; this.bunt = false; this.stealReq = {}; this.sel = null; this.meter = null; if (this.scout) this.scout.last = null;
    this.align();
    this.emit('batter', { pid: o.pid, pos: o.pos, side: h });
  }
  mkR(pid, base) { const p = this.get(pid); return { pid, from: base, u: base, goal: base, v: 0, spd: 6.15 + ((p.r.spd ?? 45) / 99) * 2.75, lead: 3.1 + ((p.r.spd ?? 45) / 99) * 0.8, out: false, done: false, act: 'lead', at: 0 }; }
  align() {
    const gs = this.gs, [r1, r2, r3] = gs.bases, F = this.f;
    for (const k in F) { const [x, z] = HOME_POS[k]; F[k].hx = x; F[k].hz = z; }
    const set = (k, x, z) => { if (F[k]) { F[k].hx = x; F[k].hz = z; } };
    if (r1 && !r2) set('1B', D - 0.6, -D - 1.6);
    if (r1 && gs.outs < 2) { set('2B', 8.2, -40.2); set('SS', -8.6, -40.4); }
    const late = gs.inn >= gs.innings - 1 && Math.abs(gs.score[0] - gs.score[1]) <= 1;
    if (r3 && gs.outs < 2 && late) { set('2B', 7.6, -34); set('SS', -8.4, -34); set('3B', ...polar(28, -34)); if (!r1) set('1B', ...polar(28, 34)); }
    const b = this.get(gs.batter().pid), sh = z15(b.r.pow) * 1.6;
    for (const k of OF) if (F[k]) { const r = hypot(F[k].hx, F[k].hz), q = clamp(r + sh, 78, this.F.fence(angOf(F[k].hx, F[k].hz)) - 7) / r; F[k].hx *= q; F[k].hz *= q; }
  }
  // ── 主迴圈 ───────────────────────────
  update(dt) {
    const ts = this.speed * (this.state === 'flight' ? this.slow() : 1);
    this.acc += Math.min(dt, 0.1) * ts;
    let n = 0;
    while (this.acc >= STEP && n++ < 400) { this.acc -= STEP; this.step(STEP); }
  }
  slow() { if (this.dv.real && this.ctl.mode !== 'watch') return 1; const u = this.userBat(); return u ? this.dv.slow : this.userPitch() || this.userCall() ? 0.72 : this.fast ? 1 : 0.82; }
  step(dt) {
    this.t += dt; this.st += dt;
    const S = this.state;
    if (S !== 'windup' && S !== 'flight' && S !== 'inplay') this.coast();
    if (this.f.P?.act === 'follow' && (S === 'inplay' ? this.t - this.f.P.at > 0.5 : this.t - this.f.P.at > this.windT * 0.85)) this.landP();
    for (const k in this.f) { const f = this.f[k]; if (f.act === 'dive' && this.t - f.at > UP) this.upDive(f); }
    if (this.derby && S === 'between') { this.idleMove(dt); if (this.st > 0.1 && !this.derby.end) { this.sel0 = this.aiPitch(); this.think = 0.05; this.set('ready'); this.emit('ready', {}); } }
    else if (S === 'between') { this.idleMove(dt); this.giveBack(); this.rosinStep(dt); if (this.posted(dt) && this.st > this.wait) { this.set('ready'); if (this.userPitch()) this.sug = this.aiPitch(); this.sel0 = this.userPitch() || this.userCall() ? null : this.aiPitch(); this.emit('ready', { user: this.userPitch() || this.userCall() }); this.think = this.rng.f(0.5, 0.95) * (this.fast ? 0.2 : 1) + (this.runners.length && !this.fast ? (this.myRunner() ? 0.9 : 0.35) : 0); } }
    else if (S === 'ready') { this.idleMove(dt); this.stReady(dt); }
    else if (S === 'windup') { this.idleMove(dt); this.leadMove(dt); if (this.st >= this.windT) this.release(); }
    else if (S === 'flight') { this.leadMove(dt); this.stFlight(dt); }
    else if (S === 'inplay') this.stPlay(dt);
    else if (S === 'post') { this.idleMove(dt, true); if (!this.play && this.st > 0.6 && (this.next === 'pitch' || this.next === 'batter') && this.t > (this.gb || 0)) this.giveBack(); if (this.st > this.wait) this.afterPost(); }
  }
  // 判定結束後球仍要動完：傳球飛到接球者、滾地球滾到停、接到的球跟著人走
  coast() {
    const B = this.ball; if (B.mode === 'path' && B.path) { const tb = this.t - B.t0, E = B.path.ev; [B.x, B.y, B.z] = sampleAt(B.path, tb); if (E.out) { /* 停在看台或地上，不消失 */ } else if (tb * 60 > B.path.px.length && B.y > 0.25) { B.mode = 'none'; B.path = null; B.hold = null; } else if (E.dead && E.dead.why !== 'gr2' && tb > E.dead.t + 0.1) { B.mode = 'none'; B.path = null; B.hold = null; } }
    else if (B.mode === 'throw') this.flyThrow(() => { const f = B.rc || this.f.P; B.mode = 'held'; B.hold = f; f.act = 'catch'; f.at = this.t; this.emit('toss', { pos: f.pos }); });
    else if (B.mode === 'held' && B.hold) { B.x = B.hold.x; B.z = B.hold.z; B.y = 1.1; }
  }
  flyThrow(done) { const B = this.ball, s = clamp((this.t - B.t0) / B.T, 0, 1); B.x = lerp(B.a[0], B.b[0], s); B.z = lerp(B.a[2], B.b[2], s); B.y = lerp(B.a[1], B.b[1], s) + B.arc * 4 * s * (1 - s); if (s >= 1) done(); }
  // 投完球人在投手板前方：把位置算到落地的地方，接著自己走回去
  landP() {
    const f = this.f.P; if (f.act !== 'follow') return; const u = (this.t - f.at) / (this.windT || 1.3), K = [[0, 0.64], [0.13, 0.77], [0.42, 0.92], [0.8, 0.98]]; let o = 0.98; for (let i = 1; i < 4; i++) if (u < K[i][0]) { o = lerp(K[i - 1][1], K[i][1], (u - K[i - 1][0]) / (K[i][0] - K[i - 1][0])); break; }
    f.z += o * 1.2; f.act = 'ready'; f.at = this.t; f.face = 0;
  }
  // 撲接後在地上約一秒才站起來；身體前撲的距離算進位置，不會滑回原地
  upDive(f) { const k = 0.72 * 1.2; f.x += Math.sin(f.face) * k; f.z += Math.cos(f.face) * k; [f.x, f.z] = this.F.clampIn(f.x, f.z, 0.6); f.act = 'ready'; f.at = this.t; f.vx = f.vz = 0; f.pre = null; }
  // 把球傳回給投手：捕手（或最後拿球的人）站定、投手快走回投手丘時才傳
  giveBack() {
    const B = this.ball, p = this.f.P, c = this.f.C; if (this.fast || !p || B.mode === 'throw' || (B.mode === 'held' && B.hold === p)) return;
    if (this.ret) { const q = this.ret; if (this.t < q.t) return; this.ret = null; this.toPitcher(q.f); return; }
    if (p.act === 'follow' || hypot(p.hx - p.x, p.hz - p.z) > 1.7) return; let f = B.mode === 'held' && B.hold && this.f[B.hold.pos] === B.hold ? B.hold : c; if (f !== c && hypot(p.hx - f.x, p.hz - f.z) > 45) f = c;
    if (f === c && hypot(f.hx - f.x, f.hz - f.z) > 0.6) return; B.mode = 'held'; B.hold = f; B.path = null; f.act = 'throw'; f.at = this.t; f.face = Math.atan2(p.x - f.x, p.z - f.z); this.ret = { f, t: this.t + 0.22 };
  }
  toPitcher(f) {
    const B = this.ball, p = this.f.P, dd = hypot(p.hx - f.x, p.hz - f.z); B.mode = 'throw'; B.path = null; B.hold = null; B.a = [f.x, 1.6, f.z]; { const e = dd || 1, ux = (f.x - p.hx) / e, uz = (f.z - p.hz) / e, gs = p.lefty ? -0.17 : 0.17; B.b = [p.hx + ux * 0.55 + uz * gs, 1.42, p.hz + uz * 0.55 - ux * gs]; B.tg = [p.hx, p.hz]; } B.t0 = this.t; B.T = clamp(dd / 23, 0.35, 1.1); B.arc = 0.25 + dd * 0.012; B.rc = p; B.bad = false; B.by = f;
  }
  // 就位：投手踩回投手板、球在他手上、捕手也蹲好了，才開始下一球
  posted(dt) {
    const p = this.f.P, c = this.f.C, B = this.ball, home = (f) => { f.x = f.hx; f.z = f.hz; f.vx = f.vz = 0; f.mk = null; if (f.act !== 'ready') f.act = 'ready'; };
    if (this.fast || (this.st > (c.mk ? 20 : 14) && !this.ros)) { home(p); home(c); this.ret = null; this.ros = null; B.mode = 'held'; B.hold = p; B.path = null; return true; }
    const ok = hypot(p.hx - p.x, p.hz - p.z) < 0.14 && hypot(c.hx - c.x, c.hz - c.z) < 0.14 && B.mode === 'held' && B.hold === p && c.act !== 'throw' && !(p.act === 'catch' && this.t - p.at < 0.4);
    const pok = hypot(p.hx - p.x, p.hz - p.z) < 0.14 && B.mode === 'held' && B.hold === p && !(p.act === 'catch' && this.t - p.at < 0.4), acted = !pok || this.ros || this.rosQ ? false : this.pitcherAct(dt, p);
    if (!ok || this.ros || (!this.rosQ && !acted) || this.batOut()) { this.stl = 0; return false; } if (this.rosQ) { this.rosQ = false; this.ros = { ph: 'go', t: 0 }; this.lastRos = this.pc; return false; } this.stl = (this.stl || 0) + dt; return this.stl > 0.3;
  }
  // 沒打出去的每一球之後，打者站直、鬆開握棒，往後退一小步，整理一下再站回來準備
  stepOut(d) { if (this.fast) { this.bat.off = null; return; } this.bat.off = { t: this.t + d, h: this.rr.f(0.9, 1.6), n: this.rr.i(0, 5) }; }
  batOut() { const o = this.bat?.off; if (!o) return null; const q = this.t - o.t; if (q < 0) return this.state === 'post' ? null : 'out'; if (q < 0.5) return 'out'; if (q < 0.5 + o.h) return 'hold'; if (q < 1.05 + o.h) return 'in'; this.bat.off = null; return null; }
  // 捕手手套要擺的位置：玩家投球或配球時跟著瞄準點，電腦投球時是這球的配球位置
  mitt() {
    const S = this.state; if (S === 'windup' || S === 'flight') return this.sel ? [this.sel.x, this.sel.y] : null; if (S !== 'ready') return null; if (this.userPitch() || this.userCall()) return this.meter && this.sel ? [this.sel.x, this.sel.y] : [this.aim.x, this.aim.y]; return this.sel0 && this.st > 0.12 ? [this.sel0.x, this.sel0.y] : null;
  }
  // 投手拿到球站好之後的小動作：緊張或沒體力時擦汗，接著舉手套到帽子旁聽 PitchCom
  pitcherAct(dt, p) {
    if (this.pqK !== this.pc) { this.pqK = this.pc; const h = ((Number(p.pid) || 7) * 40503) >>> 0, k = this.nerve.sweat(), q = (this.pq = []); if (k > 0.12 && this.pc - (this.wipePc ?? -9) > 1 && this.rr.chance(0.25 + k * 0.6)) { this.wipePc = this.pc; q.push({ k: 'wipe', d: 1.25, v: this.rr.i(0, 2) }); } if (this.rr.chance(0.86)) q.push({ k: 'listen', d: this.rr.f(0.85, 1.25), v: h % 10 < 7 ? 1 : -1 }); }
    const a = this.pq[0]; if (!a) return true; if (a.t == null) { a.t = 0; p.act = a.k; p.at = this.t; p.vx = p.vz = 0; p.av = a.v; this.emit('pact', { k: a.k }); } a.t += dt; if (a.t >= a.d) { this.pq.shift(); if (!this.pq.length) { p.act = 'ready'; p.at = this.t; return true; } } return false;
  }
  // ── 捕手面罩 ────────────────────────────
  // 離開本壘去接球、找球：第一時間撥掉面罩，丟在不擋路的地方；處理完再走回來撿起戴上，才蹲回本壘
  maskOff() {
    const f = this.f.C, P = this.play, B = this.ball; if (this.fast || !f || f.mk || B.mode !== 'path' || P.dead0 && !P.hunt || f.role !== 'chase' && f.role !== 'lunge') return; let dx = (f.ic?.x ?? B.x) - f.x, dz = (f.ic?.z ?? B.z) - f.z; const d = hypot(dx, dz); if (d < 0.5) return; dx /= d; dz /= d;
    const s = (dx * -f.z - dz * -f.x) > 0 ? -1 : 1; let x = f.x - dx * 0.5 + dz * s * 1.35, z = f.z - dz * 0.5 - dx * s * 1.35; if (z < 1.1) { z = 1.1 + (1.1 - z) * 0.2; x += (x < f.x ? -1 : 1) * 0.5; } // 不丟在本壘板與打擊區上
    f.mk = { ph: 'off', t: this.t, x: clamp(x, -3, 3), z: Math.min(z, 3.2), a: this.rr.f(-0.6, 0.6) }; this.emit('mask', { on: false });
  }
  maskBack(f, dt) {
    const m = f.mk, ta = this.t - f.at, B = this.ball; if (f.act === 'dive') return false; if ((f.act === 'throw' && ta < 0.62) || ((f.act === 'catch' || f.act === 'scoop' || f.act === 'receive') && ta < 0.4) || (B.mode === 'throw' && B.rc === f) || (m.ph === 'off' && this.t - m.t < 1)) { f.vx *= 0.85; f.vz *= 0.85; return true; }
    const s = f.lefty ? -0.24 : 0.24, go = (ph) => { m.ph = ph; m.t = this.t; f.act = 'mask'; f.at = this.t; f.vx = f.vz = 0; };
    if (m.ph === 'off') { m.ph = 'go'; m.t = this.t; m.r = Math.atan2(m.x - f.x, m.z - f.z); m.sx = m.x - (s * Math.cos(m.r) + 0.5 * Math.sin(m.r)); m.sz = m.z - (-s * Math.sin(m.r) + 0.5 * Math.cos(m.r)); }
    if (m.ph === 'go') { const d = hypot(m.sx - f.x, m.sz - f.z); if (d > 0.09 && this.t - m.t < 9) this.mvTo(f, m.sx, m.sz, dt, Math.min(4.6, 1.7 + d * 0.42)); else { f.face = m.r; go('pick'); } }
    else if (m.ph === 'pick') { f.face = m.r; if (this.t - m.t > MSK.pick) go('wear'); }
    else if (this.t - m.t > MSK.wear) { f.mk = null; f.act = 'ready'; f.at = this.t; this.emit('mask', { on: true }); }
    return true;
  }
  // ── 止滑粉 ────────────────────────────
  // 每位投手使用的頻率不同；換局、換打者、得點圈有人時比較常用
  rosinAsk(base) {
    this.rosQ = false; if (this.fast || this.pc - (this.lastRos ?? -9) < 6) return; const h = ((Number(this.f.P.pid) || 7) * 2654435761) >>> 0, k = 0.45 + ((h % 1000) / 1000) * 1.3; this.rosQ = this.rr.chance(clamp(base * k * (this.gs.bases[1] || this.gs.bases[2] ? 1.6 : 1), 0, 0.7));
  }
  rosinStep(dt) {
    const R = this.ros; if (!R) return; const p = this.f.P, b = this.bagP; R.t += dt; const go = (ph) => { R.ph = ph; R.t = 0; p.act = 'rosin'; p.at = this.t; p.vx = p.vz = 0; this.emit('rosin', { ph }); };
    if (R.skip && R.ph !== 'drop' && R.ph !== 'go') { R.skip = false; go('drop'); }
    if (R.ph === 'go') { if (R.skip) { this.ros = null; return; } const sx = b[0] - (p.lefty ? -0.24 : 0.24) * -1, sz = b[1] + 0.5; if (hypot(sx - p.x, sz - p.z) > 0.09 && R.t < 3) this.mvTo(p, sx, sz, dt, 1.9); else { p.face = Math.PI; go('pick'); } }
    else if (R.ph === 'pick') { p.face = Math.PI; if (R.t > ROS.pick) { this.chalk = { pid: p.pid, n: 0 }; go('toss'); } }
    else if (R.ph === 'toss') { p.face = p.lefty ? -0.5 : 0.5; if (R.t > ROS.toss) go('drop'); }
    else if (R.ph === 'drop') { if (!R.to) { const s = p.lefty ? 1 : -1; let x = s * this.rr.f(0.4, 0.85); x = s * clamp(s * x, s * p.x + 0.2, s * p.x + 0.65); R.to = [clamp(x, -0.9, 0.9), RUBBER - this.rr.f(0.85, 1.25)]; /* 固定落在投手板後方、投手丘上，不會一次比一次遠 */ } if (R.t > ROS.drop) { this.bagP = R.to; this.ros = null; p.act = 'ready'; p.at = this.t; } }
  }
  start() { this.setupHalf(); this.setupPA(); this.ball.mode = 'held'; this.ball.hold = this.f.P; this.wait = this.fast ? 0.1 : 1.6; this.set('between'); }
  idleMove(dt, run = false) { for (const k in this.f) { const f = this.f[k]; if (f.hx == null || f.mk && this.maskBack(f, dt)) continue; const B = this.ball, ta = this.t - f.at; if (f.act === 'follow' || f.act === 'dive' || (f.pos === 'P' && this.ros)) continue; if (f.act === 'throw' && ta > 0.62) f.act = 'ready'; if ((run && B.mode === 'throw' && B.rc === f && f.pos !== 'P') || (f.act === 'throw' && ta < 0.55) || (f.act === 'catch' && ta < 0.35) || (run && this.st < 0.55 && f.act === 'catch')) { f.vx *= 0.85; f.vz *= 0.85; continue; } const d = hypot(f.hx - f.x, f.hz - f.z); if (d > 0.12) this.mvTo(f, f.hx, f.hz, dt, f.pos === 'P' || f.pos === 'C' ? (d > 5 ? 5.4 : Math.min(5.4, 1.75 + d * 0.62)) : run ? 4.2 : Math.min(5, 1.6 + d * 0.5)); else { f.vx = f.vz = 0; if (f.act === 'run') { f.act = 'ready'; } f.face = Math.atan2(-f.x, -f.z); if (f.pos === 'C') f.face = Math.PI; } } }

  // ── 投球前 ───────────────────────────
  stReady(dt) {
    if (this.userPitch() || this.userCall()) {
      if (!this.meter) this.clock = (this.gs.bases.some(Boolean) ? 23 : 18) - this.st;
      if (this.clock <= 0 && !this.meter) return this.clockViolation();
      if (this.meter) { this.meter.t += dt / this.speed; if (this.meter.t > this.meter.T * 1.25) { this.finishMeter(1.45); } }
      return;
    }
    if (this.st > this.think && !(this.linger && !this.fast && this.st < 11 && this.linger())) { // 等兩好球的應援喊到最後一句再投
      this.sel = this.sel0 || this.aiPitch(); this.sel0 = null; this.beginWindup(1);
    }
  }
  // 玩家：選球種／瞄準／開始投球（準度計時）
  selectPitch(t) { if (this.state !== 'ready' || this.meter) return; const p = this.get(this.gs.pitcher()); if (p.pit.some((x) => x.t === t)) { this.selT = t; this.emit('selpitch', { t }); } }
  aimPitch(x, y) { this.aim.x = clamp(x, -0.55, 0.55); this.aim.y = clamp(y, 0.12, 1.62); }
  pressPitch() {
    if (this.state === 'between') { if (this.ros) this.ros.skip = true; this.rosQ = false; if (this.pq?.length) { this.pq = []; if (/^(wipe|listen)$/.test(this.f.P.act)) this.f.P.act = 'ready'; } return; }
    if (this.state !== 'ready' || !(this.userPitch() || this.userCall())) return;
    const p = this.get(this.gs.pitcher()); this.selT = p.pit.some((x) => x.t === this.selT) ? this.selT : p.pit[0].t;
    if (this.userCall()) { this.sel = { t: this.selT, x: this.aim.x, y: this.aim.y }; this.beginWindup(1); return; }
    if (!this.meter) { this.sel = { t: this.selT, x: this.aim.x, y: this.aim.y }; this.meter = { t: 0, T: (0.95 + (p.r.ctl - 50) * 0.002) * (this.dv.meter > 1.3 ? 1.15 : 1) * this.nerve.rush() }; this.emit('meter', {}); return; }
    const e = Math.abs(this.meter.t - this.meter.T) / this.dv.meter; // 0 = 完美
    this.finishMeter(e < 0.045 ? 0.22 : e < 0.11 ? 0.55 : e < 0.2 ? 0.95 : 1.4, e);
  }
  finishMeter(q, e = 1) { this.meterQ = q; this.meter = null; this.emit('meterEnd', { q, e }); this.beginWindup(q); }
  // 電腦投捕面對玩家：先想出幾種配球，再依情蒐挑最有效的
  aiPitch() {
    const S = this.scout; if (!S || this.derby || !this.userBat()) return this.basePitch(); const g = this.gs, C = this.f.C && this.get(this.f.C.pid), L = []; for (let i = 0; i < 14; i++) L.push(this.basePitch(i % 3 === 2)); return S.pick(L, { b: g.b, s: g.s, m: this.bat.m, on: (g.bases[1] || g.bases[2] ? 1 : 0) + (g.bases[2] ? 0.5 : 0), rng: this.rng, lead: C?.r.lead ?? 50 });
  }
  // 記下玩家對這一球的反應
  scouted(res, ev = 0) { const S = this.scout, e = this.pitch; if (!S || !e || this.derby || this.bunt || !this.userBat()) return; const r = regOf(e.x, e.y, this.bat.m); if (e.slip && res === 'take') return; S.add(e.t, r, res, ev, this.sw?.user ? this.sw.te / this.dv.te : null); S.last = { t: e.t, r }; }
  // wide：多想一些別的球種與壞球，當作引誘球的候選
  basePitch(wide = false) {
    if (this.derby) { const r = this.rng, u = this.derby.u, L = this.get(this.gs.pitcher()).pit; return { t: u > 0.45 && r.chance(0.3) ? r.pick(L).t : L[0].t, x: r.f(-0.13, 0.13), y: r.f(0.72, 1.02) }; }
    const gs = this.gs, p = this.get(gs.pitcher()), b = this.get(gs.batter().pid), rng = this.rng;
    const k = `${gs.b}${gs.s}`, zp = { '30': 0.84, '31': 0.74, '32': 0.68, '02': 0.27, '12': 0.34, '22': 0.45, '20': 0.62, '21': 0.55, '10': 0.55, '01': 0.45, '11': 0.5, '00': 0.6 }[k] + 0.035 + (z15(p.r.ctl) * 0.02) - (this.stealReq.on ? 0.1 : 0);
    const two = gs.s === 2, behind = gs.b >= gs.s + 2, L = this.lastT[gs.fld];
    const pt = rng.wpick(p.pit, (x) => { const d = PITCHES[x.t]; if (wide) return 20 + x.lv; let w = Math.pow(Math.max(10, x.lv), 1.7) * (x.t === 'FF' ? 1.9 : 1); if (d.spd > 0.94) w *= behind ? 1.7 : two ? 0.8 : 1.1; else w *= behind ? 0.5 : two ? 1.5 : 0.95; if (L.length > 1 && L.at(-1) === x.t && L.at(-2) === x.t) w *= 0.35; if (b.r.eye > 70 && d.by < -0.3) w *= 0.8; return w; }).t;
    const pd = PITCHES[pt]; let x, y;
    // 攻擊冷區、避開熱區。球數落後或滿壘不能再保送時，先求好球，不再那麼挑位置
    const hz = heatOf(b, gs.box[b.id]?.z), must = gs.b === 3 || (behind && gs.b >= 2) || (gs.b >= 2 && gs.bases.every(Boolean)), av = must ? 0.4 : 1.45;
    if (rng.chance(wide ? 0.4 : zp)) { const RW = pd.by < -0.15 ? [1, 3, 6] : [3.4, 2, 4], CW = [1, 0.44, 1], c = rng.wpick([0, 1, 2, 3, 4, 5, 6, 7, 8], hz.map((h, i) => RW[Math.floor(i / 3)] * CW[i % 3] * Math.exp(-av * h))); x = cellAt(c)[0] * 0.9 + rng.f(-0.06, 0.06); y = [rng.f(0.98, 1.18), rng.f(0.76, 0.97), rng.f(0.55, 0.74)][Math.floor(c / 3)]; }
    else { const m = rng.i(0, 3), e = rng.f(0.05, 0.17); if (m === 0 || pd.by < -0.3) { x = rng.f(-0.2, 0.2); y = ZONE.y0 - e; } else if (m === 1 && pd.spd > 0.94) { x = rng.f(-0.2, 0.2); y = ZONE.y1 + e * 0.9; } else { const side = (c) => Math.exp(-av * 0.6 * ((hz[c] + hz[c + 3] + hz[c + 6]) / 3)), l = side(0), r = side(2); x = (rng.chance(r / (l + r)) ? 1 : -1) * (ZONE.hw + e); y = rng.f(0.5, 1.05); } }
    return { t: pt, x, y };
  }
  beginWindup(q) {
    this.bat.off = null; this.pq = [];
    { const c = this.f.C; c.mk = null; c.act = 'ready'; c.vx = c.vz = 0; c.x = c.hx; c.z = c.hz; c.face = Math.PI; } this.ret = null; this.f.P.x = this.f.P.hx; this.f.P.z = this.f.P.hz; this.f.P.vx = this.f.P.vz = 0;
    this.ball.mode = 'held'; this.ball.hold = this.f.P; this.ball.path = null; if (this.f.P.act === 'catch') this.f.P.act = 'ready';
    const gs = this.gs, p = this.get(gs.pitcher()); this.meterQ = null; this.meter = null;
    const on = gs.bases.some(Boolean); this.windT = this.derby ? lerp(1.1, 0.72, this.derby.u) : this.fast ? 1.12 : on ? 1.16 : 1.42;
    // 跑者啟動盜壘
    if (!this.userRun()) this.aiSteal();
    for (const r of this.runners) { r.u = r.from + (r.lead * (r.from === 3 ? 0.8 : 1)) / BD; r.v = 0; r.jump = null; }
    for (const r of this.runners) if (this.stealReq[r.from]) { r.stealing = true; r.goal = r.from + 1; this.stealReq.on = true; }
    if (this.runners.some((r) => r.stealing)) this.emit('stealGo', { r: this.runners.filter((r) => r.stealing).map((r) => r.pid) });
    this.exe = this.execPitch(this.sel, q, p); this.f.P.act = 'windup'; this.f.P.at = this.t; this.f.P.face = 0;
    this.set('windup'); this.emit('windup', { dur: this.windT, stretch: on, sel: this.sel });
  }
  execPitch(sel, q, p) {
    const gs = this.gs, d = PITCHES[sel.t], lv = p.pit.find((x) => x.t === sel.t)?.lv ?? 45, t = tired(p, gs.pitches()), rng = this.rng;
    const risp = gs.bases[1] || gs.bases[2], tn = this.nerve.tension(), ner = this.userPitch() ? 0.1 : 0.3; // 自己投球時，緊張主要反映在計量條變快
    let sd = lerp(0.2, 0.062, p.r.ctl / 99) * (1 + t * 0.6) * (1 + d.diff * 0.3) * q * (risp ? 1 + (50 - p.r.men) / 260 : 1) * (1 + 0.5 * this.wet) * (1 + ner * tn); // 雨天球滑，控球變差
    const arm = p.throws === 'R' ? 1 : -1, sn = rng.n(0, 0.02), rpm = Math.max(60, Math.round((spinOf(p, sel.t, lv) * (1 + sn) * (1 - t * 0.05) * (1 - this.wet * 0.05)) / 10) * 10); // 疲勞與雨天會掉轉速
    const mv = (0.72 + (lv / 99) * 0.55) * (1 + clamp(sn * d.rk * 2.4, -0.12, 0.12)); // 變化量：這球轉得好，變化就大一點
    let x = sel.x + rng.n(0, sd), y = sel.y + rng.n(0, sd * 1.05);
    const wp0 = 0.0215 * Math.exp((50 - p.r.ctl) / 30) * (1 + t * 1.5) * (1 + d.diff * 0.7) * (q < 0.3 ? 0.3 : q < 0.7 ? 0.65 : q > 1.2 ? 2.1 : 1) * (risp ? 1 + (50 - p.r.men) / 110 : 1) * (1 + 1.1 * this.wet);
    let slip = null; if (!this.derby && rng.chance(clamp(wp0, 0.0008, 0.09))) { // 球脫手：落地、內角失控、外角太遠、過高
      const m = this.bat.m, dirt = d.by < -0.15 ? 5 : 2.6; slip = rng.wpick(['dirt', 'in', 'out', 'high'], [dirt * 1.5, 1.05, 1.7, 1.2]); if (slip === 'dirt') { y = rng.f(-0.32, 0.06); x += rng.n(0, 0.2); } else if (slip === 'in') { x = m * rng.f(0.52, 1.0); y = rng.f(0.35, 1.6); } else if (slip === 'out') { x = -m * rng.f(0.72, 1.2); } else y = rng.f(1.8, 2.35); }
    const top = kmh(p.r.vel), v = clamp(top * d.spd * (0.972 + rng.f(-0.018, 0.016)) - t * 5 - this.wet * 1.8 + (q < 0.3 ? 1 : 0), 72, 168) * (this.derby ? lerp(0.8, 1.02, this.derby.u) : 1);
    const kn = sel.t === 'KN', bx = (kn ? rng.n(0, 0.35) : d.bx * mv) * (kn ? 1 : arm) * -1, by = (kn ? rng.n(-0.2, 0.2) : d.by * mv);
    const T = flyT(v), side = { 0: 0.5, 1: 0.72, 2: 0.98, 3: 0.85 }[p.look?.motion ?? 0], hy = { 0: 1.95, 1: 1.78, 2: 1.35, 3: 0.72 }[p.look?.motion ?? 0];
    return { t: sel.t, v: Math.round(v), rpm, T, x, y, bx, by: by, x0: -arm * side, y0: hy, tx: sel.x, ty: sel.y, lv, arm, q, slip };
  }
  pitchPos(e, s) { // s：0 出手～1 進壘點，>1 進手套
    const G = 0.5 * 9.81 * e.T * e.T - e.by, k = s * s - s;
    let y = lerp(e.y0, e.y, s) - G * k; if (y < BALL_R) y = Math.min(0.34, BALL_R + (BALL_R - y) * 0.6); // 落地球會彈起
    return [lerp(e.x0, e.x, s) + e.bx * k, y, REL_Z + (PLATE_Z - REL_Z) * s * (1 + FC * (1 - s))]; // 越飛越慢
  }
  // 依目前的位置與速度推算會進壘的地方（重力已算進去，還沒發生的變化看不出來），越接近本壘越準
  predict(e, s) { const k = (1 - clamp(s, 0, 1)) ** 2; return [e.x - e.bx * k, Math.max(0.03, e.y - e.by * k)]; }
  release() {
    const e = this.exe, gs = this.gs; gs.addPitch(e.v); this.pc++; this.lastT[gs.fld].push(e.t); if (this.lastT[gs.fld].length > 6) this.lastT[gs.fld].shift();
    this.pitch = e; e.t0 = this.t; e.tc = this.t + e.T; this.sw = null; this.bat.hit = null; this.lateSw = false; this.takeDone = false;
    this.ball.mode = 'pitch'; this.f.P.act = 'follow'; this.f.P.at = this.t;
    if (this.forced1) { const q = this.forced1; this.forced1 = null; e.x = q.e.x; e.y = q.e.y; e.v = q.e.v; this.plan = { kind: 'n', te: 0, dx: 0, dy: 0, tS: e.tc - SW.n, force: q.r }; }
    else if (!this.userBat()) this.aiSwing(e); else if (this.bunt) this.bat.act = 'bunt';
    this.bat.fx = null; if (this.bunt) this.bat.by = this.userBat() ? null : e.y;
    const K = this.chalk; this.puffK = K && K.pid === this.f.P.pid ? [0.45, 0.32, 0.2, 0.1][K.n++] || 0 : 0; // 手上的止滑粉逐球變少
    this.set('flight'); this.emit('release', { ...e });
  }
  // ── 打擊 ───────────────────────────
  aimBat(x, y) { this.cur.x = clamp(x, -0.62, 0.62); this.cur.y = clamp(y, 0.1, 1.7); }
  swing(kind = 'n') {
    if (!this.userBat() || this.sw || this.bunt) return false;
    if (this.state === 'windup' && this.windT - this.st < 0.25) { this.preSw = kind; return false; }
    if (this.state !== 'flight') { const late = this.state === 'post' && this.next === 'pitch' && !this.sw && !this.lateSw && this.pitch && this.st < 0.45; if (late) this.lateSw = true; this.emit('dryswing', { late, ms: late ? (this.t + SW[kind] - this.pitch.tc) * 1000 : 0, side: this.bat.side, x: this.pitch?.x || 0 }); return false; }
    const e = this.pitch, tS = this.t, sw = SW[kind], a = this.dv.assist;
    let te = (tS + sw - e.tc) * this.dv.te;
    let dx = (e.x - this.cur.x) * (1 - a) * this.dv.loc, dy = (e.y - this.cur.y) * (1 - a) * this.dv.loc;
    this.doSwing(kind, te, dx, dy, tS, true); return true;
  }
  doSwing(kind, te, dx, dy, tS, user = false, force = null) {
    const e = this.pitch, res = force || this.contact(kind, te, dx, dy, e, this.get(this.bat.pid)), on = res.k === 'fair' || res.k === 'foul' || res.k === 'tip';
    // 打到球：揮棒時機早晚換算成擊球點深淺，球到那一點時棒頭剛好在那裡；揮空：球棒照實際時機通過
    const tHit = e.tc + (on ? clamp(te * 0.32, -0.0125, 0.004) : clamp(te, -0.07, 0.05)), hp = this.pitchPos(e, (tHit - e.t0) / e.T);
    // 揮空：棒身與球要看得出錯開。時機差得少就要差高低，低球從上面揮過、高球從下面揮過
    const gap = lerp(0.2, 0.11, clamp((Math.abs(te) - 0.03) / 0.04, 0, 1)); let up = dy < 0; if (!up && e.y - gap < 0.36) up = true; if (up && e.y + gap > 1.62) up = false; const miss = (up ? -1 : 1) * clamp(Math.abs(dy), gap, 0.32); if (res.k === 'tip') hp[1] += up ? 0.064 : -0.064; /* 擦棒：只擦到棒身邊緣 */
    this.sw = { kind, te, dx, dy, tS, tHit, user }; this.bat.act = 'swing'; this.bat.at = tS; this.bat.kind = kind; this.bat.hit = on ? hp : [e.x - clamp(dx, -0.2, 0.2), clamp(e.y - miss, 0.25, 1.6), PLATE_Z - 0.3]; this.bat.th = Math.max(0.05, tHit - tS); this.bat.sep = res.k === 'miss' ? { up, e, at: (t) => this.pitchPos(e, (t - e.t0) / e.T) } : null;
    this.sw.res = res; this.emit('swing', { kind, te, th: this.bat.th, res: res.k, user, dx, dy, side: this.bat.side, x: e.x, ms: (te / (user ? this.dv.te : 1)) * 1000 });
  }
  aiSwing(e) {
    const gs = this.gs, b = this.get(this.bat.pid), p = this.get(gs.pitcher()), rng = this.rng, d = PITCHES[e.t];
    const zc = z15(b.r.con) + b.form * 0.08 - (b.fat > 60 ? 0.3 : 0) + (this.gs.bat !== this.ctl.side && this.ctl.mode !== 'watch' ? this.dv.ai : 0), ze = z15(b.r.eye), zst = z15(e.lv, 55), zv = z15(p.r.vel, 57);
    const ox = Math.max(0, Math.abs(e.x) - ZONE.hw - 0.02), oy = Math.max(0, ZONE.y0 - 0.02 - e.y, e.y - ZONE.y1 - 0.02), out = hypot(ox, oy);
    const buntOn = this.aiBunt; if (buntOn) { this.bunt = true; this.bat.act = 'bunt'; this.bat.by = e.y; return; }
    let ps;
    if (out <= 0.001) { const c = 1 - Math.max(Math.abs(e.x) / ZONE.hw, Math.abs(e.y - 0.87) / 0.35); ps = 0.7 + c * 0.19; if (gs.s === 2) ps += 0.18; }
    else { ps = (0.46 - ze * 0.085 + zst * 0.045 * (d.diff > 0 ? 1.6 : 0.6)) * Math.exp(-out / 0.115); if (gs.s === 2) ps *= 1.42; }
    if (gs.b === 3 && gs.s === 0) ps *= 0.16; else if (gs.b === 3 && gs.s === 2) ps *= 1.1; else if (gs.b === 0 && gs.s === 0) ps *= 0.7;
    if (this.runners.some((r) => r.stealing)) ps *= 0.62;
    if (!rng.chance(clamp(ps, 0.01, 0.97))) return;
    const exp = this.lastSp[gs.bat] ? this.lastSp[gs.bat] * 0.45 + kmh(p.r.vel) * 0.95 * 0.55 : kmh(p.r.vel) * 0.95;
    const mu = clamp(((e.v - exp) / exp) * 0.1, -0.022, 0.014), prot = gs.s === 2 ? 0.92 : 1;
    const sdT = 0.043 * Math.exp(-0.2 * zc) * (1 + 0.11 * zst + 0.05 * zv) * prot, te = rng.n(mu, sdT);
    const mov = hypot(e.bx, e.by), sdL = 0.0685 * Math.exp(-0.18 * zc) * (1 + mov * 0.32 + 0.07 * zst) * prot;
    const dx = rng.n(0, sdL * 1.5) + (e.x > 0.35 || e.x < -0.35 ? Math.sign(e.x) * 0.05 : 0), dy = rng.n(-0.004, sdL) + (e.y < 0.45 ? -0.03 : e.y > 1.3 ? 0.03 : 0) + out * 0.35 * (e.y < ZONE.y0 ? -1 : e.y > ZONE.y1 ? 1 : rng.chance(0.5) ? 1 : -1);
    const kind = b.r.pow > 62 && (gs.b > gs.s || rng.chance(0.25)) && gs.s < 2 ? 'p' : gs.s === 2 && b.r.con > b.r.pow ? 'c' : 'n';
    this.plan = { kind, te, dx, dy, tS: e.tc + te - SW[kind] };
  }
  // 球棒與球接觸：回傳 {k:'miss'|'tip'|'foul'|'fair', ev, la, sp}
  contact(kind, te, dx, dy, e, b) {
    const rng = this.rng, c = b.r.con / 99, pw = b.r.pow / 99, m = this.bat.m, tp = this.gs ? tired(this.get(this.gs.pitcher()), this.gs.pitches()) : 0;
    const zi = isOwn(b) ? -1 : zoneAt(e.x, e.y, 0.06), ht = zi < 0 ? 0 : tendOf(b)[zi]; // 天生熱區打得比較準
    const kx = (kind === 'p' ? 0.9 : kind === 'c' ? 1.12 : 1) * (1.012 + 0.075 * ht), rx = (0.142 + 0.08 * c) * kx, ry = (0.062 + 0.036 * c) * kx, tw = (0.041 + 0.019 * c) * kx;
    let d2 = (dx / rx) ** 2 + (dy / ry) ** 2 + (te / tw) ** 2;
    // 球棒真的掃到球：高低差在棒身加球的半徑內、時間差在球還沒離開棒子的掃過範圍、左右在握把到棒頭之間，就一定算碰到
    const out = -dx * m, touch = Math.abs(dy) < 0.078 && Math.abs(te) < 0.025 && out < 0.17 && out > -0.52; if (touch && d2 > 1.69) d2 = 1.69; const d = Math.sqrt(d2);
    if (d > 1.55) return { k: 'miss', d };
    if (d > 1.44) return { k: 'tip', d };
    const q = clamp(1 - d2 / 2.35, 0, 1);
    const vmax = lerp(35, 46.1, pw) * (kind === 'p' ? 1.045 : kind === 'c' ? 0.955 : 1) + (e.v - 135) * 0.018 + tp * 0.7;
    const ev = clamp(vmax * lerp(0.5, 1, Math.pow(q, 0.62)) + rng.n(0, 1.7), 9, 53);
    let la = 11 + dy * 430 + rng.n(0, 9) + (kind === 'p' ? 4 : kind === 'c' ? -2 : 0) + pw * 5 + (e.y - 0.87) * 16;
    const pull = -m; // 右打 m=-1 → 拉向左外野（負角）
    let sp = -pull * -1 * 0 + (te / tw) * 27 * (m === -1 ? 1 : -1) + e.x * 34 + rng.n(0, 10.5) + (m === -1 ? -7 : 7);
    if (this.derby) { la = 27 + dy * 330 + rng.n(0, 6.5); sp = sp * 0.72 + rng.n(0, 4); if (d < 0.75 && rng.chance(0.96)) return { k: 'fair', ev: Math.min(53, ev + 2.2), la: clamp(la, -30, 70), sp: clamp(sp, -43, 43), d, q }; }
    if (la > 62) la = 62 + (la - 62) * 0.5;
    const weak = d > 1.02 ? 0.82 : d > 0.75 ? 0.48 : 0.19;
    if (Math.abs(sp) > 45 || rng.chance(weak)) { if (Math.abs(sp) < 47) sp = (rng.chance(0.5) ? 1 : -1) * rng.f(48, 118); return { k: 'foul', ev: ev * 0.92, la: clamp(la + rng.f(4, 26), -20, 84), sp, d }; }
    return { k: 'fair', ev, la: clamp(la, -40, 80), sp, d, q };
  }
  buntContact(e, b) {
    const rng = this.rng, sk = (b.r.con * 0.6 + (b.r.spd ?? 40) * 0.4) / 99; const u = this.userBat(), off = u ? hypot((e.x - this.cur.x) * 0.6, e.y - this.cur.y) * (1 - this.dv.assist) : Math.abs(rng.n(0, 0.07));
    const out = Math.abs(e.x) > 0.5 || e.y < 0.25 || e.y > 1.5; if (out && !u) return { k: 'pull' };
    if (off > 0.2 + sk * 0.06 || rng.chance(0.06)) return { k: 'miss' };
    if (rng.chance(0.3 - sk * 0.16)) return { k: 'foul', ev: rng.f(10, 18), la: rng.f(10, 60), sp: (rng.chance(0.5) ? 1 : -1) * rng.f(50, 100) };
    if (rng.chance(0.07)) return { k: 'fair', ev: rng.f(9, 13), la: rng.f(35, 60), sp: rng.f(-30, 30) };
    return { k: 'fair', ev: rng.f(6.5, 11.5), la: rng.f(-28, -8), sp: (u ? clamp(this.cur.x * 120, -36, 36) : (rng.chance(0.5) ? 1 : -1) * rng.f(12, 38)) + rng.n(0, 5), bunt: true };
  }
  stFlight() {
    const e = this.pitch, s = (this.t - e.t0) / e.T, B = this.ball;
    if (this.preSw) { const k = this.preSw; this.preSw = null; this.swing(k); }
    if (!this.sw && this.plan && this.t >= this.plan.tS) { const p = this.plan; this.plan = null; this.doSwing(p.kind, p.te, p.dx, p.dy, p.tS, false, p.force); }
    if (!this.takeDone) {
      if (this.bunt && s >= BS && !this.sw) { const r = this.buntContact(e, this.get(this.bat.pid)); this.takeDone = true; if (r.k === 'fair' || r.k === 'foul') return this.hitBall(r); if (r.k === 'miss') { this.sw = { kind: 'b', res: r }; this.bat.by = e.y + (e.y > 0.85 ? -0.19 : 0.19); } }
      if (this.sw && this.t >= this.sw.tHit) { const r = this.sw.res; if (r.k === 'fair' || r.k === 'foul') { this.takeDone = true; this.plan = null; return this.hitBall(r); } }
      // 觸身
      if (s >= 0.97 && !this.hbpChk) {
        this.hbpChk = true; const m = this.bat.m, x = e.x * m, b = this.get(this.bat.pid), body = e.y > 0.12 && e.y < 1.92; // x 越大越靠近打者
        if (!this.sw && x > 0.47 && body) { const p = (x < 0.55 ? 0.05 : x < 0.64 ? 0.24 : x < 1.12 ? 0.86 : 0.35) - ((b.r.eye ?? 50) - 50) / 420; if (this.rng.chance(clamp(p, 0.02, 0.96))) return this.hbp(); if (e.y > 0.45 && (x > 0.54 || e.y > 1.25)) this.brush(); }
      }
    }
    [B.x, B.y, B.z] = this.pitchPos(e, s);
    const sEnd = 1 + 1.55 / (FLY_D); if (B.z >= 1.15 || s >= sEnd) this.arrive();
  }
  arrive() {
    if (this.derby) { const e = this.pitch, C = this.f.C; this.hbpChk = false; this.plan = null; this.lastSp[this.gs.bat] = e.v; this.ball.mode = 'held'; this.ball.hold = C; C.act = 'receive'; C.at = this.t; this.recent.push({ x: e.x, y: e.y, t: e.t, v: e.v, r: this.sw ? 'S' : 'K' }); if (this.recent.length > 6) this.recent.shift(); this.emit('derby', { k: this.sw ? 'miss' : 'take' }); this.set('post'); this.wait = 0.45; this.next = 'pitch'; return; }
    const e = this.pitch, gs = this.gs; this.hbpChk = false; this.plan = null; this.lastSp[gs.bat] = e.v;
    const C = this.f.C; this.ball.mode = 'held'; this.ball.hold = C; C.act = 'receive'; C.at = this.t; this.scouted(!this.sw ? 'take' : this.sw.res?.k === 'tip' ? 'foul' : 'miss');
    const inz = Math.abs(e.x) <= ZONE.hw + BALL_R * 0.8 + this.rng.n(0, 0.009) && e.y >= ZONE.y0 - BALL_R * 0.8 && e.y <= ZONE.y1 + BALL_R * 0.8;
    this.recent.push({ x: e.x, y: e.y, t: e.t, v: e.v, r: this.sw ? 'S' : inz ? 'K' : 'B' }); if (this.recent.length > 12) this.recent.shift();
    const swung = !!this.sw, stl = this.runners.filter((r) => r.stealing);
    let call = 'ball', done = false;
    let drop = false; const loose = !(this.sw?.res?.k === 'tip') && this.rng.chance(this.passP(e, C)), kind = e.y < 0.12 || Math.abs(e.x) > 0.68 || e.y > 1.8 ? 'wp' : 'pb';
    if (swung || inz) { call = swung ? 'swing' : 'look'; done = gs.strike(); const tip = this.sw?.res?.k === 'tip'; if (done && !tip && (!gs.bases[0] || gs.outs === 2)) { const far = e.y < 0.3 || Math.abs(e.x) > 0.52; drop = loose || (far && this.rng.chance(0.1)); } this.emit('strike', { how: call, k: done, v: e.v, t: e.t, tip, drop }); }
    else { done = gs.ball(); this.emit('ball', { bb: done, v: e.v, t: e.t }); }
    // 暴投／捕逸
    const wild = loose && this.runners.length;
    if (swung || inz) { if (done) { if (drop) return this.dropK(); if (wild && gs.outs < 2) { this.finishPA({ code: 'K', adv: [{ from: 0, out: true }] }, true); return this.loosePlay(kind, true); } this.log3(stl); return; } }
    else if (done) { const adv = this.walkAdv(); return this.finishPA({ code: 'BB', adv }); }
    if (wild) return this.loosePlay(kind, false);
    if (loose) { const B = this.ball; this.rollAway(kind); C.act = 'fumble'; C.at = this.t;  }
    if (stl.length) return this.stealPlay(false);
    this.set('post'); this.wait = this.fast ? 0.15 : 1.15; this.next = 'pitch'; this.stepOut(this.sw ? 0.75 : 0.42);
  }
  log3(stl) { // 三振，可能伴隨盜壘
    const gs = this.gs; const more = stl.length && gs.outs < 2;
    this.finishPA({ code: 'K', adv: [{ from: 0, out: true }] }, more);
    if (more) this.stealPlay(true);
  }
  // 不死三振：一壘沒人或兩出局時，捕手沒接住，打者可以跑一壘
  dropK() {
    const e = this.pitch, rng = this.rng; this.beginPlay({ kind: 'loose', k3: true, landed: true }); const P = this.play, B = this.ball; P.landed = true;
    const br = this.mkR(this.bat.pid, 0); br.isB = true; br.delay = 0.42 + rng.f(0, 0.25); br.goal = 1; this.runners.push(br); for (const r of this.runners) r.stealing = false;
    B.path = integrate(this.F, [e.x, 0.25, 1.5], [e.x * 5 + rng.n(0, 2.2), 1.2, rng.f(1.5, 6)], { bounced: true }); B.path.ev.fair = true; B.path.ev.dead = null; B.mode = 'path'; B.t0 = this.t; B.hold = null; P.path = B.path; const C = this.f.C; C.act = 'fumble'; C.at = this.t; C.miss = this.t + 0.5; this.assign(); this.emit('dropk', { pid: br.pid });
  }
  // 投球計時逾時：判一壞球
  clockViolation() { const bb = this.gs.ball(); this.meter = null; this.emit('clockv', { bb }); if (bb) return this.finishPA({ code: 'BB', adv: this.walkAdv() }); this.set('post'); this.wait = 1.6; this.next = 'pitch'; }
  // 申告故意四壞
  ibb() { if (!['ready', 'between'].includes(this.state) || this.meter) return false; this.finishPA({ code: 'IBB', adv: this.walkAdv() }); return true; }
  walkAdv() { const [a, b, c] = this.gs.bases, adv = [{ from: 0, to: 1 }]; if (a) { adv.push({ from: 1, to: 2 }); if (b) { adv.push({ from: 2, to: 3 }); if (c) adv.push({ from: 3, to: 4 }); } } return adv; }
  // 近身球：打者後仰閃開；次數太多雙方會火大
  brush() { const e = this.pitch; this.bat.act = 'dodge'; this.bat.at = this.t; const H = this.heat[this.gs.fld]; H.c++; this.emit('brush', { n: H.c, high: e.y > 1.3 }); this.heatUp('close', e); }
  // 場上火氣：同隊投手觸身球、近身球越多越容易引爆，對方先丟過也會加成
  heatUp(why, e) {
    if (this.fast || this.fight) return; const fs = this.gs.fld, H = this.heat[fs], O = this.heat[1 - fs]; let p = why === 'hbp' ? [0, 0.008, 0.13, 0.45, 0.88][Math.min(4, H.h)] + (H.h > 1 ? H.c * 0.03 : 0) + (O.h && H.h > 1 ? 0.1 : 0) : H.c < 5 ? 0 : Math.min(0.6, (H.c - 4) * 0.08 + H.h * 0.06); if (p && H.h + H.c > 2 && e.y > 1.3) p += 0.1; p *= [1, 0.4, 0][Math.min(2, this.brawls)];
    if (this.rr.chance(clamp(p, 0, 0.95))) { this.brawls++; this.fight = { by: fs, pit: this.gs.pitcher(), bat: this.bat.pid, why }; this.emit('brawl', this.fight); }
    else if (why === 'hbp' && this.warn && this.gs.sides[fs].pen.length) { this.ejectP = fs; this.emit('eject', { pid: this.gs.pitcher(), side: fs }); }
  }
  hbp() { this.hbpChk = false; { const H = this.heat[this.gs.fld]; H.h++; this.heatUp('hbp', this.pitch); } this.plan = null; this.emit('hbp', { pid: this.bat.pid }); this.bat.act = 'hurt'; this.bat.at = this.t; { const B = this.ball; B.path = integrate(this.F, [B.x, Math.max(0.2, B.y), B.z], [-this.bat.m * 1.6, 1.4, -1.2], { bounced: true }); B.path.ev.dead = null; B.mode = 'path'; B.t0 = this.t; B.hold = null; } this.finishPA({ code: 'HBP', adv: this.walkAdv() }); }
  // 捕手攔不下來的機率：落地球與偏離太遠的球看捕手守備；正常的球偶爾也會漏接
  passP(e, C) {
    const fl = clamp(C.fld, 0, 99) / 99, ax = Math.abs(e.x); if (e.y < 0.12) return clamp(lerp(0.72, 0.27, fl) + (ax - 0.25) * 0.35 + (e.y < -0.12 ? 0.08 : 0), 0.05, 0.9);
    const wide = Math.max(ax - 0.62, (e.y - 1.72) * 1.2); if (wide > 0) return clamp(lerp(0.5, 0.12, fl) * (0.45 + wide * 2.4), 0.03, 0.92);
    const far = hypot(e.x - e.tx, e.y - e.ty); return lerp(0.0046, 0.0006, fl) * (1 + (PITCHES[e.t].diff || 0) * 1.6) * (e.v > 148 ? 1.4 : 1) * (far > 0.34 ? 2.4 : 1);
  }
  rollAway(kind) { const e = this.pitch, rng = this.rng, B = this.ball, v = kind === 'wp' ? rng.f(2.6, 14) : rng.f(2.2, 11); B.path = integrate(this.F, [clamp(e.x, -0.9, 0.9), 0.22, 1.6], [e.x * 2.2 + rng.n(0, 0.28) * v, 1.1, v], { bounced: true }); B.path.ev.fair = true; B.path.ev.dead = null; B.mode = 'path'; B.t0 = this.t; B.hold = null; return v; }
  // 球從捕手身邊滾走：跑者可以趁機進壘，滾得不遠就可能被傳殺
  loosePlay(kind, afterK) {
    const run = this.runners.filter((r) => r.stealing); this.beginPlay({ kind: 'loose', wp: kind, afterK, landed: true }); const P = this.play, C = this.f.C; P.landed = true; this.rollAway(kind); const B = this.ball; P.path = B.path; const n = B.path.px.length - 1, far = hypot(B.path.px[n], B.path.pz[n] - 1.5);
    for (const r of run) { r.stealing = true; r.goal = r.from + 1; } C.act = 'fumble'; C.at = this.t; C.miss = this.t + 0.42; this.assign(); C.stun = this.t + 0.26 + clamp((far - 3) / 9, 0, 1) * 0.62; // 球滾得越遠，捕手越慢找到球
    P.chase = P.chase || C; const hold = this.cmdRunners().filter((r) => !r.stealing), ask = hold.length > 0; for (const r of hold) r.goal = r.u; P.ask = ask; this.emit(kind, { far, ask, from: Math.max(0, ...hold.map((r) => r.from)) });
  }

  // ── 盜壘／牽制 ──────────────────────────
  setSteal(base, on = true) { if (this.state === 'windup' && on) { const q = this.runners.find((x) => x.from === base); if (q && !q.stealing && this.st < this.windT * 0.75 && !this.runners.some((x) => x.from === base + 1)) { q.stealing = true; q.goal = base + 1; q.jump = Math.max(0.5, this.st / this.windT + 0.12); this.stealReq[base] = true; this.stealReq.on = true; this.emit('stealGo', { r: [q.pid] }); this.emit('stealSet', { base, on }); } return; } if (!(this.state === 'ready' || this.state === 'between')) return; const r = this.runners.find((x) => x.from === base); if (!r) return; if (base < 3 && this.runners.some((x) => x.from === base + 1) && on) this.stealReq[base + 1] = true; this.stealReq[base] = on; this.emit('stealSet', { base, on }); }
  aiSteal() {
    const gs = this.gs, [r1, r2, r3] = gs.bases, rng = this.rng; if (this.userRun()) return;
    const me = this.ctl.mode === 'solo' ? this.ctl.pid : null, one = (r, base) => { const s = z15(this.get(r.pid).r.spd), w = clamp(0.0025 + 0.07 * Math.max(0, s - 0.78) + 0.05 * Math.max(0, s - 0.78) ** 2, 0, 0.18) * (base === 2 ? 0.2 : 1) * (Math.abs(gs.score[0] - gs.score[1]) > 5 ? 0.2 : 1); if (r.pid !== me && rng.chance(w)) this.stealReq[base] = true; };
    if (r1 && !r2) one(r1, 1); else if (r2 && !r3) one(r2, 2);
  }
  leadMove(dt) { for (const r of this.runners) if (r.stealing) { const dl = this.state === 'windup' ? this.st > this.windT * (r.jump ??= clamp(this.rng.n(0.27, 0.075), 0.1, 0.5)) : true; if (dl) this.runTo(r, r.from + 1, dt); r.act = dl ? 'run' : 'lead'; } }
  stealPlay(afterK) {
    this.beginPlay({ kind: 'steal', afterK }); const C = this.f.C, lead = this.runners.filter((r) => r.stealing).sort((a, b) => b.from - a.from)[0];
    this.play.ballT = this.t; this.hold(C); this.play.steal = lead.from + 1; this.emit('stealThrow', { base: lead.from + 1, user: this.isUserF(C) });
    if (!this.isUserF(C)) this.startThrow(C, this.rng.chance(0.97) ? lead.from + 1 : 2, 0.7 - (C.arm - 50) * 0.0016 - (C.fld - 50) * 0.0008 + this.rng.f(0, 0.07));
    else { this.play.userSteal = { t: this.t }; }
  }
  pickoff(base) {
    if (this.state !== 'ready' || this.meter || !this.runners.find((r) => r.from === base) || (this.poN || 0) >= 3) return false;
    this.poN = (this.poN || 0) + 1; const r = this.runners.find((x) => x.from === base); r.lead0 = true;
    this.beginPlay({ kind: 'pick', third: this.poN === 3 }); const P = this.f.P; this.ball.mode = 'held'; this.hold(P); r.u = base + r.lead / BD; r.goal = base; r.delay = this.rng.f(0.2, 0.42);
    this.emit('pickoff', { base }); this.startThrow(P, base, 0.36); return true;
  }

  // ── 擊球進場 ─────────────────────────
  hitBall(r) {
    this.scouted(r.k === 'foul' ? 'foul' : 'in', r.ev); const e = this.pitch, foul = r.k === 'foul', hook = clamp((r.sp / 45) * 0.8 + this.rng.n(0, 0.3), -1.2, 1.2) * (Math.abs(r.la) < 45 ? 1 : 0.3);
    this.recent.push({ x: e.x, y: e.y, t: e.t, v: e.v, r: foul ? 'F' : 'H' }); if (this.recent.length > 12) this.recent.shift(); this.lastSp[this.gs.bat] = e.v; this.hbpChk = false;
    const [cx, cy, cz] = this.hitPt = e.T ? this.pitchPos(e, clamp(((this.hitAt = this.sw?.tHit > 0 ? Math.min(this.t, this.sw.tHit) : this.t) - e.t0) / e.T, 0, 1.05)) : [e.x, e.y, PLATE_Z - 0.25]; // 球從碰到球棒的那一點飛出去
    const fly = (ev, la, sp, free) => flyPath(this.F, { x: cx, y: Math.max(0.12, cy), z: cz, ev, la, sp, wind: this.wind, hook, free }); let path = fly(r.ev, r.la, r.sp);
    if (this.F.env && !this.fast) { if (foul) path = this.toSeats(path, r, fly); const k = this.seatAt && this.toViewer(path, fly, cx, cz); if (k) { path = k.path; r = { ...r, ev: k.ev, la: k.la, sp: k.sp }; } }
    const fair = path.ev.fair; this.lastHit = { ...r, dist: path.ev.dist, fair };
    this.emit('hit', { ...r, fair, dist: path.ev.dist, hr: !!(path.ev.hr && fair), path, x: e.x, y: e.y, v: e.v, pid: this.bat.pid, pt: [cx, cy, cz] });
    if (this.derby) return this.derbyHit(path, r, fair);
    if (path.ev.hr && fair) return this.homeRun(path, r);
    this.beginPlay({ kind: 'bip', path, r, fair });
  }
  // 全壘打大賽：只看飛多遠，不跑壘也不守備
  derbyHit(path, r, fair) {
    const hr = !!(path.ev.hr && fair); let T = 0; if (hr) { const n = path.px.length; let i = Math.ceil(path.ev.hr.t * 60) + 1; while (i < n - 1 && !(path.py[i] <= path.py[i - 1] && path.py[i + 1] >= path.py[i])) i++; T = Math.max(path.ev.hr.t + 0.15, i / 60); }
    this.ball.mode = 'path'; this.ball.path = path; this.ball.t0 = this.t; this.ball.hold = null; this.sw = null; this.plan = null; this.set('post'); this.wait = hr ? Math.min(T + 0.25, lerp(3.4, 2.4, this.derby.u)) : fair ? 1.05 : 0.8; this.next = 'pitch'; this.emit('derby', { k: hr ? 'hr' : fair ? 'in' : 'foul', dist: path.ev.dist, ev: r.ev, t: Math.min(T, this.wait) });
  }
  // 界外球飛出整座球場或停在頂棚上時，力道收小一點，讓球落在觀眾席（判定一樣是界外）
  toSeats(path, r, fly) {
    const ok = (p) => p.ev.fair === false && p.ev.dead?.why === 'stand' && p.ev.out && (p.ev.out.net || /^(in|up|of)/.test(p.ev.out.k)); if (path.ev.dead?.why !== 'stand' || ok(path)) return path; const s = Math.sign(r.sp) || 1, a = Math.abs(r.sp);
    for (const [k, d] of [[0.84, 0], [0.7, 0], [0.78, 12], [0.62, 0], [0.66, 20], [0.9, 24]]) { const p = fly(r.ev * k, Math.min(r.la, 62), s * Math.min(112, a + d)); if (ok(p)) return p; } return path;
  }
  // 觀戰坐在看台時，偶爾有一球正好朝自己飛來：內野看台是界外球，外野看台是全壘打。只改飛行路線，界外與全壘打的判定不變
  toViewer(path, fly, cx, cz) {
    const S = this.seatAt, E = path.ev, e = S.p, hr = !!(E.hr && E.fair); if (hr !== !!S.of || !(hr || (E.fair === false && E.dead?.why === 'stand')) || Math.random() >= (S.k ?? (hr ? 0.3 : 0.02))) return null;
    const D = hypot(e[0] - cx, e[2] - cz), az = angOf(e[0] - cx, e[2] - cz), W = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
    for (const la of hr ? [27, 31, 24, 35, 21] : [34, 44, 26, 54, 62, 69, 75]) {
      let sp = az, lo = 8, hi = 56, ev = 0; for (let i = 0; i < 17; i++) { ev = (lo + hi) / 2; const p = fly(ev, la, sp, true), n = p.px.length; let j = 1; while (j < n && hypot(p.px[j] - cx, p.pz[j] - cz) < D) j++; if (j >= n || p.ev.land.t < (j - 1) / 60) { lo = ev; continue; } const a = hypot(p.px[j - 1] - cx, p.pz[j - 1] - cz), f = (D - a) / (hypot(p.px[j] - cx, p.pz[j] - cz) - a || 1), y = lerp(p.py[j - 1], p.py[j], f); sp = W(sp + W(az - angOf(lerp(p.px[j - 1], p.px[j], f) - cx, lerp(p.pz[j - 1], p.pz[j], f) - cz))); if (y > e[1]) hi = ev; else lo = ev; }
      const p = fly(ev, la, sp), q = p.ev; if (ev > 54 || !q.out || q.out.net || (hr ? !(q.hr && q.fair) : q.fair !== false || q.dead?.why !== 'stand')) continue; if (closest(p, e, q.out.t0, (q.out.hit?.t ?? q.out.end) + 0.03)[0] < 0.4) return { path: p, ev, la, sp };
    } return null;
  }
  beginPlay(o) {
    this.play = { t0: this.t, uf: null, chase: null, thr: 0, errBy: null, outs: [], caught: false, airOut: false, landed: false, tEnd: 0, quiet: 0, moved: false, trace: [], ...o };
    for (const k in this.f) { this.f[k].dove = false; this.f[k].pre = null; } this.ret = null; this.landP(); this.set('inplay'); const P = this.play; if (o.kind === 'bip' && !o.fair) { const L = o.path.ev.land; P.dead0 = o.r.la <= 12 || this.F.beyondFoul(L.x, L.z) || !!o.path.ev.hr; }
    if (o.kind === 'bip') {
      const br = this.mkR(this.bat.pid, 0); br.isB = true; br.delay = this.bat.side === 'L' ? 0.3 : 0.38; if (o.r.bunt) br.delay = 0.12; br.goal = 1; this.runners.push(br);
      for (const r of this.runners) if (!r.isB) { r.u = r.stealing ? r.u : r.from + r.lead / BD; r.stealing = false; }
      this.ball.mode = 'path'; this.ball.path = o.path; this.ball.t0 = this.t - this.hitAt < 0.02 ? this.hitAt : this.t; this.ball.hold = null; [this.ball.x, this.ball.y, this.ball.z] = sampleAt(o.path, this.t - this.ball.t0);
      this.assign(); if (P.dead0 && !this.fast && o.r.la > 30) { const L = o.path.ev.land, C = this.f.C, d = hypot(L.x, L.z); if (C && L.z > -14 && d < 46) { P.hunt = true; const k = Math.min(1, 15 / d); C.role = 'chase'; C.ic = { x: L.x * k, z: L.z * k, t: L.t, y: 2, air: true, mg: -1 }; C.miss = this.t + L.t + 0.4; } } // 往後飛的高飛界外球：捕手先丟面罩回頭找球，判定界外才走回來
      const E = o.path.ev, ic = this.play.chase?.ic, gs = this.gs; if (o.fair && !o.r.bunt && gs.outs < 2 && gs.bases[0] && gs.bases[1] && o.r.la > 32 && ic?.air && ic.mg > 0.25 && INF.includes(this.play.chase.pos) && hypot(E.land.x, E.land.z) < 48) { this.play.iff = true; this.emit('iff', { pos: this.play.chase.pos }); }
    } else for (const r of this.runners) { if (!r.stealing) r.u = r.from + (r.lead * 0.5) / BD; r.goal = r.stealing ? r.from + 1 : r.from; }
    if (o.kind !== 'bip') { this.coverAll(null); }
  }
  // 計算每位野手能攔截的時間點，分配追球與補位
  icpt(f, path, tb, extraR = 0) {
    const n = path.px.length, i0 = Math.max(0, Math.floor(tb * 60)), rr = Math.max(0, f.react - tb), hi = OF.includes(f.pos) ? 2.4 : 2.45, R = 0.4 + extraR, land = path.ev.land.t;
    const lim = path.ev.dead ? Math.floor(path.ev.dead.t * 60) : n;
    for (let i = i0; i < Math.min(n, lim); i += 2) {
      const y = path.py[i]; if (y > hi) continue; const t = i / 60;
      const d = Math.max(0, hypot(path.px[i] - f.x, path.pz[i] - f.z) - R), need = rr + d / f.spd + Math.min(0.54, d * 0.168);
      if (tb + need <= t && y > 1.7 && t < land) { let q = -1; for (let e = i + 1; e < Math.min(n, lim, i + 16); e++) if (path.py[e] <= 1.64) { q = e; break; } if (q > 0 && q / 60 < land && hypot(path.px[q] - path.px[i], path.pz[q] - path.pz[i]) < 1.1) { i = q - 2; continue; } } // 高飛球等到胸口到眉心的高度再接，不必每球都跳
      if (tb + need <= t) { const j = Math.min(n - 1, i + 2), a = path.px[j] - path.px[i], b = path.pz[j] - path.pz[i], q = hypot(a, b), r = hypot(path.px[i], path.pz[i]) || 1, s = q > 0.1 ? 0.48 / q : 0, [hx, hz] = s ? [a * s, b * s] : [(path.px[i] / r) * 0.48, (path.pz[i] / r) * 0.48]; return { t, x: path.px[i], z: path.pz[i], sx: path.px[i] + hx, sz: path.pz[i] + hz, y, air: t < land, mg: t - tb - need }; }
    }
    if (path.ev.dead) return null;
    const x = path.px[n - 1], z = path.pz[n - 1], d = Math.max(0, hypot(x - f.x, z - f.z) - R);
    return { t: Math.max(path.ev.T, tb + rr + d / f.spd + 0.24), x, z, y: BALL_R, air: false, mg: 0, rest: true };
  }
  // 追球的人錯過了球、或剛才跌倒的人爬起來：重新算一次誰離球最近，馬上有人去撿
  reChase() {
    const P = this.play, B = this.ball; if (B.mode !== 'path' || (P.kind !== 'bip' && P.kind !== 'loose') || this.t < (P.reA || 0)) return; const tb = this.t - B.t0, c = P.chase, ic = c?.ic; let go = false;
    if (P.reS && this.t >= P.reS) { P.reS = null; go = true; } else if (!c || !ic || c.stun > this.t) go = true;
    else if (tb > ic.t + 0.12 && hypot(B.x - c.x, B.z - c.z) > 0.9) { go = true; if (this.isUserF(c) && c.manual) c.skip = this.t + 2.5; } // 玩家沒追到：隊友先去補
    if (!go) return; P.reA = this.t + 0.22; this.assign(c);
  }
  assign(was = null) {
    this.play.uf = null; const P = this.play, path = this.ball.path, tb = this.t - this.ball.t0, L = [];
    for (const k in this.f) { const f = this.f[k]; f.role = 'idle'; f.ic = null; if (f.stun > this.t) { P.reS = Math.min(P.reS || 1e9, f.stun + 0.02); continue; } if (f.skip > this.t) continue; let ic = this.icpt(f, path, tb); if (!ic) continue; if (k === 'C' && P.kind === 'bip' && !P.r?.bunt && ic.t < 0.5) continue; L.push({ f, ic }); }
    if (!L.length) { P.chase = null; this.coverAll(null); return; }
    const sc = (x) => x.ic.t + (x.ic.air ? -1.6 : 0) + (OF.includes(x.f.pos) && x.ic.air ? -0.35 : 0) + (x.f.pos === 'P' ? 0.12 : 0) - (x.f.pos === 'CF' && x.ic.air ? 0.1 : 0);
    L.sort((a, b) => sc(a) - sc(b)); const m = L[0]; P.chase = m.f; m.f.role = 'chase'; m.f.ic = m.ic;
    // 差一點才搆得到的野手：全力衝過去撲。撲不到球就穿過去，由原本追球的人處理
    if (P.kind === 'bip' && !P.missed && !P.errBy && !P.r?.bunt && path.ev.fair) {
      let z = null; for (const k of INF) { const f = this.f[k]; if (!f || f === m.f || f.role !== 'idle' || f.stun > this.t) continue; const ic = this.icpt(f, path, tb, 1.55); if (!ic || ic.rest || ic.t > m.ic.t - 0.2 || ic.y > (ic.air ? 1.9 : 1.1)) continue; if (!z || ic.t < z.ic.t) z = { f, ic }; } if (z) { z.f.role = 'lunge'; z.f.ic = z.ic; }
      if (OF.includes(m.f.pos) && !m.ic.air) { const ic = this.icpt(m.f, path, tb, 1.6); if (ic?.air && ic.y < 1.2 && this.rng.chance(0.2 + m.f.fld * 0.004)) m.f.ic = ic; }
    }
    // 其他外野手補位
    const alt = L.slice(1).find((x) => OF.includes(x.f.pos) || P.missed || P.errBy); if (alt && (OF.includes(m.f.pos) || m.ic.t > 1.6 || P.missed)) { alt.f.role = 'backup'; alt.f.ic = alt.ic; }
    if (!OF.includes(m.f.pos) && !m.ic.air) { const th = angOf(m.ic.x, m.ic.z), of = this.f[th < -12 ? 'LF' : th > 12 ? 'RF' : 'CF']; if (of && of.role === 'idle') { const ic = L.find((x) => x.f === of)?.ic; if (ic) { of.role = 'backup'; of.ic = ic; } } }
    this.coverAll(m.f); if (m.f !== was) this.emit('chase', { pos: m.f.pos, air: m.ic.air });
  }
  coverAll(ch) {
    const f = this.f, free = (k) => f[k] && f[k] !== ch && f[k].stun <= this.t, P = this.play, th = P.path ? angOf(P.path.ev.land.x, P.path.ev.land.z) : 0;
    const cv = (P.cover = {}), use = new Set(), put = (b, ks) => { for (const k of ks) if (free(k) && !use.has(k) && f[k].role !== 'backup' && f[k].role !== 'lunge') { cv[b] = f[k]; use.add(k); f[k].role = 'cover'; f[k].cb = b; return; } };
    put(4, ['C', 'P', '1B']); put(1, ['1B', 'P', '2B']); put(3, ['3B', 'SS', 'P']); put(2, th < -2 || (P.kind !== 'bip' && this.bat.side === 'L') ? ['2B', 'SS', '1B'] : ['SS', '2B', '3B']);
    if (ch && OF.includes(ch.pos)) { // 轉傳手
      const k = [th < 4 ? 'SS' : '2B', th < 4 ? '2B' : 'SS'].find((x) => free(x) && !use.has(x)); if (k && f[k].role !== 'lunge') { f[k].role = 'cut'; P.cut = f[k]; }
    }
    for (const k in f) if (f[k].role === 'idle' && k === 'P' && P.path && hypot(P.path.ev.land.x, P.path.ev.land.z) > 45) f[k].role = 'bk4';
  }
  iffOut() { const P = this.play, br = this.runners.find((r) => r.isB); if (!P?.iff || !br || br.out) return; P.iffOut = true; this.putOut(br, 'iff', 0, P.chase || this.f.SS); }
  // ── 進行中的守備與跑壘 ─────────────────────
  stPlay(dt) {
    const P = this.play, B = this.ball, T = this.t - P.t0; this.maskOff();
    if (!P.hitS && P.kind === 'bip' && P.landed && !P.caught && !P.errBy && !P.dead0 && !P.outs.length) { // 確定是安打的那一刻：球在外野落地，或打者先踩上一壘
      const br = this.runners.find((r) => r.isB), e = P.path?.ev, far = B.mode === 'path' && e?.fair && hypot(B.x, B.z) > 47; if (br && (far || (br.u >= 1 && !(P.thr1 > 1)))) { P.hitS = true; this.emit('safehit', { pid: br.pid, far }); } }
    // 球
    if (B.mode === 'path') {
      const tb = this.t - B.t0, E = B.path.ev; [B.x, B.y, B.z] = sampleAt(B.path, tb);
      if (!P.landed && tb >= E.land.t) { P.landed = true; this.emit('land', { x: E.land.x, z: E.land.z, v: E.land.v }); if (P.iff && !P.caught) { this.iffOut(); if (this.state !== 'inplay') return; } }
      if (E.wall && !P.wall && tb >= E.wall.t) { P.wall = true; this.emit('wall', { x: E.wall.x, z: E.wall.z, y: E.wall.y }); }
      if (E.dead && tb >= E.dead.t && P.kind === 'bip') { if (E.dead.why === 'gr2') return this.groundRule(); if (E.dead.why === 'stand') return this.foulDead(); }
      this.reChase();
      if (P.kind === 'bip' && E.fair === false && !P.foulT && tb >= Math.max(E.tFair, E.land.t * (P.landed ? 0 : 1)) && (P.landed)) P.foulT = this.t;
      if (P.foulT && this.t - P.foulT > 0.25) return this.foulDead();
    } else if (B.mode === 'throw') {
      this.flyThrow(() => this.throwArrive());
    } else if (B.mode === 'held' && B.hold) { const h = B.hold; B.x = h.x; B.z = h.z; B.y = 1.1; }
    this.moveFielders(dt, T);
    if (this.state !== 'inplay') return;
    if (P.kind === 'bip' || P.kind === 'loose') this.tryCatch();
    if (this.state !== 'inplay') return;
    // 跑者
    if (((this.t * 120) | 0) % 8 === 0) for (const r of this.runners) if (!r.out && !r.done) this.isMine(r) ? this.steady(r) : this.decide(r);
    for (const r of this.runners) if (!r.out && !r.done) { if (r.delay > 0) { r.delay -= dt; continue; } this.runTo(r, r.goal, dt); }
    this.checkOuts(); if (this.state !== 'inplay') return; this.annRuns();
    this.ballHolderAI(); if (this.state !== 'inplay') return;
    this.checkEnd(dt, T);
  }
  runTo(r, goal, dt) {
    const g = goal, dir = Math.sign(g - r.u), sl = r.sl; if (Math.abs(g - r.u) * BD < (sl && g % 1 === 0 ? sl.reach : 0.06)) { r.u = g; r.v = 0; if (sl && !sl.end) sl.end = this.t; if (sl && this.t - sl.t < 1.05) { r.act = 'slide'; } else if (r.act !== 'stand') { r.act = 'stand'; r.at = this.t; } if (g >= 4 && !r.done) this.score(r); return; }
    const w = this.play?.airOut && r.isB; r.v = Math.min(r.spd * (dir < 0 ? 0.93 : 1), r.v + dt * (r.v < 5 ? 11 : 5.2)); if (w) r.v = Math.min(r.v, 3);
    const rem = Math.abs(g - r.u) * BD; if (g % 1 !== 0) r.v = Math.min(r.v, 1.5 + rem * 1.6);
    if (sl?.end && this.t - sl.t > 1.05) r.sl = null;
    if (sl && !sl.end) r.v = Math.max(sl.q === 'early' ? 2.4 : sl.k === 'head' ? 6 : 4.8, r.v - (sl.q === 'early' ? 9 : 3) * dt);
    if (sl && g % 1 === 0 && rem < sl.tr) r.tb = g; else if (!sl) r.tb = null; // 手或腳先碰到壘包就算上壘，身體繼續滑
    const b0 = Math.floor(r.u + 1e-6); r.u += (dir * r.v * dt) / BD; if (dir > 0 && r.u > g) r.u = g; if (dir < 0 && r.u < g) r.u = g;
    r.dir = dir; r.act = 'run';
    if (sl && !sl.end) r.act = 'slide'; else if (!sl && g % 1 === 0 && rem < (this.isMine(r) ? 1.5 : 3.5) && rem > 0.2 && (dir < 0 || g !== 1) && !r.trot && this.play && this.closePlay(g)) this.doSlide(r, dir < 0 ? 'head' : 'foot', 'auto', g);
    const b1 = Math.floor(r.u + 1e-6); if (dir > 0 && b1 > b0) { r.mustRe = r.mustRe; this.emit('touch', { pid: r.pid, base: b1 }); if (b1 >= 4 && !r.done) this.score(r); }
  }
  // ── 滑壘 ──
  isMine(r) { return this.cmdRunners().includes(r); }
  doSlide(r, k, q, base) { r.sl = { t: this.t, k, q, b: base, reach: 0.06, tr: q === 'early' ? 0.3 : k === 'head' ? 0.62 : 0.48 }; r.act = 'slide'; r.at = this.t; this.emit('slide', { pid: r.pid, base, k, q, user: q !== 'auto', r }); }
  // 離下一個壘包最近、可以滑的己方跑者：回傳 { r, b, rem, hot }
  slideCand() {
    if (this.state !== 'inplay' || !this.play || this.play.kind === 'hr') return null; let best = null;
    for (const r of this.cmdRunners()) { if (r.sl || r.v < 2.5 || r.goal % 1) continue; const d = Math.sign(r.goal - r.u); if (!d) continue; const b = d > 0 ? Math.floor(r.u + 1e-4) + 1 : Math.ceil(r.u - 1e-4) - 1; if (b < 1 || b > 4 || (d > 0 && r.isB && b === 1)) continue; const rem = Math.abs(b - r.u) * BD, hot = this.closePlay(b) || (r.goal === b && this.ballEta(b) < rem / r.v + 1.1); if (rem > 9) continue; const s = rem - (hot ? 20 : 0); if (!best || s < best.s) best = { r, b, rem, hot, s }; }
    return best;
  }
  slide(k = 'foot') {
    const c = this.slideCand(); if (!c || c.rem > 7.6) { if (this.state === 'inplay') this.emit('slideNo', {}); return false; } const { r, b, rem } = c; if (b > r.u) { r.goal = b; r.uLock = this.t + 1.5; }
    this.doSlide(r, k, rem > 5.1 ? 'early' : rem > 3.95 || rem < 2.1 ? (rem < 1.1 ? 'late' : 'good') : 'perf', b); return true;
  }
  tagP(r) { const s = r.sl; if (!s) return 0.95; const w = clamp((this.t - this.play.hT - 0.2) * 0.7, 0, 0.32); return Math.min(0.94, w + ({ perf: { foot: 0.6, head: 0.74 }, good: { foot: 0.76, head: 0.84 } }[s.q]?.[s.k] ?? { early: 0.9, late: 0.92, auto: 0.9 }[s.q])); }
  closePlay(b) { const B = this.ball, P = this.play; if (!P) return false; if (B.mode === 'throw' && P.thrB === b) return true; if (B.mode === 'held' && B.hold && P.cover?.[b] === B.hold) return true; return false; }
  score(r) { r.done = true; r.u = 4; r.act = 'home'; r.at = this.t; r.tS = this.t; r.ann = false; this.annRuns(); }
  // 得分要等確定才宣布：球還在空中、或再抓一個封殺／打者就會讓第三出局使得分無效時，先不喊
  annRuns() {
    const P = this.play; if (!P || !this.runners.some((r) => r.ann === false)) return; if (P.kind === 'bip') { if (!P.landed && !P.airOut) return; const need = 3 - this.gs.outs - P.outs.length, open = this.runners.filter((r) => !r.out && !r.done && (r.isB ? r.u < 0.999 : this.forced(r) && r.u < r.from + 0.999)).length; if (open >= need) return; }
    for (const r of this.runners) if (r.ann === false) { r.ann = true; this.emit('run', { pid: r.pid, close: P.thrB === 4 || P.runB === 4 }); }
  }
  forced(r) {
    const P = this.play; if (!P || (P.kind !== 'bip' && !P.k3) || P.airOut || r.out) return false; const B = this.runners.find((x) => x.isB); if (!B || B.out || (B.u >= 1 && !r.isB)) { if (r.isB) return r.u < 1; return false; }
    if (r.isB) return r.u < 1;
    for (let k = 1; k < r.from; k++) if (!this.runners.some((x) => x.from === k && !x.isB && !x.out)) return false;
    return r.u < r.from + 1;
  }
  tR(r, b) { return (Math.max(0, b - r.u) * BD) / r.spd + (r.v < 3 ? 0.42 : r.v < 6 ? 0.16 : 0) + Math.max(0, r.delay || 0); }
  // 傳球初速（公尺／秒）。真實球速：內野約 125～140、外野強肩可到 150 公里
  thrV(f, d) { return this.dv.real ? Math.min(28 + (f.arm / 99) * 15, 18 + d * 0.85) : Math.min(23.5 + (f.arm / 99) * 17, 14 + d * 0.8); }
  thrT(f, b, from = null) { const [bx, bz] = BASES[b % 4], x = from ? from[0] : f.x, z = from ? from[1] : f.z, d = hypot(bx - x, bz - z), v = this.thrV(f, d); return d / (v * 0.92) + (d > 62 ? 0.62 : d > 45 ? 0.16 : 0); }
  xfer(f) { return (OF.includes(f.pos) ? 0.84 : f.pos === 'C' ? 0.8 : 0.7) - (f.fld / 99) * 0.2 + (f.dove ? 0.75 : 0); }
  ballEta(b) {
    const B = this.ball, P = this.play;
    if (B.mode === 'held' && B.hold) { const h = B.hold, [bx, bz] = BASES[b % 4], d = hypot(bx - h.x, bz - h.z); if (d < 1) return 0; return Math.min(d / h.spd + 0.1, Math.max(0, (P.hT || this.t) + this.xfer(h) - this.t) + this.thrT(h, b)); }
    if (B.mode === 'throw') { const left = Math.max(0, B.t0 + B.T - this.t); if (P.thrB === b) return left; return left + 0.5 + this.thrT({ arm: 60, x: B.b[0], z: B.b[2] }, b); }
    const c = P.chase; if (c && c.ic) return Math.max(0, B.t0 + c.ic.t - this.t) + this.xfer(c) + this.thrT(c, b, [c.ic.x, c.ic.z]);
    return 6;
  }
  // 自己的跑者：自動判斷已經決定往前衝，就不要因為球的位置一點點變化又改主意；真的危險或要回壘時才改
  steady(r) {
    const g0 = r.goal, h0 = r.gh || 0; this.decide(r); if (r.goal === g0) { r.gn = 0; return; } const fwd = r.goal > g0, P = this.play; if (r.mustRe || !P || P.kind !== 'bip' || g0 <= r.u + 0.02) { r.gh = this.t; r.gn = 0; return; }
    if (!fwd) { r.gn = (r.gn || 0) + 1; const b = Math.ceil(g0 - 1e-3), late = this.tR(r, b) - this.ballEta(b); if (this.t - h0 < 0.9 && late < 0.55 && r.gn < 7) { r.goal = g0; return; } } r.gh = this.t; r.gn = 0;
  }
  // 給畫面看的跑壘狀態：每位跑者現在往哪個壘包。順序固定，不會因為有人得分就換位置
  runView() {
    const P = this.play; if (this.state !== 'inplay' || !P || P.kind === 'hr') return null; const me = this.myRunner(), all = this.userRun() ? this.runners : this.ctl.mode === 'solo' ? this.runners.filter((r) => r.pid === this.ctl.pid) : []; if (!all.length) return null;
    const V = (P.rv ||= new Map()), L = []; for (const r of [...all].sort((a, b) => (a.isB ? 9 : a.from) - (b.isB ? 9 : b.from))) {
      let k = 'on', b = Math.round(r.u); if (r.out) { k = 'out'; } else if (r.done || r.u >= 3.999) { k = 'in'; b = 4; } else if (r.goal > r.u + 0.012) { b = Math.floor(r.u + 1e-3) + 1; b = Math.max(b, Math.floor(r.goal + 1e-3)); k = r.goal % 1 ? 'wait' : 'go'; } else if (r.goal < r.u - 0.012) { k = 'back'; b = Math.ceil(r.goal - 1e-3); }
      const q = V.get(r) || { k, b, t: -9 }; if (q.k !== k || q.b !== b) { if (q.nk !== k || q.nb !== b) { q.nk = k; q.nb = b; q.nt = this.t; } if (k === 'out' || k === 'in' || q.k === 'wait' || (k === 'go' && b > q.b) || this.t - q.nt > 0.35) { q.k = k; q.b = b; q.t = this.t; } } else q.nk = null; V.set(r, q); L.push({ pid: r.pid, isB: !!r.isB, from: r.from, k: q.k, b: q.b, me: r === me, r });
    }
    // 主角：單人模式是自己；整隊時優先看打者，打者停下來才換成還在跑的人
    let f = L.find((x) => x.pid === P.rvF && x.k !== 'out' && x.k !== 'in'); const want = L.find((x) => x.me) || L.find((x) => x.isB && x.k !== 'out' && x.k !== 'in') || [...L].reverse().find((x) => x.k !== 'out' && x.k !== 'in'); if (!f || (want && want !== f && f.k === 'on' && this.t - (P.rvT || -9) > 0.6)) { f = want || null; P.rvF = f?.pid; P.rvT = this.t; } let nx = null; if (f) { const n = this.nextGoal(f.r); if (n > f.r.goal || f.r.goal % 1) nx = { b: n, lv: 0 }; if (nx) { const m = this.ballEta(n) - this.tR(f.r, n), [x, z] = pathPos(f.r.u); nx.lv = m > 0.35 ? 2 : m > -0.25 ? 1 : 0; nx.d = hypot(this.ball.x - x, this.ball.z - z); } }
    const N = (P.rvN ||= { b: 0, lv: 0, t: -9 }), nb = nx ? nx.b : 0; if (N.pid !== f?.pid) Object.assign(N, { pid: f?.pid, b: nb, lv: nx?.lv ?? 0, t: this.t }); else if (nb !== N.b) { if (N.cb !== nb) { N.cb = nb; N.ct = this.t; } if (nb > N.b || this.t - N.ct > 0.4) { N.b = nb; N.lv = nx?.lv ?? 0; N.t = this.t; } } else { N.cb = null; if (nx && nx.lv !== N.lv && this.t - N.t > 0.45) { N.lv = nx.lv; N.t = this.t; } }
    return { L, f, n: N.b ? { b: N.b, lv: N.lv, d: nx?.d ?? 0 } : null };
  }
  decide(r) {
    const P = this.play, gs = this.gs, outs = gs.outs + P.outs.length, rng = this.rng, B = this.ball;
    if (P.kind === 'pick') { r.goal = r.from; return; }
    if (P.wp) { if (r.stealing) { r.goal = r.from + 1; return; } if (this.isMine(r)) { if (B.mode === 'held' && r.goal !== Math.round(r.goal)) r.goal = r.from; return; } } // 自己的跑者由玩家決定要不要進壘
    if (P.kind === 'steal') { if (!r.stealing) r.goal = r.from; else r.goal = r.from + 1; return; }
    if (r.uLock > this.t) return;
    const user = this.userRun() && !this.autoRun, mg = (r.mg ??= rng.n(0.2, 0.13) - (r.spd > 8 ? 0.05 : 0));
    const cap = this.maxBase(r);
    // 飛球在空中
    if (!P.landed && !P.caught && B.mode === 'path') {
      const c = P.chase?.ic, will = c && c.air && c.mg > -0.02 && !P.missed;
      if (r.isB) { r.goal = Math.min(cap, 1); if (!will && P.path.ev.land && P.path.ev.dist > 55) r.goal = Math.min(cap, 2); return; }
      if (outs >= 2) { r.goal = Math.min(cap, r.from + 1); if (r.u >= r.from + 0.93 && r.from < 3) r.goal = Math.min(cap, r.from + 2); return; }
      if (will || P.path.ev.fair === false) { const deep = P.path.ev.dist > 72; r.tag = r.from === 3 || (r.from === 2 && deep) || (r.from === 1 && P.path.ev.dist > 100); r.goal = r.tag ? r.from : r.from + clamp((P.path.ev.dist - 25) / 160, 0.1, 0.42); if (r.from === 3) r.goal = 3; return; }
      if (P.path.ev.dist < 38 && P.r.la > 14) { r.goal = r.from + 0.16; return; }
      r.goal = Math.min(cap, r.from + 1); return;
    }
    // 被接殺後要回壘
    if (r.mustRe) { if (r.u <= r.from + 0.004) { r.u = r.from; r.mustRe = false; r.tagged = true; } else { r.goal = r.from; return; } }
    if (P.airOut && !r.isB && outs >= 3) { return; }
    const nb = Math.floor(r.u + 0.0005) + 1;
    if (nb > 4) return;
    if (this.forced(r)) { r.goal = r.from + 1; }
    const next = Math.min(4, nb), eta = this.ballEta(next), need = this.tR(r, next), m = mg - (outs >= 2 ? 0.16 : 0) + (next === 4 ? (outs === 0 ? 0.12 : -0.05) : 0) + (next === 3 && outs === 2 ? 0.15 : 0);
    if (next > cap) { r.goal = Math.min(r.goal, cap); return; }
    const ong = P.kind === 'bip' && !P.airOut && !P.through && B.mode === 'path' && P.chase && INF.includes(P.chase.pos);
    if (!r.isB && !this.forced(r) && r.u < r.from + 0.5 && ong && outs < 2) { // 內野滾地球，非強迫
      const right = P.chase.pos === '1B' || P.chase.pos === '2B'; const go = r.from === 3 ? eta - need > 0.3 + mg * 0.4 : r.from === 2 ? right || eta - need > 0.4 : eta - need > 0.3; r.goal = go ? r.from + 1 : r.from + 0.1; return;
    }
    if (next < 4 && r.v > 3 && (next - r.u) * BD < 14 && next + 1 <= cap && (P.airOut ? r.tagged : true)) {
      const e2 = this.ballEta(next + 1), n2 = this.tR(r, next + 1); if (e2 - n2 > mg - (outs >= 2 ? 0.14 : 0) + (next + 1 === 4 ? (outs === 0 ? 0.14 : -0.04) : 0) + (next + 1 === 3 && outs !== 1 ? 0.18 : 0)) { r.goal = next + 1; return; }
    }
    if (eta - need > m) { r.goal = next; return; }
    // 已經跑出一段：決定衝或回
    const back = nb - 1, fr = r.u - back;
    if (this.forced(r)) return;
    if (r.goal === next && fr > 0.55 && eta - need > -0.55) return;
    if (fr > 0.02 && back >= (r.isB ? 1 : r.from)) { const backT = (fr * BD) / r.spd; if (fr > 0.72 && this.ballEta(back) < backT - 0.1) { r.goal = next; return; } r.goal = Math.max(back, r.isB ? 1 : r.from); return; }
    if (r.isB && r.u < 1) r.goal = 1; else if (r.u === back) r.goal = back;
  }
  maxBase(r) { // 不能超越前位跑者
    let c = 4; for (const x of this.runners) if (x !== r && !x.out && !x.done && x.u > r.u + 0.001) c = Math.min(c, x.goal >= 4 ? 4 : Math.ceil(Math.max(x.goal, x.u)) - (x.goal >= 4 ? 0 : 1)); return Math.max(c, r.isB ? 1 : r.from);
  }
  // 玩家跑壘指令
  // 下一個可以搶的壘包：已經在往某一壘跑，就再多搶一個
  nextGoal(r) { const n = r.goal % 1 === 0 && r.goal > r.u + 0.02 && !r.mustRe ? r.goal + 1 : Math.floor(r.u + 1e-4) + 1; return Math.min(this.maxBase(r), 4, n); }
  advance() { if (this.state !== 'inplay') return; for (const r of this.cmdRunners().sort((a, b) => b.u - a.u)) { if (r.out || r.done) continue; const n = this.nextGoal(r); if (n > r.goal || r.goal % 1) { r.goal = n; r.uLock = this.t + Math.max(1.6, this.tR(r, n)); } } this.emit('cmd', { k: 'adv' }); }
  // 依球離下一個壘包的時間，估計再搶一個壘的把握
  runOdds() { if (this.state !== 'inplay' || !this.play || this.play.kind === 'hr') return null; for (const r of this.cmdRunners().sort((a, b) => b.u - a.u)) { if (r.out || r.done) continue; const n = this.nextGoal(r); if (n <= r.goal && r.goal % 1 === 0) continue; const m = this.ballEta(n) - this.tR(r, n), [x, z] = pathPos(r.u); return { b: n, lv: m > 0.35 ? 2 : m > -0.25 ? 1 : 0, d: hypot(this.ball.x - x, this.ball.z - z) }; } return null; }
  retreat() { if (this.state !== 'inplay') return; for (const r of this.cmdRunners()) { if (this.forced(r)) continue; const b = Math.max(r.isB ? 1 : r.from, Math.floor(r.u + 1e-4)); r.goal = b; r.uLock = this.t + 1.6; } this.emit('cmd', { k: 'ret' }); }
  cmdRunners() { const me = this.myRunner(); return this.userRun() ? this.runners.filter((r) => !r.out && !r.done) : me ? [me] : []; }

  moveFielders(dt, T) {
    const P = this.play, B = this.ball;
    for (const k in this.f) {
      { const q = this.f[k]; let b = null; for (let i = 0; i < 4; i++) if (hypot(BASES[i][0] - q.x, BASES[i][1] - q.z) < FOOT) b = i; if (b !== q.bb) { q.bb = b; q.bs = this.t; } }
      const f = this.f[k]; if (f.act === 'dive') { if (!f.pre) { const q = Math.exp(-6.5 * dt); f.vx *= q; f.vz *= q; } f.x += f.vx * dt; f.z += f.vz * dt; [f.x, f.z] = this.F.clampIn(f.x, f.z, 0.6); continue; } /* 撲出去後在地上滑一小段 */
      if (f.stun > this.t) { f.vx *= 0.9; f.vz *= 0.9; continue; }
      const user = this.isUserF(f), inp = hypot(this.mv.x, this.mv.z);
      if (user && inp > 0.15 && f.act !== 'throw' && !(B.hold === f && P.wind)) { f.manual = this.t; const s = f.spd * Math.min(1, inp); this.mvTo(f, f.x + (this.mv.x / inp) * 4, f.z + (this.mv.z / inp) * 4, dt, s, true); continue; }
      if (f.act === 'throw' && this.t - f.at < 0.35) { f.vx *= 0.85; f.vz *= 0.85; f.x += f.vx * dt; f.z += f.vz * dt; continue; }
      if (B.hold === f) { if (P.runB != null) { const [bx, bz] = bag(P.runB, 0.26); this.mvTo(f, bx, bz, dt, f.spd); } else if (P.tagR) { const [rx, rz] = pathPos(P.tagR.u); this.mvTo(f, rx, rz, dt, f.spd); } else { f.vx *= 0.86; f.vz *= 0.86; } continue; }
      if (T < f.react * (f.role === 'chase' || f.role === 'backup' || f.role === 'lunge' ? 1 : 1.2) && P.kind === 'bip') { f.act = 'ready'; continue; }
      if (user && !this.assistField && f.role === 'chase' && B.mode === 'path') { if (f.manual && this.t - f.manual < 9) { f.vx *= 0.9; f.vz *= 0.9; continue; } }
      if ((f.role === 'chase' || f.role === 'backup' || f.role === 'lunge') && B.mode === 'path') {
        const c = f.ic; if (!c) continue; let tx = c.sx ?? c.x, tz = c.sz ?? c.z;
        if (f.role === 'backup') { const r = hypot(tx, tz) || 1, k = P.missed || P.errBy ? 1.6 : 6; tx += (tx / r) * k; tz += (tz / r) * k; }
        if (user && f.manual && this.t - f.manual < 0.35) continue;
        const [cx, cz] = this.F.clampIn(tx, tz, 0.7); this.mvTo(f, cx, cz, dt, f.spd);
      } else if (f.role === 'cover') { let [bx, bz] = bag(f.cb); if (P.runB === f.cb && B.mode === 'held' && B.hold !== f) { const q = f.cb % 4 === 1 ? [-1.5, 2.1] : [0, 1.8]; bx += q[0]; bz += q[1]; } /* 隊友自己踩壘，補位的人讓開 */ this.mvTo(f, bx, bz, dt, f.spd); }
      else if (f.role === 'cut' && P.path) { const c = P.chase?.ic || P.path.ev.land, to = P.leadB ?? 4, [bx, bz] = BASES[to % 4]; this.mvTo(f, lerp(c.x, bx, 0.46), lerp(c.z, bz, 0.46), dt, f.spd); }
      else if (f.role === 'recv' && B.mode === 'throw' && B.rc === f) this.mvTo(f, B.tg[0], B.tg[1], dt, f.spd * 0.8);
      else if (f.role === 'bk4') this.mvTo(f, 5, 5.5, dt, f.spd * 0.8);
      else if (f.role === 'idle' && P.path && OF.includes(f.pos) && B.mode === 'path') { const L = P.path.ev.land; const q = P.missed || P.errBy ? 0.7 : 0.38, X = P.missed || P.errBy ? B : L; this.mvTo(f, lerp(f.hx, X.x, q), lerp(f.hz, X.z, q), dt, f.spd * (q > 0.5 ? 0.92 : 0.75)); }
      else { f.vx *= 0.9; f.vz *= 0.9; if (hypot(f.vx, f.vz) < 0.3 && f.act === 'run') f.act = 'ready'; }
    }
  }
  mvTo(f, tx, tz, dt, max, free = false) {
    if (f.act === 'follow') { if (this.t - f.at < 0.5) return; this.landP(); }
    const dx = tx - f.x, dz = tz - f.z, d = hypot(dx, dz); if (d < 0.05) { f.vx = f.vz = 0; if (f.act === 'run') { f.act = 'ready'; f.at = this.t; } if (!free) f.face = Math.atan2(this.ball.x - f.x, this.ball.z - f.z); return; }
    const want = free ? max : Math.min(max, Math.sqrt(2 * 13 * d)), wx = (dx / d) * want, wz = (dz / d) * want, a = 17 * dt, ex = wx - f.vx, ez = wz - f.vz, e = hypot(ex, ez);
    if (e > a) { f.vx += (ex / e) * a; f.vz += (ez / e) * a; } else { f.vx = wx; f.vz = wz; }
    f.x += f.vx * dt; f.z += f.vz * dt; [f.x, f.z] = this.F.clampIn(f.x, f.z, 0.6);
    const s = hypot(f.vx, f.vz); if (s > 0.6) { f.face = Math.atan2(f.vx, f.vz); if (f.act !== 'throw' || this.t - f.at > 0.5) f.act = 'run'; }
  }
  // 接球判定
  tryCatch() {
    const P = this.play, B = this.ball; if (B.mode !== 'path') return; const tb = this.t - B.t0;
    for (const k in this.f) {
      const f = this.f[k]; if (f.stun > this.t || tb < f.react * 0.8) continue; let dive = false; if (f.act === 'dive') { const q = f.pre; if (!q) continue; if (q.path !== B.path) { f.pre = null; continue; } if (this.t < q.t) continue; f.pre = null; dive = true; } /* 已經撲出去：等球到手套 */
      const user = this.isUserF(f); if (!dive && !(f.role === 'chase' || f.role === 'lunge' || f.role === 'backup' || f.role === 'cut' || user || P.missed || P.errBy)) continue; /* 漏球之後，球滾到誰腳邊誰就撿 */
      if (f.miss > this.t) continue;
      const d = hypot(B.x - f.x, B.z - f.z), R = 0.98, hi = 2.5;
      const bs = P.landed ? 0 : 1;
      if (!dive && (d > R || B.y > hi)) {
        if (d > 9) continue; const rq = user && this.diveReq > this.t - 0.25; let j = 0, bd = 99, S = null; for (let i = 0; i <= 13; i++) { const s = sampleAt(B.path, tb + i / 60), e = hypot(s[0] - f.x - (f.vx * i) / 60, s[2] - f.z - (f.vz * i) / 60); if (e < bd) { bd = e; j = i; S = s; } }
        if (j > 12 || (bd <= R && S[1] <= hi)) continue; if (S[1] > (bs ? 1.9 : 1.2) || bd > 2.35 || f.role === 'cut' || P.kind === 'loose') { if (!(rq && bd < 2.6 && S[1] < 1.9)) continue; }
        // 撲接時機：球即將通過
        if (!user && !this.rng.chance(0.55 + f.fld * 0.004)) { f.miss = this.t + 0.5; continue; } if (user && !rq && !this.assistField) continue;
        { const dx = S[0] - f.x, dz = S[2] - f.z, e = hypot(dx, dz) || 1, n = sampleAt(B.path, tb + (j + 1) / 60), T = Math.max(j, 1) / 60, v = clamp((e - 1.4) / T, 1.2, 10); f.act = 'dive'; f.at = this.t; f.face = Math.atan2(dx, dz) - (f.lefty ? -0.24 : 0.24); /* 讓戴手套那一側對準球 */ f.vx = (dx / e) * v; f.vz = (dz / e) * v; if (j > 1) { f.pre = { t: this.t + j / 60, path: B.path, p: S, v: [n[0] - S[0], n[1] - S[1], n[2] - S[2]] }; continue; } } dive = true;
      }
      if (!dive) { const nx = sampleAt(B.path, tb + 1 / 60), nd = hypot(nx[0] - f.x, nx[2] - f.z); if (d > 0.56 && nd < d - 0.004 && !(bs && nx[1] < 0.4)) continue; } // 等球進到手套的位置再接
      const v = P.landed ? B.path.ev.land.v : 20, fl = clamp(f.fld, 5, 99) / 99;
      let p = dive ? lerp(0.16, 0.55, fl) : bs ? lerp(0.987, 0.9995, fl) : lerp(0.979, 0.9985, fl) - clamp((v - 24) * 0.0007, 0, 0.012);
      if (!dive && f.ic && f.ic.mg < 0.12 && f.role === 'chase') p -= 0.02;
      if (this.rng.chance(p)) { if (dive) { f.dove = true; f.gt = this.t; } else { f.act = bs || B.y > 1.3 ? 'catch' : 'scoop'; f.at = this.t; } return this.caught(f, bs, dive); }
      // 漏接
      f.miss = this.t + 0.7; f.stun = this.t + (dive ? UP : 0.45); if (!dive) { f.act = 'fumble'; f.at = this.t; } P.missed = true;
      if (!dive && !P.errBy) { P.errBy = f.pid; P.errT = this.t; this.emit('error', { pid: f.pid, pos: f.pos }); }
      if (P.iff) { this.iffOut(); if (this.state !== 'inplay') return; }
      const a = this.rng.f(-0.9, 0.9), i = Math.min(B.path.px.length - 2, Math.floor(tb * 60)), vx = (B.path.px[i + 1] - B.path.px[i]) * 60, vz = (B.path.pz[i + 1] - B.path.pz[i]) * 60, k2 = dive ? 0.45 : 0.28;
      B.path = integrate(this.F, [B.x, Math.max(0.15, B.y), B.z], [(vx * Math.cos(a) - vz * Math.sin(a)) * k2, bs ? 1.2 : 2.2, (vx * Math.sin(a) + vz * Math.cos(a)) * k2], { bounced: true }); B.path.ev.fair = P.path.ev.fair; B.path.ev.tFair = 0; B.t0 = this.t; P.landed = true; P.path2 = B.path; this.assign(); return;
    }
  }
  caught(f, air, dive) {
    const P = this.play, B = this.ball; const foul = P.path?.ev.fair === false;
    if (foul && !air) return this.foulDead();
    // 美技：第一時間撲到的球，而且夠強勁或會落地。隊友漏接、失誤、傳偏後的撲救只算補位
    const i0 = clamp(Math.floor((this.t - B.t0) * 60), 1, (B.path?.px.length || 2) - 1), sp = B.path ? hypot(B.path.px[i0] - B.path.px[i0 - 1], B.path.pz[i0] - B.path.pz[i0 - 1]) * 60 : 0, nice = !!dive && !P.missed && !P.errBy && !P.thr && P.kind === 'bip' && (air || sp > 13);
    this.hold(f); P.cb = f; P.through ||= OF.includes(f.pos);
    if (air) {
      P.caught = P.airOut = true; P.landed = true; const br = this.runners.find((r) => r.isB); br.out = true; P.outs.push({ pid: br.pid, from: 0, how: 'air', by: f.pid, t: this.t }); this.gs.bx(f.pid).f.po++; this.emit('out', { pid: br.pid, how: 'air', by: f.pid, pos: f.pos, dive: nice, dv: !!dive, foul, n: this.gs.outs + P.outs.length }); if (nice) this.gs.bx(f.pid).f.hi++;
      for (const r of this.runners) if (!r.isB && !r.out && r.u > r.from + 0.004) r.mustRe = true; else if (!r.isB) r.tagged = true;
      if (this.gs.outs + P.outs.length >= 3) return this.endPlay();
    } else { this.emit('field', { pid: f.pid, pos: f.pos, dive: nice, dv: !!dive }); if (nice) this.gs.bx(f.pid).f.hi++; }
  }
  hold(f) { const B = this.ball, P = this.play; B.mode = 'held'; B.hold = f; B.path = null; if (P) { P.hT = this.t; P.tagD = 0.05 + Math.abs(this.rng.n(0, 0.1)); P.runB = null; P.tagR = null; P.wind = null; P.dec = null; } f.role = 'hold'; }
  dive() { this.diveReq = this.t; }
  throwTo(b) { const P = this.play, B = this.ball; if (this.state !== 'inplay') { return; } if (B.mode === 'held' && this.isUserF(B.hold) && !P.wind) { this.userThrow(b); } else this.preThrow = { b, t: this.t }; }
  userThrow(b) {
    const P = this.play, f = this.ball.hold; if (P.userSteal && f.pos === 'C' && b !== 'm') { const dt = this.t - P.userSteal.t; P.userSteal = null; this.startThrow(f, b, clamp(0.5 - (f.arm - 50) * 0.0016 - (f.fld - 50) * 0.0008 + 0.02, 0.3, 0.7)); return; }
    if (b === 'm') { const g = this.mateOf(f); if (g) this.startThrow(f, 0, Math.max(0.1, this.xfer(f) * 0.72 - (this.t - (P.hT || this.t))), g); return; }
    if (+b === 1 && this.first1(f)) { if (this.own1(f, Math.max(0.12, this.xfer(f) - (this.t - (P.hT || this.t))))) { P.runB = 1; P.tagR = null; } else this.startThrow(f, 1); return; }
    const [bx, bz] = BASES[b % 4]; if (hypot(bx - f.x, bz - f.z) < 7 && !P.cover?.[b]) { P.runB = b; return; } if (hypot(bx - f.x, bz - f.z) < 3.2) { P.runB = b; return; } this.startThrow(f, b);
  }
  // 距離最近的內野隊友（外野手接到球時，就是跑出來接應的那位）
  mateOf(f) { let g = null, bd = 1e9; for (const k of INF) { const x = this.f[k]; if (!x || x === f || x.stun > this.t) continue; const d = hypot(x.x - f.x, x.z - f.z); if (d < bd) { bd = d; g = x; } } return g; }
  startThrow(f, b, delay = null, to = null) {
    const P = this.play; P.wind = { f, b, to, t: this.t + (delay ?? Math.max(0.12, this.xfer(f) - (this.t - (P.hT || this.t)))) }; f.thrB = b; if (f.act === 'dive') { P.wind.t = Math.max(P.wind.t, f.at + UP + 0.16); return; } this.faceThrow(P.wind);
  }
  faceThrow(w) { const f = w.f, [bx, bz] = w.to ? [w.to.x, w.to.z] : BASES[w.b % 4]; f.act = 'throw'; f.at = w.t - 0.22; f.face = Math.atan2(bx - f.x, bz - f.z); }
  releaseThrow() {
    const P = this.play, { f, b, to } = P.wind, B = this.ball, rng = this.rng; P.wind = null; P.thr++;
    let rc = to || P.cover?.[b]; const [bx, bz] = to ? [to.x, to.z] : bag(b), d = hypot(bx - f.x, bz - f.z); let tx = bx, tz = bz, cut = false;
    if (to) { const T0 = clamp(d / 30, 0.1, 1.2), k = Math.min(1, 1.6 / (hypot(to.vx, to.vz) * T0 + 0.01)); tx = to.x + to.vx * T0 * k; tz = to.z + to.vz * T0 * k; to.role = 'recv'; }
    if (!to && d > 66 && P.cut && P.cut !== f && hypot(P.cut.x - f.x, P.cut.z - f.z) < d * 0.8 && hypot(P.cut.x - f.x, P.cut.z - f.z) > 12) { rc = P.cut; tx = rc.x; tz = rc.z; cut = true; P.cutTo = b; }
    if (!rc) { rc = this.near(tx, tz, f); rc.role = 'cover'; rc.cb = b; P.cover[b] = rc; }
    const dd = hypot(tx - f.x, tz - f.z), v = this.thrV(f, dd) * (f.dove ? 0.86 : 1), rcT = Math.max(0, hypot(rc.x - tx, rc.z - tz) - 0.6) / rc.spd, T = Math.max(dd / (v * 0.92), rcT * 0.98, 0.12);
    const pe = clamp(lerp(0.015, 0.0018, clamp((f.fld * 0.6 + f.arm * 0.4) / 99, 0, 1)) * (0.5 + dd / 42) * (f.dove ? 1.7 : 1) * (1 + 1.6 * this.wet), 0.001, 0.12); const bad = rng.chance(pe);
    B.mode = 'throw'; B.hold = null; B.a = [f.x, 1.55, f.z]; B.b = [tx + (bad ? rng.f(1.3, 2.6) * (rng.chance(0.5) ? 1 : -1) : rng.n(0, 0.12)), bad ? rng.f(0.2, 2.8) : 1.05, tz]; B.tg = [B.b[0], B.b[2]]; if (!bad) { const e = dd || 1, ux = (f.x - tx) / e, uz = (f.z - tz) / e, gs = rc.lefty ? -0.17 : 0.17; B.b[0] += ux * 0.55 + uz * gs; B.b[2] += uz * 0.55 - ux * gs; B.b[1] = rng.f(1.02, 1.42); } B.t0 = this.t; B.T = T; B.arc = Math.max(0.1, dd * dd * 0.00085 + (T > dd / (v * 0.9) ? 0.4 : 0)); B.rc = rc; B.bad = bad; B.by = f; P.thrB = to ? -2 : cut ? -1 : b; B.mate = !!to; f.role = 'idle'; f.act = 'throw'; f.at = this.t - 0.22; f.dove = false; this.lastThr = f;
    if (P.throwAtB == null) { const br = this.runners.find((r) => r.isB); P.throwAtB = br ? Math.floor(br.u + 0.35) : 0; P.thr1 = b; }
    this.emit('throw', { from: f.pos, base: to ? 0 : b, T, d: dd, v, pid: f.pid, cut, mate: to ? to.pos : null });
  }
  near(x, z, no) { let b = null, bd = 1e9; for (const k in this.f) { const f = this.f[k]; if (f === no || f.stun > this.t) continue; const d = hypot(f.x - x, f.z - z); if (d < bd) { bd = d; b = f; } } return b; }
  throwArrive() {
    const B = this.ball, P = this.play, rc = B.rc;
    const ok = !B.bad && hypot(rc.x - B.tg[0], rc.z - B.tg[1]) < 2.2;
    if (ok || (B.bad && this.rng.chance(0.35))) { { const k = hypot(rc.x - B.tg[0], rc.z - B.tg[1]) < 0.8 ? 0.6 : 0.2; rc.x = lerp(rc.x, B.tg[0], k); rc.z = lerp(rc.z, B.tg[1], k); } rc.act = 'catch'; rc.at = this.t; this.hold(rc); this.emit('recv', { pos: rc.pos, base: P.thrB }); if (P.thrB >= 1 && P.thrB <= 3 && P.kind !== 'pick') { const r = this.runners.find((x) => !x.out && !x.done && Math.abs(x.u - P.thrB) < 0.04 && (x.isB ? 0 : x.from) < P.thrB && !x.sf); if (r) { r.sf = P.thrB; this.emit('safe', { pid: r.pid, base: P.thrB }); } } if (P.thrB === -2 && this.ctl.mode === 'team' && this.gs.fld === this.ctl.side) { P.uf = rc; P.moved = true; } if (P.thrB === -1) P.relay = P.cutTo; return; }
    // 傳球失誤：球繼續滾
    const dx = B.b[0] - B.a[0], dz = B.b[2] - B.a[2], d = hypot(dx, dz) || 1, v = 9; B.path = integrate(this.F, [B.b[0], 0.6, B.b[2]], [(dx / d) * v, 1, (dz / d) * v], { bounced: true }); B.path.ev.fair = true; B.path.ev.dead = B.path.ev.dead?.why === 'stand' ? B.path.ev.dead : null; B.mode = 'path'; B.t0 = this.t; P.landed = true; P.kind = P.kind === 'bip' ? 'bip' : 'loose'; if (!P.path) P.path = B.path; rc.miss = this.t + 0.4;
    if (!P.errBy) { P.errBy = B.by.pid; P.errT = this.t; P.errThr = true; this.emit('error', { pid: B.by.pid, pos: B.by.pos, thr: true }); }
    for (const r of this.runners) { r.stealing = false; r.uLock = 0; } this.assign();
  }
  // 出局判定。非封殺要手套真的碰到跑者身上才算
  checkOuts() {
    const B = this.ball, P = this.play; if (B.mode !== 'held' || !B.hold) return; const h = B.hold, rdy = this.t - P.hT;
    for (const r of this.runners) {
      if (r.out || r.done) continue;
      const nb = r.isB ? 1 : r.from + 1;
      if (this.forced(r) && this.footOn(h, nb) && r.u < nb - 0.002 && !tch(r, nb)) { this.putOut(r, 'force', nb, h); if (this.state !== 'inplay') return; continue; }
      if (r.mustRe && this.footOn(h, r.from) && r.u > r.from + 0.003 && !tch(r, r.from)) { this.putOut(r, 'double', r.from, h); if (this.state !== 'inplay') return; continue; }
      const on = (Math.abs(r.u - Math.round(r.u)) * BD < 0.12 || tch(r, Math.round(r.u))) && !(r.isB && r.u < 0.5); if (on) continue;
      if (r.isB && r.u >= 1 && r.u < 1.03 && r.goal === 1) continue;
      const d = tagD(r, h);
      if (d < 0.78 && rdy > (P.tagD ?? 0.09)) { if (!r.tagTry || this.t - r.tagTry > 0.5) { r.tagTry = this.t; if (this.rng.chance(this.tagP(r))) { this.putOut(r, 'tag', Math.round(r.u), h); if (this.state !== 'inplay') return; } else this.emit('tagmiss', { pid: r.pid, user: this.isMine(r), slide: !!r.sl }); } }
    }
  }
  // 這個壘包現在踩了就能讓人出局嗎（封殺或回壘不及）
  forceAt(b) { return this.runners.find((r) => (!r.out && !r.done && ((this.forced(r) && (r.isB ? 1 : r.from + 1) === b) || (r.mustRe && r.from === b && r.u > r.from + 0.003))) || (r.out && this.t - r.at < 0.75 && this.play?.outs.some((o) => o.pid === r.pid && o.base === b && (o.how === 'force' || o.how === 'double')))) || null; }
  // 一腳踩在壘包邊上，而且已經踩穩（約 0.1 秒）
  footOn(f, b) { return f.bb === b % 4 && this.t - f.bs > 0.1 && this.at(f, b, FOOT); }
  at(f, b, R = 0.95) { const [x, z] = BASES[b % 4]; return hypot(f.x - x, f.z - z) < R; }
  putOut(r, how, base, by) {
    const P = this.play; r.out = true; r.act = 'out'; r.at = this.t; P.outs.push({ pid: r.pid, from: r.from, how, base, by: by.pid, t: this.t, isB: r.isB }); this.gs.bx(by.pid).f.po++; if (this.lastThr && this.lastThr !== by) this.gs.bx(this.lastThr.pid).f.a++;
    this.emit('out', { pid: r.pid, how, base, by: by.pid, pos: by.pos, n: this.gs.outs + P.outs.length }); P.dec = null; P.runB = null; P.tagR = null;
    if (this.gs.outs + P.outs.length >= 3) this.endPlay();
  }
  // 一壘手接到打擊球：優先自己踩壘。離壘包太遠、來不及，或投手已經快補到一壘，才傳給投手
  own1(h, dl = 0) {
    const P = this.play, [bx, bz] = BASES[1], d = hypot(bx - h.x, bz - h.z), run = Math.max(0, d - 0.5) / h.spd + 0.12, cv = P.cover?.[1]; if (!cv || cv === h) return true;
    const ct = Math.max(0, hypot(cv.x - bx, cv.z - bz) - 0.8) / cv.spd, toss = Math.max(dl + this.thrT(h, 1), ct), r = this.runners.find((x) => !x.out && !x.done && (x.isB ? this.forced(x) : x.mustRe && x.from === 1)), tr = !r ? 9 : r.isB ? this.tR(r, 1) : Math.max(0, r.u - 1) * BD / r.spd;
    if (P.runB === 1) return toss >= run || run < tr + 0.05; // 已經往壘包跑，除非來不及才改傳
    if (d > 3.5 && ct < (d > 6 ? 0.8 : 0.45) && toss < run + 0.15 && toss < tr - 0.05) return false; // 投手已經快到壘包
    return toss >= run || !(d > 10.5 || run > tr - 0.15);
  }
  first1(h) { const P = this.play; return h.pos === '1B' && P?.kind === 'bip' && !P.thr; }
  // 持球野手決策
  ballHolderAI() {
    const P = this.play, B = this.ball; if (P.wind) { if (P.wind.f.act !== 'throw' && P.wind.f.act !== 'dive') this.faceThrow(P.wind); if (this.t >= P.wind.t) this.releaseThrow(); return; }
    if (B.mode !== 'held' || !B.hold) return; const h = B.hold, user = this.isUserF(h), held = this.t - P.hT;
    if (user) {
      if (this.preThrow && this.t - this.preThrow.t < 2.2) { const b = this.preThrow.b; this.preThrow = null; this.userThrow(b); return; }
      const lim = P.userSteal ? 0.75 : this.assistField ? 1.15 : 2.6; if (held < lim) { P.waitUser = true; return; } P.waitUser = false; if (P.userSteal) { P.userSteal = null; this.startThrow(h, P.steal, 0.12); return; }
    }
    if (P.runB != null && this.at(h, P.runB, 0.45)) P.runB = null;
    if (held < 0.1) return;
    if (P.dec && this.t - P.dec < 0.12) return; P.dec = this.t;
    const outs = this.gs.outs + P.outs.length, L = this.runners.filter((r) => !r.out && !r.done); let best = null;
    const dl = Math.max(0, this.xfer(h) + (P.outs.length && this.at(h, 2) ? 0.36 : 0) - held);
    for (const r of L) {
      const opts = []; if (this.forced(r)) opts.push([r.isB ? 1 : r.from + 1, 0]); else if (r.mustRe) opts.push([r.from, 0]); else if (r.goal > r.u + 0.02 && r.goal % 1 === 0) { const nx = Math.floor(r.u + 0.0005) + 1; opts.push([nx, 0.13]); if (r.goal > nx) opts.push([r.goal, 0.13]); } else if (r.goal < r.u - 0.02) opts.push([Math.floor(r.u), 0.13]);
      for (const [b, tg] of opts) {
        if (b > 4 || b < 1) continue; const [bx, bz] = BASES[b % 4], d = hypot(bx - h.x, bz - h.z), run = Math.max(0, d - 0.8) / h.spd + 0.05, thr = dl + this.thrT(h, b), f1 = b === 1 && this.first1(h), own = f1 ? this.own1(h, dl) : run < thr + 0.12 || d < 5; const cv = P.cover?.[b]; const ct = cv && cv !== h ? Math.max(0, hypot(cv.x - bx, cv.z - bz) - 0.8) / cv.spd : 0;
        const tb = own ? run : Math.max(thr, ct), tr = b < r.u ? ((r.u - b) * BD) / r.spd : this.tR(r, b), m = tr - tb - tg;
        let v = m > 0.04 ? 1 + { 4: 0.75, 3: 0.3, 2: 0.2, 1: 0 }[b] + clamp(m, 0, 0.5) * 0.7 : m > -0.18 ? 0.35 + m : -1; if (outs === 2 && m > 0.04) v = 1 + clamp(m, 0, 1.2);
        if (b === 2 && outs < 2 && P.kind === 'bip' && !P.airOut && m > 0.12) v += 0.35; if (b === 4 && m < 0.1) v -= 0.25; if (f1 && own && d < 7 && m > 0.04) v += 0.6;
        if (!best || v > best.v) best = { v, b, own, r, m };
      }
    }
    if (P.relay) { const b = P.relay; P.relay = null; if (!best || best.v < 0.3) { P.dec = this.t + 0.4; return; } }
    if (best && best.v > 0.2) { if (best.own) { P.runB = best.b; P.tagR = null; } else this.startThrow(h, best.b, Math.max(0.05, dl)); return; }
    // 夾殺或抓離壘者
    const off = L.find((r) => Math.abs(r.u - Math.round(r.u)) * BD > 1.6 && !r.isB); if (off && hypot(...sub(pathPos(off.u), [h.x, h.z])) < 9) { P.tagR = off; return; }
    if (OF.includes(h.pos) && !P.retThrow) { // 外野回傳：抓不到人也要傳到能擋住跑者的壘包；沒人要跑才交給接應的內野手
      P.retThrow = true; const go = L.filter((r) => (r.goal > r.u + 0.02 && r.goal % 1 === 0) || (r.v > 2 && r.dir > 0)).sort((a, b) => a.u - b.u);
      const hot = [...go].reverse().find((x) => { const g = Math.ceil(x.goal - 0.001); return g >= 2 && this.tR(x, g) > dl + this.thrT(h, g) - 0.9; }); // 先顧最前面、還有機會攔下的跑者
      if (hot) this.startThrow(h, clamp(Math.ceil(hot.goal - 0.001), 2, 4), Math.max(0.05, dl));
      else if (go.length) { const r = go.find((x) => x.goal < 4) || go[0], g = clamp(Math.ceil(r.goal - 0.001), 1, 4), late = this.tR(r, g) < dl + this.thrT(h, g) - 0.5; this.startThrow(h, clamp(late ? g + 1 : g, 2, 4), Math.max(0.05, dl)); }
      else { const lead = L.filter((r) => r.u >= 1).sort((a, b) => b.u - a.u)[0], g = P.cut && P.cut !== h && P.cut.stun <= this.t ? P.cut : null; if (g && hypot(g.x - h.x, g.z - h.z) > 5) this.startThrow(h, 0, Math.max(0.05, dl), g); else this.startThrow(h, lead && lead.u >= 1.9 && lead.u < 2.5 ? 3 : 2, Math.max(0.05, dl)); }
    }
  }
  checkEnd(dt, T) {
    const P = this.play, B = this.ball, L = this.runners.filter((r) => !r.out && !r.done), still = L.every((r) => Math.abs(r.u - Math.round(r.u)) < 0.004 && Math.abs(r.goal - r.u) < 0.004 && !(r.isB && r.u < 1));
    const inf = B.mode === 'held' && B.hold && hypot(B.hold.x, B.hold.z) < 62; const air = B.mode === 'throw';
    if (still && (inf || (air && !(this.userRun() && L.length)) || (B.mode === 'held' && P.retThrow))) P.quiet += dt; else P.quiet = 0;
    if (P.quiet > (this.fast ? 0.1 : 0.45) || T > 15) this.endPlay();
  }
  foulDead() {
    const gs = this.gs, bunt = this.play?.r?.bunt || this.bunt, s2 = gs.s === 2; if (this.ball.mode !== 'path') this.ball.mode = 'none'; if (!this.play?.dead0) this.bat.act = 'stance';
    for (const r of this.runners) { r.u = r.from; r.goal = r.from; r.stealing = false; r.act = 'lead'; } this.runners = this.runners.filter((r) => !r.isB);
    if (bunt && s2) { this.emit('strike', { how: 'bunt', k: true }); return this.finishPA({ code: 'K', adv: [{ from: 0, out: true }] }); }
    gs.foul(); this.emit('foul', {}); for (const k in this.f) this.f[k].role = 'idle';
    this.gb = 0; const O = this.follow && !this.fast && this.ball.mode === 'path' ? this.ball.path?.ev.out : null, rest = O ? (O.hit?.t ?? O.end) - (this.t - this.ball.t0) + 0.9 : 0; /* 觀戰：等球落地再投下一球 */
    this.set('post'); this.wait = this.fast ? 0.12 : clamp(rest, 0.9, 6); if (this.wait > 0.9) this.gb = this.t + this.wait - 0.4; this.next = 'pitch'; this.play = null; this.stepOut(0.35);
  }
  groundRule() { const adv = [{ from: 0, to: 2 }]; for (const r of this.runners) if (!r.isB) adv.push({ from: r.from, to: Math.min(4, r.from + 2) }); this.emit('gr2', {}); this.finishPA({ code: '2B', adv }); }
  homeRun(path, r) {
    const adv = [{ from: 0, to: 4 }]; for (const x of this.runners) adv.push({ from: x.from, to: 4 });
    this.ball.mode = 'path'; this.ball.path = path; this.ball.t0 = this.t; { // 全壘打落地（看台）的時間：畫面、比分、歡呼都等到這一刻
      const H = path.ev.hr, n = path.px.length; let i = Math.ceil(H.t * 60) + 1; while (i < n - 1 && !(path.py[i] <= path.py[i - 1] && path.py[i + 1] >= path.py[i])) i++; /* 第一次彈起＝落點 */ this.hrT = Math.max(H.t + 0.15, i / 60); }
    const br = this.mkR(this.bat.pid, 0); br.isB = true; br.delay = 0.6; this.runners.push(br); for (const x of this.runners) { x.goal = 4; x.trot = true; x.stealing = false; }
    this.play = { kind: 'hr', path, t0: this.t, outs: [], r }; this.emit('hr', { pid: this.bat.pid, dist: path.ev.dist, runs: adv.length, ev: r.ev, la: r.la, t: this.hrT });
    this.finishPA({ code: 'HR', adv }, false, this.fast ? 0.2 : this.hrT + (this.quickHR ? 2.2 : 7.2));
  }
  // 全壘打的最後一段：打者繞過三壘衝向本壘，得分的跑者和隊友已經在本壘旁等他
  hrHome() {
    if (this.state !== 'post' || this.play?.kind !== 'hr' || this.hrH) return false; const L = this.runners.filter((r) => r.trot).sort((a, b) => b.u - a.u), br = L.find((r) => r.isB), gs = this.gs, bt = this.ctl && gs.sides[gs.events.at(-1)?.half ?? gs.bat].order, no = new Set(L.map((r) => r.pid)); if (!br) return false;
    for (const r of L) if (r !== br) { r.u = 4; r.done = true; r.tS = r.at = this.t; } br.u = 3.42; br.done = false; br.delay = 0; const i = bt.findIndex((o) => o.pid === br.pid), mates = []; for (let k = 1; k < 9 && L.length - 1 + mates.length < 5; k++) { const p = bt[(i + k) % 9].pid; if (!no.has(p)) mates.push(p); }
    this.hrH = { t: this.t, pid: br.pid, w: [...L.filter((r) => r !== br).map((r) => r.pid), ...mates], at: null }; const C = this.f.C, P = this.f.P; if (C) { C.hx = -4.8; C.hz = 5.2; C.x = -4.4; C.z = 4.8; }  this.wait = this.st + 7.4; return true;
  }
  // 結算進場球
  endPlay() {
    const P = this.play, gs = this.gs, br = this.runners.find((r) => r.isB), adv = []; this.ball.hold && (this.ball.mode = 'held');
    const outN = P.outs.length, three = gs.outs + outN >= 3, last = P.outs[outN - 1];
    if (P.kind !== 'bip' && !br) { // 盜壘、牽制
      const sb = [], cs = []; for (const r of this.runners) { if (r.out) { adv.push({ from: r.from, out: true }); if (P.kind === 'steal' || P.steal) cs.push(r.pid); } else { const to = r.done ? 4 : Math.max(r.from, Math.round(r.u)); if (to > r.from) { adv.push({ from: r.from, to }); if (r.stealing || P.steal === r.from + 1) sb.push(r.pid); } } }
      if (P.kind === 'pick' && P.third && !outN) { const bk = []; for (let i = 2; i >= 0; i--) if (gs.bases[i]) bk.push({ from: i + 1, to: i + 2 }); gs.running({ adv: bk, bk: true }); this.poN = 0; this.emit('balk', {}); }
      else if (P.wp) { if (adv.length) gs.running({ adv, wp: P.wp === 'wp', pb: P.wp === 'pb' }); this.emit('wpend', { out: outN, adv: adv.filter((a) => !a.out).length, kind: P.wp }); }
      else if (adv.length) { gs.running({ adv, sb: sb.length ? sb : null, cs: cs.length ? cs : null }); this.emit(cs.length ? 'cs' : P.kind === 'pick' && outN ? 'pickout' : sb.length ? 'sb' : 'adv', { pid: (cs[0] ?? sb[0]), base: P.steal }); }
      else { if (P.kind === 'pick' && !P.third) this.emit('safe', { pid: this.runners[0]?.pid, base: this.runners.find((r) => r.lead0)?.from || 1 }); this.emit('noadv', { kind: P.kind }); }
      this.play = null; for (const k in this.f) this.f[k].role = 'idle';
      const o = gs.checkOver(); this.set('post'); this.wait = this.fast ? 0.15 : 1.3; this.next = o ? 'over' : gs.halfOver() ? 'half' : P.afterK ? 'batter' : 'pitch'; if (this.next === 'pitch') { this.syncRunners(); if (P.kind !== 'pick') this.stepOut(0.3); } return;
    }
    const forceEnd = three && last && (last.how === 'force' || (last.from === 0 && (last.how === 'air' || last.how === 'iff' || br.u < 1)));
    for (const r of this.runners) { if (r.out) adv.push({ from: r.from, out: true }); else { const to = r.done ? 4 : Math.max(r.from, Math.round(r.u)); if (to > r.from || r.isB) adv.push({ from: r.from, to: r.isB ? Math.max(1, to) : to, noRun: to === 4 && three && (forceEnd || (r.tS ?? 1e9) > last.t) }); } }
    for (const r of this.runners) if (r.ann !== true && !r.out) { const a = adv.find((x) => x.from === (r.isB ? 0 : r.from) && x.to === 4); r.ann = null; if (a && !a.noRun) { r.ann = true; this.emit('run', { pid: r.pid, close: P.thrB === 4 }); } }
    const runs = adv.filter((a) => a.to === 4 && !a.noRun).length, bo = P.outs.find((o) => o.isB || o.from === 0), others = P.outs.filter((o) => o.from > 0), by = P.cb?.pid ?? null;
    let code, err = null, dp = outN >= 2, note = '';
    const to = br.out ? 0 : Math.max(1, Math.round(br.u)), infld = P.cb && INF.includes(P.cb.pos), errB = P.errBy && !P.errThr && P.errT;
    if (P.k3) { code = 'K'; note = br.out ? '' : '不死三振'; if (P.errBy) { gs.E[gs.fld]++; gs.bx(P.errBy).f.e++; } }
    else if (P.iffOut) { code = 'PO'; note = '內野高飛必死球'; }
    else if (P.airOut) { code = P.r.la > 50 && P.path.ev.dist < 45 ? 'PO' : P.r.la < 18 ? 'LO' : 'FO'; if (runs && OF.includes(P.cb.pos)) code = 'SF'; }
    else if (br.out && br.u < 1) { code = others.length ? 'GDP' : 'GO'; if (P.r.bunt && !others.length && gs.outs < 2 && adv.some((a) => a.from > 0 && !a.out)) code = 'SH'; if (code === 'GDP' && gs.outs >= 1 && false) code = 'GO'; }
    else if (others.some((o) => o.how === 'force')) code = 'FC';
    else if (P.errBy && (errB || (P.errThr && P.throwAtB < 1 && infld))) { code = 'E'; err = P.errBy; }
    else { let n = br.out ? Math.floor(br.u) : to; if (P.throwAtB != null && P.thr1 > 2 && n > P.throwAtB + 0 && P.throwAtB >= 1) n = Math.max(1, Math.min(n, P.throwAtB)); if (P.errBy && P.throwAtB) n = Math.min(n, Math.max(1, P.throwAtB)); n = clamp(n, 1, 4); code = n === 4 ? 'HR' : n + 'B'; if (P.errBy) { this.gs.E[gs.fld]++; gs.bx(P.errBy).f.e++; } if (n === 4) note = '場內全壘打'; }
    this.finishPA({ code, adv, err, fielder: by, dp, note });
  }
  finishPA(r, silent = false, wait = null) {
    const gs = this.gs, pid = this.bat.pid, lz = this.recent.at(-1), ev = gs.play({ ...r, zn: lz ? zoneAt(lz.x, lz.y) : null }); ev.ph = this.lastHit && /B$|HR|O$|SF|GDP|FC|E|SH/.test(r.code) && r.code !== 'BB' ? this.lastHit : null; this.lastHit = null;
    const o = gs.checkOver(); this.play = this.play?.kind === 'hr' ? this.play : null; for (const k in this.f) this.f[k].role = 'idle'; this.poN = 0; this.plan = null; this.sw = null;
    this.emit('play', { ev, code: r.code, pid, over: o }); if (silent) return;
    this.set('post'); this.wait = wait ?? (this.fast ? 0.2 : r.code === 'K' ? 1.9 : r.code === 'BB' || r.code === 'HBP' ? 2.1 : ev.runs ? 2.7 : 2.0); this.next = o ? 'over' : gs.halfOver() ? 'half' : 'batter';
  }
  syncRunners() { this.runners = []; this.gs.bases.forEach((r, i) => { if (r) this.runners.push(this.mkR(r.pid, i + 1)); }); this.align(); }
  afterPost() {
    const gs = this.gs; this.wpRun = false; const n = this.next; this.next = null;
    if (n === 'over' || gs.over) { this.set('over'); this.emit('over', { res: gs.result }); return; }
    if (n === 'half') { if (this.hook && this.hook('half') === true) return; this.nextHalf(); return; }
    if (n === 'batter') { this.poN = 0; if (this.hook && this.hook('batter') === true) return; this.nextBatter(); return; }
    this.syncRunners(); this.bat.act = 'stance'; this.bunt = false; this.stealReq = {}; this.play = null; this.sel = null; if (this.derby) { this.ball.mode = 'held'; this.ball.hold = this.f.P; this.ball.path = null; return this.set('between'); } this.wait = this.fast ? 0.05 : 0.55; this.rosinAsk(0.05); this.set('between'); this.mound();
  }
  nextHalf() { this.halfA(); this.halfB(); }
  // 分成兩段：換守備陣容、第一位打者上場。中間可以播攻守交換
  halfA() { this.gs.nextHalf(); this.setupHalf(); this.managePitcher(true); }
  halfB() { this.setupPA(); this.wait = this.fast ? 0.1 : 2.4; this.ret = null; this.ros = null; this.rosinAsk(0.3); this.set('between'); this.ball.mode = 'held'; this.ball.hold = this.f.P; }
  nextBatter() { this.managePitcher(false); this.setupPA(); this.wait = this.fast ? 0.08 : 1.7; this.rosinAsk(0.15); this.set('between'); this.mound(); }
  managePitcher(inningStart) {
    if (this.keepP) return;
    const gs = this.gs, sd = gs.fld; if (this.ejectP === sd) { this.ejectP = null; const np = pitchingDecision(gs, sd, this.rng, { force: true }); if (np) { this.changePitcher(sd, np); return; } } if (this.ctl.mode === 'team' && this.ctl.side === sd && !this.autoPen) return;
    if (this.ctl.mode === 'solo' && gs.pit[sd] === this.ctl.pid && this.keepMe) return;
    const np = pitchingDecision(gs, sd, this.rng, { inningStart }); if (np) { if (!inningStart && this.moundUI?.()) this.pendP = { k: 'change', sd, pid: gs.pit[sd], np }; else this.changePitcher(sd, np); }
  }
  // 玩家當捕手：喊暫停上投手丘找投手說話
  callTime() {
    if (!this.userCall() || !['ready', 'between'].includes(this.state) || this.fight) return false; const m = this.nerve.callVisit(); if (!m) { this.emit('noTime', {}); return false; } this.ret = null; this.ros = null; this.bat.off = null; this.ball.mode = 'held'; this.ball.hold = this.f.P; this.ball.path = null; this.wait = 0.6; this.set('between');
    if (this.moundUI?.()) this.emit('mound', m); else this.moundDone(m); return true;
  }
  // 投手丘會議：有畫面時交給介面演出，快轉或模擬直接套用
  mound() { if (this.keepP) return; const m = this.pendP || this.nerve.check(); this.pendP = null; if (!m) return; if (this.moundUI?.()) this.emit('mound', m); else this.moundDone(m); }
  moundDone(m) { const old = this.gs.pit[m.sd]; this.nerve.done(m); if (this.gs.pit[m.sd] !== old && this.f && this.state === 'between') { this.setupPA(); this.wait = this.fast ? 0.1 : 1.4; this.set('between'); if (!this.fast) this.emit('batter', { pid: this.gs.batter().pid }); } }
  changePitcher(sd, pid) { const old = this.gs.pit[sd]; this.gs.changePitcher(sd, pid); if (this.gs.fld === sd) { this.f.P = this.mkF(pid, 'P'); this.align(); this.ret = null; this.ros = null; this.ball.mode = 'held'; this.ball.path = null; this.ball.hold = this.f.P; } this.emit('pitcher', { pid, old, side: sd }); }
  // ── 快轉一個打席（單人模式略過與自己無關的部分）────────
  simOne(focusPos = null) {
    const gs = this.gs, ctx = { def: [0, 1].map((s) => defenseOf(gs.sides[s].order, gs.get)), wet: this.wet, wind: this.wind }; if (simSteal(gs, this.rng) && gs.outs >= 3) return { end: true };
    if (gs.checkOver()) return { end: true };
    { const m = this.nerve.check(); if (m) this.nerve.done(m); }
    const r = simPA(gs, this.rng, ctx); const BIP = !/^(K|BB|HBP|HR|SH)$/.test(r.code);
    if (focusPos && BIP) { const share = { SS: 0.17, '2B': 0.15, '3B': 0.125, '1B': 0.1, CF: 0.145, LF: 0.12, RF: 0.12 }[focusPos] || 0.05; if (this.rng.chance(share)) return { focus: true, code: r.code }; }
    let outs = gs.outs; for (const a of r.adv) if (a.out) outs++; if (outs >= 3) for (const a of r.adv) if (a.to === 4 && a.from !== 0) a.noRun = r.code !== 'SF';
    const sf = gs.fld, ev = gs.play(r); if (sf === gs.fld) this.nerve.ev('play', { ev, code: r.code }); return { ev, end: gs.checkOver() || gs.halfOver() };
  }
  // 產生一個一定打向指定守位的球
  forceBip(pos) {
    const b = this.get(this.bat.pid); const e = { t: 'FF', v: 140, x: this.rng.f(-0.2, 0.2), y: this.rng.f(0.6, 1.1), lv: 50 }; let pick = null;
    for (let i = 0; i < 260; i++) {
      const r = this.contact('n', this.rng.n(0, 0.03), this.rng.n(0, 0.07), this.rng.n(0, 0.05), e, b); if (r.k !== 'fair') continue;
      const path = flyPath(this.F, { x: 0, y: 0.9, z: -0.5, ev: r.ev, la: r.la, sp: r.sp, wind: this.wind }); if (!path.ev.fair || path.ev.hr) continue;
      let bt = null; for (const k in this.f) { const ic = this.icpt(this.f[k], path, 0); if (ic && (!bt || ic.t - (ic.air ? 1.6 : 0) < bt.s)) bt = { k, s: ic.t - (ic.air ? 1.6 : 0), ic }; }
      if (bt?.k === pos) { pick = { r, e }; break; }
    }
    this.forced1 = pick; return pick;
  }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export { ZONE, PLATE_Z, REL_Z as RELEASE_Z, pathPos, BASES };
