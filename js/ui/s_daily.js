// 今日關鍵打席：全台灣同一題，每天一次正式機會
import { reg, toast, modal, confirmBox, CL } from './app.js';
import { TEAMS, PARKS } from '../data.js';
import { X, put, rec, today, nick, setOpt, cleanNick } from '../ext.js';
import { build, sitText, DIA, Scene } from './scene.js';
import { poster, shareCanvas } from './share.js';
import { shot } from '../view/portrait.js';
import { RNG } from '../util.js';
import { esc, nm, ov, logo } from './fmt.js';

// b：1 打擊 0 投球；w：成功條件
const Q = [
  { b: 1, t: '再見就在這一棒', inn: 9, half: 1, outs: 2, on: [1, 1, 1], d: -1, g: '至少打回 1 分，不讓比賽結束', w: (x) => x.runs >= 1 },
  { b: 1, t: '致勝分就在三壘', inn: 9, half: 1, outs: 1, on: [0, 1, 1], d: 0, g: '送回致勝分', w: (x) => x.runs >= 1 },
  { b: 1, t: '一棒追平的機會', inn: 9, half: 1, outs: 2, on: [0, 1, 0], d: -2, g: '用全壘打追平', w: (x) => x.runs >= 2 },
  { b: 1, t: '落後一分，得點圈有人', inn: 9, half: 0, outs: 2, on: [0, 1, 0], d: -1, g: '用安打追平比分', w: (x) => x.runs >= 1 },
  { b: 1, t: '清壘的時刻', inn: 8, half: 1, outs: 1, on: [1, 1, 1], d: -2, g: '至少打回 2 分', w: (x) => x.runs >= 2 },
  { b: 0, t: '滿壘，不能再退', inn: 9, half: 0, outs: 2, on: [1, 1, 1], d: 1, g: '解決打者，守住勝利', w: (x) => x.out && !x.runs },
  { b: 0, t: '雙殺還是失守', inn: 9, half: 0, outs: 1, on: [1, 0, 1], d: 1, g: '這個打席不失分', w: (x) => !x.runs && x.out },
  { b: 0, t: '最強打者站上來', inn: 9, half: 0, outs: 2, on: [0, 1, 1], d: 1, g: '三振或讓他出局', w: (x) => x.out && !x.runs, hot: 1 },
  { b: 0, t: '再見危機', inn: 9, half: 1, outs: 1, on: [0, 0, 1], d: 0, g: '不讓三壘跑者回來', w: (x) => !x.runs && x.out },
];
export const dayNo = (day) => Math.round((Date.parse(day) - Date.parse('2026-12-31')) / 864e5);
export function scenario(day) {
  const seed = +day.replace(/-/g, ''), r = new RNG(seed * 7 + 13); for (let i = 0; i < 5; i++) r.f(0, 1); const n = Math.floor(Date.parse(day) / 864e5), q = Q[(n * 4) % Q.length], h = r.i(0, 5), a = (h + r.i(1, 5)) % 6, park = r.i(0, PARKS.length - 1), side = q.b ? q.half : 1 - q.half, base = r.i(2, 5), score = [0, 0]; score[side] = base + Math.max(0, q.d); score[1 - side] = base - Math.min(0, q.d);
  const o = { ...q, h, a, park, side, score, seed, bi: q.hot ? 3 : r.i(2, 5), time: PARKS[park].roof === 'dome' ? 'dome' : r.pick(['day', 'dusk', 'night']) === 'day' ? 'day' : 'night', wind: r.pick(['none', 'out', 'in', 'none']) }; return { o, day, ...build(o) };
}
const code = { HR: 500, '3B': 420, '2B': 380, '1B': 300, BB: 220, IBB: 220, HBP: 220, SF: 200, E: 160, SH: 120, FC: 80, GO: 60, FO: 60, LO: 80, PO: 30, K: 0, GDP: 0 }, pcode = { K: 500, GDP: 480, PO: 400, GO: 380, LO: 360, FO: 360, FC: 260, SH: 160, SF: 120, E: 120, BB: 40, HBP: 0 };
export function grade(q, p) {
  const x = p ? { runs: p.ev.runs, out: p.ev.po > 0, code: p.code } : { runs: 0, out: false, code: '' }, win = !!p && !!q.w(x); let s = p ? (q.b ? code : pcode)[p.code] || 0 : 0; if (q.b) s += x.runs * 60 + (p?.h?.fair ? Math.min(150, Math.max(0, (p.h.ev - 25) * 6)) : 0); else s += Math.max(0, 7 - (p?.np || 7)) * 20; if (win) s += 250; return { win, s: Math.min(1200, Math.round(s)), code: x.code };
}
const NAME = { HR: '全壘打', '3B': '三壘安打', '2B': '二壘安打', '1B': '安打', BB: '保送', IBB: '保送', HBP: '觸身球', SF: '高飛犧牲打', E: '失誤上壘', SH: '犧牲短打', FC: '野手選擇', GO: '滾地出局', FO: '飛球出局', LO: '平飛出局', PO: '小飛球出局', K: '三振', GDP: '雙殺打' };
const streak = () => { const D = X('day'); let n = 0; for (let i = D[today()] ? 0 : -1; D[today(i)]; i--) n++; return n; };
let TOP = {};
async function top(app, day) { if (TOP[day]?.busy) return; TOP[day] = { busy: 1, L: TOP[day]?.L }; try { TOP[day] = { L: await Promise.race([CL.boardTop(day), new Promise((_, n) => setTimeout(() => n(new Error('讀取太久')), 12000))]), at: Date.now() }; } catch (e) { console.info('排行榜', e?.code || e?.message); TOP[day] = { err: /permission/.test(e?.code || '') ? '排行榜還沒開放' : '目前讀不到排行榜，稍後再試' }; } if (app.stack.at(-1)?.n === 'daily' && !app.m) app.render(); }
async function send(app, day, s) { if (!CL.signed()) return; let n = nick(); if (!n) n = await askNick(); if (!n) return; try { await CL.boardPut(day, { n, s }); const D = X('day')[day]; put('day', day, { ...D, up: 1 }); } catch (e) { console.info('排名', e?.code || e?.message); toast(/permission/.test(e?.code || '') ? '排行榜還沒開放，成績已存在你的紀錄裡' : '成績沒有送出，可以稍後再按一次'); } top(app, day); }
export async function askNick() { const v = await modal({ title: '排行榜暱稱', html: `<p>其他玩家會看到這個名字，不會顯示你的帳號或信箱。</p><label class="fl"><span>暱稱</span><input id="nkin" maxlength="10" value="${esc(nick() || '球迷' + (1000 + ((Math.random() * 9000) | 0)))}" autocomplete="off"></label>`, acts: [{ t: '先不要', v: '' }, { t: '確定', v: 'ok', cls: 'pri' }], on: { _change: (el) => (askNick.v = el.value) }, mount: (w) => (askNick.v = w.querySelector('#nkin').value) }); if (v !== 'ok') return ''; const n = cleanNick(askNick.v); if (n) setOpt('nick', n); return n; }
let SC = null; const cur = () => (SC?.day === today() ? SC : (SC = scenario(today())));
reg('daily', {
  title: () => '今日關鍵打席', nocash: true, team: (app) => { const S = cur(); return [S.o.a, S.o.h][S.o.side]; }, pre: (app) => { const S = cur(); app.tmp = { ...app.tmp }; for (const s of S.gs.sides) for (const id of [...s.order.map((o) => o.pid), ...s.pen, s.pitcher, ...S.gs.pit]) app.tmp[id] = S.L.players[id]; },
  html: (app) => {
    const S = cur(), o = S.o, D = X('day'), me = D[S.day], P = S.L.players, bt = P[S.gs.batter().pid], pt = P[S.gs.pitcher()], T = [o.a, o.h], bs = o.half, week = [-6, -5, -4, -3, -2, -1, 0].map((i) => { const k = today(i), d = D[k]; return `<div class="${d ? (d.w ? 'ok' : 'no') : ''}">${+k.slice(5, 7)}/${+k.slice(8)}<b>${d ? d.s : '－'}</b></div>`; }).join(''), B = TOP[S.day], sn = streak();
    return `<main class="scr"><div class="in"><p class="lead">第 ${dayNo(S.day)} 題。全臺灣今天都打同一個打席，難度固定為「職業」，每天只有一次正式機會。</p><div class="sit mt">${DIA(o.on)}<div><h3>${sitText(o)}</h3><p>目標：${o.g}</p><p>${PARKS[o.park].name}　${logo(T[0], 24)} ${o.score[0]}：${o.score[1]} ${logo(T[1], 24)}</p></div></div>
    <div class="vsr"><div><canvas data-por="${bt.id}" data-team="${T[bs]}" width="168" height="183"></canvas><b>${nm(bt)}</b><br>${ov(bt)}<br><span class="tag ${o.b ? 'y' : ''}">${o.b ? '你是打者' : '打者'}</span></div><em>對</em><div><canvas data-por="${pt.id}" data-team="${T[1 - bs]}" width="168" height="183"></canvas><b>${nm(pt)}</b><br>${ov(pt)}<br><span class="tag ${o.b ? '' : 'y'}">${o.b ? '投手' : '你是投手'}</span></div></div>
    ${me ? `<h2>你今天的成績</h2><div class="row sb2"><div><span class="bigs">${me.s}</span> 分<br><b>${me.w ? '挑戰成功' : '挑戰失敗'}</b>　${NAME[me.c] || '中途離開'}</div>${CL.signed() && !me.up ? '<button class="btn" data-a="send">送出排名</button>' : ''}</div>` : ''}
    <h2>最近七天 <small>${sn ? `連續參加 ${sn} 天` : '從今天開始累積'}</small></h2><div class="week">${week}</div>
    <h2>今天的全臺排名 ${CL.signed() ? `<button class="btn sm" data-a="nick">暱稱：${esc(nick() || '還沒取')}</button>` : ''}</h2>${!CL.signed() ? '<p class="mut">用 Google 帳號登入後，成績會列入排名。</p>' : ''}${B?.err ? `<p class="mut">${B.err}</p>` : !B?.L ? '<p class="mut">讀取中…</p>' : B.L.length ? `<ol class="rkl">${B.L.slice(0, 20).map((r, i) => `<li class="${r.id === CL.acct.uid ? 'me' : ''}"><b>${i + 1}</b><span>${esc(cleanNick(r.n) || '球迷')}</span><b>${Math.round(+r.s) || 0}</b></li>`).join('')}</ol>` : '<p class="mut">今天還沒有人上榜。</p>'}</div></main>
    <div class="foot">${me ? '<button class="btn" data-a="share">分享戰績圖</button><button class="btn pri" data-a="prac">練習這個打席</button>' : '<button class="btn pri" data-a="go1" data-s="ok">正式挑戰</button>'}</div>`; },
  enter: (app) => top(app, cur().day),
  on: { nick: async (app) => { if (await askNick()) app.render(); }, send: (app) => send(app, today(), X('day')[today()].s), prac: (app) => run(app, false), go1: async (app) => { if (await confirmBox('正式挑戰？', '開始後就算用掉今天的機會，中途離開會以 0 分計算。', '開始')) run(app, true); }, share: (app) => share(app) },
});
let PH = null;
async function run(app, real) {
  const day = today(), S = scenario(day), o = S.o, at = Date.now(); SC = S; if (real) { put('day', day, { at, s: 0, w: 0, c: '' }); rec('dy'); }
  const gm = new Scene({ title: o.t, sub: sitText(o), goal: o.g, quitText: real ? '離開會以 0 分計算，今天不能再挑戰。' : '這是練習，隨時可以再打。', judge: (m, k) => (gm.pas.length || k === 'over' ? { ...grade(o, gm.pas[0]), msg: NAME[gm.pas[0]?.code] || '' } : null) });
  const f = app.find, P = S.L.players; app.tmpL = S.L; app.find = (id) => P[id] || f.call(app, id); let r; try { r = await app.match(S.g, S.gs, { mode: 'team', side: o.side }, { game: gm, scout: false, seed: S.o.seed, diff: 1, intro: 'off', outro: 'off', autoField: false, assist: true, cut: false }); } finally { app.find = f; } PH = gm.ph || null;
  if (r?.res && real) { put('day', day, { at, s: r.res.s, w: r.res.win ? 1 : 0, c: r.res.code }); rec('mxdy', r.res.s); if (r.res.win) rec('dyw'); } SC = null; app.lob.key = ''; app.render(true); if (r?.res && !real) toast(`練習 ${r.res.s} 分　${NAME[r.res.code] || ''}`); if (r?.res && real) send(app, day, r.res.s);
}
async function share() { const S = cur(), o = S.o, me = X('day')[S.day], P = S.L.players, pid = o.b ? S.gs.batter().pid : S.gs.pitcher(), t = [o.a, o.h][o.side]; const hero = shot(P[pid], { team: t, view: 'half', w: 520, h: 650, pose: o.b ? 'stance' : 'hands', home: o.side === 1, face: me.w ? 2 : 0 }); const c = await poster({ kicker: `今日關鍵打席　第 ${dayNo(S.day)} 題`, title: sitText(o), big: me.s, rows: [['結果', NAME[me.c] || '中途離開'], ['挑戰', me.w ? '成功' : '失敗'], ['連續參加', `${streak()} 天`]], line: '你也來打打看今天的打席', photo: PH, hero, col: TEAMS[t].c1 }); shareCanvas(c, `全島開打_${S.day}`, `今日關鍵打席第 ${dayNo(S.day)} 題，我拿到 ${me.s} 分！`); }
