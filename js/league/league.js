// 聯盟主系統：開檔、賽程、逐日推進、戰績、財務、名單
import { makeWeather } from '../match/weather.js';
import { RNG, clamp, sum, by, ntd } from '../util.js';
import { TEAMS, PARKS, GAME, SPONSORS } from '../data.js';
import { addZ } from './zone.js';
import { createPlayer, ovr, value, fairSalary, isP, resetSeason, addStats, setNextId, getNextId, canPlay, newFld } from './player.js';
import { autoOrder, pitchingStaff } from './lineup.js';
import { GameState, runSim } from './sim.js';
import { newCoach, staffSkill } from './staff.js';
import { weeklyTraining } from './training.js';
import { aiTradeTick } from './trade.js';
import { seedLegends } from './legends.js';

export const FAC_N = { train: '訓練中心', med: '醫療防護', scout: '球探部門', park: '球場設施', cheer: '應援團隊' };
export const FAC_D = {
  train: '提高平日與休賽季訓練的成長幅度', med: '傷兵恢復更快、受傷機率下降', scout: '選秀時看到的能力更準確',
  park: '提高每場門票與餐飲收入', cheer: '啦啦隊與應援團升級，主場氣勢與人氣成長更快',
};
export const facCost = (lv) => [0, 25e6, 48e6, 90e6, 160e6][lv] || 0;

export function rngOf(L) { return L._rng || (L._rng = new RNG(L.rs)); }
export const P = (L, id) => L.players[id] || L.retired[id] || (L.pool || []).find((p) => p.id === id);
export const teamPlayers = (L, t) => L._tp?.[t] || (L._tp = groupTeams(L))[t];
export function dirty(L) { L._tp = null; }
function groupTeams(L) { const g = [[], [], [], [], [], []]; for (const id in L.players) { const p = L.players[id]; if (p.team >= 0) g[p.team].push(p); } return g; }
export const first = (L, t) => teamPlayers(L, t).filter((p) => p.roster === 1);
export const farm = (L, t) => teamPlayers(L, t).filter((p) => p.roster === 2);
export const payroll = (L, t) => sum(teamPlayers(L, t), (p) => p.sal);
export const scale = (L) => 120 / L.opt.games;

export function news(L, text, o = {}) { L.news.unshift({ y: L.year, d: L.day, text, ...o }); if (L.news.length > 160) L.news.length = 160; }
export function mail(L, m) { L.inbox.unshift({ id: L.mailId = (L.mailId || 0) + 1, y: L.year, d: L.day, ...m }); if (L.inbox.length > 60) L.inbox.length = 60; }
export function money(L, t, amt, what) {
  const T = L.teams[t]; T.cash += amt;
  T.fin[what] = (T.fin[what] || 0) + amt;
}

