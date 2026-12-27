// 存檔：本機三個欄位＋雲端備份（登入 Claude 的觀看者各自私有）＋匯出匯入
import LZ from './vendor/lz.js';
import { setNextId, getNextId } from './league/player.js';
import { setCoachId } from './league/staff.js';
import { TEAMS } from './data.js';
import { ovr } from './league/player.js';

const K = (s) => 'fbl_slot' + s, KM = 'fbl_meta', KS = 'fbl_set';
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch { /* 無儲存空間 */ } } };
const mem = {}; // 本機空間不可用時的備援
export function serialize(L) { const { _rng, _tp, ...o } = L; o.rs = _rng ? _rng.s : L.rs; o._id = getNextId(); o._cid = Math.max(0, ...Object.keys(L.coaches).map((x) => +x.slice(1) || 0)); return JSON.stringify(o); }
export function revive(s) { const L = JSON.parse(s); if (!L || !L.teams || !L.players) throw new Error('存檔內容不完整'); setNextId(L._id || 1 + Math.max(0, ...Object.keys(L.players).map(Number))); setCoachId(L._cid || 0); delete L._id; delete L._cid; return L; }
export function metaOf(L) { const me = L.players[L.me] || (L.pool || []).find((p) => p.id === L.me) || (L.lastMe && L.retired[L.lastMe]); const t = L.mode === 'career' ? me?.team ?? me?.last ?? 0 : L.ut, d = new Date(L.year, 2, 27); d.setDate(d.getDate() + L.day); return { mode: L.mode, t, name: L.mode === 'career' ? me?.name || '生涯' : TEAMS[t].full, sub: L.mode === 'career' && me ? `${me.age} 歲　能力 ${me.r ? ovr(me) : ''}` : `${L.teams[t].rec.w} 勝 ${L.teams[t].rec.l} 敗`, y: L.year, md: `${d.getMonth() + 1}月${d.getDate()}日`, at: Date.now() }; }
export const metas = () => { try { return JSON.parse(ls.get(KM) || '{}'); } catch { return {}; } };
const setMeta = (s, m) => { const a = { ...mem.meta, ...metas() }; if (m) a[s] = m; else delete a[s]; mem.meta = a; ls.set(KM, JSON.stringify(a)); };
export const allMeta = () => ({ ...mem.meta, ...metas() });
export function save(L, slot) { const c = LZ.compressToUTF16(serialize(L)); const ok = ls.set(K(slot), c); if (!ok) mem[slot] = c; setMeta(slot, metaOf(L)); return ok; }
export function load(slot) { const c = ls.get(K(slot)) || mem[slot]; if (!c) return null; const s = LZ.decompressFromUTF16(c); return s ? revive(s) : null; }
export function wipe(slot) { ls.del(K(slot)); delete mem[slot]; setMeta(slot, null); }
export const freeSlot = () => { const m = allMeta(); for (const s of [1, 2, 3]) if (!m[s]) return s; return null; };
export const settings = { load: () => { try { return JSON.parse(ls.get(KS) || '{}'); } catch { return {}; } }, save: (o) => ls.set(KS, JSON.stringify(o)) };
// ── 匯出／匯入 ──
export const toText = (L) => 'FBL1:' + LZ.compressToBase64(serialize(L));
export function fromText(t) { const m = /FBL1:([A-Za-z0-9+/=]+)/.exec(String(t).replace(/\s+/g, '')); if (!m) throw new Error('這不是全島開打的存檔'); const s = LZ.decompressFromBase64(m[1]); if (!s) throw new Error('存檔內容損毀'); return revive(s); }
export async function exportFile(L) { const m = metaOf(L), fn = `全島開打_${m.name}_${m.y}_${m.md}.txt`, data = toText(L); const d = await cap('downloads'); if (d) { await d.save({ filename: fn, data: new Blob([data], { type: 'text/plain' }) }); return true; } const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'text/plain' })); a.download = fn; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true; }
// ── 雲端 ──
const caps = {}; export function cap(n) { const c = window.claude; if (!c?.use) return Promise.resolve(null); return (caps[n] ||= Promise.race([c.use(n).catch(() => null), new Promise((r) => setTimeout(() => r(null), 15000))])); }
let base = null; async function home() { if (base) return base; const [db, u] = await Promise.all([cap('db'), cap('user')]); if (!db || !u) return null; const id = await u.id(); if (!id) return null; base = { db, col: db.collection('data/users/' + id) }; return base; }
export const cloudOk = () => home().then((h) => !!h).catch(() => false);
const CH = 180000; let busy = Promise.resolve();
export function cloudSave(L, slot) { const data = LZ.compressToBase64(serialize(L)), meta = metaOf(L); return (busy = busy.catch(() => {}).then(async () => { const h = await home(); if (!h) return false; const n = Math.ceil(data.length / CH), ver = Date.now().toString(36); for (let i = 0; i < n; i++) await h.col.doc(`s${slot}-${i}`).set({ ver, d: data.slice(i * CH, (i + 1) * CH) }); await h.col.doc(`meta${slot}`).set({ ...meta, n, ver }); return true; })); }
export async function cloudList() { const h = await home(); if (!h) return null; const out = {}; for (const s of [1, 2, 3]) { const d = await h.col.doc(`meta${s}`).get(); if (d.exists) out[s] = d.data(); } return out; }
export async function cloudLoad(slot) { const h = await home(); if (!h) return null; const m = await h.col.doc(`meta${slot}`).get(); if (!m.exists) return null; const { n, ver } = m.data(); let s = ''; for (let i = 0; i < n; i++) { const d = await h.col.doc(`s${slot}-${i}`).get(); if (!d.exists || d.data().ver !== ver) throw new Error('雲端存檔還沒同步完成，稍後再試'); s += d.data().d; } return revive(LZ.decompressFromBase64(s)); }
