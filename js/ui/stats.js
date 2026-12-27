// 數據表：球員卡的進階／基礎／PR 值，與全聯盟數據榜
import { modal } from './kit.js';
import { TEAMS } from '../data.js';
import { esc, logo, nm, isP, ipOf, cvl } from './fmt.js';
import { career } from '../league/player.js';
import { seasonWar } from '../league/awards.js';
import { env, batAdv, pitAdv, careerAdv, percentiles, BC, PC, HOW } from '../league/adv.js';
import { qualPA, qualIP } from '../league/league.js';

const n0 = (v) => v || 0;
const BB = [['g', '出賽', 'G'], ['pa', '打席', 'PA'], ['ab', '打數', 'AB'], ['r', '得分', 'R'], ['h', '安打', 'H'], ['d', '二壘安打', '2B'], ['t', '三壘安打', '3B'], ['hr', '全壘打', 'HR'], ['rbi', '打點', 'RBI'], ['bb', '四壞', 'BB'], ['hbp', '觸身', 'HBP'], ['so', '三振', 'SO'], ['sh', '犧短', 'SH'], ['sf', '犧飛', 'SF'], ['gdp', '雙殺打', 'GDP'], ['sb', '盜壘', 'SB'], ['cs', '盜壘刺', 'CS']].map(([k, n, e]) => [k, n, e, n0]);
const PB = [['g', '出賽', 'G'], ['gs', '先發', 'GS'], ['w', '勝', 'W'], ['l', '敗', 'L'], ['sv', '救援', 'SV'], ['hld', '中繼', 'HLD'], ['o', '局數', 'IP', (v) => ipOf(v || 0)], ['bf', '面對打者', 'BF'], ['np', '投球數', 'NP'], ['h', '被安打', 'H'], ['hr', '被全壘打', 'HR'], ['bb', '四壞', 'BB'], ['hbp', '觸身', 'HBP'], ['so', '三振', 'SO'], ['r', '失分', 'R'], ['er', '責失', 'ER'], ['qs', '優質先發', 'QS'], ['cg', '完投', 'CG'], ['sho', '完封', 'SHO']].map(([k, n, e, f]) => [k, n, e, f || n0]);
const th = (c, x = '') => `<th ${x}><span class="thz">${c[1]}</span><span class="the">${c[2]}</span></th>`;
const war = (v) => `<td class="num">${v == null ? '-' : (+v).toFixed(1)}</td>`;
const TBS = [['adv', '進階數據'], ['std', '基礎數據'], ['pr', 'PR 值']];

export function statHtml(app, p, tab) {
  const L = app.L, P = isP(p) || p.pos === 'P', act = !p.retired && p.b, H = (p.hist || []).filter((h) => (P ? h.p : h.b)), cur = act && (P ? p.p?.o : p.b.pa) ? { y: L.year, t: p.team, b: p.b, p: p.p, w: seasonWar(L, p), me: 1 } : null, rows = [...(cur ? [cur] : []), ...H.slice().reverse()];
  const head = `<h2>成績 <small><button class="lk" data-a="how">這些數據怎麼算</button></small></h2><div class="tabs">${TBS.map(([k, n]) => `<button data-a="st" data-v="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  if (tab === 'pr') { const X = percentiles(L, p); return head + (X ? `<p class="mut">和本季有足夠${P ? '投球局數' : '打席'}的球員相比，贏過百分之幾；50 是中間，越高越好。</p><div class="prt">${X.map((x) => `<div><span class="k">${x.n}<small>${x.en}</small></span><span class="v num">${x.v}</span><span class="b" role="img" aria-label="${x.n}贏過 ${x.pr}% 的球員"><i style="width:${x.pr}%;background:${x.pr >= 80 ? '#C2185B' : x.pr >= 60 ? '#D96A00' : x.pr >= 40 ? '#1F6FB5' : '#7A8794'}"></i></span><b class="num">${x.pr}</b></div>`).join('')}</div>` : `<p class="empty">${p.retired ? '退休球員沒有本季的 PR 值。' : `本季${P ? '局數' : '打席'}還不夠，再多打幾場就會出現。`}</p>`); }
  if (!rows.length && !p.c) return head + '<p class="empty">還沒有一軍成績。</p>'; const { T, A } = careerAdv(L, p), C = tab === 'adv' ? (P ? PC : BC) : P ? PB : BB, tw = rows.reduce((s, h) => s + (h.w || 0), 0), pre = tab === 'adv' ? `<th><span class="thz">${P ? '局數' : '打席'}</span><span class="the">${P ? 'IP' : 'PA'}</span></th>` : '';
  const line = (h, y, S, X, w, cls) => `<tr class="${cls}"><td>${y}</td><td class="l">${h && h.t >= 0 ? TEAMS[h.t].nick : ''}</td>${pre ? `<td class="num">${P ? ipOf(S.o || 0) : S.pa || 0}</td>` : ''}${C.map((c) => `<td class="num">${c[3](X[c[0]])}</td>`).join('')}${war(w)}</tr>`;
  const adv = (h) => (P ? pitAdv(h.p, env(L, h.y)) : batAdv(h.b, env(L, h.y))), f = act ? p.f : null, ch = f ? f.po + f.a + f.e : 0;
  return `${head}<div class="tw"><table class="tb st"><thead><tr><th>年度</th><th class="l">球隊</th>${pre}${C.map((c) => th(c)).join('')}<th><span class="thz">勝場貢獻</span><span class="the">WAR</span></th></tr></thead><tbody>${rows.map((h) => line(h, h.y, P ? h.p : h.b, tab === 'adv' ? adv(h) : P ? h.p : h.b, h.w, h.me ? 'me' : '')).join('')}${line(null, '生涯', T, tab === 'adv' ? A : T, p.retired ? p.war : tw, 'sum')}</tbody></table></div>${ch >= 5 ? `<p class="mut" style="margin-top:8px">本季守備：守備率 ${((f.po + f.a) / ch).toFixed(3).replace(/^0/, '')}，刺殺 ${f.po}、助殺 ${f.a}、失誤 ${f.e}、參與雙殺 ${f.dp}</p>` : ''}`;
}
export const howBox = () => modal({ title: '數據怎麼算', html: `<p class="mut">公式採國際通用的公開算法，聯盟平均用這個聯盟當季的實際成績計算，沒有做球場校正。</p><dl class="how">${HOW.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`, acts: [{ t: '知道了', v: 'ok', cls: 'pri' }] });