// ── 新聯盟 ───────────────────────────────
export const hooks = { month: [] }; // 每月結算時的額外處理（生涯模式）
export function newLeague({ seed, games = 60, inn = 9, mode = 'gm', ut = 0, hist = 0 } = {}) {
  setNextId(1);
  const L = {
    ver: GAME.ver, rs: seed >>> 0 || (Date.now() ^ (Math.random() * 1e9)) >>> 0, year: GAME.firstYear - hist, day: 0, ws: ((seed >>> 0) || Date.now()) % 99991, phase: 'h1', mode, ut, me: null,
    opt: { games, inn }, teams: [], players: {}, retired: {}, coaches: {}, pool: [], news: [], inbox: [], sched: [], awards: {}, champs: [], hof: [], ballot: [], seasons: [], rec: {}, career: null,
  };
  const rng = rngOf(L);
  L.teams = TEAMS.map((t) => ({ id: t.id, cash: Math.round(rng.f(160, 240)) * 1e6, fans: Math.round(rng.f(46, 60)), ticket: 450, staff: {}, fac: { train: 1, med: 1, scout: 1, park: 1, cheer: 1 }, ret: [], auto: true, order: null, rot: null, cl: null, su: null, rotI: 0, fin: {}, finHist: [], rec: blankRec(), hist: [], spon: null, plan: { hit: 'bal', pit: 'bal', inten: 1 }, strength: Math.round(rng.n(0, 2.4) * 10) / 10 }));
  for (const T of L.teams) {
    buildRoster(L, T, rng);
    for (const k of ['mgr', 'hit', 'pit', 'fld', 'run', 'con', 'farm']) { const c = newCoach(rng, k, rng.f(42, 66)); L.coaches[c.id] = c; T.staff[k] = c.id; c.team = T.id; }
    T.spon = { name: rng.pick(SPONSORS), amt: Math.round(rng.f(70, 95)) * 1e6 };
  }
  L.coachPool = [];
  for (let i = 0; i < 8; i++) { const c = newCoach(rng, null, rng.f(45, 70)); L.coaches[c.id] = c; L.coachPool.push(c.id); }
  if (hist) seedLegends(L, rng);
  makeSchedule(L);
  for (const T of L.teams) refreshTeam(L, T.id);
  L.prevRank = rng.shuffle([0, 1, 2, 3, 4, 5]); // 第一年選秀順位用
  news(L, `${GAME.league}${L.year} 球季開打！六支球隊展開 ${games} 場例行賽。`, { big: 1 });
  return L;
}
export const blankRec = () => ({ w: 0, l: 0, t: 0, h: [{ w: 0, l: 0, t: 0 }, { w: 0, l: 0, t: 0 }], rs: 0, ra: 0, st: 0, l10: [] });

function buildRoster(L, T, rng) {
  const spec = [['P', 'SP', 7], ['P', 'RP', 8], ['P', 'CP', 1], ['C', 0, 3], ['1B', 0, 2], ['2B', 0, 2], ['3B', 0, 2], ['SS', 0, 2], ['LF', 0, 2], ['CF', 0, 2], ['RF', 0, 2], ['DH', 0, 1]];
  const nums = new Set();
  const add = (o) => {
    const p = createPlayer(rng, { team: T.id, ...o });
    p.num = pickNum(rng, nums, p); nums.add(p.num);
    L.players[p.id] = p; return p;
  };
  for (const [pos, role, n] of spec) for (let i = 0; i < n; i++) {
    const star = i === 0 ? 6 : i === 1 ? 1.5 : i < 4 ? -1 : -3;
    add({ pos, role: role || undefined, age: i === 0 ? rng.i(25, 33) : rng.i(21, 35), lvl: star + T.strength, years: undefined });
  }
  // 洋將：先發投手 2、打者 1
  for (let i = 0; i < 2; i++) add({ pos: 'P', role: i ? 'CP' : 'SP', origin: 'IMP', age: rng.i(27, 34), lvl: 10, years: rng.i(0, 3), con: 1 });
  // 二軍
  for (let i = 0; i < 6; i++) add({ pos: 'P', role: rng.chance(0.5) ? 'SP' : 'RP', age: rng.i(18, 24), lvl: -9, roster: 2 });
  for (const pos of ['C', '1B', '2B', '3B', 'SS', 'CF', 'RF', 'LF']) add({ pos, age: rng.i(18, 24), lvl: -9, roster: 2 });
  dirty(L);
  for (const p of teamPlayers(L, T.id)) { p.joined = L.year - Math.min(p.years, rng.i(0, 6)); p.sal = fairSalary(p); }
  autoRoster(L, T.id);
}
export function pickNum(rng, used, p) {
  for (let i = 0; i < 200; i++) {
    const n = isP(p) ? rng.i(11, 99) : rng.chance(0.65) ? rng.i(1, 59) : rng.i(0, 99);
    if (!used.has(n)) return n;
  }
  for (let n = 0; n < 200; n++) if (!used.has(n)) return n;
  return 0;
}
export function freeNum(L, t, want, p) {
  const used = new Set([...teamPlayers(L, t).filter((x) => x !== p).map((x) => x.num), ...L.teams[t].ret.map((r) => r.num)]);
  if (want != null && !used.has(want)) return want;
  return pickNum(rngOf(L), used, p);
}

