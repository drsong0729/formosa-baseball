// 球員生涯模式：創角、賽後成長、任務、裝備、代言、事件、退休
import { clamp, ntd } from '../util.js';
import { TEAMS, RATE_N } from '../data.js';
import { createPlayer, ovr, isP, career, fairSalary } from './player.js';
import { rngOf, news, dirty, refreshTeam, scale, hooks } from './league.js';
import { staffSkill } from './staff.js';
import { attrsOf, ageF } from './training.js';
import { doRetire } from './offseason.js';

export const TYPES_H = {
  all: { n: '全能型', d: '各項能力平均，沒有明顯弱點', m: { con: 2, pow: 2, eye: 2, spd: 2, fld: 2, arm: 2 } },
  con: { n: '巧打型', d: '打擊技巧與選球出色，安打製造機', m: { con: 11, eye: 7, pow: -7, spd: 2 } },
  pow: { n: '強打型', d: '一棒就能改變比分，但容易揮空', m: { pow: 14, con: -2, spd: -6, arm: 3, eye: -1 } },
  spd: { n: '速度型', d: '內野安打、盜壘與大範圍守備', m: { spd: 14, con: 3, pow: -9, fld: 5 } },
  fld: { n: '守備型', d: '守備與傳球一流，靠手套站穩一軍', m: { fld: 13, arm: 9, con: -2, pow: -5, lead: 8 } },
};
export const TYPES_P = {
  vel: { n: '本格派', d: '用快速直球正面壓制打者', m: { vel: 11, stu: 3, ctl: -6 } },
  ctl: { n: '控球派', d: '精準走邊邊角角，很少保送', m: { ctl: 12, men: 4, vel: -6 } },
  stu: { n: '變化球派', d: '變化球尾勁犀利，三振能力強', m: { stu: 11, vel: -2, ctl: -1 } },
  sta: { n: '鐵臂型', d: '耐投、抗壓，可以一路投到最後', m: { sta: 14, men: 8, vel: -3 } },
};
export function buildRookie(L, s) {
  const rng = rngOf(L), P = s.pos === 'P', T = (P ? TYPES_P : TYPES_H)[s.type] || (P ? TYPES_P.vel : TYPES_H.all);
  const p = createPlayer(rng, { pos: s.pos, role: P ? s.role || 'SP' : undefined, age: s.age || 18, origin: s.origin || 'HS', years: 0, lvl: -7, sd: 0.01, name: s.name, look: s.look, roster: 1 });
  for (const k in p.r) p.r[k] = clamp(Math.round(p.r[k] * 0.3 + baseOf(s, k) * 0.7 + (T.m[k] || 0) + (s.pts?.[k] || 0)), 15, 85);
  p.bats = s.bats || 'R'; p.throws = s.throws || 'R'; p.wantNum = s.num; p.num = s.num; p.user = 1; p.custom = 1; p.type = s.type; p.team = -1; p.school = s.school || '左營高中'; p.nick = s.nick || '';
  p.pos2 = s.pos2 || p.pos2 || [];
  if (P && s.pit?.length) p.pit = s.pit.map((t, i) => ({ t, lv: clamp(Math.round((i ? p.r.stu : (p.r.vel + p.r.stu) / 2) + 2 - i * 3), 20, 80) }));
  p.pot = clamp(Math.round(88 + rng.n(0, 3)), 82, 96);
  return p;
}
const BASE = { C: { con: 43, pow: 43, eye: 44, spd: 32, fld: 53, arm: 58, lead: 50 }, '1B': { con: 50, pow: 53, eye: 47, spd: 32, fld: 46, arm: 40 }, '2B': { con: 49, pow: 37, eye: 47, spd: 55, fld: 54, arm: 46 }, '3B': { con: 48, pow: 50, eye: 45, spd: 43, fld: 50, arm: 56 }, SS: { con: 46, pow: 40, eye: 44, spd: 57, fld: 58, arm: 58 }, LF: { con: 50, pow: 49, eye: 46, spd: 50, fld: 46, arm: 47 }, CF: { con: 48, pow: 41, eye: 46, spd: 65, fld: 56, arm: 51 }, RF: { con: 49, pow: 51, eye: 45, spd: 52, fld: 49, arm: 61 }, DH: { con: 53, pow: 58, eye: 49, spd: 32, fld: 32, arm: 38 }, P: { vel: 50, ctl: 48, stu: 49, sta: 58, men: 47, fld: 46 } };
const baseOf = (s, k) => (s.pos === 'P' && s.role !== 'SP' ? { vel: 55, ctl: 46, stu: 51, sta: 34, men: 50, fld: 46 }[k] : BASE[s.pos][k]) ?? 10;

