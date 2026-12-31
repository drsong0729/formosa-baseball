// 帳號與雲端同步。兩種來源：Google（自己的網站＋Firebase）、Claude（在 Claude 裡開啟時自動使用你的帳號）
import * as SV from './save.js';
import CFG from './firebase-config.js';

export const acct = { kind: 'guest', uid: null, name: '一日球迷', photo: '', sync: 'off', at: 0, ready: false, err: '' };
const subs = new Set(); export const onAcct = (f) => { subs.add(f); return () => subs.delete(f); }; const tell = () => { for (const f of [...subs]) f(acct); };
export const inClaude = () => !!window.claude?.use; export const canGoogle = () => !!CFG.apiKey && !inClaude();
export const signed = () => acct.kind !== 'guest';
let drv = null, G = null, ask = async () => 'local'; export const onConflict = (f) => { ask = f; };
const hash = (s) => { let a = 5381, b = 52711; for (const c of String(s)) { a = (a * 33) ^ c.charCodeAt(0); b = (b * 33) ^ c.charCodeAt(0); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
const set = (o) => { Object.assign(acct, o); tell(); };

// ── 資料層：每位玩家自己的一疊文件 ──
async function claudeDrv() { const [db, u] = await Promise.all([SV.cap('db'), SV.cap('user')]); if (!db || !u) return null; const id = await u.id(); if (!id) return null; const col = db.collection('data/users/' + id); return { uid: id, CH: 180000, get: async (k) => { const d = await col.doc(k).get(); return d.exists ? d.data() : null; }, put: (k, o) => col.doc(k).set(o), del: (k) => col.doc(k).delete() }; }
async function google() { return (G ||= (await import('./cloud-google.js')).make(CFG)); }

// ── 登入／登出 ──
async function enter(kind, d, info) {
  drv = d; const ns = (kind === 'claude' ? 'c_' : 'u_') + hash(d.uid); set({ kind, uid: d.uid, name: info.name || 'Claude 帳號', photo: info.photo || '', email: info.email || '', sync: 'busy', ns }); SV.setNs(ns);
  if (kind === 'google') google().then((g) => g.accReg()).catch((e) => console.info('帳號名單', e?.code || e)); await pull(); if (kind === 'claude' && acct.sync === 'ok') { await oldCloud().catch((e) => console.warn(e)); SV.adopt('g', ns); mark('*'); tell(); } return acct; // 先看雲端有什麼，再把這台的進度放進空欄位
}
let rdy; export const whenReady = new Promise((r) => (rdy = r));
export async function init() {
  SV.setNs('g'); SV.migrate(); try { if (inClaude()) { const d = await claudeDrv(); if (d) await enter('claude', d, {}); } else if (CFG.apiKey) { const g = await google(), u = await g.current(); if (u) await enter('google', g.driver(u.uid), u); } } catch (e) { console.warn('帳號', e); set({ err: msg(e) }); } set({ ready: true }); rdy(acct);
}
export async function login() { const g = await google(), u = await g.signIn(); await enter('google', g.driver(u.uid), u); return acct; }
export async function logout() { const ns = acct.ns, ok = await flush(); await (await google()).signOut(); if (ok) SV.clearNs(ns); drv = null; SV.setNs('g'); set({ kind: 'guest', uid: null, name: '一日球迷', photo: '', email: '', sync: 'off', ns: null, err: '' }); return ok; }
export const guestHas = () => { const p = SV.prof('g'); return Object.keys(SV.allMeta('g')).length > 0 || Object.keys(p.ach).length > 0 || Object.keys(p.x || {}).length > 0; };
export function bringGuest() { const r = SV.adopt('g', acct.ns); mark('*'); tell(); return r; }
export const msg = (e) => { const c = e?.code || ''; return /popup-closed|cancelled-popup/.test(c) ? '登入視窗關掉了，再按一次就可以' : /popup-blocked/.test(c) ? '瀏覽器擋住了登入視窗，請允許彈出視窗後再試' : /unauthorized-domain/.test(c) ? '這個網址還沒加到 Google 登入的授權網域' : /operation-not-supported|web-storage/.test(c) ? '這個瀏覽器不支援 Google 登入，請改用 Chrome 或 Safari 開啟' : /permission-denied/.test(c) ? '雲端拒絕了這次存取，請重新登入' : /unavailable|network|Failed to fetch/i.test(c + (e?.message || '')) ? '網路不穩，稍後會再試' : e?.message || '發生錯誤，請再試一次'; };

// ── 意見回饋 ──
// 這裡只決定要不要顯示管理畫面；真正的權限在 firestore.rules，改這行也讀不到資料
const ADMIN = '4w4u3vfncw7d';
export const isAdmin = () => acct.kind === 'google' && hash(acct.email.toLowerCase()) === ADMIN;
export const fbSend = async (t) => (await google()).fbSend(t); export const fbList = async (a) => (await google()).fbList(a); export const fbDel = async (id) => (await google()).fbDel(id);
export const accList = async (a) => (await google()).accList(a); export const accCount = async () => (await google()).accCount();

// ── 每日挑戰排行榜：每人每天一筆，只存暱稱與分數 ──
export async function boardPut(day, o) { if (acct.kind === 'google') return (await google()).boardPut(day, o); if (acct.kind === 'claude') { const db = await SV.cap('db'); return db.collection('board-' + day).doc(acct.uid).set({ ...o, at: Date.now() }); } throw new Error('登入後才能參加排名'); }
export async function boardTop(day) { if (acct.kind === 'google' || (acct.kind === 'guest' && canGoogle())) return (await google()).boardTop(day); if (acct.kind === 'claude') { const db = await SV.cap('db'), s = await db.collection('board-' + day).orderBy('s', 'desc').limit(50).get(); return s.docs.map((d) => ({ id: d.id, ...d.data() })); } return []; }

// ── 同步 ──
let line = Promise.resolve(); const inLine = (f) => { const p = line.then(f, f); line = p.catch(() => {}); return p; };
const clean = (m) => { const { base, dirty, remote, ...o } = m;    return JSON.parse(JSON.stringify(o)); };
export const pull = () => inLine(async () => {
  if (!drv) return; set({ sync: 'busy' }); try {
    const D = (await drv.get('acct')) || { metas: {} }, L = SV.rawMeta(), C = D.metas || {}; for (const s of new Set([...Object.keys(L), ...Object.keys(C)])) { const l = L[s], c = C[s]; if (!c) { if (l && !l.dirty) l.dirty = 1; continue; } if (!l || (c.ver !== l.base && !l.dirty) || (c.ver !== l.base && c.at > l.at)) { if (l?.dirty && !l.del && !c.del) { l.clash = 1; continue; } if (c.del) L[s] = { ...c, base: c.ver }; else L[s] = { ...c, base: c.ver, remote: 1 }; } }
    SV.putMeta(L); if (D.prof) { const p = SV.prof(); SV.putProf({ ...SV.mergeProf(p, D.prof), dirty: p.dirty }); } set({ sync: 'ok', at: Date.now(), err: '' });
  } catch (e) { set({ sync: 'err', err: msg(e) }); }
}).then(() => mark('*'));
async function pushAll() {
  if (!drv) return true; const L = SV.rawMeta(), P = SV.prof(), W = Object.entries(L).filter(([, m]) => m.dirty); if (!W.length && !P.dirty) return true; set({ sync: 'busy' });
  try {
    const D = (await drv.get('acct')) || { metas: {} }, C = D.metas || {}; for (const [s, m] of W) {
      const c = C[s]; if (c && !c.del && !m.del && c.ver !== m.base) { const v = await ask(s, m, c); if (v === 'cloud') { const a = SV.rawMeta(); a[s] = { ...c, base: c.ver, remote: 1 }; SV.putMeta(a); continue; } }
      const ver = Date.now().toString(36) + Math.random().toString(36).slice(2, 5); if (m.del) { for (let i = 0; i < (c?.n || 0); i++) await drv.del(`sv-${s}-${i}`); C[s] = { del: 1, at: m.at, ver }; } else { const t = SV.getText(s); if (!t) continue; const data = SV.b64(t), n = Math.ceil(data.length / drv.CH); for (let i = 0; i < n; i++) await drv.put(`sv-${s}-${i}`, { ver, d: data.slice(i * drv.CH, (i + 1) * drv.CH) }); for (let i = n; i < (c?.n || 0); i++) await drv.del(`sv-${s}-${i}`); C[s] = { ...clean(m), n, ver }; }
      const a = SV.rawMeta(); if (a[s]) { const same = a[s].at === m.at; a[s] = { ...a[s], base: ver, dirty: same ? 0 : 1, clash: 0 }; SV.putMeta(a); }
    }
    const pr = D.prof ? SV.mergeProf(P, D.prof) : { ach: P.ach, rec: P.rec, x: P.x || {} }; await drv.put('acct', { metas: C, prof: pr, at: Date.now(), v: 1 }); const now = SV.prof(); SV.putProf({ ...SV.mergeProf(now, pr), dirty: JSON.stringify([now.rec, now.x]) === JSON.stringify([P.rec, P.x]) && Object.keys(now.ach).length === Object.keys(P.ach).length ? 0 : 1 }); set({ sync: 'ok', at: Date.now(), err: '' }); return true;
  } catch (e) { console.warn('同步', e); set({ sync: 'err', err: msg(e) }); return false; }
}
let tm = 0; export function mark(slot, ms = 12000) { if (!drv) return;  clearTimeout(tm); tm = setTimeout(() => inLine(pushAll), slot === '*' ? 600 : ms); }
export const flush = () => { clearTimeout(tm); return inLine(pushAll); };
// 只有摘要、內容還在雲端的存檔：開啟時才下載
export async function fetchSlot(slot) {
  const m = SV.rawMeta()[slot]; if (!m?.remote) return; if (!drv) throw new Error('要先登入才能下載這份進度'); await inLine(async () => { const C = ((await drv.get('acct')) || {}).metas?.[slot]; if (!C || C.del) throw new Error('雲端找不到這份進度'); let t = ''; for (let i = 0; i < C.n; i++) { const d = await drv.get(`sv-${slot}-${i}`); if (!d || d.ver !== C.ver) throw new Error('另一台裝置正在上傳這份進度，過一分鐘再試'); t += d.d; } SV.putText(slot, SV.unb64(t), { ...C, base: C.ver }); });
}
export async function wipeCloud() { if (!drv) return; await inLine(async () => { const D = await drv.get('acct'); for (const [s, m] of Object.entries(D?.metas || {})) for (let i = 0; i < (m.n || 0); i++) await drv.del(`sv-${s}-${i}`); await drv.del('acct'); if (acct.kind === 'google') await (await google()).accDel().catch(() => {}); }); SV.clearNs(acct.ns); tell(); }
// 舊版雲端備份（三個欄位）搬過來，只做一次
async function oldCloud() { if (await drv.get('acct')) return; for (const s of [1, 2, 3]) { const m = await drv.get('meta' + s); if (!m) continue; const A = SV.allMeta(); if (Object.values(A).some((x) => x.name === m.name && x.mode === m.mode && x.at >= m.at - 60000)) continue; let t = ''; for (let i = 0; i < m.n; i++) { const d = await drv.get(`s${s}-${i}`); if (!d || d.ver !== m.ver) { t = ''; break; } t += d.d; } if (!t) continue; let k = m.mode === 'career' ? SV.freeCareer() : A.gm ? null : 'gm'; if (!k) { let i = 1; while (A['x' + i]) i++; k = 'x' + i; } const { n, ver, ...q } = m;   SV.putText(k, SV.unb64(t), { ...q, dirty: 1 }); } }
document.addEventListener?.('visibilitychange', () => { if (document.hidden && drv) flush(); });