// ── 一軍／二軍調度 ─────────────────────────
export function autoRoster(L, t) {
  const all = teamPlayers(L, t);
  const score = (p) => ovr(p) + p.form * 0.8 - (p.inj > 0 ? 100 : 0) + (p.id === L.me ? 200 : 0) + (p.lock === 1 ? 60 : p.lock === 2 ? -60 : 0);
  const S = (f) => all.filter(f).sort(by(score));
  const pick = new Set();
  S((p) => p.pos === 'P' && p.role === 'SP').slice(0, 6).forEach((p) => pick.add(p));
  S((p) => p.pos === 'P' && p.role !== 'SP').slice(0, 7).forEach((p) => pick.add(p));
  S((p) => p.pos === 'C').slice(0, 2).forEach((p) => pick.add(p));
  for (const pos of ['1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']) S((p) => p.pos === pos).slice(0, 1).forEach((p) => pick.add(p));
  const rest = S((p) => p.pos !== 'P' && !pick.has(p));
  const need = (f) => [...pick].filter((p) => p.pos !== 'P' && f(p)).length;
  for (const p of rest) { if ([...pick].filter((x) => x.pos !== 'P').length >= 15) break; pick.add(p); }
  // 內外野最低人數保險
  if (need((p) => ['LF', 'CF', 'RF'].includes(p.pos) || (p.pos2 || []).some((x) => ['LF', 'CF', 'RF'].includes(x))) < 4) { const x = rest.find((p) => ['LF', 'CF', 'RF'].includes(p.pos) && !pick.has(p)); if (x) pick.add(x); }
  for (const p of all) p.roster = pick.has(p) ? 1 : 2;
}
// 重新整理先發名單、輪值、牛棚
export function refreshTeam(L, t, force = false) {
  const T = L.teams[t], user = t === L.ut && L.mode === 'gm';
  if (T.auto || !user || force) autoRoster(L, t);
  const F = first(L, t), hit = F.filter((p) => !isP(p)), pit = F.filter(isP);
  if (T.auto || !T.order || !user || force || !validOrder(L, t)) T.order = autoOrder(hit, { must: L.players[L.me]?.team === t && !isP(L.players[L.me]) ? L.me : null });
  const st = pitchingStaff(pit);
  const okRot = T.rot && T.rot.every((id) => L.players[id]?.team === t && L.players[id].roster === 1 && L.players[id].inj <= 0) && T.rot.length >= 4;
  if (T.auto || !user || force || !okRot) T.rot = st.rot.map((p) => p.id);
  if (T.auto || !user || force || !L.players[T.cl] || L.players[T.cl].team !== t || L.players[T.cl].roster !== 1) { T.cl = st.cl?.id; T.su = st.su.map((p) => p.id); }
  const me = L.players[L.me];
  if (me && me.team === t && isP(me) && L.mode === 'career') {
    if (me.role === 'SP' && !T.rot.includes(me.id) && me.inj <= 0) T.rot[Math.min(4, T.rot.length - 1)] = me.id;
    if (me.role === 'CP') T.cl = me.id;
  }
}
export function validOrder(L, t) {
  const o = L.teams[t].order;
  if (!o || o.length !== 9) return false;
  const s = new Set(o.map((x) => x.pid)), ps = new Set(o.map((x) => x.pos));
  return s.size === 9 && ps.size === 9 && o.every((x) => { const p = L.players[x.pid]; return p && p.team === t && p.roster === 1 && p.inj <= 0; });
}