export function startCareer(L, spec, heir = null) {
  const p = buildRookie(L, spec); if (heir) heir.fn(p, heir);
  L.mode = 'career'; L.me = p.id; L.pool.push(p);
  L.career = newCareerState(); if (heir?.coach) L.career.mentor = heir.n;
  return p;
}
export const newCareerState = () => ({ wallet: 80000, fp: 3, trust: 40, fame: 5, gear: { a: 0, b: 0, c: 0, d: 0 }, staff: { coach: 0, diet: 0, agent: 0 }, log: [], ms: {}, auto: false, endorse: 0, reqTrade: null, quest: null, ev: null, evd: -20, tr: 0 });

export const xpNeed = (r) => Math.round(60 + Math.max(0, r - 40) * 3.2 + Math.max(0, r - 70) * 6);
export const fpCost = (r) => (r < 50 ? 1 : r < 65 ? 2 : r < 80 ? 3 : r < 90 ? 5 : 8);
export function gainXp(L, p, k, v) {
  p.cx ||= {}; p.cx[k] = (p.cx[k] || 0) + v; let up = 0;
  while (p.cx[k] >= xpNeed(p.r[k]) && p.r[k] < 99) { p.cx[k] -= xpNeed(p.r[k]); p.r[k]++; up++; }
  if (p.r[k] >= 99) p.cx[k] = 0;
  p.pot = Math.max(p.pot, ovr(p)); return up;
}
export function spendFp(L, k) { const p = L.players[L.me] || L.pool.find((x) => x.id === L.me), c = fpCost(p.r[k]); if (L.career.fp < c || p.r[k] >= 99) return false; L.career.fp -= c; p.r[k]++; p.pot = Math.max(p.pot, ovr(p)); return true; }

// 訓練一次。回傳 {k, v, up, res}
export const TRAIN_FAT = 24;
export function trainOnce(L, k, { hard = false } = {}) {
  const p = L.players[L.me], c = L.career, rng = rngOf(L);
  const coach = staffSkill(L, p.team, { con: 'hit', pow: 'hit', eye: 'hit', spd: 'run', fld: 'fld', arm: 'fld', lead: 'fld', vel: 'pit', ctl: 'pit', stu: 'pit', sta: 'con', men: 'mgr' }[k]);
  const res = rng.wpick(['大成功', '成功', '普通', '不順'], [1.2 + c.staff.coach * 0.6 + p.form * 0.12, 5, 3, p.fat > 60 ? 4 : 0.7]);
  const m = { 大成功: 2, 成功: 1.15, 普通: 0.8, 不順: 0.3 }[res];
  const v = Math.round(62 * m * (0.7 + coach / 170) * (1 + c.staff.coach * 0.22) * (0.75 + ageF(p.age) * 0.3) * (hard ? 1.45 : 1) * (c.mentor ? 1.12 : 1) * (1 + 0.08 * ((L.teams[p.team]?.fac.train || 1) - 1)));
  const up = gainXp(L, p, k, v);
  if (isP(p) && p.pit && (k === 'stu' || k === 'ctl') && rng.chance(0.4)) { const x = p.pit.slice().sort((a, b) => a.lv - b.lv)[0]; x.lv = Math.min(99, x.lv + 1); }
  p.fat = clamp(p.fat + TRAIN_FAT * (hard ? 1.5 : 1), 0, 120); c.tr++;
  let hurt = false; if (p.fat > 88 && rng.chance(0.09)) { p.inj = rng.i(4, 12); p.injN = '訓練過度拉傷'; hurt = true; }
  return { k, v, up, res, hurt };
}
export function restOnce(L) { const p = L.players[L.me]; p.fat = Math.max(0, p.fat - 34); if (p.form < 0) p.form++; return true; }