// 全聯盟數據榜：點欄位名稱排序
export function board(app, q) {
  const L = app.L, P = q.sp === 'p', adv = q.sv !== 'std', C = adv ? (P ? PC : BC) : P ? PB : BB, e = env(L, L.year), key = C.some((c) => c[0] === q.sk) || q.sk === 'war' ? q.sk : adv ? (P ? 'era' : 'wrcp') : P ? 'so' : 'h', col = C.find((c) => c[0] === key), asc = q.rev ? !col?.[4] : !!col?.[4];
  const all = Object.values(L.players).filter((p) => p.team >= 0 && isP(p) === P && (P ? p.p?.o : p.b.pa) && (q.tm == null || p.team === q.tm)), ok = q.all ? all : all.filter((p) => (P ? qualIP(L, p) : qualPA(L, p)));
  const R = ok.map((p) => { const s = P ? p.p : p.b, X = adv ? (P ? pitAdv(s, e) : batAdv(s, e)) : s, w = seasonWar(L, p); return { p, s, X, w, v: key === 'war' ? w : X[key] }; }).filter((r) => r.v != null).sort((a, b) => (asc ? a.v - b.v : b.v - a.v)).slice(0, 80);
  const seg = (k, X) => `<div class="seg">${X.map(([v, t]) => `<button data-a="sq" data-k="${k}" data-v="${v}" class="${String(q[k] ?? '') === String(v) || (k === 'sp' && !q.sp && v === 'b') || (k === 'sv' && !q.sv && v === 'adv') ? 'on' : ''}">${t}</button>`).join('')}</div>`, h = (c) => `<th class="so ${key === c[0] ? 'on' : ''}" aria-sort="${key === c[0] ? (asc ? 'ascending' : 'descending') : 'none'}"><button data-a="sk" data-v="${c[0]}"><span class="thz">${c[1]}</span><span class="the">${c[2]}</span></button></th>`;
  return `<div class="row">${seg('sp', [['b', '打者'], ['p', '投手']])}${seg('sv', [['adv', '進階'], ['std', '基礎']])}${seg('all', [['', '達標球員'], [1, '全部']])}<button class="lk" data-a="how">這些數據怎麼算</button></div><div class="row mt">${[null, 0, 1, 2, 3, 4, 5].map((t) => `<button class="opt ${(q.tm ?? null) === t ? 'on' : ''}" style="${t == null ? '' : cvl(t)};padding:5px ${t == null ? 14 : 5}px" data-a="sq" data-k="tm" data-v="${t ?? ''}" aria-label="${t == null ? '全聯盟' : TEAMS[t].full}">${t == null ? '<b>全聯盟</b>' : logo(t, 34)}</button>`).join('')}</div>${R.length ? `<div class="tw mt"><table class="tb st"><thead><tr><th>名次</th><th class="l">球員</th><th><span class="thz">${P ? '局數' : '打席'}</span><span class="the">${P ? 'IP' : 'PA'}</span></th>${C.filter((c) => adv || (c[0] !== 'pa' && c[0] !== 'o')).map(h).join('')}${h(['war', '勝場貢獻', 'WAR'])}</tr></thead><tbody>${R.map((r, i) => `<tr data-a="pl" data-v="${r.p.id}" class="${r.p.id === L.me ? 'me' : ''}"><td class="num">${i + 1}</td><td class="l"><span class="nmx">${logo(r.p.team, 24)}<b>${nm(r.p)}</b></span></td><td class="num">${P ? ipOf(r.s.o) : r.s.pa}</td>${C.filter((c) => adv || (c[0] !== 'pa' && c[0] !== 'o')).map((c) => `<td class="num ${key === c[0] ? 'hi' : ''}">${c[3](r.X[c[0]])}</td>`).join('')}<td class="num ${key === 'war' ? 'hi' : ''}">${r.w.toFixed(1)}</td></tr>`).join('')}</tbody></table></div>` : `<p class="empty">還沒有球員達到${P ? '規定局數' : '規定打席'}，切到「全部」可以先看所有人。</p>`}`;
}
void career;