// ── 賽程 ────────────────────────────────
const RR = [[[0, 5], [1, 4], [2, 3]], [[5, 3], [4, 2], [0, 1]], [[1, 5], [2, 0], [3, 4]], [[5, 4], [0, 3], [1, 2]], [[2, 5], [3, 1], [4, 0]]];
export function makeSchedule(L) {
  const rng = rngOf(L), g = L.opt.games, cyc = Math.max(1, Math.round(g / 30));
  L.sched = []; let id = 1;
  const HALF = [{ from: 0, len: 88 }, { from: 98, len: 86 }]; // 3/27 起算
  for (let h = 0; h < 2; h++) {
    const rounds = [];
    for (let c = 0; c < cyc; c++) for (const r of rng.shuffle([0, 1, 2, 3, 4])) rounds.push({ r, flip: (c + h) % 2 });
    const step = HALF[h].len / rounds.length, dense = step >= 9 ? Math.floor(step / 3) : 1;
    rounds.forEach((rd, i) => {
      const base = HALF[h].from + Math.floor(i * step);
      for (let k = 0; k < 3; k++) for (const [a, b] of RR[rd.r]) {
        const home = rd.flip ? a : b, away = rd.flip ? b : a;
        if (k === 0) (rd.pk ||= {})[home] = venue(rng, home);
        L.sched.push({ id: id++, d: base + k * dense, h: home, a: away, park: rd.pk[home], half: h, type: 'R' });
      }
    });
  }
  // 確保 10 座球場每季都會用到
  for (const pk of PARKS) if (!L.sched.some((s) => s.park === pk.id)) { const s = rng.pick(L.sched); L.sched.filter((x) => x.h === s.h && Math.abs(x.d - s.d) < 1).forEach((x) => (x.park = pk.id)); }
  L.sched.sort((a, b) => a.d - b.d || a.id - b.id);
  L.day = 0;
}
function venue(rng, home) {
  const x = rng.next();
  if (x < (home === 0 ? 0.22 : 0.11)) return 6;
  if (x < (home === 0 ? 0.24 : 0.18)) return rng.pick(home >= 3 ? [7, 9, 8] : [8, 7, 9]);
  return TEAMS[home].home;
}
export const dateOf = (L, d = L.day) => { const x = new Date(L.year, 2, 27); x.setDate(x.getDate() + d); return x; };
export const isNight = (L, g) => { const w = dateOf(L, g.d).getDay(); return !(w === 0 || w === 6) || g.id % 3 === 0; };

// ── 比賽設定與結算 ─────────────────────────
export function sideOf(L, t, { sp } = {}) {
  const T = L.teams[t];
  if (!validOrder(L, t)) refreshTeam(L, t);
  const F = first(L, t).filter((p) => p.inj <= 0);
  let starter = sp;
  if (!starter) starter = nextStarter(L, t);
  const inOrder = new Set(T.order.map((o) => o.pid));
  return { team: t, order: T.order, pitcher: starter, bench: F.filter((p) => !isP(p) && !inOrder.has(p.id)).map((p) => p.id), pen: F.filter((p) => isP(p) && p.id !== starter && !(T.rot.includes(p.id) && p.fat > 12)).map((p) => p.id), cl: T.cl, su: T.su };
}
export function nextStarter(L, t) {
  const T = L.teams[t];
  for (let i = 0; i < T.rot.length; i++) { const id = T.rot[(T.rotI + i) % T.rot.length], p = L.players[id]; if (p && p.inj <= 0 && p.fat < 34) return id; }
  const c = first(L, t).filter((p) => isP(p) && p.inj <= 0).sort((a, b) => a.fat - b.fat);
  return (c[0] || first(L, t).find(isP)).id;
}
export const wxOf = (L, g, opt = {}) => makeWeather({ park: g.park, month: dateOf(L, g.d).getMonth() + 1, seed: g.id * 131 + (L.year || 0) * 7 + (L.ws || 0), opt });
export function newGame(L, g, opt = {}) {
  const gs = new GameState({ sides: [sideOf(L, g.a, { sp: opt.spA }), sideOf(L, g.h, { sp: opt.spH })], innings: opt.innings || L.opt.inn, park: g.park, playoff: g.type !== 'R', get: (id) => P(L, id) });
  gs.wx = wxOf(L, g, g.wo); return gs;
}
export function simGame(L, g) { const gs = newGame(L, g, { innings: 9 }); runSim(gs, rngOf(L)); applyResult(L, g, gs); return gs; }