// 賽前任務
const QH = [
  ['hit1', '敲出至少 1 支安打', 1, 8000, (b) => b.h >= 1], ['hit2', '單場 2 安打以上', 2, 20000, (b) => b.h >= 2], ['ob2', '上壘 2 次以上', 1, 12000, (b) => b.h + b.bb + b.hbp >= 2],
  ['rbi', '貢獻打點', 1, 15000, (b) => b.rbi >= 1], ['hr', '擊出全壘打', 3, 40000, (b) => b.hr >= 1], ['xbh', '擊出長打', 2, 25000, (b) => b.d + b.t + b.hr >= 1],
  ['sb', '盜壘成功', 2, 20000, (b) => b.sb >= 1], ['nok', '整場不吞三振', 1, 10000, (b) => b.so === 0 && b.pa >= 2], ['run', '跑回 1 分', 1, 12000, (b) => b.r >= 1], ['noe', '零失誤且敲出安打', 1, 10000, (b, p, f) => f.e === 0 && b.h >= 1],
];
const QP = [
  ['qs', '投出優質先發', 2, 40000, (b, p) => p.qs === 1, 'SP'], ['k5', '送出 5 次三振', 2, 25000, (b, p) => p.so >= 5, 'SP'], ['bb1', '保送不超過 1 次', 1, 15000, (b, p) => p.bb <= 1 && p.o >= 3, 'SP'], ['win', '拿下勝投', 2, 40000, (b, p) => p.w === 1, 'SP'], ['ip5', '投滿 5 局', 1, 20000, (b, p) => p.o >= 15, 'SP'],
  ['zero', '出賽無失分', 1, 15000, (b, p) => p.r === 0 && p.o >= 1, 'RP'], ['k1', '至少 1 次三振', 1, 10000, (b, p) => p.so >= 1, 'RP'], ['nobb', '沒有保送', 1, 10000, (b, p) => p.bb === 0 && p.o >= 1, 'RP'], ['sv', '拿到救援或中繼', 2, 25000, (b, p) => p.sv + p.hld >= 1, 'RP'],
];
export function rollQuest(L) {
  const p = L.players[L.me], rng = rngOf(L), pool = isP(p) ? QP.filter((q) => (q[5] === 'SP') === (p.role === 'SP')) : QH.filter((q) => q[0] !== 'sb' || p.r.spd > 55).filter((q) => q[0] !== 'hr' || p.r.pow > 45);
  const q = rng.wpick(pool, (x) => 3 / x[2]); L.career.quest = q[0]; return questInfo(q[0]);
}
export const questInfo = (id) => { const q = [...QH, ...QP].find((x) => x[0] === id); return q && { id, text: q[1], fp: q[2], cash: q[3], ok: q[4] }; };

const MS_H = [['h', 1, '生涯首支安打'], ['hr', 1, '生涯首支全壘打'], ['h', 100, '生涯 100 安'], ['h', 300, '生涯 300 安'], ['h', 500, '生涯 500 安'], ['h', 1000, '生涯千安'], ['h', 1500, '生涯 1500 安'], ['hr', 50, '生涯 50 轟'], ['hr', 100, '生涯 100 轟'], ['hr', 200, '生涯 200 轟'], ['rbi', 100, '生涯百打點'], ['rbi', 500, '生涯 500 打點'], ['sb', 50, '生涯 50 盜'], ['sb', 100, '生涯百盜']];
const MS_P = [['w', 1, '生涯首勝'], ['so', 100, '生涯百次三振'], ['so', 500, '生涯 500 次三振'], ['so', 1000, '生涯千 K'], ['w', 50, '生涯 50 勝'], ['w', 100, '生涯百勝'], ['sv', 1, '生涯首次救援成功'], ['sv', 50, '生涯 50 救援'], ['sv', 100, '生涯百救援'], ['hld', 50, '生涯 50 中繼']];

