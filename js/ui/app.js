// 應用程式骨架：畫面切換、主題色、存檔、比賽進出
import { Weather } from '../match/weather.js';
import { Sound } from '../audio/engine.js';
import { Lobby } from '../view/lobby.js';
import { fill, setResolver, clearPortraits } from '../view/portrait.js';
import { Match } from './match.js';
import { modal, toast, confirmBox } from './kit.js';
import { device, initDevice, force } from './device.js';
import * as SV from '../save.js';
import * as CL from '../cloud.js';
import { scanLeague, scanMatch, unlock } from '../achieve.js';
import { TEAMS, PARKS, SPONSORS } from '../data.js';
import { P as getP, dateOf, passDays, wxOf, advanceTo, applyResult, newGame, attendance, simGame } from '../league/league.js';
import { afterPost } from '../league/post.js';
import { careerAfterGame } from '../league/career.js';
import { runSim } from '../league/sim.js';
import { rngOf } from '../league/league.js';
import { opt } from '../ext.js';
import { JERSEY } from './tour.js';
import { setAlt } from '../view/art.js';
import { keepCards, popCards } from './cards.js';
import { esc, cv, cvl, logo, ntd } from './fmt.js';
import { fsBtn, initFull } from './full.js';
import { initPower, resting } from './power.js';
import { WEEK, RNG } from '../util.js';
import { makeName } from '../data.js';