export function applyResult(L, g, gs) {
  const rng = rngOf(L);
  g.done = 1; g.s = [...gs.score]; g.hits = [...gs.H]; g.errs = [...gs.E]; g.line = gs.line.map((x) => [...x]); g.inn = gs.called || gs.inn; if (gs.called) g.call = gs.called;
  if (gs.result) { g.wp = gs.result.wp; g.lp = gs.result.lp; g.sv = gs.result.sv; g.mvp = gs.result.mvp; }
  const reg = g.type === 'R', tm = [g.a, g.h];
  for (const pid in gs.box) {
    const p = L.players[pid], bx = gs.box[pid]; if (!p) continue; if (bx.z) p.z = addZ(p.z, bx.z);
    if (reg) { addStats(p.b, bx.b); if (p.p) addStats(p.p, bx.p); addF(p.f, bx.f); }
    else { const ps = (L.post.st[pid] ||= { b: {}, p: {} }); addStats(ps.b, bx.b); addStats(ps.p, bx.p); }
    // 疲勞
    if (bx.p.np > 0) p.fat = clamp(p.fat + (p.role === 'SP' && bx.p.gs ? bx.p.np * 0.62 : 12 + bx.p.np * 0.85), 0, 130);
    else if (bx.b.pa > 0) p.fat = clamp(p.fat + (bx.f.pos.C ? 12 : bx.f.pos.DH ? 6 : 8.5), 0, 120);
    const med = L.teams[p.team]?.fac.med || 1;
    const risk = (0.0011 + (p.fat > 78 ? 0.006 : 0)) * (1.15 - med * 0.12) * Math.sqrt(scale(L));
    if ((bx.b.pa || bx.p.np) && rng.chance(risk)) injure(L, p, rng);
    if (rng.chance(0.24)) p.form = clamp(p.form + (rng.chance(0.5 + (heat(bx) - p.form) * 0.11) ? 1 : -1), -3, 3);
  }
  const [as, hs] = gs.score;
  tm.forEach((t, i) => {
    const R = L.teams[t].rec, me = gs.score[i], op = gs.score[1 - i];
    if (reg) {
      const k = me > op ? 'w' : me < op ? 'l' : 't';
      R[k]++; R.h[g.half][k]++; R.rs += me; R.ra += op;
      R.st = k === 'w' ? Math.max(1, R.st + 1) : k === 'l' ? Math.min(-1, R.st - 1) : R.st;
      R.l10.push(k); if (R.l10.length > 10) R.l10.shift();
      L.teams[t].fans = clamp(L.teams[t].fans + (k === 'w' ? 0.22 : k === 'l' ? -0.2 : 0) * Math.sqrt(scale(L)), 8, 99);
    }
    const T = L.teams[t], st = gs.used[i][0]; const ix = T.rot.indexOf(st); if (ix >= 0) T.rotI = (ix + 1) % T.rot.length;
  });
  g.att = homeGate(L, g, rng);
  return g;
}
const heat = (bx) => (bx.b.h >= 2 || bx.b.hr ? 2 : bx.b.pa >= 3 && bx.b.h === 0 ? -1.5 : bx.p.o >= 9 && bx.p.er <= 1 ? 2 : bx.p.er >= 4 ? -2 : 0);
function addF(a, b) { for (const k of ['po', 'a', 'e', 'dp', 'hi']) a[k] += b[k] || 0; for (const k in b.pos) a.pos[k] = (a.pos[k] || 0) + b.pos[k]; }
export function injure(L, p, rng) {
  const d = Math.round(rng.wpick([6, 14, 30, 60, 110], [6, 5, 3, 1.4, 0.4]) * rng.f(0.7, 1.3));
  p.inj = d; p.injN = rng.pick(isP(p) ? ['手肘發炎', '肩部緊繃', '背部拉傷', '指甲破裂', '腹斜肌拉傷'] : ['腿後肌拉傷', '腳踝扭傷', '手腕挫傷', '肩膀不適', '腰部緊繃', '手指挫傷']);
  if (p.team === L.ut || p.id === L.me || ovr(p) > 74) news(L, `${TEAMS[p.team].nick}${p.name}因${p.injN}進傷兵名單，預計休息 ${d} 天。`, { pid: p.id, t: p.team });
}
export function attendance(L, h, a, park, d, playoff = false) {
  const T = L.teams[h], cap = PARKS[park].cap, R = T.rec, gp = R.w + R.l;
  const w = dateOf(L, d).getDay(), we = w === 0 || w === 6 || w === 5;
  const wp = gp > 6 ? R.w / gp : 0.5;
  let f = 0.2 + T.fans * 0.0062 + (wp - 0.5) * 0.55 + (we ? 0.14 : 0) + L.teams[a].fans * 0.0012 + (T.fac.cheer - 1) * 0.02;
  f *= Math.pow(450 / T.ticket, 0.62);
  if (park === 6) f *= 0.62; if (cap < 7000) f *= 1.3;
  if (playoff) f = Math.max(0.9, f * 1.7);
  return Math.round(clamp(f + (((d * 7919 + h * 131) % 100) / 100 - 0.5) * 0.12, 0.12, 1) * cap);
}
function homeGate(L, g) {
  const T = L.teams[g.h], sc = g.type === 'R' ? scale(L) : 1.6, att = g.att || attendance(L, g.h, g.a, g.park, g.d, g.type !== 'R');
  money(L, g.h, Math.round(att * T.ticket * 0.62 * sc), '門票');
  money(L, g.h, Math.round(att * (70 + T.fac.park * 26 + T.fac.cheer * 12) * sc), '商品與餐飲');
  money(L, g.h, -Math.round((950000 + att * 80) * sc), '場地營運');
  return att;
}