export function careerAfterGame(L, g, gs) {
  const p = L.players[L.me], c = L.career, bx = gs.box[L.me], out = { xp: [], fp: 0, cash: 0, ms: [], trust: 0, fame: 0, quest: null, played: !!bx };
  if (!p || !bx) return out;
  const { b, p: s, f } = bx, sc = Math.pow(scale(L) / 2, 0.8), X = {}, add = (k, v) => { X[k] = (X[k] || 0) + v; };
  const win = gs.result?.win >= 0 && [g.a, g.h][gs.result.win] === p.team;
  if (!isP(p)) {
    add('con', b.pa * 3 + b.h * 15); add('pow', b.pa * 1.5 + b.d * 12 + b.t * 14 + b.hr * 36 + b.rbi * 5); add('eye', b.pa * 2.5 + b.bb * 18 - b.so * 1); add('spd', 5 + b.sb * 26 + b.t * 14 + b.r * 4);
    add('fld', 7 + (f.po + f.a) * 4 + f.hi * 20 - f.e * 4); add('arm', 4 + f.a * 6); if (p.pos === 'C') add('lead', 9 + (gs.score[g.a === p.team ? 1 : 0] <= 2 ? 14 : 0));
    out.trust = b.h * 1.2 + b.hr * 2 + b.rbi * 0.9 + b.bb * 0.4 - b.so * 0.35 - f.e * 1.6 - (b.pa >= 4 && b.h === 0 ? 1.6 : 0) + (win ? 0.5 : 0);
    out.fame = b.hr * 1 + b.h * 0.2 + b.rbi * 0.2 + f.hi * 0.7;
  } else {
    add('vel', 3 + s.so * 4.5 + s.o * 1); add('ctl', 4 + s.o * 2.4 - s.bb * 3); add('stu', 3 + s.so * 7 + s.o * 0.9); add('sta', 3 + s.np * 0.42); add('men', 5 + (s.r === 0 ? 12 : 0) + s.w * 12 + s.sv * 14 + s.hld * 9); add('fld', 3 + f.a * 6);
    out.trust = s.o * 0.24 + s.so * 0.25 - s.er * 1.5 - s.bb * 0.35 + s.w * 2 + s.sv * 1.8 + s.hld * 1.2 - s.l * 1;
    out.fame = s.so * 0.12 + s.w * 0.8 + s.sv * 0.7 + (s.sho ? 5 : 0);
    if (s.o >= 9 && p.pit) { const x = rngOf(L).pick(p.pit); x.lv = Math.min(99, x.lv + 1); }
  }
  for (const k in X) { const v = Math.round(Math.max(1, X[k]) * sc * (0.8 + ageF(p.age) * 0.24)); const up = gainXp(L, p, k, v); out.xp.push({ k, v, up }); }
  const q = questInfo(c.quest);
  if (q) { const ok = q.ok(b, s, f); out.quest = { ...q, done: ok }; if (ok) { out.fp += q.fp; out.cash += q.cash; } }
  c.quest = null;
  if (gs.result?.mvp === p.id) { out.mvp = true; out.fp += 2; out.cash += 10000; out.fame += 1.5; out.trust += 2; }
  c.trust = clamp(c.trust + out.trust, 0, 100); c.fame = clamp(c.fame + out.fame * Math.sqrt(scale(L) / 2), 0, 100);
  const cr = career(p);
  for (const [k, n, t] of isP(p) ? MS_P : MS_H) { const v = isP(p) ? cr.p[k] : cr.b[k], id = k + n; if (!c.ms[id] && v >= n) { c.ms[id] = L.year; out.ms.push(t); const cash = n === 1 ? 20000 : Math.min(500000, n * 600); out.cash += cash; out.fp += n === 1 ? 1 : 3; news(L, `${TEAMS[p.team].nick}${p.name}達成${t}！`, { pid: p.id, t: p.team, big: n >= 100 ? 1 : 0 }); } }
  c.fp += out.fp; c.wallet += out.cash; if (out.cash) logCash(L, '比賽獎金', out.cash);
  return out;
}
export function logCash(L, what, amt) { L.career.log.unshift({ y: L.year, d: L.day, what, amt }); if (L.career.log.length > 60) L.career.log.length = 60; }

