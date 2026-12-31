// 紀念卡：自己打出精彩表現時，把那一刻的畫面收成卡片。資料跟著帳號走，照片存在這台裝置（換裝置會改用球員圖）
import { X, put } from '../ext.js';
import { TEAMS, PARKS } from '../data.js';
import { shot } from '../view/portrait.js';
import { F, N, text } from './share.js';
import { modal } from './kit.js';
import { mix } from '../util.js';

export const RAR = [{ n: '銅卡', c: '#A9724A', c2: '#E3BE9C' }, { n: '銀卡', c: '#8794A6', c2: '#E6ECF2' }, { n: '金卡', c: '#C08A12', c2: '#FFE08A' }, { n: '傳說卡', c: '#7A2FD0', c2: '#FF8FC7' }];
const MAX = 150;
// ── 比賽中：哪些時刻值得留下 ──
export class Watch {
  constructor(m) { this.m = m; this.L = []; this.ph = null; this.T0 = Date.now(); }
  mine(pid, side) { const c = this.m.ctl; return c.side === side && (c.mode === 'team' || +pid === +c.pid); }
  add(r, k, pid, side, s, pose, photo = this.ph) { const m = this.m, p = m.get(pid); if (!p?.look) return; this.L.push({ r, k, s, photo, d: { n: p.name, num: p.num ?? '', tm: m.gs.sides[side].team, ho: side, look: p.look, pos: p.pos, th: p.throws, ba: p.bats, pose, pk: m.gs.park } }); }
  ev(t, d) {
    const m = this.m, g = m.gs, c = m.core; if (m.sim) return; if (t === 'batter') this.sc = [...g.score];
    if (t === 'hit' && d.fair) { this.ph = null; m.photo(0.02, (x) => (this.ph = x)); } if ((t === 'out' || t === 'field') && d.dive) { const pid = d.by ?? c.f[d.pos]?.pid; if (pid && this.mine(pid, g.fld) && !this.dv) { this.dv = 1; let q = null; m.photo(0.12, (x) => { q = x; this.add(1, '美技飛撲', pid, 1 - c.gs.half, '把不可能的球撲下來', 'clap', q); }); } }
    if (t !== 'play') return; const e = d.ev, b = e.half, sc = `${TEAMS[g.sides[0].team].nick} ${g.score[0]}：${g.score[1]} ${TEAMS[g.sides[1].team].nick}`, in_ = `${e.inn} 局${b ? '下' : '上'}`;
    if (this.mine(d.pid, b)) {
      const wo = d.over && e.runs && b === 1, lead = this.sc && this.sc[b] < this.sc[1 - b] && g.score[b] > g.score[1 - b]; if (/^([123]B|HR)$/.test(d.code)) this.first('h1', d.pid, b); if (d.code === 'HR') this.first('hr1', d.pid, b);
      if (d.code === 'HR') this.add(e.runs === 4 || (wo && lead) ? 3 : wo || lead ? 2 : 1, wo ? '再見全壘打' : e.runs === 4 ? '滿貫全壘打' : lead ? '逆轉全壘打' : '全壘打', d.pid, b, `${in_}　${Math.round(e.ph?.dist || 0)} 公尺　${sc}`, 'joy'); else if (wo) this.add(2, '再見一擊', d.pid, b, `${in_}　${sc}`, 'joy'); else if (lead && g.inn >= g.innings - 1) this.add(2, '逆轉安打', d.pid, b, `${in_}　${sc}`, 'stance'); else if (d.code === '3B') this.add(0, '三壘安打', d.pid, b, in_, 'stance');
    }
    if (this.mine(e.pit, 1 - b) && d.code === 'K') { this.first('k1', e.pit, 1 - b); const full = this.sc && g.outs >= 3; if (d.over || (full && c.recent?.length)) { let q = null; m.photo(0.1, (x) => { q = x; if (d.over) this.add(2, '關門三振', e.pit, 1 - b, sc, 'pump', q); else if (!this.kc) { this.kc = 1; this.add(0, '三振收工', e.pit, 1 - b, in_, 'pump', q); } }); } }
    if (this.m.ctl.mode === 'team' && this.m.ctl.side === 1 - b && e.po >= 2 && !this.dp) { this.dp = 1; const f = e.fielder && m.get(e.fielder) ? e.fielder : null; if (f) this.add(0, '雙殺守備', f, 1 - b, in_, 'clap'); }
  }
  first(k, pid, side) { if (X('mem')[k]) return; const m = this.m, p = m.get(pid); put('mem', k, { at: Date.now(), n: p.name, pk: m.gs.park, tm: m.gs.sides[side].team }); }
  over(g) { const m = this.m, s = m.ctl.side; if (!g.over || s < 0 || m.gm) return this.trim(); if (g.result?.win === s) { const k = 'w1'; this.first(k, g.result.mvp ?? g.pit[s], s); } if (m.ctl.mode === 'team' || g.used[s].includes(m.ctl.pid)) for (const id of g.used[s]) { const p = g.box[id].p; if (m.ctl.mode === 'solo' && +id !== +m.ctl.pid) continue; if (p.so >= 10) this.add(2, `${p.so} 次三振`, id, s, '投手丘上的主宰', 'pump'); if (p.sho && p.o >= 15) this.add(p.h === 0 ? 3 : 2, p.h === 0 ? '無安打比賽' : '完投完封', id, s, `被打 ${p.h} 支安打`, 'pump'); } if ((m.qst?.n || 0) >= 3 && !this.L.length) { const id = g.result?.mvp ?? g.sides[s].order[0].pid; const sd = g.sides[0].order.some((o) => o.pid === id) || g.used[0].includes(id) ? 0 : 1; this.add(0, '任務全勤', sd === s ? id : g.sides[s].order[2].pid, s, `完成 ${m.qst.n} 個賽中任務`, 'hands'); } this.trim(); }
  trim() { this.L = this.L.sort((a, b) => b.r - a.r).slice(0, 4); }
}
// ── 照片存在 IndexedDB ──
let DB = null; const db = () => (DB ||= new Promise((ok, no) => { const r = indexedDB.open('fbl-cards', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const pic = { put: async (k, b) => { const d = await db(); return new Promise((ok) => { const t = d.transaction('p', 'readwrite'); t.objectStore('p').put(b, k); t.oncomplete = () => ok(1); t.onerror = () => ok(0); }); }, get: async (k) => { try { const d = await db(); return await new Promise((ok) => { const r = d.transaction('p').objectStore('p').get(k); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); } catch { return null; } } };
export function keepCards(L) {
  const out = [], n = Object.keys(X('card')).length; L.forEach((c, i) => { if (n + out.length >= MAX && c.r < 2) return; const id = Date.now().toString(36) + i + Math.random().toString(36).slice(2, 4), o = { at: Date.now() + i, r: c.r, k: c.k, s: c.s, ...c.d }; put('card', id, o); mem.set(id, c.photo || null); out.push(id); if (c.photo) c.photo.toBlob((b) => b && pic.put(id, b).catch(() => {}), 'image/jpeg', 0.72); }); return out;
}
const mem = new Map(); async function photoOf(id) { if (mem.has(id)) return mem.get(id); let im = null; const b = await pic.get(id); if (b) im = await createImageBitmap(b).catch(() => null); mem.set(id, im); return im; }
const LK = ['skin', 'hair', 'hc', 'eye', 'brow', 'mouth', 'beard', 'glass', 'black', 'h', 'w', 'socks', 'stance', 'motion', 'glove', 'bat', 'band', 'under']; export const safeLook = (l) => Object.fromEntries(LK.map((k) => [k, Math.max(0, Math.min(k === 'h' || k === 'w' ? 1.3 : 12, +l?.[k] || 0))]).map(([k, v]) => [k, (k === 'h' || k === 'w') && v < 0.7 ? 1 : v]));
export async function drawCard(cv, id, c = X('card')[id], W = 500) {
  const H = W * 1.4, k = W / 500, g = cv.getContext('2d'); cv.width = W; cv.height = H; g.scale(k, k); await document.fonts?.ready; const R = RAR[c.r] || RAR[0], T = TEAMS[c.tm] || TEAMS[0], P = PARKS[c.pk] || PARKS[0], rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
  const fr = g.createLinearGradient(0, 0, 500, 700); if (c.r === 3) { ['#FF6FB5', '#FFD36B', '#6BE3C0', '#6FA8FF', '#C48BFF'].forEach((x, i) => fr.addColorStop(i / 4, x)); } else { fr.addColorStop(0, R.c2); fr.addColorStop(0.5, R.c); fr.addColorStop(1, R.c2); } g.fillStyle = fr; g.fillRect(0, 0, 500, 700);
  g.save(); rr(18, 18, 464, 664, 14); g.clip(); g.fillStyle = mix(T.c1, '#FFFFFF', 0.25); g.fillRect(0, 0, 500, 700); const im = id ? await photoOf(id) : null; if (im) { const s = Math.max(464 / im.width, 500 / im.height); g.drawImage(im, 250 - (im.width * s) / 2, 18, im.width * s, im.height * s); } else { g.fillStyle = mix(T.c1, '#FFFFFF', 0.45); for (let i = -6; i < 12; i++) { g.beginPath(); g.moveTo(i * 60, 18); g.lineTo(i * 60 + 30, 18); g.lineTo(i * 60 + 230, 540); g.lineTo(i * 60 + 200, 540); g.fill(); } }
  try { const p = { id: 'cd' + (id || c.n + c.at), look: safeLook(c.look), num: String(c.num).slice(0, 3), name: String(c.n).slice(0, 12), throws: c.th === 'L' ? 'L' : 'R', bats: c.ba === 'L' ? 'L' : 'R', pos: String(c.pos || 'DH'), team: T.id }, h = shot(p, { team: T.id, home: c.ho !== 0, view: 'half', w: 380, h: 475, pose: ['joy', 'stance', 'pump', 'clap', 'hands'].includes(c.pose) ? c.pose : 'hands', face: 2 }); g.shadowColor = 'rgba(255,255,255,.95)'; g.shadowBlur = 14; g.drawImage(h, im ? 190 : 90, 70, 380 * (im ? 0.92 : 1), 475 * (im ? 0.92 : 1)); g.shadowBlur = 0; } catch { /* 沒有人像也能看 */ }
  g.fillStyle = '#FFFFFF'; g.fillRect(18, 500, 464, 182); g.fillStyle = T.c1; g.fillRect(18, 500, 464, 8); text(g, c.k, 38, 562, F(900, 42), '#0E1B2C', 'left', 330); text(g, `${c.n}`, 38, 602, F(800, 27), T.dark, 'left', 300); text(g, String(c.num), 462, 602, N(64), T.c1, 'right'); text(g, c.s || '', 38, 636, F(500, 19), '#4A5A69', 'left', 424); const d = new Date(c.at); text(g, `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}　${P.name}`, 38, 666, F(500, 19), '#4A5A69', 'left', 330); text(g, R.n, 462, 666, F(900, 19), R.c, 'right'); g.restore(); return cv;
}
// 賽後：等其他視窗關掉再出現
export function popCards(app, L) {
  if (!L.length) return; const go = () => { if (app.m || document.querySelector('.mwrap') || document.querySelector('.load')) return void setTimeout(go, 700); app.snd.jingle('levelup', 0.6); modal({ title: `獲得 ${L.length} 張紀念卡`, cls: 'mid', html: `<div class="cds">${L.map((id) => `<div><canvas data-cd="${id}" style="width:100%;border-radius:10px"></canvas></div>`).join('')}</div>`, acts: [{ t: '到卡冊看', v: 'go' }, { t: '收下', v: 'ok', cls: 'pri' }], mount: (w) => w.querySelectorAll('canvas[data-cd]').forEach((c) => drawCard(c, c.dataset.cd).catch((e) => console.warn(e))) }).then((v) => { if (v === 'go') app.go('cards'); }); }; setTimeout(go, 1500);
}