const auto = () => { const t = device.kind === 'touch', m = navigator.deviceMemory || 4, c = navigator.hardwareConcurrency || 4; return t ? (c >= 6 && m >= 4 ? 1 : 0) : c >= 8 && m >= 8 ? 2 : 1; };
export const DEF = { diff: 1, assist: true, autoRun: true, autoField: false, autoPen: false, fcam: 'third', pov: 'def', q: null, pace: 'key', intro: 'full', outro: 'on', replay: 2, cut: true, hints: true, dev: '', runLive: true, eco: 'auto', wv: 'def' };
export const screens = {};
export const reg = (n, s) => { screens[n] = s; };
const GP = (() => { let d = ''; for (let i = 0; i < 8; i++) for (const [r, o] of [[10.8, -0.17], [10.8, 0.17], [8, 0.27], [8, 0.515]]) { const a = (i / 8) * 6.2832 + o; d += (d ? 'L' : 'M') + (12 + r * Math.sin(a)).toFixed(1) + ' ' + (12 - r * Math.cos(a)).toFixed(1); } return d + 'Z'; })();
export const IC = { back: '<svg viewBox="0 0 24 24"><path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>', gear: `<svg viewBox="0 0 24 24"><path d="${GP}M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z" fill="currentColor" fill-rule="evenodd"/></svg>`, coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="#FFC72C" stroke="#0E1B2C" stroke-width="2"/><path d="M8 9h8M7.5 12.5h9M12 9v8.5M9.5 15.5h5" stroke="#0E1B2C" stroke-width="1.9" fill="none" stroke-linecap="round"/></svg>' };

export class App {
  constructor() {
    initDevice(); initPower(); initFull(); this.ui = document.getElementById('ui'); this.cv = document.getElementById('cv'); this.hud = document.getElementById('hud'); this.set = { ...DEF, ...SV.settings.load() }; if (typeof this.set.replay === 'boolean') this.set.replay = this.set.replay ? 2 : 0; if (this.set.dev) force(this.set.dev); this.snd = new Sound(); this.snd.low = this.q() === 0; modal.snd = (k) => this.snd.ui(k, 0.7); this.lob = new Lobby(this.cv, this.q()); this.lob.rest = () => resting(this.set.eco); this.stack = []; this.L = null; this.slot = null; this.scroll = {}; setResolver((id) => this.find(id)); CL.onAcct(() => { const n = this.stack.at(-1)?.n; if (['title', 'acct', 'mycar', 'ach'].includes(n) && !this.m) this.render(); }); CL.onConflict((s, l, c) => this.clash(s, l, c));
    const un = () => this.snd.unlock(); for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, un, { capture: true, passive: true }); addEventListener('resize', () => { this.lob.resize(); this.cur?.resize?.(this); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.snd.ctx?.suspend?.(); if (this.L && this.dirtySave) this.save(); } else this.snd.ctx?.resume?.(); });
    this.ui.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const [n, v] = [b.dataset.a, b.dataset.v]; this.act(n, b, v, e); }); this.ui.addEventListener('input', (e) => { const b = e.target.closest('[data-i]'); if (b) this.cur?.on?.[b.dataset.i]?.(this, b, b.value, e); }); this.ui.addEventListener('change', (e) => { const b = e.target.closest('[data-c]'); if (b) this.cur?.on?.[b.dataset.c]?.(this, b, b.value, e); });
  }
  q() { return this.set.q ?? auto(); }
  find(id) { if (String(id).startsWith('c')) { const c = this.L?.coaches[id]; if (!c) return null; const r = c.pid && this.L.retired[c.pid]; return { id, name: c.name, look: c.look || r?.look || (c.look = lookFor(id)), throws: 'R', bats: 'R', num: c.ex?.num ?? '', team: c.team >= 0 ? c.team : c.ex?.team ?? -1, last: c.ex?.team }; } if (this.tmp?.[id]) return this.tmp[id]; return this.L ? getP(this.L, +id) || this.gone?.[id] : null; }
  get t() { return this.L ? (this.L.mode === 'career' ? this.me?.team ?? this.L.lastTeam ?? 0 : this.L.ut) : 0; }
  get me() { return this.L?.players[this.L.me] || (this.L?.pool || []).find((p) => p.id === this.L.me) || null; }
  get gm() { return this.L?.mode === 'gm'; }
  // ── 導覽 ──
  go(n, p = {}, { rep = false, root = false } = {}) { if (this.cur && this.stack.length) this.scroll[this.stack.length] = this.ui.querySelector('.scr')?.scrollTop || 0; this.cur?.leave?.(this); if (root) this.stack = []; if (rep) this.stack.pop(); this.stack.push({ n, p }); this.render(true); }
  back() { if (this.stack.length < 2) return; this.cur?.leave?.(this); this.stack.pop(); this.snd.ui('back'); this.render(true, this.scroll[this.stack.length]); }
  // 回大廳；生涯模式若還在選秀前或剛引退，帶去對應的畫面
  home() { const L = this.L, me = this.me; if (L?.mode === 'career' && !me) return this.go('create', { mode: 'next' }, { root: true }); if (L?.mode === 'career' && me.team < 0) return this.go(L.phase === 'draft' ? 'draft' : 'tryout', {}, { root: true }); this.go('hub', {}, { root: true }); }
  get p() { return this.stack.at(-1)?.p || {}; }
  render(fresh = false, sc = null) {
    const { n, p } = this.stack.at(-1), S = screens[n]; if (!S) throw new Error('沒有畫面 ' + n); this.cur = S; const old = fresh ? sc ?? 0 : this.ui.querySelector('.scr')?.scrollTop || 0; if (fresh) S.pre?.(this, p); const t = S.team ? S.team(this, p) : this.L ? this.t : null; this.ui.style.cssText = t != null && t >= 0 ? cvl(t) : '--c:#D8232A;--o:#fff'; this.ui.className = S.clear ? 'clear' : ''; const f = document.activeElement?.dataset?.f; this.ui.innerHTML = S.clear || S.bare ? S.html(this, p) : this.top(S.title(this, p), S) + S.html(this, p); const s = this.ui.querySelector('.scr'); if (s) s.scrollTop = old; if (f) this.ui.querySelector(`[data-f="${f}"]`)?.focus({ preventScroll: true }); fill(this.ui); if (fresh) { S.enter?.(this, p); if (S.music !== null) this.snd.music(S.music || 'hub'); if (S.clear) this.lob.start(); else this.lob.stop(); } S.after?.(this, p);
  }
  top(t, S) { const L = this.L; const c = L ? (L.mode === 'career' ? L.career?.wallet : L.teams[L.ut].cash) : null; return `<header class="top">${this.stack.length > 1 && !S.noback ? `<button class="bk" data-a="_back" aria-label="返回">${IC.back}</button>` : ''}<h1>${t}</h1>${c != null && !S.nocash ? `<span class="cash">${IC.coin}<span class="num">${ntd(c).replace('NT$', '')}</span></span>` : ''}${fsBtn()}</header>`; }
  act(n, b, v, e) { if (n === '_back') return this.back(); if (n === 'go') { this.snd.ui('ok'); return this.go(v, b.dataset.p ? JSON.parse(b.dataset.p) : {}); } if (n === 'pl') { this.snd.ui('open'); return this.go('player', { id: isNaN(+v) ? v : +v }); } const f = this.cur?.on?.[n]; if (f) { if (b.dataset.s !== '0') this.snd.ui(b.dataset.s || 'tick'); f(this, b, v, e); } }
  // ── 存檔 ──
  medals(L) { if (!L?.length) return; this.md = (this.md || []).concat(L); if (this.mdT) return; const go = () => { const a = this.md.shift(); if (!a || this.m) { this.mdT = 0; return; } toast(`成就解鎖：${a.n}`); this.snd.jingle('levelup', 0.6); this.mdT = setTimeout(go, 2900); }; this.mdT = setTimeout(go, 900); }
  // 兩台裝置都改過同一份進度：讓玩家決定留哪一份
  async clash(s, l, c) { const f = (m) => `${esc(m.name)}　${m.y} 年 ${esc(m.md)}<small class="mut" style="display:block">${new Date(m.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 儲存</small>`; const v = await modal({ title: '兩台裝置的進度不一樣', closable: false, html: `<p>這份進度在另一台裝置上也玩過。選一份留下，另一份會被取代。</p><div class="mlist"><button class="btn" data-m="local">留下這台的：${f(l)}</button><button class="btn" data-m="cloud">改用雲端的：${f(c)}</button></div>` }); if (v === 'cloud' && this.slot === s) { this.L = null; this.slot = null; this.go('title', {}, { root: true }); toast('已改用雲端的進度，請重新開啟'); } return v || 'local'; }
  save(quiet = true) { if (!this.L || !this.slot) return; const ok = SV.save(this.L, this.slot); this.medals(scanLeague(this.L)); this.dirtySave = false; if (!ok && !this.warned) { this.warned = true; toast('瀏覽器不允許儲存，請到設定匯出存檔'); } else if (!quiet) toast('已儲存'); CL.mark(this.slot); }
  start(L, slot) { this.L = L; this.slot = slot; this.gone = {}; clearPortraits(); }
  quit() { this.save(); CL.flush(); this.L = null; this.slot = null; clearPortraits(); this.go('title', {}, { root: true }); }
  loading(title, html = '') { const d = document.createElement('div'); d.className = 'load'; d.style.cssText = this.ui.style.cssText; d.innerHTML = `<div class="bx">${html}<b style="font-size:1.15em">${esc(title)}</b><div class="lb" role="progressbar" aria-label="載入進度"><i></i></div><span class="mut lt2">&nbsp;</span></div>`; document.body.append(d); return { el: d, set: (p, t) => { d.querySelector('i').style.width = Math.round(p * 100) + '%'; if (t) d.querySelector('.lt2').textContent = t; }, done: () => { d.style.transition = 'opacity .25s'; d.style.opacity = 0; setTimeout(() => d.remove(), 260); } }; }
  // ── 比賽 ──
  timeOf(g) { const L = this.L; if (PARKS[g.park].roof === 'dome') return 'dome'; return (!L && g.time) || 'eve'; }
  infoOf(g) { const L = this.L, r = new RNG(g.id * 31 + 7), d = L ? dateOf(L, g.d) : new Date(2027, 3, 3), tm = this.timeOf(g), hr = tm === 'day' ? '14:05' : tm === 'night' ? '18:35' : '17:30', wx = this.wxOf(g); const att = L ? (g.att = attendance(L, g.h, g.a, g.park, g.d, g.type !== 'R')) : (g.att ||= Math.round(PARKS[g.park].cap * (0.35 + 0.65 * Math.random()))); /* 快速比賽每場人數不同 */ return { wx, when: L ? `${d.getMonth() + 1}月${d.getDate()}日（${WEEK[d.getDay()]}）${hr}` : hr, type: g.type === 'PC' ? `季後挑戰賽 第 ${g.n} 戰` : g.type === 'TS' ? `台灣大賽 第 ${g.n} 戰` : L ? '例行賽' : '快速比賽', att, umps: [0, 1, 2, 3].map(() => makeName(r, 'HS')), sp: SPONSORS[g.id % SPONSORS.length] }; }
  // 賽前天氣預報
  wxOf(g) { return new Weather(wxOf(this.L || this.tmpL || this.qL, g, g.wo)).brief(); }
  // ctl：{mode,side,pid}；回傳 GameState 或 null（中途離開）
  async match(g, gs, ctl, o = {}) {
    const info = this.infoOf(g), T = gs.sides.map((s) => s.team), ld = this.loading(PARKS[g.park].name, `<div class="mu">${[0, 1].map((i) => `<div>${logo(T[i], 84)}${TEAMS[T[i]].full}</div>${i ? '' : '<em>對</em>'}`).join('')}</div>`); this.lob.clear(); { const j = opt('jersey', -1), s = opt('song', -1), sd = ctl.side; setAlt(sd >= 0 && j >= 0 ? { [T[sd]]: JERSEY[j] } : {}); if (j >= 0) clearPortraits(); this.snd.mySong = sd >= 0 && s >= 0 ? { side: sd === 1 ? 0 : 1, id: s } : null; } this.snd.unlock(); this.snd.stopMusic(0.5); await new Promise((r) => setTimeout(r, 30)); const S = this.set, cap = PARKS[g.park].cap;
    return new Promise((done) => {
      const end = (r, x) => { const ft = this.m?.ft, cards = this.m?.cards || []; this.m = null; setAlt({}); if (opt('jersey', -1) >= 0) clearPortraits(); if (cards.length) popCards(this, keepCards(cards)); if (r && !o.game) { this.medals(scanMatch(r, ctl, g, ft)); CL.mark('*', 5000); setTimeout(() => CL.flush(), 3000); } this.ui.classList.remove('off'); done(r ? { gs: r, ...x } : null); }; const m = (this.m = new Match({ get: (id) => this.find(id), gs, ctl, canvas: this.cv, hudRoot: this.hud, time: this.timeOf(g), fill: Math.min(1, Math.max(0.03, info.att / cap)), retired: this.L ? this.L.teams[T[1]].ret.map((r) => r.num) : [], info, audio: this.snd, quest: o.game || ctl.mode === 'watch' ? null : { cash: (n) => this.questCash(n) }, opt: { ...S, q: this.q(), ...o }, settings: (mm) => this.matchSet(mm), onPov: (k) => { this.set[ctl.mode === 'watch' ? 'wv' : 'pov'] = k; SV.settings.save(this.set); }, onK: () => { const L = unlock('w1'); if (L.length) CL.mark('*', 5000); return L; }, onEnd: (r, x) => end(r, x), onQuit: o.noquit ? null : () => end(null), onReady: () => { this.ui.classList.add('off'); ld.done(); } }));
      m.run((p, t) => ld.set(p, t)).catch((e) => { console.error(e); ld.done(); m.dispose(); toast('比賽載入失敗，請重試'); end(null); });
    });
  }
  // 賽中任務獎金：生涯給自己、球團給球隊，快速比賽只累積次數
  questCash(n) { const L = this.L; if (!L) return 0; if (L.mode === 'career') { L.career.wallet += n; L.career.log.unshift({ y: L.year, d: L.day, what: '賽中任務獎金', amt: n }); } else L.teams[L.ut].cash += n * 4; return L.mode === 'career' ? n : n * 4; }
  async matchSet(m) { await modal({ title: '比賽設定', html: setHtml(this, true, m.ctl.mode === 'watch'), on: { _change: (el) => { this.setOne(el); const o = m.opt, pv = o.pov; Object.assign(o, this.set); if (m.ctl.mode === 'watch') o.pov = pv; m.core.dv = m.core.dv; m.core.assistField = o.assist; m.core.autoRun = o.autoRun; m.core.noField = o.autoField && m.ctl.mode === 'team'; m.view.fcam = o.fcam; }, set: (el, w) => { this.setOne(el); el.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === el)); m.view.fcam = this.set.fcam; m.view.power(this.set.eco === 'on'); const pv = m.ctl.mode === 'watch' ? m.opt.pov : this.set.pov; m.opt = { ...m.opt, ...this.set }; m.setPov(pv); m.core.noField = this.set.autoField && m.ctl.mode === 'team'; m.core.assistField = this.set.assist; m.core.autoRun = this.set.autoRun;  } }, acts: [{ t: '完成', v: 'ok', cls: 'pri' }] }); }
  setOne(el) { const k = el.dataset.k; if (k === 'vol') { this.snd.setVol(el.dataset.v, +el.value); return; } let v = el.dataset.v; v = v === 'true' ? true : v === 'false' ? false : v === 'null' ? null : /^\d+$/.test(v) ? +v : v; this.set[k] = v; SV.settings.save(this.set); if (k === 'dev') force(v); if (k === 'q') this.lob.q = this.q(); }
  // 帶到某場比賽前：先把更早的比賽跑完
  upto(g) { const L = this.L; if (g.type === 'R') advanceTo(L, { stopBefore: (x) => x.id === g.id }); if (L.day < g.d) passDays(L, g.d); }
  settle(g, gs) { const L = this.L; applyResult(L, g, gs); let cr = null; if (L.mode === 'career' && L.players[L.me]) cr = careerAfterGame(L, g, gs); if (g.type !== 'R') afterPost(L, g); this.save(); return cr; }
  settleQuick(g, gs) { const L = this.L; applyResult(L, g, gs); if (L.mode === 'career' && L.players[L.me]) return careerAfterGame(L, g, gs); return null; }
  simOne(g) { const L = this.L; this.upto(g); const gs = newGame(L, g, { innings: 9 }); runSim(gs, rngOf(L)); return gs; }
}
let lk; function lookFor(id) { lk ||= new RNG(1); const r = new RNG(+String(id).slice(1) * 977 + 3); return { skin: r.wpick([0, 1, 2, 3], [1, 5, 6, 3]), hair: r.i(0, 4), hc: r.wpick([0, 1, 6], [5, 3, 4]), eye: r.i(0, 5), brow: r.i(0, 3), mouth: r.i(0, 4), beard: r.i(0, 3), glass: r.chance(0.3) ? 1 : 0, black: 0, h: 1, w: 1.08, socks: 0, stance: 0, motion: 0, glove: 0, bat: 0, band: 0 }; }
// ── 設定 ──
const seg = (app, k, L) => `<div class="seg" role="group">${L.map(([v, t]) => `<button data-a="set" data-k="${k}" data-v="${v}" class="${String(app.set[k]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
const line = (t, h, d = '') => `<div class="row sb2 mt"><div style="min-width:9em;flex:1"><b>${t}</b>${d ? `<div class="mut" style="font-size:.9em">${d}</div>` : ''}</div>${h}</div>`;
export function setHtml(app, inGame = false, watch = false) {
  const v = app.snd.vol, r = (k, t) => `<label class="fl"><span>${t}</span><input type="range" min="0" max="1" step=".05" value="${v[k]}" data-i="vol" data-k="vol" data-v="${k}"></label>`, yn = [[true, '開'], [false, '關']];
  return `<div class="g2">${r('master', '主音量')}${r('music', '音樂')}${r('cheer', '應援與觀眾')}${r('voice', '播報與廣播')}${r('sfx', '音效')}</div>${watch ? '' : line('比賽視角', seg(app, 'pov', [['def', '預設'], ['fp', '第一人稱']]), '第一人稱是從角色的眼睛看出去。比賽中按右上角的眼睛按鈕或 V 鍵也能切換。觀戰模式改成選觀眾席座位')}${line('省電', seg(app, 'eco', [['auto', '智慧'], ['on', '最省電'], ['off', '流暢優先']]), '智慧：手機和用電池的筆電，投打守備時維持流暢，其他時候減少更新次數。最省電：全程減少更新、降低解析度。流暢優先：全程維持每秒 60 張')}${line('守備視角', seg(app, 'fcam', [['third', '第三人稱'], ['wide', '高空轉播']]), '預設視角下，操作整支球隊時的守備鏡頭；單一球員模式固定第三人稱')}${line('守備輔助', seg(app, 'assist', yn), '自動跑向球，你專心傳球')}${line('自動跑壘', seg(app, 'autoRun', yn), '仍可隨時下令前進或回壘')}${line('守備交給電腦', seg(app, 'autoField', yn), '全隊模式只操作投球與打擊')}${line('換投交給教練', seg(app, 'autoPen', yn))}${inGame ? '' : `${line('難度', seg(app, 'diff', [[0, '新秀'], [1, '職業'], [2, '明星'], [3, '傳奇'], [4, '真實球速']]), '影響球速感、打擊判定與對手強度。真實球速：投球、擊球、傳球都和真實比賽一樣快，沒有慢動作')}${line('單一球員模式節奏', seg(app, 'pace', [['key', '重點'], ['full', '完整']]), '重點只打你參與的部分，其餘快轉')}${line('開場與賽後演出', seg(app, 'intro', [['full', '完整'], ['short', '精簡'], ['off', '關']]))}${line('精彩重播', seg(app, 'replay', [[2, '全部'], [1, '精選'], [0, '關']]), '全部：安打、全壘打、三振與守備出局都重播；精選：只播長打、得分、美技、雙殺，以及你投出或被投出的三振')}${line('過場與轉播鏡頭', seg(app, 'cut', yn), '包含攻守交換的啦啦隊、打者上場，以及觀戰時的特寫鏡頭。比賽中點一下畫面可以略過')}${line('操作提示', seg(app, 'hints', yn))}${line('畫質', seg(app, 'q', [['null', '自動'], [0, '省電'], [1, '標準'], [2, '高']]), '重新整理後完全生效')}${line('操作裝置', seg(app, 'dev', [['', '自動偵測'], ['touch', '觸控'], ['desk', '滑鼠鍵盤']]), `目前：${device.kind === 'touch' ? '觸控' : '滑鼠鍵盤'}`)}`}`;
}
export { modal, toast, confirmBox, SV, CL, simGame, cv };