// 裝備與個人團隊
export const GEAR_COST = [50000, 150000, 400000, 900000, 1800000];
export const gearDef = (p) => (isP(p) ? { a: { n: '客製釘鞋', k: ['ctl'] }, b: { n: '投手手套', k: ['fld', 'men'] }, c: { n: '數據追蹤服務', k: ['stu'] }, d: { n: '肌力與護臂', k: ['vel', 'sta'] } } : { a: { n: '楓木球棒', k: ['con', 'pow'] }, b: { n: '守備手套', k: ['fld', 'arm'] }, c: { n: '輕量釘鞋', k: ['spd'] }, d: { n: '動態視力訓練', k: ['eye'] } });
export function buyGear(L, k) {
  const c = L.career, p = L.players[L.me], lv = c.gear[k], cost = GEAR_COST[lv]; if (cost == null || c.wallet < cost) return false;
  c.wallet -= cost; c.gear[k]++; logCash(L, `購買${gearDef(p)[k].n} Lv${lv + 1}`, -cost);
  for (const a of gearDef(p)[k].k) if (p.r[a] != null) p.r[a] = Math.min(99, p.r[a] + (gearDef(p)[k].k.length > 1 ? 1 : 2)); p.pot = Math.max(p.pot, ovr(p)); return true;
}
export const STAFF_DEF = { coach: { n: '私人教練', d: '訓練效果 +22%，大成功機率上升', cost: 60000 }, diet: { n: '營養師與防護員', d: '每天多恢復體力，較不容易受傷', cost: 40000 }, agent: { n: '經紀人', d: '談到更好的合約與代言', cost: 40000 } };
export function toggleStaff(L, k) { const c = L.career; c.staff[k] = c.staff[k] ? 0 : 1; }
export function careerMonth(L) { const c = L.career; if (!c) return; let s = 0; for (const k in c.staff) if (c.staff[k]) s += STAFF_DEF[k].cost; if (s) { c.wallet -= s; logCash(L, '個人團隊月費', -s); if (c.wallet < 0) { for (const k in c.staff) c.staff[k] = 0; c.wallet = Math.max(c.wallet, 0); } } }

// 隨機事件（附選項）
export const EVENTS = [
  { id: 'fan', t: '粉絲在球場外等你簽名', b: '練球結束已經很晚，門口還有二十幾位球迷拿著球衣。', o: [['一個一個簽完', (L, p, c) => { c.fame += 3; p.fat += 8; return '人氣上升，但多消耗了一點體力。'; }], ['揮手致意後回家休息', (L, p) => { p.fat = Math.max(0, p.fat - 12); return '好好睡了一覺，體力恢復。'; }]] },
  { id: 'night', t: '學長揪你加練', b: '「晚上再多揮兩百下，敢不敢？」', o: [['跟上去', (L, p) => { const k = isP(p) ? 'stu' : 'con'; gainXp(L, p, k, 70); p.fat += 16; return `${RATE_N[k]}經驗增加。`; }], ['婉拒，照自己的步調', (L, p, c) => { c.trust = Math.max(0, c.trust - 1); return '沒關係，明天再拚。'; }]] },
  { id: 'media', t: '賽後記者會', b: '記者問：「球隊最近打線低迷，你怎麼看？」', o: [['「我會先把自己做好。」', (L, p, c) => { c.trust += 4; return '總教練很欣賞你的態度。'; }], ['「看我明天表演。」', (L, p, c) => { c.fame += 4; c.trust -= 2; return '話題性十足，社群轉翻了。'; }]] },
  { id: 'ad', t: '廠商邀約拍廣告', b: '家鄉的手搖飲品牌想找你拍一支短片。', o: [['接下來', (L, p, c) => { const a = Math.round((60000 + c.fame * 6000) / 1000) * 1000; c.wallet += a; logCash(L, '廣告酬勞', a); p.fat += 10; return `入帳 ${ntd(a)}，拍攝有點累。`; }], ['球季中專心打球', (L, p, c) => { c.trust += 2; return '教練團點點頭。'; }]] },
  { id: 'kid', t: '回母校指導學弟', b: '國小棒球隊教練邀你回去帶一堂課。', o: [['帶著手套去', (L, p, c) => { c.fame += 2; gainXp(L, p, 'fld', 40); return '教學相長，守備基本動作又更扎實。'; }], ['寄一箱新球過去', (L, p, c) => { c.wallet -= 8000; logCash(L, '捐贈球具', -8000); c.fame += 2; return '孩子們寄來手寫卡片。'; }]] },
  { id: 'slump', t: '狀態有點卡', b: '影片室的燈還亮著，要看哪一段？', o: [['研究自己的動作', (L, p) => { p.form = Math.min(3, p.form + 1); return '找到問題了，狀態回升。'; }], ['研究對手的習慣', (L, p) => { gainXp(L, p, isP(p) ? 'men' : 'eye', 60); return `${RATE_N[isP(p) ? 'men' : 'eye']}經驗增加。`; }]] },
  { id: 'food', t: '夜市美食誘惑', b: '客場之旅，隊友想去吃雞排、滷味、珍奶。', o: [['吃一點點就好', (L, p) => { p.form = Math.min(3, p.form + 1); return '心情變好，狀態上升。'; }], ['回飯店喝高蛋白', (L, p) => { gainXp(L, p, isP(p) ? 'sta' : 'pow', 45); return '自律的一天，身體素質進步。'; }]] },
  { id: 'coach', t: '總教練找你談話', b: '「你覺得自己最該加強哪一點？」', o: [['「進攻／投球內容。」', (L, p, c) => { gainXp(L, p, isP(p) ? 'ctl' : 'con', 50); c.trust += 1; return '教練給了你一份專屬菜單。'; }], ['「團隊默契與基本動作。」', (L, p, c) => { c.trust += 5; return '教練拍拍你的肩膀。'; }]] },
  { id: 'rival', t: '同期生單場雙響砲', b: '同屆選秀的對手昨天上了頭條。', o: [['傳訊息恭喜他', (L, p, c) => { c.fame += 1; p.form = Math.min(3, p.form + 1); return '他回你：「下次換你。」'; }], ['默默去打擊籠報到', (L, p) => { gainXp(L, p, isP(p) ? 'vel' : 'pow', 60); p.fat += 10; return '憋著一股氣，練得特別起勁。'; }]] },
  { id: 'home', t: '家人來看球', b: '爸媽第一次進場，坐在內野第三排。', o: [['賽前跑去打招呼', (L, p) => { p.form = Math.min(3, p.form + 2); return '看到他們笑，狀態大好。'; }], ['等贏球再說', (L, p, c) => { c.trust += 2; return '專注比賽，教練看在眼裡。'; }]] },
];
export function rollEvent(L) { const c = L.career, rng = rngOf(L), p = L.players[L.me]; if (!p || p.team < 0 || L.day - c.evd < 9 || !rng.chance(0.3)) return null; c.evd = L.day; return rng.pick(EVENTS); }