// ── 逐日推進 ─────────────────────────────
export const todays = (L) => L.sched.filter((g) => g.d === L.day && !g.done);
export function nextUserGame(L) { const t = L.mode === 'career' ? L.players[L.me]?.team : L.ut; return L.sched.find((g) => !g.done && (g.h === t || g.a === t)); }
export const nextAny = (L) => L.sched.find((g) => !g.done);

// 讓日期前進到 target（途中恢復體力、發薪、訓練、AI 動作）
export function passDays(L, target) {
  const rng = rngOf(L);
  while (L.day < target) {
    const m0 = dateOf(L).getMonth(); L.day++;
    for (const id in L.players) {
      const p = L.players[id]; if (p.team < 0) continue;
      const con = staffSkill(L, p.team, 'con'), rec = (isP(p) ? 12 : 8) * (0.9 + con / 420);
      if (p.fat > 0) p.fat = Math.max(0, p.fat - rec);
      if (p.inj > 0) { p.inj -= 1 + (L.teams[p.team].fac.med - 1) * 0.12; if (p.inj <= 0) { p.inj = 0; delete p.injN; if (p.id === L.me || p.team === L.ut) news(L, `${p.name}傷癒歸隊。`, { pid: p.id, t: p.team }); } }
    }
    if (L.day % 7 === 0) { for (let t = 0; t < 6; t++) weeklyTraining(L, t, rng); }
    if (L.day % 5 === 0) for (let t = 0; t < 6; t++) refreshTeam(L, t);
    if (L.day % 6 === 0) aiTradeTick(L, rng);
    if (dateOf(L).getMonth() !== m0) monthly(L);
  }
  for (let t = 0; t < 6; t++) if (!validOrder(L, t)) refreshTeam(L, t);
}
function monthly(L) {
  for (const T of L.teams) {
    money(L, T.id, -payroll(L, T.id), '球員薪資');
    money(L, T.id, -Object.values(T.staff).reduce((s, id) => s + (L.coaches[id]?.sal || 0), 0), '教練薪資');
    money(L, T.id, -Math.round(sum(Object.values(T.fac)) * 180000), '設施維護');
    if (T.spon) money(L, T.id, Math.round(T.spon.amt / 12), '贊助收入');
  }
  const c = L.career, me = L.players[L.me];
  if (c && me && me.team >= 0) { c.wallet += me.sal; c.log.unshift({ y: L.year, m: dateOf(L).getMonth() + 1, what: '月薪', amt: me.sal }); if (c.endorse) { c.wallet += c.endorse; c.log.unshift({ y: L.year, m: dateOf(L).getMonth() + 1, what: '代言收入', amt: c.endorse }); } if (c.log.length > 60) c.log.length = 60; }
  if (c && !L.quiet) for (const f of hooks.month) f(L);
}
export function settleMonths(L, n) { for (let i = 0; i < n; i++) monthly(L); }

