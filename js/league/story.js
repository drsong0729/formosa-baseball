// 生涯劇情：宿敵、隊友、記者、低潮、受傷五條線。選擇會記在 c.st.f，影響後面的發展與退休結局
import { clamp } from '../util.js';

import { TEAMS, RATE_N } from '../data.js';
import { isP, ovr } from './player.js';
import { rngOf, news } from './league.js';
import { gainXp } from './career.js';

const main = (p) => (isP(p) ? 'stu' : 'con'), men = (p) => (isP(p) ? 'men' : 'eye'), pw = (p) => (isP(p) ? 'vel' : 'pow');
const fm = (p, n) => { p.form = clamp((p.form || 0) + n, -3, 3); }, xp = (L, p, k, n) => { const u = gainXp(L, p, k, n); return `${RATE_N[k]}經驗增加${u ? '，能力提升了' : ''}。`; };
const nm = (L, id) => (L.players[id] || L.retired[id])?.name || '他', tn = (L, id) => { const t = L.players[id]?.team; return t >= 0 ? TEAMS[t].nick : ''; };
// 每段：id、線、c 出現條件、t 標題、b 內文、o 選項 [文字, 效果]
const S = [
  // ── 宿敵 ──
  { id: 'r1', a: 'riv', c: (x) => x.yr0 >= 0 && x.pick(), t: '同屆的那個人', b: (x) => `賽前採訪，記者把麥克風遞過來：「${tn(x.L, x.s.riv)}的${x.R}說，這一屆他才是最強的。你怎麼看？」`, o: [['「場上見真章。」', (x) => { x.f.riv = 1; fm(x.p, 1); x.c.fame += 3; return `你和${x.R}的名字從此綁在一起。狀態上升，人氣增加。`; }], ['「他確實很厲害，我要向他學習。」', (x) => { x.f.riv = 2; x.c.trust += 3; return `${x.R}看到報導，傳來一句：「下次別這麼客氣。」教練信任上升。`; }]] },
  { id: 'r2', a: 'riv', c: (x) => x.done('r1') && x.gap('r1', 30), t: '賭一碗牛肉麵', b: (x) => `熱身時${x.R}走過來：「今天誰表現差，誰請客。敢不敢？」`, o: [['賭了！', (x) => { x.f.bet = 1; const w = x.rng.chance(0.55); x.c.wallet += w ? 0 : -800; fm(x.p, w ? 1 : 0); return w ? `你贏了。${x.R}一臉不甘願地付了帳，還多點了一盤滷菜。` : `你輸了。${x.R}笑著說：「加麵不用錢，多吃點。」` + xp(x.L, x.p, main(x.p), 50); }], ['專心比賽，不玩這個', (x) => { x.c.trust += 2; return `${x.R}聳聳肩走開了。教練點點頭。`; }]] },
  { id: 'r3', a: 'riv', c: (x) => x.done('r2') && x.gap('r2', 60) && x.p.years >= 2, t: '他躺在病床上', b: (x) => `新聞快報：${x.R}在守備時受傷，可能要休息很久。你手上正好有他的電話。`, o: [['下班後去看他', (x) => { x.f.visit = 1; x.p.fat += 6; x.c.fame += 2; return `他沉默很久，說：「等我回來，你不准變弱。」你把這句話記在心裡。`; }], ['傳訊息要他好好養傷', (x) => { return `他回了一個大拇指。` + xp(x.L, x.p, men(x.p), 40); }], ['趁這段時間拉開差距', (x) => { x.f.cold = 1; x.p.fat += 14; return xp(x.L, x.p, pw(x.p), 90) + '你練到最後一個離開。'; }]] },
  { id: 'r4', a: 'riv', c: (x) => x.done('r3') && x.p.years >= 6, t: '十年一戰', b: (x) => `轉播單位做了專題：你和${x.R}的對決史。片尾問：「你想對他說什麼？」`, o: [['「沒有你，就沒有今天的我。」', (x) => { x.f.bond = 1; x.c.fame += 6; fm(x.p, 2); return `${x.R}在鏡頭前紅了眼眶。這段影片傳遍全臺灣。`; }], ['「我還沒打算讓他贏。」', (x) => { x.f.fire = 1; x.c.fame += 4; return xp(x.L, x.p, main(x.p), 100) + '兩隊球迷都沸騰了。'; }]] },
  // ── 隊友 ──
  { id: 'b1', a: 'bud', c: (x) => x.mate(), t: '隔壁的置物櫃', b: (x) => `${x.B}的置物櫃就在你旁邊。他遞來一瓶運動飲料：「第一年都會緊張啦。」`, o: [['「學長，晚上可以教我嗎？」', (x) => { x.f.bud = 2; x.p.fat += 8; return `${x.B}把他的筆記本借給你。` + xp(x.L, x.p, main(x.p), 60); }], ['「謝謝，我請你吃宵夜。」', (x) => { x.f.bud = 1; x.c.wallet -= 600; fm(x.p, 1); return `你們聊到店家打烊，整個人放鬆不少。`; }]] },
  { id: 'b2', a: 'bud', c: (x) => x.done('b1') && x.gap('b1', 40) && x.same(), t: `他好幾天沒說話`, b: (x) => `${x.B}連續幾場表現很差，今天一個人坐在休息室最角落。`, o: [['陪他留下來練到關燈', (x) => { x.f.help = 1; x.p.fat += 14; x.c.trust += 4; x.boost(x.s.bud, 1); return `隔天${x.B}的狀態回來了。他經過你身邊，輕輕撞了你一下肩膀。`; }], ['去跟教練說他需要休息', (x) => { x.c.trust += 2; return `教練讓他休了兩天。${x.B}後來知道是你說的，表情有點複雜。`; }], ['給他一點空間', (x) => { fm(x.p, 0); return '每個人都有自己走出來的方式。'; }]] },
  { id: 'b3', a: 'bud', c: (x) => x.done('b2') && x.gap('b2', 60) && x.p.years >= 3, t: '交易傳聞', b: (x) => `凌晨一點，${x.B}打來：「聽說我們其中一個會被交易。如果是你，你想留下嗎？」`, o: [['「我想留在這座城市。」', (x) => { x.f.loyal = 1; x.c.trust += 6; return '這句話後來傳到球團耳裡。教練信任上升。'; }], ['「去哪裡都一樣，打球就好。」', (x) => { x.f.free = 1; x.c.fame += 3; return `電話那頭笑了：「你就是這樣，才會走得遠。」`; }]] },
  { id: 'b4', a: 'bud', c: (x) => x.done('b3') && x.p.years >= 6, t: '換你遞出那瓶飲料', b: () => '新秀第一天報到，緊張到把球褲穿反。他的置物櫃，正好在你旁邊。', o: [['遞給他一瓶運動飲料', (x) => { x.f.mentor = 1; x.c.trust += 5; x.c.fame += 2; return '他眼睛發亮：「學長，晚上可以教我嗎？」你想起了某個人。'; }], ['告訴他：靠自己撐過去', (x) => { return xp(x.L, x.p, men(x.p), 60) + '職業就是這麼殘酷，你也是這樣走過來的。'; }]] },
  // ── 記者 ──
  { id: 'm1', a: 'med', c: (x) => x.p.years >= 0 && x.L.day > 25, t: '獨家專訪', b: () => '資深記者阿綾想寫一篇你的長篇報導，要跟著你三天。「真實的你，不是官方版本。」', o: [['全部開放', (x) => { x.f.open = 1; x.c.fame += 6; x.p.fat += 6; return '報導寫到你凌晨的揮棒聲，很多人因此開始支持你。'; }], ['只談棒球', (x) => { x.c.trust += 3; return '文章平實，但教練很喜歡裡面你對比賽的分析。'; }], ['婉拒', (x) => { x.p.fat = Math.max(0, x.p.fat - 10); return '你把時間留給了睡眠。體力恢復。'; }]] },
  { id: 'm2', a: 'med', c: (x) => x.done('m1') && x.gap('m1', 35), t: '被斷章取義的標題', b: () => '網路新聞標題：〈我不需要隊友〉。你明明說的是「我不需要隊友替我擔心」。', o: [['公開完整錄音', (x) => { x.f.truth = 1; x.c.fame += 3; return '真相還原，那家媒體刪文道歉。'; }], ['先跟隊友當面說清楚', (x) => { x.c.trust += 6; return '全隊笑成一團，隔天有人在你櫃子貼了那個標題。'; }], ['不回應', (x) => { x.c.fame -= 4; fm(x.p, -1); return '謠言又燒了三天，你的狀態受到影響。'; }]] },
  { id: 'm3', a: 'med', c: (x) => x.done('m2') && x.p.years >= 4, t: '阿綾的最後一篇', b: () => '阿綾要退休了。她說最後一篇想寫你，題目由你來定。', o: [['〈謝謝看台上的每一個人〉', (x) => { x.f.fans = 1; x.c.fame += 8; return '報導刊出那天，看台上多了好多寫著你名字的毛巾。'; }], ['〈還沒完〉', (x) => { x.f.fire = 1; fm(x.p, 2); return xp(x.L, x.p, main(x.p), 80) + '她說：「這才像你。」'; }]] },
  // ── 低潮（可重複）──
  { id: 's1', a: 'slp', rep: 1, c: (x) => (x.p.form || 0) <= -2 && x.gap('s1', 200), t: '怎麼打都不對', b: (x) => (isP(x.p) ? '球一離手就知道完蛋了。你已經連續好幾場找不到手感。' : '球看起來好小，棒子好重。你已經連續好幾場找不到手感。'), o: [['把動作整個拆掉重練', (x) => { x.f.grit = (x.f.grit || 0) + 1; x.p.fat += 20; const ok = x.rng.chance(0.65); fm(x.p, ok ? 4 : 1); return ok ? '某個傍晚，那個熟悉的聲音回來了。狀態大幅回升！' + xp(x.L, x.p, main(x.p), 90) : '還在摸索，但至少知道方向了。'; }], ['關機三天，回家吃飯', (x) => { x.p.fat = Math.max(0, x.p.fat - 30); fm(x.p, 2); return '媽媽什麼都沒問，只是一直夾菜。你覺得好多了。'; }], ['去找運動心理師談談', (x) => { x.c.wallet -= 6000; fm(x.p, 3); x.f.care = 1; return '原來承認自己累，也是一種勇敢。' + xp(x.L, x.p, men(x.p), 60); }]] },
  // ── 受傷（可重複）──
  { id: 'i1', a: 'inj', rep: 1, c: (x) => x.p.inj >= 5 && x.gap('i1', 120), t: '防護員搖了搖頭', b: (x) => `${x.p.injN || '身體出了狀況'}。球隊正在爭冠，教練問你：「你自己覺得呢？」`, o: [['照醫囑，完整復健', (x) => { x.f.wise = (x.f.wise || 0) + 1; x.p.fat = 0; return '你每天最早到復健室。回來的時候，身體比受傷前更好。' + xp(x.L, x.p, isP(x.p) ? 'sta' : 'spd', 70); }], ['打針硬撐，提早歸隊', (x) => { x.f.risk = (x.f.risk || 0) + 1; const bad = x.rng.chance(0.4); if (bad) { x.p.inj += 10; const k = pw(x.p); x.p.r[k] = Math.max(20, x.p.r[k] - 1); return `傷勢惡化，還要再休息更久，${RATE_N[k]}下降 1。`; } x.p.inj = Math.min(x.p.inj, 2); x.c.trust += 8; return '你一跛一跛走上場，全場起立鼓掌。教練信任大幅上升。'; }], ['用這段時間看影片研究對手', (x) => { return xp(x.L, x.p, men(x.p), 110); }]] },
];
const ctx = (L) => {
  const c = L.career, p = L.players[L.me], s = (c.st ||= { f: {}, at: {} }), rng = rngOf(L), now = L.year * 200 + L.day, x = { L, c, p, s, f: s.f, rng, yr0: p.years ?? 0, done: (k) => s.at[k] != null, gap: (k, n) => s.at[k] == null || now - s.at[k] >= n, now };
  const alive = (id) => L.players[id] && L.players[id].team >= 0; x.pick = () => { if (!alive(s.riv)) { const C = Object.values(L.players).filter((q) => q.id !== p.id && q.team >= 0 && q.team !== p.team && Math.abs(q.age - p.age) <= 2 && Math.abs((q.years ?? 0) - (p.years ?? 0)) <= 2 && ovr(q) >= ovr(p) - 6); if (!C.length) return false; s.riv = C.sort((a, b) => isP(b) !== isP(p) ? 1 : isP(a) !== isP(p) ? -1 : ovr(b) - ovr(a))[0].id; } return true; };
  x.mate = () => { if (!alive(s.bud)) { const C = Object.values(L.players).filter((q) => q.id !== p.id && q.team === p.team && q.age >= p.age + 3 && q.age < 33 && isP(q) === isP(p)); if (!C.length) return false; s.bud = rng.pick(C).id; } return true; }; x.same = () => L.players[s.bud]?.team === p.team; x.boost = (id, n) => { const q = L.players[id]; if (q) q.form = clamp((q.form || 0) + n, -3, 3); }; x.R = s.riv != null ? nm(L, s.riv) : '他'; x.B = s.bud != null ? nm(L, s.bud) : '他'; return x;
};
// 回傳這次要發生的劇情（格式和一般事件相同）；沒有就 null
export function rollStory(L) {
  const c = L.career, p = L.players[L.me]; if (!c || !p || p.team < 0) return null; const x = ctx(L), s = x.s; if (s.last != null && x.now - s.last < 11) return null; const hot = S.filter((q) => q.rep && x.gap(q.id, 40) && q.c(x)); if (!hot.length && !x.rng.chance(0.45)) return null;
  const P = hot.length ? hot : S.filter((q) => !q.rep && !x.done(q.id) && q.c(x)); if (!P.length) return null; const q = x.rng.pick(P); s.at[q.id] = s.last = x.now; const y = ctx(L); return { id: q.id, story: q.a, who: q.a === 'riv' ? s.riv : q.a === 'bud' && q.id !== 'b4' ? s.bud : null, t: q.t, b: typeof q.b === 'function' ? q.b(y) : q.b, o: q.o.map(([t, f], i) => [t, () => { const r = f(y); (s.log ||= []).push({ y: L.year, t: q.t, o: t, i }); if (q.id === 'r4' || q.id === 'm3') news(L, q.id === 'r4' ? `${p.name}與${y.R}的十年對決專題播出，引發熱議。` : `資深記者封筆之作，主角是${p.name}。`, { pid: p.id, t: p.team, big: 1 }); return r; }]) };
}
export const ARC = { riv: '宿敵', bud: '隊友', med: '記者', slp: '低潮', inj: '傷病' };
// 退休結局：依一路的選擇與成績
export function ending(L) {
  const p = L.players[L.me], c = L.career, f = c.st?.f || {}, s = c.st || {}, aw = (p.aw || []).length, ch = (p.aw || []).filter((a) => a.k === 'CH').length, great = aw >= 6 || (p.war || 0) >= 40, tm = p.trail?.length || 0, R = s.riv != null ? nm(L, s.riv) : null, B = s.bud != null ? nm(L, s.bud) : null;
  if (f.bond && f.visit && R) return { e: '一生的對手', d: `引退賽第一球，${R}從對面休息室走出來，向你深深一鞠躬。兩隊球迷第一次為同一個人唱起應援曲。賽後你們去吃了那碗牛肉麵，這次誰也沒有賭。` };
  if (f.mentor && f.help) return { e: '休息室的燈塔', d: `引退儀式上，八個年輕球員捧著運動飲料站成一排。${B ? B + '在台下偷偷擦眼淚。' : ''}你教過的人，會繼續把這件事傳下去。` };
  if (f.loyal && !tm && (p.years || 0) >= 8) return { e: '一座城市的英雄', d: '你只穿過一種顏色的球衣。球場外的早餐店老闆在門口貼了公告：今天免費，因為他要去看你最後一場比賽。' };
  if (great && ch) return { e: '王朝的主角', d: `${ch} 枚冠軍戒指，${aw} 座獎項。記分板打出你的全部數字，花了整整兩分鐘。` };
  if (f.fans) return { e: '屬於看台的球星', d: '你繞場一圈花了一個小時，因為每個人都想跟你擊掌。你一個都沒有漏掉。' }; if (f.cold && f.fire) return { e: '孤高的強者', d: '沒有太多擁抱，只有掌聲。你把手套放在球場中央，頭也不回地走進通道。那個背影成了海報。' };
  if ((f.grit || 0) >= 2 || (f.risk || 0) >= 2) return { e: '打不倒的人', d: '低潮、傷痛、質疑，你都走過。最後一個打席，全場站著看完。有人舉起牌子寫著：謝謝你沒有放棄。' };
  if (tm >= 2 || f.free) return { e: '四海為家', d: '最後一場比賽，看台上出現好幾種顏色的球衣，背號都是你的。' }; if ((p.years || 0) <= 4) return { e: '短暫的煙火', d: '時間不長，但你曾經站在那裡。國小棒球隊的孩子，還記得你教的第一課。' }; return { e: '好好說再見', d: '沒有驚天動地，只有一場又一場認真的比賽。你關上置物櫃，對空蕩蕩的休息室說了聲謝謝。' };
}
// ── 傳承：退休時留下一項天賦，之後的新球員可以繼承 ──
export const TAL = {
  con: { n: '巧手', d: '打擊技巧 +7', k: { con: 7 } }, pow: { n: '重砲血統', d: '力量 +7', k: { pow: 7 } }, eye: { n: '鷹眼', d: '選球 +9', k: { eye: 9 } }, spd: { n: '飛毛腿', d: '速度 +9', k: { spd: 9 } }, fld: { n: '黃金手套', d: '守備 +6、傳球 +4', k: { fld: 6, arm: 4 } },
  vel: { n: '火球', d: '球速 +7', k: { vel: 7 } }, ctl: { n: '精準', d: '控球 +7', k: { ctl: 7 } }, stu: { n: '魔球', d: '變化球 +7', k: { stu: 7 } }, men: { n: '大心臟', d: '抗壓 +12', k: { men: 12, eye: 3 } }, sta: { n: '鐵臂', d: '體力 +10', k: { sta: 10 } },
};
export const talOf = (p) => { const K = Object.keys(TAL).filter((k) => p.r?.[k] != null || p.peak?.[k] != null); return K.sort((a, b) => ((p.r || p.peak)[b] || 0) - ((p.r || p.peak)[a] || 0)).slice(0, 3); };
export function inherit(p, h) { const T = TAL[h?.k]; if (!T) return; let used = 0; for (const k in T.k) if (p.r[k] != null) { p.r[k] = Math.min(90, p.r[k] + T.k[k]); used = 1; } if (!used) { const k = isP(p) ? 'men' : 'con'; p.r[k] = Math.min(90, p.r[k] + 5); } p.pot = Math.min(97, (p.pot || 85) + 2); p.heir = { n: h.n, k: h.k }; }
