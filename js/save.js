// 存檔：本機儲存、成就紀錄、匯出匯入（雲端同步在 cloud.js）
import LZ from './vendor/lz.js';
import { setNextId, getNextId } from './league/player.js';
import { setCoachId } from './league/staff.js';
import { TEAMS } from './data.js';
import { ovr, career } from './league/player.js';

// 存檔分「身分」存放：g＝一日球迷（只在這台裝置），u_…／c_…＝登入的帳號（這裡是快取，正本在雲端）
// 每個身分有：gm（只有一支球隊）、c1～c8（球員生涯）、x1～（舊版留下的其他球團）、prof（成就與個人紀錄）
const KS = 'fbl_set', KD = 'fbl_dev'; export const MAXC = 8; let NS = 'g';
const K = (s, n = NS) => `fbl2_${n}_${s}`;
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch { /* 無儲存空間 */ } } };
const mem = {}; // 本機空間不可用時的備援
const rd = (k) => ls.get(k) ?? mem[k] ?? null, wr = (k, v) => { const ok = ls.set(k, v); if (ok) delete mem[k]; else mem[k] = v; return ok; }, rm = (k) => { ls.del(k); delete mem[k]; };
const js = (k, d) => { try { return JSON.parse(rd(k)) ?? d; } catch { return d; } };
export const setNs = (n) => { NS = n; };
export const device = () => { let d = rd(KD); if (!d) { d = Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); wr(KD, d); } return d; };
export function serialize(L) { const { _rng, _tp, ...o } = L; o.rs = _rng ? _rng.s : L.rs; o._id = getNextId(); o._cid = Math.max(0, ...Object.keys(L.coaches).map((x) => +x.slice(1) || 0)); return JSON.stringify(o); }
export function revive(s) { const L = JSON.parse(s); if (!L || !L.teams || !L.players) throw new Error('存檔內容不完整'); setNextId(L._id || 1 + Math.max(0, ...Object.keys(L.players).map(Number))); setCoachId(L._cid || 0); delete L._id; delete L._cid; return L; }
export function metaOf(L) { const me = L.players[L.me] || (L.pool || []).find((p) => p.id === L.me) || (L.lastMe && L.retired[L.lastMe]); const t = L.mode === 'career' ? me?.team ?? me?.last ?? 0 : L.ut, d = new Date(L.year, 2, 27); d.setDate(d.getDate() + L.day); const x = {}; if (L.mode === 'career' && me) { x.pv = { look: me.look, num: me.num, throws: me.throws, bats: me.bats, pos: me.pos, role: me.role, name: me.name, team: t }; const c = me.c || (me.b ? career(me) : null); x.st = me.team < 0 && !me.retired ? 'pre' : me.retired ? (me.hof ? 'hof' : 'ret') : 'act'; x.age = me.age; if (c) x.sum = me.pos === 'P' ? { w: c.p.w || 0, so: c.p.so || 0, sv: c.p.sv || 0, o: c.p.o || 0, er: c.p.er || 0 } : { h: c.b.h || 0, hr: c.b.hr || 0, rbi: c.b.rbi || 0, ab: c.b.ab || 0, sb: c.b.sb || 0 }; x.aw = me.aw?.length || 0; x.lv = me.r ? ovr(me) : 0; } if (L.mode === 'gm') { const y0 = L.y0 || L.year, H = L.teams[L.ut].hist.filter((h) => h.y >= y0); x.sum = { yr: H.length + 1, w: H.reduce((n, h) => n + h.w, 0) + L.teams[t].rec.w * (H.at(-1)?.y === L.year ? 0 : 1), l: H.reduce((n, h) => n + h.l, 0) + L.teams[t].rec.l * (H.at(-1)?.y === L.year ? 0 : 1), ch: L.champs.filter((c) => c.t === t && c.y >= y0).length }; } return { mode: L.mode, t, name: L.mode === 'career' ? me?.name || '生涯' : TEAMS[t].full, sub: L.mode === 'career' && me ? `${me.age} 歲　能力 ${me.r ? ovr(me) : ''}` : `${L.teams[t].rec.w} 勝 ${L.teams[t].rec.l} 敗`, y: L.year, md: `${d.getMonth() + 1}月${d.getDate()}日`, at: Date.now(), ...x }; }
// 欄位資料：{slot: meta}；刪掉的會留 {del:1,at} 墓碑，讓其他裝置也跟著刪
export const rawMeta = (n = NS) => js(K('meta', n), {}); export const putMeta = (m, n = NS) => wr(K('meta', n), JSON.stringify(m));
const setMeta = (s, m, n = NS) => { const a = rawMeta(n); a[s] = m; putMeta(a, n); };
export const allMeta = (n = NS) => Object.fromEntries(Object.entries(rawMeta(n)).filter(([, m]) => m && !m.del));
export const careers = (n = NS) => Object.entries(allMeta(n)).filter(([s]) => s[0] === 'c').sort((a, b) => b[1].at - a[1].at);
export const extras = (n = NS) => Object.entries(allMeta(n)).filter(([s]) => s[0] === 'x');
export const latest = () => Object.entries(allMeta()).filter(([s]) => s[0] !== 'x').sort((a, b) => b[1].at - a[1].at)[0] || null;
export const freeCareer = (n = NS) => { const m = allMeta(n); for (let i = 1; i <= MAXC; i++) if (!m['c' + i]) return 'c' + i; return null; };
const freeX = (n) => { const m = allMeta(n); let i = 1; while (m['x' + i]) i++; return 'x' + i; };
export function putText(slot, c, meta, n = NS) { const ok = wr(K(slot, n), c); setMeta(slot, meta, n); return ok; }
export const getText = (slot, n = NS) => rd(K(slot, n));
export function save(L, slot) { const old = rawMeta()[slot]; return putText(slot, LZ.compressToUTF16(serialize(L)), { ...metaOf(L), base: old?.base, dirty: 1 }); }
export function load(slot) { const c = getText(slot); if (!c) return null; const s = LZ.decompressFromUTF16(c); return s ? revive(s) : null; }
export function wipe(slot, n = NS) { rm(K(slot, n)); setMeta(slot, { del: 1, at: Date.now(), dirty: 1 }, n); }
export function clearNs(n) { for (const s of Object.keys(rawMeta(n))) rm(K(s, n)); rm(K('meta', n)); rm(K('prof', n)); }
// ── 成就與個人紀錄：累計數字依裝置分開記，合併時不會重複計算 ──
export const prof = (n = NS) => ({ ach: {}, rec: {}, ...js(K('prof', n), {}) }); export const putProf = (p, n = NS) => wr(K('prof', n), JSON.stringify(p));
// 收藏資料：數字取大；有時間的物件留最早的一筆（同時間留分數高的）；opt 是偏好設定，留最新的
export function mergeX(a = {}, b = {}) { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const m = (o[k] = { ...a[k] }); for (const i in b[k]) { const p = m[i], q = b[k][i]; if (p == null) m[i] = q; else if (typeof q === 'number') m[i] = Math.max(p, q); else if (k === 'opt') m[i] = (q.at || 0) > (p.at || 0) ? q : p; else m[i] = (q.at || 0) < (p.at || 0) || (q.at === p.at && (q.s || 0) > (p.s || 0)) ? q : p; } } return o; }
export function mergeProf(a, b) { const ach = { ...a.ach }; for (const k in b.ach) ach[k] = Math.min(ach[k] || Infinity, b.ach[k]); const rec = { ...a.rec }; for (const d in b.rec) { const x = rec[d] || {}, y = b.rec[d], o = (rec[d] = { ...x }); for (const k in y) o[k] = k[0] === '_' ? (x[k] || 0) | y[k] : Math.max(x[k] || 0, y[k]); } return { ach, rec, x: mergeX(a.x, b.x) }; }
// ── 舊版三欄位搬進「一日球迷」 ──
export function migrate() {
  const old = js('fbl_meta', null); if (!old) return 0; let n = 0; const L = Object.entries(old).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  for (const [s, m] of L) { const c = rd('fbl_slot' + s); if (!c) continue; const t = m.mode === 'career' ? freeCareer('g') || freeX('g') : allMeta('g').gm ? freeX('g') : 'gm'; if (!putText(t, c, { ...m, dirty: 1 }, 'g')) { rm(K(t, 'g')); const a = rawMeta('g'); delete a[t]; putMeta(a, 'g'); continue; } rm('fbl_slot' + s); delete old[s]; n++; }
  if (Object.keys(old).length) wr('fbl_meta', JSON.stringify(old)); else rm('fbl_meta'); return n;
}
// 把一日球迷的進度搬進帳號；帳號已經有球團時，球團留在原處
export function adopt(from, to) {
  const out = { c: 0, gm: 0, kept: 0 }, A = allMeta(from); for (const [s, m] of Object.entries(A)) { const t = s[0] === 'c' ? freeCareer(to) : s === 'gm' ? (allMeta(to).gm ? null : 'gm') : freeX(to); if (!t) { out.kept++; continue; } const { base, remote, ...q } = m;   if (!putText(t, getText(s, from), { ...q, dirty: 1 }, to)) { out.kept++; continue; } rm(K(s, from)); const a = rawMeta(from); delete a[s]; putMeta(a, from); if (s === 'gm') out.gm = 1; else out.c++; }
  const g = prof(from); if (Object.keys(g.ach).length || Object.keys(g.rec).length || Object.keys(g.x || {}).length) { const p = prof(to), d = device(); const r = g.rec[d], q = p.rec[d]; if (r && q) { const o = { ...q }; for (const k in r) o[k] = k[0] === '_' ? (o[k] || 0) | r[k] : /^mx/.test(k) ? Math.max(o[k] || 0, r[k]) : (o[k] || 0) + r[k]; g.rec[d] = o; } putProf({ ...mergeProf(p, g), dirty: 1 }, to); rm(K('prof', from)); } return out;
}
export const settings = { load: () => { try { return JSON.parse(ls.get(KS) || '{}'); } catch { return {}; } }, save: (o) => ls.set(KS, JSON.stringify(o)) };
// ── 匯出／匯入 ──
export const toText = (L) => 'FBL1:' + LZ.compressToBase64(serialize(L));
export function fromText(t) { const m = /FBL1:([A-Za-z0-9+/=]+)/.exec(String(t).replace(/\s+/g, '')); if (!m) throw new Error('這不是全島開打的存檔'); const s = LZ.decompressFromBase64(m[1]); if (!s) throw new Error('存檔內容損毀'); return revive(s); }
const caps = {}; export function cap(n) { const c = window.claude; if (!c?.use) return Promise.resolve(null); return (caps[n] ||= Promise.race([c.use(n).catch(() => null), new Promise((r) => setTimeout(() => r(null), 15000))])); }
export const b64 = (c) => LZ.compressToBase64(LZ.decompressFromUTF16(c)), unb64 = (t) => LZ.compressToUTF16(LZ.decompressFromBase64(t));
export async function exportFile(L) { const m = metaOf(L), fn = `全島開打_${m.name}_${m.y}_${m.md}.txt`, data = toText(L); const d = await cap('downloads'); if (d) { await d.save({ filename: fn, data: new Blob([data], { type: 'text/plain' }) }); return true; } const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'text/plain' })); a.download = fn; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true; }