export function endorseCheck(L) {
  const c = L.career, p = L.players[L.me]; const v = c.fame < 25 ? 0 : Math.round((Math.pow(c.fame - 20, 1.55) * 260 * (1 + c.staff.agent * 0.3)) / 1000) * 1000;
  if (v > c.endorse) { c.endorse = v; news(L, `${p.name}談成新的代言合約，每月 ${ntd(v)}。`, { pid: p.id, t: p.team }); return v; } return 0;
}
export function careerRetire(L, { coach = true } = {}) {
  const p = L.players[L.me], r = doRetire(L, L.me, { coach }); L.lastMe = p.id; L.me = null; dirty(L); for (let t = 0; t < 6; t++) refreshTeam(L, t); return r;
}
hooks.month.push(careerMonth);
// 選秀前測試會：依能力與臨場表現決定球探眼中的潛力
export const TRYOUT = { bat: { n: '打擊練習', d: '十球內看擊球品質', k: ['con', 'pow'] }, run: { n: '六十碼衝刺', d: '看你的腿有多快', k: ['spd'] }, glove: { n: '守備與傳球', d: '接滾地球再長傳', k: ['fld', 'arm'] }, eye: { n: '實戰對抗', d: '面對大學王牌打三個打席', k: ['eye', 'con'] }, radar: { n: '牛棚測速', d: '全力催球速', k: ['vel'] }, spin: { n: '變化球展示', d: '讓球探看尾勁', k: ['stu'] }, corner: { n: '九宮格', d: '指定位置投十球', k: ['ctl'] }, stam: { n: '三局模擬賽', d: '看體力與抗壓', k: ['sta', 'men'] } };
export function tryout(L, p, keys) { const rng = rngOf(L), out = []; let s = 0; for (const k of keys) { const T = TRYOUT[k], v = T.k.reduce((a, x) => a + (p.r[x] || 40), 0) / T.k.length, r = clamp(Math.round(v * 0.75 + 22 + rng.n(0, 9)), 20, 99); out.push({ k, n: T.n, v: r }); s += r; } const avg = s / keys.length; p.show = clamp(Math.round(64 + (avg - 48) * 0.85 + rng.n(0, 2)), 54, 90); p.try = out; return out; }
export { fairSalary, attrsOf };
