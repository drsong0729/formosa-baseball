// 比賽導演：載入、開場演出、操作模式、單人快轉、重播、暫停與換人、賽後演出
import { mound } from '../view/mound.js';
import { show } from '../view/show.js';
import { VISIT } from '../match/nerve.js';
import { MatchCore } from '../match/core.js';
import { Match3D } from '../view/match3d.js';
import { preGame, postGame, brawl } from '../view/cine.js';
import { rainDelay } from '../view/tarp.js';
import { Hud } from './hud.js';
import { Controls } from './controls.js';
import { device } from './device.js';
import { fill } from '../view/portrait.js';
import { runSim, tired } from '../league/sim.js';
import { RNG, clamp } from '../util.js';
import { TEAMS, POS_N, PITCHES } from '../data.js';
import { modal, toast, confirmBox } from './kit.js';
import { esc, nm, ov, logo, cvl, cnNum, CODE, isP, eraS, avg, baseN } from './fmt.js';

const NULLA = { load: async () => {}, beat: () => null, update() {}, ev() {}, scene() {}, sfx() {}, voice() {}, dispose() {}, duck() {}, rain() {}, thunder() {} };
const wpTip = (x) => (x < 4.5 ? '球就在捕手旁邊，硬跑很危險' : x < 8 ? '球滾開一小段，硬跑風險不小' : x < 12 ? '球滾遠了，可以拚拚看' : '球滾得很遠，快進壘！');
const gsBat = (c) => c.gs.bat === c.ctl.side;
export class Match {
  constructor(o) { Object.assign(this, o); this.tq = []; this.ws = 1; this.on = false; this.pace = this.opt.pace || 'full'; this.used = false; }
  async run(progress = () => {}) {
    const { gs, get, ctl, opt } = this, core = (this.core = new MatchCore({ gs, get, rng: new RNG((Math.random() * 1e9) >>> 0), ctl, diff: opt.diff, assist: opt.assist, autoRun: opt.autoRun })); core.autoPen = opt.autoPen; core.noField = opt.autoField && ctl.mode === 'team';
    const v = (this.view = new Match3D({ canvas: this.canvas, core, get, time: this.time, q: opt.q, retired: this.retired, fill: this.fill, playoff: gs.playoff })); v.fcam = opt.fcam; this.au = this.audio?.match({ core, get, T: gs.sides.map((s) => s.team), playoff: gs.playoff, info: this.info }) || NULLA; let a = 0, b = 0; const pr = (t) => progress(a * 0.86 + b * 0.14, t);
    await Promise.all([v.load((p, t) => { a = p; pr(t); }), this.au.load((p) => { b = p; pr(); })]);
    this.hud = new Hud(this.hudRoot, { core, view: v, get, me: ctl.pid, on: (k, d) => this.act(k, d) }); this.hud.root.hidden = false; this.ctrl = new Controls({ hud: this.hud, core, view: v, canvas: this.canvas, on: (k, d) => this.act(k, d) }); this.off = core.on((t, d) => { this.au.ev(t, d); this.ev(t, d); }); core.hook = (k) => this.hook(k); core.moundUI = () => this.on && !this.sim && this.opt.cut !== false; this.showK = (gs.seed || gs.park || 0) % 2 ? ['cheer', 'mascot'] : ['mascot', 'cheer']; v.onThunder = (s) => this.au.thunder?.(s);
    this.rs = () => v.resize(); addEventListener('resize', this.rs); this.vis = () => { if (document.hidden && !this.paused && this.on && !v.cine && this.core.state !== 'over') this.pause(); }; document.addEventListener('visibilitychange', this.vis); this.on = true; this.last = performance.now(); v.resize(); this.hud.layout(); requestAnimationFrame(this.tick); this.onReady?.();
    if (opt.intro !== 'off') { this.au.scene('pre'); if (opt.cut !== false) { await this.cine(show, { when: 'pre', kind: this.showK[0] }); if (!this.on) return; } await this.cine(preGame, { short: opt.intro === 'short' }); } if (!this.on) return; this.au.scene('play'); core.start(); this.checkSolo();
  }
  tick = (t) => {
    if (!this.on) return; requestAnimationFrame(this.tick); const dt = clamp((t - this.last) / 1000, 0, 0.1); this.last = t; if (this.paused) return; const c = this.core, v = this.view;
    for (let i = this.tq.length - 1; i >= 0; i--) { const q = this.tq[i]; q.t -= dt; if (q.t <= 0) { this.tq.splice(i, 1); q.fn(); } } this.ctrl.update(dt); if (!v.cine && !this.hold && !v.replay) { c.speed = this.speed(); c.update(dt); } v.frame(dt, this.au.beat()); if (this.on) { this.modes(); this.hud.frame(dt); this.au.update(dt); this.au.rain?.(v.rain?.mm || 0); }
  };
  after(t, fn) { this.tq.push({ t, fn }); } sleep(t) { return new Promise((r) => this.after(t, r)); }
  speed() { const c = this.core, m = this.hud.mode; return m === 'base' || m === 'bat' || m === 'pitch' || m === 'callp' || m === 'field' ? 1 : m === 'run' ? this.slow() : this.ws; }
  slow() { const c = this.core; if (c.dv.real) return 1; const s = c.slideCand(); if (c.play?.ask && c.t - c.play.t0 < 1) return 0.42; if (s && s.hot && s.rem < 7.2) return 0.5; return c.cmdRunners().some((r) => r.sl && !r.sl.end && c.closePlay(r.sl.b)) ? 0.55 : 1; }
  modes() {
    const c = this.core, v = this.view, S = c.state, h = this.hud; let m = 'watch'; if (v.cine || v.replay || this.cut) m = 'cine'; else if (this.sim) m = 'sim';
    else if (S === 'inplay' && !(c.play?.dead0 && (c.userBat() || c.userPitch() || c.userCall()))) { if (c.play && c.play.kind !== 'hr') { const uf = Object.values(c.f).some((f) => c.isUserF(f)); if (uf) m = c.play.kind === 'bip' || c.play.kind === 'loose' || c.play.userSteal || c.ball.hold && c.isUserF(c.ball.hold) ? 'field' : 'watch'; else if (c.userRun() || c.myRunner()) m = 'run'; } } else if (S !== 'post' || c.next === 'pitch') { if (c.userBat()) m = 'bat'; else if (c.userPitch()) m = 'pitch'; else if (c.userCall()) m = 'callp'; else if (this.ctl.mode === 'solo' && gsBat(c) && h.myBase()) m = 'base'; }
    const rot = v.lastV === 't'; if (m === 'field' && rot !== h.rot) { h.rot = rot; if (h.mode === 'field') h.setMode('field', true); } if (m !== h.mode) { h.rot = rot; h.setMode(m); if (m === 'run' || m === 'base') this.tut(); if (m === 'run') h.hideLower(); const st = c.play?.steal; if (m === 'field' && st) h.root.querySelector(`.c-fld [data-v="${st}"]`)?.classList.add('hot'); }
    const sp = this.ctl.mode !== 'team' || m === 'watch'; if (this.spV !== sp) { this.spV = sp; h.e.sp.hidden = !sp; }
  }
  async cine(fn, info = {}) { const h = this.hud; h.setMode('cine'); h.skip(true, '略過'); await new Promise((r) => { this.cn = fn(this.view, info, { cap: (x) => { h.cap(x, this.info); if (x) this.au.scene('cap', x); }, sfx: (n) => this.au.voice(n), done: r }); }); this.cn = null; h.skip(false); h.cap(null); h.e.cap.innerHTML = ''; }
  // ── HUD 與輸入指令 ─────────────────────────
  act(k, d) {
    if (k === 'lower') return fill(this.hudRoot); if (k === 'ui') return this.au.sfx('tick'); if (k === 'skip') { if (this.cn) this.cn.skip(); else if (this.cutD) this.cutD(); else if (this.view.replay) this.view.endReplay(); else if (this.core.hrH) this.core.wait = this.core.st; else if (this.sim) this.fast = true; return; }
    if (k === 'tap') { if (this.view.replay) this.view.endReplay(); else if (this.core.hrH && this.core.t - this.core.hrH.t > 0.6) this.core.wait = this.core.st; else if (this.cutD) this.cutD(); return; } if (k === 'pause') return this.pause(); if (k === 'speed' || k === 'ff') { this.ws = this.ws >= 4 ? 1 : this.ws * 2; this.hud.e.sp.innerHTML = `<span class="num">${this.ws}x</span>`; this.hud.e.sp.classList.toggle('on', this.ws > 1); this.au.sfx('tick'); }
    if (k === 'stealTip') { this.hud.tick(this.core.state === 'windup' ? '起跑！' : '投手抬腿就起跑，再按一次取消', this.hud.T[this.core.gs.bat], 1.8); return; }
    if (k === 'device' && this.core.state !== 'wait') toast(d === 'touch' ? '切換為觸控操作' : '切換為滑鼠鍵盤操作');
  }
  // ── 事件 → 畫面文字 ─────────────────────────
  ev(t, d) {
    { const F = (this.ft ||= {}), G = this.core.gs, me = this.ctl; if (t === 'brawl') F.brawl = 1; if (me.side >= 0) { if (t === 'sb' && G.bat === me.side && (me.mode === 'team' || d.pid === me.pid)) F.sb = 1; if (t === 'wpend' && d.adv && G.bat === me.side && this.askW) F.wp = 1; if (t === 'wp' || t === 'pb') this.askW = d.ask; if ((t === 'out' || t === 'field') && d.dive && G.fld === me.side && (me.mode === 'team' || d.by === me.pid || G.sides[me.side].order.find((o) => o.pid === me.pid)?.pos === d.pos)) F.dive = 1; } }
    const h = this.hud, c = this.core, gs = c.gs, T = h.T, bt = T[gs.bat], ft = T[gs.fld]; if (this.sim && t !== 'over') return;
    if (t === 'hit') this.hitS = false; if (t === 'safehit') { this.hitS = true; h.call('安打！', 'k', 1.3); }
    if (t === 'play' && d.code === 'HR' && !d.dl) { this.after(Math.max(0.1, c.hrT), () => this.ev('play', { ...d, dl: 1 })); return; } // 比分等球落進看台才更新
    if (t === 'half') { h.score(); h.tick(`${gs.inn}局${gs.half ? '下' : '上'}　${TEAMS[bt].full}進攻`, bt, 2.6); this.newP = true; }
    if (t === 'batter') { h.newPA(); h.score(); if (this.newP) { this.newP = false; h.pitcher(2.2, gs.used[gs.fld].length > 1 ? '後援投手' : '先發投手'); this.after(2.3, () => { if (c.state === 'between' || c.state === 'ready') h.batter(2.6); }); } else h.batter(2.4); this.tut(); }
    if (t === 'ready') h.selPitch(); if (t === 'windup') h.hideLower(); if (t === 'pitcher') { h.score(); this.newP = true; h.tick(`${TEAMS[T[d.side]].nick}更換投手：${this.get(d.pid).name}`, T[d.side], 2.6); if (this.ctl.mode === 'solo' && d.old === this.ctl.pid) { this.out = true; h.call('退場休息', 'sm', 2, `投了 ${gs.pitches(d.old)} 球，教練決定換投`); } }
    if (t === 'strike') { h.pitch(d.v ?? c.pitch.v, d.t || c.pitch.t); if (d.drop) h.call('不死三振！', 'k', 1.5, '捕手沒接住，打者可以跑一壘'); else if (d.k) h.call('三振！', 'k', 1.5, d.how === 'look' ? '站著不動' : d.how === 'bunt' ? '兩好球後觸擊失敗' : '揮棒落空'); else h.call(d.how === 'look' ? '好球' : d.tip ? '擦棒被捕' : '揮空', 'sm', 0.8, 'Strike!'); h.score(d.k && !d.drop ? gs.outs + 1 : null); h.zone(); }
    if (t === 'strike' && d.k && !d.drop && d.how !== 'bunt') { const mine = c.userBat() || c.userPitch() || c.userCall(), e = { ...c.pitch }; this.after(1.05, () => { if (c.state === 'post') this.replay('k', { e, name: PITCHES[e.t].n, sw: d.how === 'swing' }, mine); }); } // 三振重播
    if (t === 'ball') { h.pitch(d.v, d.t); h.call(d.bb ? '四壞保送' : '壞球', 'sm', d.bb ? 1.4 : 0.7, d.bb ? 'Base on ball!' : 'Ball!'); h.score(); h.zone(); if (gs.b === 3 && gs.s === 2) h.tick('滿球數', -1, 1.4); }
    if (t === 'hit') { h.pitch(d.v, c.pitch.t); h.zone(); this.hd = d; if (d.fair && d.ev > 42) h.tick(`擊球初速 ${Math.round(d.ev * 3.6)} km/h`, bt, 2); } if (t === 'foul') { h.call('界外', 'sm', 0.7); h.score(); h.zone(); }
    if (t === 'swing' && d.user) this.after(Math.min(0.2, d.th || 0.1), () => h.timing(d)); if (t === 'dryswing' && d.late) { h.timing({ te: 0.2, ms: d.ms, side: d.side, x: d.x, res: 'late' }); return; }
    if (t === 'dryswing') h.tick('等投手出手再揮棒', bt, 1.2); if (t === 'meterEnd') h.call(d.q < 0.3 ? '完美控球' : d.q < 0.6 ? '控球不錯' : d.q < 1 ? '稍微偏掉' : '控球失準', 'sm', 0.6);
    if (t === 'out') { const n = d.how === 'air' ? (d.dive ? '美技接殺！' : '接殺') : d.how === 'tag' ? '觸殺出局' : d.how === 'double' ? '回壘不及' : d.how === 'iff' ? '內野高飛必死' : '出局'; (this.po ||= []).push(`${this.get(d.pid).name}${{ air: '被接殺', tag: '被觸殺', double: '回壘不及', iff: '高飛必死' }[d.how] || (d.base === 1 ? '一壘封殺' : `${baseN[d.base]}封殺`)}`); h.call(n, d.dive ? 'k' : 'red', 1, d.base && d.how !== 'air' ? (d.base === 1 && d.how === 'force' && d.pos === '1B' && c.play && !c.play.thr ? '一壘手自己踩壘' : baseN[d.base]) : ''); h.score(d.n); if (d.dive) this.hi = 1; } if (t === 'field' && d.dive) { this.hi = 1; h.call('美技攔截！', 'k', 0.9); } else if (t === 'field' && d.dv) h.call('補位撲下來！', 'sm', 0.8);
    if (t === 'error') h.call('失誤', 'red', 1.1, this.get(d.pid).name); if (t === 'wp' || t === 'pb') { h.call(t === 'wp' ? '暴投！' : '捕逸！', 'red', 1.7, d.ask ? wpTip(d.far - (d.from === 3 ? 2.5 : 0)) : t === 'wp' ? '捕手沒攔下來' : '捕手漏接'); if (d.ask) this.after(0.05, () => h.root.querySelector('.c-run .main')?.classList.add('hot')); } if (t === 'wpend') { h.score(); if (d.out) h.call('進壘失敗！', 'red', 1.3, '被傳殺出局'); else if (d.adv) h.call('進壘成功', 'k', 1.1); }
    if (t === 'brush') h.call('近身球', 'sm', 1, d.n >= 3 ? '打者瞪了投手一眼' : ''); if (t === 'eject') h.call('驅逐出場！', 'red', 2, `${this.get(d.pid).name} 在警告後又投出觸身球`); if (t === 'brawl') this.fightSoon(d); if (t === 'hbp') h.call('觸身球', 'red', 1.3, 'Dead ball!'); if (t === 'stealGo' && gs.fld === this.ctl.side) h.tick('跑者起跑！', bt, 1); if (t === 'sb') { h.call('盜壘成功！', 'k', 1.3, 'Safe!'); h.score(); } if (t === 'cs' || t === 'pickout') this.after(0.8, () => this.replay('base', { base: d.base }, true)); if (t === 'cs') { h.call('阻殺！', 'red', 1.3, '盜壘失敗'); h.score(); } if (t === 'pickout') { h.call('牽制出局！', 'red', 1.3); h.score(); } if (t === 'run') { h.call('得分！', 'k', 0.9, d.close ? 'Safe!' : ''); } if (t === 'safe') h.call('安全上壘', 'sm', 0.9, 'Safe!');
    if (t === 'throw' && c.dv.real && d.d > 24 && !d.mate) h.tick(`傳球 ${Math.round(d.v * 3.6)} km/h`, ft, 1.5);
    if (t === 'hr') { const n = d.runs === 4 ? '滿貫全壘打！' : '全壘打！'; this.after(Math.max(0.2, d.t), () => h.call(n, 'big', 2.6, `${Math.round(d.dist)} 公尺　初速 ${Math.round(d.ev * 3.6)} km/h`)); if (!this.rlv()) this.after(d.t + 4.4, () => this.hrHome()); if (this.rlv()) { this.after(d.t + 3.3, () => { c.wait = Math.max(c.wait, c.st + 5.2); this.replay('hr', { pid: d.pid, t: d.t }, true); this.after(0.7, () => { if (!this.view.replay) this.hrHome(); }); }); } this.hrP = d.pid; }
    if (t === 'play') { const k = d.code; h.score(); if (/^[123]B$/.test(k) && !this.tch && !(k === '1B' && this.hitS && !d.ev.runs)) h.call({ '1B': '安打！', '2B': '二壘安打！', '3B': '三壘安打！' }[k], 'k', 1.3, d.ev.runs ? `${d.ev.rbi} 分打點` : ''); if (d.ev.po >= 2) h.call(d.ev.po >= 3 ? '三殺！' : '雙殺！', 'red', 1.7, (this.po || []).join('、')); if (k === 'IBB') h.call('故意四壞', 'sm', 1.4); if (k === 'SF') h.call('高飛犧牲打', 'k', 1.3, '得分'); if (k === 'SH') h.call('犧牲短打成功', 'sm', 1.2); this.po = []; const outs = this.view.marks.filter((m) => m.k === 'out'), inf = { code: k, pid: d.pid }, big = !!this.hi || d.ev.runs > 0 || d.ev.po >= 2 || outs.some((o) => o.base === 4); if (/^[123]B$/.test(k) || (k === 'HR' && !this.hrP)) this.after(1.05, () => this.replay('hit', inf, big || k !== '1B')); else if (outs.length && /^(GO|FO|LO|PO|GDP|FC|SF|SH|E)$/.test(k)) this.after(1.05, () => this.replay('out', inf, big)); this.hi = 0; if (d.ev.runs) this.after(1.4, () => h.tick(`${TEAMS[T[0]].nick} ${gs.score[0]}：${gs.score[1]} ${TEAMS[T[1]].nick}`, bt, 2)); if (this.ctl.mode === 'team' && this.ctl.side === gs.fld) this.tiredHint(); }
    if (this.hrSk && (t === 'batter' || t === 'over' || t === 'half')) { this.hrSk = false; h.skip(false); h.root.classList.remove('hrp'); }
    if (t === 'batter') this.po = [];
    if (t === 'wx') this.after(0.9, () => { const s = d.l === '毛毛雨' ? (d.up ? '開始飄毛毛雨，投手和野手都會受影響' : '雨勢變小，剩下毛毛雨') : d.l === '' ? '雨停了，場地還有點濕' : d.l === '小雨' ? (d.up ? '雨變大了，控球和守備都更難' : '雨勢減弱成小雨') : d.l === '中雨' ? (d.up ? '雨越下越大，球很滑' : '雨勢稍微減弱') : ''; if (s && !this.sim) h.tick(s, -1, 3); });
    if (t === 'iff') h.tick('內野高飛必死球，打者出局，跑者可留在原壘', ft, 2.4); if (t === 'clockv') { h.call('投球逾時', 'red', 1.4, '判一壞球'); h.score(); } if (t === 'balk') { h.call('投手犯規', 'red', 1.6, '第三次牽制沒抓到，跑者各進一個壘'); h.score(); }
    if (t === 'slide' && d.user) { h.tick({ perf: d.k === 'head' ? '完美撲壘！' : '完美滑壘！', good: '滑壘時機不錯', early: '太早滑了，速度掉下來', late: '太晚滑，來不及閃' }[d.q], bt, 1.3); } if (t === 'slideNo') h.tick('靠近壘包再滑', bt, 0.9); if (t === 'tagmiss') h.call('閃過觸殺！', 'k', 1.2, d.slide ? '滑壘成功' : '');
    if (t === 'half' && gs.tb && gs.bases[1] && !gs.outs) h.tick(`延長賽突破僵局制：無人出局，${this.get(gs.bases[1].pid).name}站上二壘`, bt, 3.4);
    if (t === 'noTime') h.tick('同一位打者只能喊一次暫停', ft, 1.6); if (t === 'mound') this.moundGo(d); if (t === 'over') this.end();
  }
  // 有人走上投手丘
  moundGo(d) {
    const c = this.core, v = this.view, h = this.hud, T = h.T; this.hold = true; const fin = () => { this.hold = false; if (!this.on) return; const p = this.get(d.pid); c.moundDone(d); h.score(); if (this.ctl.mode === 'solo' && this.pace !== 'full' && !this.relevant()) { c.set('wait'); this.after(2.1, () => this.ffRun('', true)); return; } if (d.k === 'change') { this.newP = false; this.after(0.4, () => h.pitcher(2.6, '後援投手')); } else { const N = c.nerve, u = N.used(d.sd); h.tick(d.k === 'catcher' ? `${p.name}深呼吸，心跳慢了下來。捕手暫停 ${N.cv[d.sd]} 次，教練暫停累計 ${u}／${N.lim()} 次` : `教練暫停累計 ${u}／${N.lim()} 次`, T[d.sd], 3); } };
    const go = () => { if (!this.on) return; if (this.sim || v.cine) return fin(); if (v.replay || this.cut || c.meter) return void setTimeout(go, 200); h.hideLower(); const cp = c.gs.sides[d.sd].order.find((o) => o.pos === 'C')?.pid; this.au.voice('time'); this.cine(mound, { ...d, names: { p: this.get(d.pid).name, c: this.get(cp)?.name || '捕手', n: d.np ? this.get(d.np).name : '' }, clock: (n, t) => h.mclk(n, t) }).then(fin); }; go();
  }
  tiredHint() { const c = this.core, gs = c.gs, p = this.get(gs.pitcher()); if (this.th === p.id || tired(p, gs.pitches()) < 0.42) return; this.th = p.id; this.after(1.8, () => this.hud.tick(`${p.name}體力下滑，按暫停可以換投`, this.hud.T[gs.fld], 3)); }
  // 大場面：等這球判定完，再切進雙方清空板凳的畫面
  fightSoon(d) {
    const go = () => { const c = this.core, v = this.view; if (!this.on || this.sim) { c.fight = null; c.warn = true; return; } if (v.cine || v.replay || this.cut || this.hold || !['post', 'between', 'ready'].includes(c.state) || c.meter) { this.after(0.3, go); return; } this.hold = true; const bt = TEAMS[this.hud.T[1 - d.by]], ft = TEAMS[this.hud.T[d.by]]; this.hud.hideLower(); this.au.ev('brawl', d);
      this.cine(brawl, { ...d, names: { bat: this.get(d.bat).name, pit: this.get(d.pit).name, bt: bt.nick, ft: ft.nick } }).then(() => { this.hold = false; c.fight = null; c.warn = true; if (!this.on) return; this.au.scene('play'); this.hud.tick('主審警告雙方，再有觸身球投手將被驅逐', -1, 3); if (c.state === 'post') c.wait = Math.min(c.wait, c.st + 0.6); }); };
    this.after(1.25, go);
  }
  tut() { // 操作提示：每種模式只出現兩次
    const c = this.core, h = this.hud, t = device.kind === 'touch', k = this.hud.mode === 'run' ? 'run' : this.hud.mode === 'base' ? 'bse' : c.userBat() ? 'bat' : c.userPitch() ? 'pit' : c.userCall() ? 'cal' : this.ctl.mode === 'solo' && c.gs.fld === this.ctl.side && this.view.tpf() ? 'fld' : null; if (!k) return; this.tu ||= {}; const n = (this.tu[k] = (this.tu[k] || 0) + 1); if (n > 2 || this.opt.hints === false) return;
    const M = { bat: t ? '在畫面左側拖曳移動打擊點，球到本壘前按「揮棒」' : '滑鼠移動打擊點，左鍵揮棒、右鍵強振、C 巧打、B 短打', pit: t ? '選球種、拖曳瞄準，按「投球」後在圓圈縮到綠色時再按一次' : '數字鍵選球種、滑鼠瞄準，左鍵開始，圓圈變綠時再點一次', run: t ? '跑者接近壘包、按鈕亮起時按「滑壘」，可以閃過觸殺' : '跑者接近壘包、按鈕亮起時按空白鍵滑壘，X 是撲壘', bse: t ? '你在壘上：按「盜壘」，投手抬腿就會起跑' : '你在壘上：按空白鍵盜壘，投手抬腿就會起跑', cal: t ? '你是捕手：選球種與位置，按「配球」；投手緊張時可以按「暫停」上去安撫' : '你是捕手：數字鍵選球種、滑鼠選位置，左鍵配球；投手緊張時按 T 喊暫停', fld: t ? '左側搖桿移動，接到球後按壘包傳球，按「傳球」給最近的隊友' : 'WASD 移動，數字鍵 1～4 傳往各壘，E 傳給最近的隊友，空白鍵撲接' }; document.querySelectorAll('.hint').forEach((x) => x.remove()); const e = document.createElement('div'); e.className = 'hint'; e.textContent = M[k]; h.root.append(e); this.after(5.2, () => e.remove());
  }
  // 全壘打：切到打者衝回本壘、和隊友慶祝
  hrHome(wipe = true) {
    const c = this.core; if (!this.on || this.sim || c.state !== 'post' || c.play?.kind !== 'hr' || c.hrH) return; const go = () => { if (!this.on || !c.hrHome()) return; this.view.hrCut = false; this.hud.skip(true, '略過'); this.hud.root.classList.add('hrp'); this.hrSk = true; }; if (wipe) { this.hud.wipe(this.hud.T[c.gs.events.at(-1)?.half ?? 0]); this.after(0.26, go); } else go();
  }
  // 重播：轉場 → 多機位剪接 → 轉場回到現場
  rlv() { const o = this.opt.replay; return o === false || o === 0 ? 0 : o === 1 ? 1 : 2; }
  replay(kind, info, hot = false) {
    const lv = this.rlv(), v = this.view, h = this.hud; if (!lv || (lv === 1 && !hot) || (this.ws > 1 && !hot) || this.sim || v.cine || v.replay || this.hold || !this.on || v.rec.length < 24) return; const tm = h.T[kind === 'k' ? this.core.gs.fld : this.core.gs.bat]; this.hold = true; h.wipe(tm);
    this.after(0.26, () => { this.hold = false; if (!this.on || v.cine) return; const sec = v.replayOf(kind, info, { mitt: () => this.au.sfx?.('mitt', 0.6), shot: (q) => h.rpl(q.name, q.sp), hit: () => this.au.sfx?.('swing', 0.7), wipe: () => h.wipe(tm), done: () => { h.rpl(null); h.skip(false); const c = this.core; if (kind === 'hr') this.hrHome(false); if (c.state === 'post' && !c.play?.path?.ev?.hr) c.wait = Math.min(c.wait, c.st + 0.55); if (this.hrP) { const p = this.get(this.hrP), b = this.gs.box[this.hrP].b; this.hrP = null; h.tick(`${p.name}　本季第 ${p.b.hr + b.hr} 轟`, p.team, 2.6); } } }); if (sec) h.skip(true, '略過重播'); });
  }
  // ── 半局之間與單人快轉 ────────────────────────
  hook(kind) { if (this.core.wx.stop(this.core.wmin()) && !this.rainOn) { this.rainStop().then((r) => { if (r === 'over' || !this.on) return; if (!this.hook1(kind)) kind === 'half' ? this.core.nextHalf() : this.core.nextBatter(); }); return true; } return this.hook1(kind); }
  // 雨太大：暫停、蓋帆布、等雨。等到雨小就繼續；等不到，滿五局裁定比賽、沒滿就保留到改天續打
  async rainStop() {
    const c = this.core, gs = c.gs, w = c.wx, h = this.hud, v = this.view, t = c.wmin(), W = w.wait(t), off = gs.official() && !gs.playoff, end = W.ok ? 'resume' : off ? 'call' : 'susp', nk = [0, 1].map((i) => TEAMS[h.T[i]].nick), at = gs.outs >= 3 ? `${gs.half ? gs.inn + 1 : gs.inn}局${gs.half ? '上' : '下'}` : `${gs.inn}局${gs.half ? '下' : '上'} ${gs.outs} 出局`; this.rainOn = this.hold = true; h.hideLower(); this.au.scene('rain'); let used = 0;
    const P = gs.preview(), text = end === 'resume' ? `等了 ${W.min} 分鐘，場地整理好了，從${at}繼續` : end === 'call' ? `打滿 ${gs.full5} 局成為正式比賽，以 ${P.n} 局的比數 ${nk[0]} ${P.s[0]}：${P.s[1]} ${nk[1]}${P.s[0] === P.s[1] ? ' 和局收場' : ' 定勝負'}` : gs.playoff ? `季後賽要分出勝負，改天從${at}續打` : `還沒打滿 ${gs.full5} 局，改天從${at}續打`;
    await this.cine(rainDelay, { ok: W.ok, min: W.min, end, text, step: (m) => { w.d.delay += m; used += m; h.rainTick(used); } }); if (!this.on) return 'over'; this.rainOn = this.hold = false;
    if (end === 'call') { gs.callGame(); h.score(); c.set('over'); c.emit('over', { res: gs.result }); return 'over'; }
    if (end === 'susp') { w.resumeDay(c.frac()); h.wipe(h.T[1]); h.tick(`保留比賽續打　從${at}開始`, -1, 4); } c.wxNow(true); v.sky(0, true); this.au.scene('play'); return end;
  }
  // 5 局下半結束：中場表演與整理場地
  async midShow() { const gs = this.core.gs; if (this.mid5 || this.opt.cut === false || gs.innings < 7) return false; this.mid5 = true; this.hud.hideLower(); this.au.scene('mid'); await this.cine(show, { when: 'mid', kind: this.showK[1] }); if (this.on) this.au.scene('play'); return true; }
  isMid() { const gs = this.core.gs; return !this.mid5 && this.opt.cut !== false && gs.innings >= 7 && gs.inn === 5 && gs.half === 1 && gs.halfOver() && !gs.over; }
  hook1(kind) { if (kind === 'half' && this.isMid() && !this.view.cine) { this.midShow().then(() => { if (this.on && !this.hook1(kind)) this.core.nextHalf(); }); return true; } if (this.ctl.mode === 'solo' && this.pace !== 'full') { this.ffRun(kind); return true; } if (kind === 'half' && this.opt.cut && !this.view.cine) { this.cutaway(() => this.core.nextHalf()); return true; } if (kind === 'half') this.bring(true); return false; }
  cutaway(next) {
    const v = this.view, gs = this.core.gs, up = 1 - gs.bat, st = up === 1 ? (gs.inn % 2 ? v.st.stage.R : v.st.stage.L) : v.st.stage.A; this.cut = true; v.mode = 'cut'; const f = [Math.sin(st.ry), Math.cos(st.ry)], r = [f[1], -f[0]]; let t = 0, dn = false; const D = 3.2; v.cine = 'cut'; v.cineLv = up === 1 ? 1 : 0.3; v.cineLvA = up === 0 ? 1 : 0.3; const old = v.lastV; this.hud.skip(true, '略過'); this.hud.tick(`${gs.inn}局${gs.half ? '下' : '上'}結束　${TEAMS[this.hud.T[0]].nick} ${gs.score[0]}：${gs.score[1]} ${TEAMS[this.hud.T[1]].nick}`, this.hud.T[up], D); void old; this.au.scene('break');
    let lt = performance.now(); const step = () => { if (dn || !this.on) return; const nw = performance.now(); if (!this.paused) t += Math.min(0.1, (nw - lt) / 1000); lt = nw; const u = Math.min(1, t / D), a = -2.6 + 5 * u; v.look([st.x + f[0] * 8 + r[0] * a, st.y + 1.6 + u * 0.7, st.z + f[1] * 8 + r[1] * a], [st.x + r[0] * a * 0.3, st.y + 1.35, st.z + r[1] * a * 0.3], v.fovFor(40, 0.6), 60, t < 0.03); if (u >= 1) return this.cutD(); requestAnimationFrame(step); }; this.cutD = () => { if (dn) return; dn = true; this.cutD = null; this.cut = false; v.cine = null; v.lastV = ''; v.mode = ''; v.cineLv = v.cineLvA = null; this.hud.skip(false); this.au.scene('play'); this.bring(false); next(); this.after(0.01, () => this.bringLate()); }; requestAnimationFrame(step);
  }
  bring() {} bringLate() { if (this.ctl.mode === 'solo') this.callUp(); }
  // 後援投手：該上場時由教練叫上投手丘
  callUp() { const c = this.core, gs = c.gs, me = this.get(this.ctl.pid), s = this.ctl.side; if (!isP(me) || gs.fld !== s || gs.used[s].includes(me.id) || !gs.sides[s].pen.includes(me.id) || gs.outs || gs.paH) return false; const L = gs.score[s] - gs.score[1 - s], last = gs.innings; const go = me.role === 'CP' ? (gs.inn >= last && L >= 0 && L <= 4) || gs.inn > last : gs.inn >= Math.min(last - 1, this.callInn ||= last - 1 - (Math.random() * 2.4 | 0)); if (!go) return false; c.changePitcher(s, me.id); if (c.state !== 'wait') c.setupPA(); return true; }
  // 單人模式的投手：已經被換下場
  gone() { const s = this.ctl.side, me = this.ctl.pid, gs = this.core.gs; return this.ctl.mode === 'solo' && gs.used[s].includes(me) && gs.pit[s] !== me && !gs.sides[s].order.some((o) => o.pid === me); }
  checkSolo() { if (this.ctl.mode !== 'solo' || this.pace === 'full') return; if (!this.relevant()) { this.core.set('wait'); this.ffRun('', true); } }
  myPos() { const gs = this.core.gs, o = gs.sides[this.ctl.side].order.find((x) => x.pid === this.ctl.pid); return o ? o.pos : gs.pit[this.ctl.side] === this.ctl.pid ? 'P' : null; }
  relevant() {
    const c = this.core, gs = c.gs, s = this.ctl.side, me = this.ctl.pid; if (gs.bat === s) return gs.batter().pid === me || (this.opt.runLive !== false && gs.bases.some((b) => b?.pid === me)); const pos = this.myPos(); if (gs.pitcher() === me) return true; if (pos === 'C') { const d = Math.abs(gs.score[0] - gs.score[1]); return !!(gs.bases[1] || gs.bases[2]) || (gs.inn >= gs.innings - 1 && d <= 2) || (gs.outs === 0 && !gs.bases[0]); } return false;
  }
  async ffRun(kind, first = false) {
    const c = this.core, gs = c.gs, h = this.hud, v = this.view; let k = kind, open = false, forced = null, hc = first, done = first; const s = this.ctl.side; this.fast = false; this.sim = false;
    while (this.on) {
      if (k === 'half' && this.isMid()) { h.ff(false); this.sim = false; v.cine = null; await this.midShow(); if (!this.on) return; open = false; }
      if (k === 'half') { gs.nextHalf(); hc = true; k = ''; c.setupHalf(); if (this.callUp()) hc = true; } c.wxNow(); if (c.wx.stop(c.wmin())) { h.ff(false); this.sim = false; v.cine = null; if ((await this.rainStop()) === 'over' || !this.on) return; open = false; }
      const st = gs.outs === 0 && gs.paH === 0; if (this.relevant()) { if (!done) { done = true; c.managePitcher(st); if (!this.relevant()) continue; } break; } done = false;
      if (!open) { open = true; this.sim = true; h.setMode('sim'); h.ff(true, this.gone() ? '比賽進行中' : '快轉到你的回合'); h.skip(true, '加快'); v.cine = 'sim'; v.look([v.port ? 0 : 14, 30, 34], [0, 0, -34], v.fovFor(46, 0.66), 2.2, false); v.cineLv = v.cineLvA = null; c.runners = []; this.au.scene('sim'); }
      const pos = this.myPos(), fp = gs.fld === s && pos && !['P', 'C', 'DH'].includes(pos) ? pos : null, bp = this.get(gs.batter().pid), inn = `${gs.inn}${gs.half ? '下' : '上'}`, sc = gs.score[0] + gs.score[1]; c.managePitcher(st); const r = c.simOne(fp); if (r.focus) { forced = fp; break; }
      if (r.ev) { const run = gs.score[0] + gs.score[1] - sc; h.ffLine(inn, `${nm(bp)}　${CODE[r.ev.code] || r.ev.code}${run ? `，${run} 分` : ''}`, run > 0); h.score(); this.au.scene('simpa', { run, side: gs.bat, hit: /B$|HR/.test(r.ev.code) && r.ev.code !== 'BB' }); } await this.sleep(this.fast ? 0.025 : 0.24); while (this.paused && this.on) await new Promise((q) => setTimeout(q, 120)); if (!this.on) return;
      if (gs.checkOver() || gs.over) { h.ff(false); this.sim = false; v.cine = null; h.skip(false); h.score(); c.set('over'); c.emit('over', { res: gs.result }); return; } if (gs.halfOver()) k = 'half';
    }
    if (!this.on) return; if (open) await this.sleep(this.fast ? 0.1 : 0.5); h.ff(false); h.skip(false); this.sim = false; v.cine = null; v.lastV = ''; this.au.scene('play'); if (open || hc) { c.setupHalf(); v.cast.snap(); } c.setupPA(); c.ball.mode = 'held'; c.ball.hold = c.f.P; c.wait = hc ? 1.9 : 1.5; c.ret = null; c.ros = null; c.rosinAsk(hc ? 0.3 : 0.15); c.set('between'); if (!forced) c.mound(); if (forced) { if (c.forceBip(forced)) h.tick('注意！這球朝你飛來', this.hud.T[s], 2.2); }
  }
  // ── 暫停與換人 ─────────────────────────────
  async pause() {
    if (this.paused || !this.on) return; if (this.cn) { this.cn.skip(); return; } this.paused = true; this.au.duck(true); const c = this.core, gs = c.gs, team = this.ctl.mode === 'team', s = this.ctl.side, safe = !this.sim && ['ready', 'between'].includes(c.state) && !c.meter, L = []; L.push({ t: '繼續比賽', v: 'go', cls: 'pri' });
    if (team && gs.fld === s) L.push({ t: '換投手', v: 'pen' }); if (team && gs.fld === s) L.push({ t: '故意四壞保送', v: 'ibb' }); if (team && gs.bat === s) L.push({ t: '換代打', v: 'ph' }); if (team && gs.bat === s && gs.bases.some(Boolean)) L.push({ t: '換代跑', v: 'pr' }); L.push({ t: '比賽設定', v: 'set' }, { t: '電腦打完剩下的比賽', v: 'auto' }); if (this.onQuit) L.push({ t: '離開比賽', v: 'quit' });
    const r = await modal({ title: '暫停', cls: 'menu', html: `<div class="pz">${gs.sides.map((x, i) => `<span style="${cvl(x.team)}">${logo(x.team, 34)}${TEAMS[x.team].nick}<b class="num">${gs.score[i]}</b></span>`).join('')}</div><p>${gs.inn}局${gs.half ? '下' : '上'}　${gs.outs} 出局　${gs.b} 壞 ${gs.s} 好</p>${team && !safe ? '<p class="mut">換人要等到投手準備投球前。</p>' : ''}<div class="mlist">${L.map((x) => `<button class="btn ${x.cls || ''}" data-m="${x.v}" ${['pen', 'ph', 'pr', 'ibb'].includes(x.v) && !safe ? 'disabled' : ''}>${x.t}</button>`).join('')}</div>` });
    if (r === 'ibb' && (await confirmBox('故意四壞保送？', `${esc(this.get(gs.batter().pid).name)}直接上一壘，不用投球。`, '保送'))) c.ibb(); if (r === 'pen') await this.pen(); if (r === 'ph' || r === 'pr') await this.sub(r); if (r === 'set') await this.settings?.(this); if (r === 'auto' && (await confirmBox('交給電腦打完？', '剩下的局數會直接模擬到結束。', '模擬到結束'))) { this.paused = false; this.au.duck(false); return this.autoEnd(); } if (r === 'quit' && (await confirmBox('離開這場比賽？', '這場比賽不會留下紀錄，可以之後重打。', '離開', '繼續打', 'dan'))) { this.dispose(); this.onQuit(); return; } this.paused = false; this.last = performance.now(); this.au.duck(false);
  }
  async pen() { const c = this.core, gs = c.gs, s = this.ctl.side, L = gs.sides[s].pen.map((x) => this.get(x)).filter(Boolean).sort((a, b) => a.fat - b.fat), cur = this.get(gs.pit[s]); const r = await modal({ title: '換投手', html: `<p>目前投手 ${nm(cur)}，已投 ${gs.pitches(cur.id)} 球。</p><div class="plist">${L.map((p) => `<button class="prow" data-m="${p.id}"><canvas data-por="${p.id}" width="96" height="96"></canvas><span class="n">${nm(p)}<small>${{ SP: '先發', RP: '中繼', CP: '終結者' }[p.role]}　${p.pit.map((x) => PITCHES[x.t].s).join(' ')}</small></span><span class="st">疲勞<b class="num">${Math.round(p.fat)}</b></span>${ov(p)}</button>`).join('') || '<p>牛棚沒有人了。</p>'}</div>`, mount: (w) => fill(w) }); if (r) { c.changePitcher(s, +r); c.setupPA(); c.wait = 1.4; c.set('between'); this.newP = true; c.emit('batter', { pid: gs.batter().pid }); } }
  async sub(k) { const c = this.core, gs = c.gs, s = this.ctl.side, o = gs.sides[s].order, i0 = gs.bi[s], L = gs.sides[s].bench.map((x) => this.get(x)).filter(Boolean); let ix = i0; if (k === 'pr') { const R = gs.bases.map((b, i) => (b ? { b, i } : null)).filter(Boolean); const x = R.length === 1 ? R[0].b.pid : +(await modal({ title: '換下哪位跑者？', html: `<div class="mlist">${R.map(({ b, i }) => `<button class="btn" data-m="${b.pid}">${baseN[i + 1]}　${nm(this.get(b.pid))}</button>`).join('')}</div>` })); if (!x) return; ix = o.findIndex((q) => q.pid === x); } if (ix < 0) return; const old = this.get(o[ix].pid);
    const r = await modal({ title: k === 'ph' ? '換代打' : '換代跑', html: `<p>換下 ${nm(old)}（${POS_N[o[ix].pos]}）。換上的球員會接替他的守備位置。</p><div class="plist">${L.map((p) => `<button class="prow" data-m="${p.id}"><canvas data-por="${p.id}" width="96" height="96"></canvas><span class="n">${nm(p)}<small>${POS_N[p.pos]}　打擊率 ${avg(p.b)}</small></span><span class="st">${k === 'ph' ? '技巧' : '速度'}<b class="num">${k === 'ph' ? p.r.con : p.r.spd}</b></span>${ov(p)}</button>`).join('') || '<p>板凳沒有人了。</p>'}</div>`, mount: (w) => fill(w) }); if (r) { gs.substitute(s, ix, +r, null); this.hud.tick(`${k === 'ph' ? '代打' : '代跑'}　${this.get(+r).name}`, this.hud.T[s], 2.4); if (k === 'ph') this.au.voice('ph'); c.setupPA(); c.wait = 1.2; c.set('between'); }
  }
  // ── 結束 ────────────────────────────────
  async end() { if (this.ended) return; this.ended = true; this.hud.score(); await this.sleep(this.sim ? 0.6 : 2.2); this.au.scene('over'); if (this.opt.outro !== 'off' && !this.gs.called) await this.cine(postGame, {}); this.finish(); }
  autoEnd() { const c = this.core; c.set('wait'); const rng = c.rng; this.ended = true; const gs = this.gs; if (c.next === 'half' || gs.halfOver()) { if (!gs.checkOver()) gs.nextHalf(); } runSim(gs, rng); this.finish(true); }
  finish(auto = false) { const gs = this.gs; this.dispose(); this.onEnd?.(gs, { auto }); }
  dispose() { this.on = false; removeEventListener('resize', this.rs); document.removeEventListener('visibilitychange', this.vis); this.off?.(); this.ctrl?.dispose(); this.hud?.dispose(); if (this.hudRoot) this.hudRoot.hidden = true; this.au?.dispose(); this.view?.dispose(); }
}
export { esc, cnNum, eraS };