// 模擬到指定條件：skip 為保留不模擬的比賽 id
export function simDay(L, skipId = null) {
  const gs = todays(L); for (const g of gs) if (g.id !== skipId) simGame(L, g);
}
export function advanceTo(L, { stopBefore = null, untilHalf = false, days = 0 } = {}) {
  const end = days ? L.day + days : 1e9; let n = 0;
  while (true) {
    const g = nextAny(L); if (!g) break;
    if (untilHalf && g.half !== curHalf(L)) break;
    if (stopBefore && stopBefore(g)) { passDays(L, g.d); break; }
    if (g.d > end) { passDays(L, end); break; }
    passDays(L, g.d); simGame(L, g); n++;
  }
  return n;
}
export const curHalf = (L) => (L.phase === 'h1' ? 0 : 1);
export const halfDone = (L, h) => !L.sched.some((g) => g.type === 'R' && g.half === h && !g.done);

// ── 戰績 ────────────────────────────────
export function standings(L, half = null) {
  const rows = L.teams.map((T) => { const r = half == null ? T.rec : T.rec.h[half]; const gp = r.w + r.l; return { t: T.id, w: r.w, l: r.l, k: r.t, pct: gp ? r.w / gp : 0, st: T.rec.st, rd: T.rec.rs - T.rec.ra, l10: T.rec.l10 }; });
  rows.sort((a, b) => b.pct - a.pct || b.w - a.w || b.rd - a.rd);
  const top = rows[0]; rows.forEach((r, i) => { r.gb = ((top.w - r.w) + (r.l - top.l)) / 2; r.rk = i + 1; });
  return rows;
}
export function leagueAvg(L) {
  let o = 0, er = 0, hr = 0, bb = 0, so = 0, pa = 0, h = 0, ab = 0, w = 0, den = 0, hb = 0;
  for (const id in L.players) { const p = L.players[id], b = p.b, s = p.p; pa += b.pa; h += b.h; ab += b.ab; const sg = b.h - b.d - b.t - b.hr; w += 0.7 * b.bb + 0.73 * b.hbp + 0.89 * sg + 1.27 * b.d + 1.62 * b.t + 2.1 * b.hr; den += b.ab + b.bb + b.sf + b.hbp; if (s) { o += s.o; er += s.er; hr += s.hr; bb += s.bb; so += s.so; hb += s.hbp; } }
  const e = o ? (er * 27) / o : 3.9, ip = o / 3 || 1;
  return { era: e, avg: ab ? h / ab : 0.26, woba: den ? w / den : 0.325, fipc: e - (13 * hr + 3 * (bb + hb) - 2 * so) / ip };
}
export const leaders = (L, f, { n = 5, asc = false, ok = () => true } = {}) => Object.values(L.players).filter((p) => p.team >= 0 && ok(p)).map((p) => ({ p, v: f(p) })).filter((x) => x.v != null && !Number.isNaN(x.v)).sort((a, b) => (asc ? a.v - b.v : b.v - a.v)).slice(0, n);
export const qualPA = (L, p) => p.b.pa >= teamG(L, p.team) * 3.1;
export const qualIP = (L, p) => p.p && p.p.o >= teamG(L, p.team) * 3;
export const teamG = (L, t) => (t < 0 ? 1 : L.teams[t].rec.w + L.teams[t].rec.l + L.teams[t].rec.t);

export { ntd, resetSeason, newFld, canPlay, value, getNextId };
