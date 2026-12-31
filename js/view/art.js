// 2D 繪圖：隊徽、球衣貼圖、臉部表情（全部原創、即時以 Canvas 繪製）
import { LOGOS, TEAMS } from '../data.js';
import { mix, lum, inkOn } from '../util.js';
import { PHYS } from '../league/player.js';

export const FONT = '"GoRound","Chiron GoRound TC","PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
export const NUMF = '"Barlow Condensed","Saira Condensed","Arial Narrow",sans-serif';
const tok = (c, t) => (c === 'c1' ? t.c1 : c === 'c2' ? t.c2 : c === 'w' ? '#FFFFFF' : c === 'k' ? t.dark : c);

export function drawLogo(g, team, x, y, s, { ring = null } = {}) {
  const t = TEAMS[team]; g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  if (ring) { g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = ring; for (const [d] of LOGOS[t.logo]) if (d.startsWith('M') && !d.includes('M34 25L30')) g.stroke(new Path2D(d)); }
  for (const [d, c] of LOGOS[t.logo]) { const p = new Path2D(d); if (t.logo === 'mahi' && d.startsWith('M34 25L30')) { g.lineWidth = 2; g.strokeStyle = tok(c, t); g.stroke(p); continue; } g.fillStyle = tok(c, t); g.fill(p, 'evenodd'); }
  g.restore();
}
export function logoSVG(team, size = 48, ring = null) {
  const t = TEAMS[team]; let s = '';
  if (ring) s += LOGOS[t.logo].filter(([d]) => !d.includes('M34 25L30')).map(([d]) => `<path d="${d}" fill="none" stroke="${ring}" stroke-width="9" stroke-linejoin="round"/>`).join('');
  s += LOGOS[t.logo].map(([d, c]) => (d.startsWith('M34 25L30') ? `<path d="${d}" fill="none" stroke="${tok(c, t)}" stroke-width="2"/>` : `<path d="${d}" fill="${tok(c, t)}" fill-rule="evenodd"/>`)).join('');
  return `<svg class="logo" viewBox="-6 -4 112 110" width="${size}" height="${size}" aria-hidden="true">${s}</svg>`;
}

// 人物貼圖配置（以 1024×512 為基準）
export const AT = { W: 1024, H: 512, face: (i) => [i * 192, 0, 192, 192], logo: [768, 0, 128, 128], patch: [896, 0, 128, 128], jersey: [0, 192, 640, 240], cell: (i) => [640 + (i % 12) * 32, 192 + Math.floor(i / 12) * 32, 32, 32] };
export const C = { skin: 0, skin2: 1, hair: 2, cap: 3, brim: 4, sleeve: 5, trim: 6, under: 7, pants: 8, sock: 9, shoe: 10, sole: 11, belt: 12, buckle: 13, bg: 14, gear: 15, gear2: 16, metal: 17, white: 18, black: 19, lip: 20, skirt: 21, pom: 22, pom2: 23, hair2: 24, band: 25, button: 26, collar: 27, sockT: 28, mask: 29, pipe: 30 };

const SKIN2 = (c) => mix(c, '#8A3B22', 0.16);
// 球衣樣式：主場白底、客場隊色底
// 環島解鎖的城市限定球衣：{隊伍: 球衣}，只套用在玩家操作的球隊
export const ALT = {}; export const setAlt = (o) => { for (const k in ALT) delete ALT[k]; Object.assign(ALT, o); };
export function kitOf(team, home) {
  const t = TEAMS[team], darkBase = !home, J = ALT[team]; if (J) return { base: J.base, ink: J.ink, acc: J.acc, pants: J.pants, sleeve: J.ink, cap: J.cap, brim: J.brim, under: J.acc, sock: J.cap, sockT: J.acc, darkBase: lum(J.base) < 0.3, t, alt: J };
  const base = home ? '#FFFFFF' : t.c1, ink = home ? t.c1 : lum(t.c1) > 0.42 ? t.c2 : '#FFFFFF';
  return { base, ink, acc: t.c2, pants: home ? '#FFFFFF' : team === 3 ? '#D6D6DE' : '#EDEFF2', sleeve: home ? (team === 2 ? t.c2 : t.c1) : t.c1, cap: t.cap, brim: team === 0 ? t.c2 : team === 1 ? t.c1 : team === 2 ? t.c1 : team === 3 ? t.c2 : team === 4 ? t.c1 : t.c2, under: team === 2 ? t.c2 : t.dark, sock: team === 2 ? t.c2 : t.c1, sockT: t.c2, darkBase, t };
}
export function paintAtlas(o) {
  const { look, k = 0.5, kind = 'player', team = 0, home = true, num = '', name = '' } = o;
  const cv = document.createElement('canvas'); cv.width = AT.W * k; cv.height = AT.H * k; const g = cv.getContext('2d'); g.scale(k, k);
  const skin = PHYS.SKIN[look.skin] || '#F3C9A5', sk2 = SKIN2(skin), hair = PHYS.HAIR[look.hc] || '#17161B', K = kitOf(team, home), t = K.t;
  const cell = (i, c) => { const [x, y, w, h] = AT.cell(i); g.fillStyle = c; g.fillRect(x, y, w, h); };
  g.fillStyle = skin; g.fillRect(0, 0, AT.W, AT.H);
  const bandC = ['#FFFFFF', '#10131C', t.c1, t.c2][look.band ?? 0];
  const col = { skin, skin2: sk2, hair, hair2: mix(hair, '#FFFFFF', 0.14), cap: K.cap, brim: K.brim, sleeve: K.base, trim: K.ink, under: look.under === 0 ? skin : K.under, pants: K.pants, sock: K.sock, sockT: K.sockT, shoe: mix(t.dark, '#101010', 0.35), sole: '#F4F4F2', belt: '#17181D', buckle: '#D7B45A', bg: '#FFFFFF', gear: t.dark, gear2: t.c1, metal: '#AEB6BF', white: '#FFFFFF', black: '#15161B', lip: '#B9564A', skirt: t.c1, pom: t.c1, pom2: lum(t.c2) < 0.05 ? '#FFFFFF' : t.c2, band: bandC, button: K.ink, collar: K.ink, mask: '#1B1D24', pipe: K.acc };
  if (kind === 'ump') Object.assign(col, { cap: '#15181F', brim: '#15181F', sleeve: '#1D2A3E', trim: '#E9EDF2', under: skin, pants: '#8D949C', sock: '#15181F', shoe: '#15161B', collar: '#E9EDF2', gear: '#15181F', gear2: '#2A3442', sockT: '#8D949C' });
  if (kind === 'cheer') Object.assign(col, { sleeve: K.base, shoe: '#FFFFFF', sole: K.ink, pants: skin, sock: '#FFFFFF', under: skin, sockT: t.c1 });
  if (kind === 'fan') Object.assign(col, { pants: '#2B3444', shoe: '#F1F1EF', sock: '#2B3444', sockT: '#2B3444', sleeve: t.c1, under: skin, cap: t.cap });
  if (kind === 'crew') Object.assign(col, { cap: '#F2B91D', brim: '#D99E12', sleeve: '#F2B91D', trim: '#FFFFFF', under: '#F2B91D', pants: '#22384F', sock: '#22384F', sockT: '#22384F', shoe: '#1B1D22', collar: '#D99E12', belt: '#D99E12', buckle: '#F2B91D' });
  for (const n in col) if (C[n] != null) cell(C[n], col[n]);
  // 球衣
  { const [x, y, w, h] = AT.jersey, bc = kind === 'crew' ? '#F2B91D' : kind === 'ump' ? '#1D2A3E' : kind === 'fan' ? t.c1 : K.base, ink = kind === 'ump' ? '#E9EDF2' : kind === 'fan' ? inkOn(t.c1) : K.ink; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = bc; g.fillRect(x, y, w, h);
    if (kind === 'crew') { g.fillStyle = '#FFFFFF'; g.fillRect(x, y + h * 0.62, w, 9); g.fillStyle = '#22384F'; g.font = `900 78px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('場務', x + 160, y + 78); } else if (kind !== 'ump') {
      if (K.alt && kind !== 'fan') { const p = K.alt.p; g.fillStyle = g.strokeStyle = K.acc; g.lineWidth = 7; g.globalAlpha = 0.85; if (p === 'wave') for (let r = 0; r < 2; r++) { g.beginPath(); for (let i = 0; i <= w; i += 8) g.lineTo(x + i, y + h - 34 - r * 20 + Math.sin(i / 16) * 7); g.stroke(); } else if (p === 'mount') { g.beginPath(); g.moveTo(x, y + h); for (let i = 0; i <= w; i += 40) g.lineTo(x + i, y + h - ((i / 40) % 2 ? 58 : 22)); g.lineTo(x + w, y + h); g.fill(); } else if (p === 'sun') { g.beginPath(); for (const a of [160, 480]) { g.moveTo(x + a, y + h); g.arc(x + a, y + h, 52, Math.PI, 0); } g.fill(); } else if (p === 'petal') { for (let i = 0; i < 34; i++) { g.beginPath(); g.ellipse(x + ((i * 97) % w), y + 12 + ((i * 53) % (h - 20)), 7, 4, i, 0, 7); g.fill(); } } else if (p === 'tile') { for (let i = 0; i < w; i += 32) g.fillRect(x + i, y + h - 40, 16, 16), g.fillRect(x + i + 16, y + h - 24, 16, 16); } else { g.fillRect(x, y, w, 16); for (let i = 12; i < w; i += 30) { g.beginPath(); g.arc(x + i, y + h - 16, 5, 0, 7); g.fill(); } } g.globalAlpha = 1; } else {
      if (home && (team === 0 || team === 4) && kind !== 'fan') { g.fillStyle = mix(bc, ink, 0.28); for (let i = 0; i < 40; i++) g.fillRect(x + i * 16 + 6, y, 1.6, h); }
      if (!home || kind === 'fan') { g.fillStyle = mix(bc, '#000000', 0.12); g.fillRect(x, y + h - 26, w, 26); }
      // 肩部與側邊配色
      if (team === 1 || team === 5) { g.fillStyle = K.acc; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y + 20); g.lineTo(x, y + 20); g.fill(); }
      if (team === 3) { g.fillStyle = home ? t.c1 : '#FFFFFF'; g.beginPath(); g.moveTo(x + 404, y); g.lineTo(x + 480, y + 104); g.lineTo(x + 556, y); g.lineTo(x + 530, y); g.lineTo(x + 480, y + 70); g.lineTo(x + 430, y); g.fill(); }
      if (team === 2) { g.fillStyle = mix(bc, t.c2, home ? 0.9 : 0.85); for (const [a, b, r] of [[300, 40, 13], [330, 90, 10], [296, 140, 12], [336, 170, 9], [306, 205, 11], [20, 60, 12], [634, 110, 12], [16, 150, 10], [628, 190, 10], [628, 40, 9]]) { g.beginPath(); g.ellipse(x + a, y + b, r, r * 0.74, 0.5, 0, 7); g.fill(); } } }
    }
    // 前襟鈕扣與胸前字樣
    g.fillStyle = mix(bc, '#000000', 0.18); g.fillRect(x + 479, y, 2.4, h); g.fillStyle = ink; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(x + 480, y + 34 + i * 45, 4.4, 0, 7); g.fill(); }
    if (kind === 'player' || kind === 'cheer' || kind === 'fan') {
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const eff = team === 3 && home ? '#FFFFFF' : bc;
      const txt = (s, cx, cy, f, lw, c = ink) => { g.font = f; g.lineWidth = lw; g.strokeStyle = K.acc === c ? eff : lum(K.acc) < 0.06 && lum(bc) < 0.1 ? '#FFFFFF' : K.acc; if (lw) g.strokeText(s, cx, cy); g.fillStyle = c; g.fillText(s, cx, cy); };
      const nk = t.nick; txt(nk, x + 480, y + 84, `900 ${nk.length > 2 ? 44 : 54}px ${FONT}`, 7, team === 3 && home ? t.c1 : ink);
      if (num !== '' && kind === 'player') { txt(String(num), x + 556, y + 142, `800 50px ${NUMF}`, 5); txt(String(num), x + 160, y + 138, `800 142px ${NUMF}`, 11); if (name) { const n = name.replace('．', ''); txt(n, x + 160, y + 44, `800 ${n.length > 4 ? 25 : 32}px ${FONT}`, 0); } }
      if (kind === 'fan') { txt('應援', x + 160, y + 116, `900 84px ${FONT}`, 8); }
      if (kind === 'cheer') { txt(nk, x + 160, y + 110, `900 56px ${FONT}`, 6); }
    }
    g.restore(); }
  // 帽徽
  { const [x, y, w, h] = AT.logo; g.fillStyle = kind === 'ump' ? '#15181F' : kind === 'crew' ? '#F2B91D' : K.cap; g.fillRect(x, y, w, h); if (kind === 'crew') { /* 素面帽 */ } else if (kind !== 'ump') drawLogo(g, team, x + 20, y + 18, 88, { ring: '#FFFFFF' }); else { g.fillStyle = '#E9EDF2'; g.font = `800 40px ${NUMF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FBL', x + 64, y + 66); } }
  { const [x, y, w, h] = AT.patch; g.fillStyle = col.sleeve; g.fillRect(x, y, w, h); if (kind === 'player') drawLogo(g, team, x + 14, y + 14, 100); }
  for (let i = 0; i < 4; i++) drawFace(g, ...AT.face(i), look, i, skin, sk2, hair, kind);
  return cv;
}

// 臉：0 平常 1 開心 2 專注 3 閉眼／懊惱
function drawFace(g, X, Y, W, H, L, ex, skin, sk2, hair, kind) {
  g.save(); g.beginPath(); g.rect(X, Y, W, H); g.clip(); g.fillStyle = skin; g.fillRect(X, Y, W, H); g.translate(X + W / 2, Y + H / 2);
  const fem = kind === 'cheer'; if (ex === 3 && L.worry) ex = 4; // 教練：眉頭緊鎖
  g.fillStyle = mix(skin, '#F0705A', fem ? 0.38 : 0.26); for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 50, 27, 15, 9.5, 0, 0, 7); g.fill(); }
  const ex2 = 31, ey = 3, dk = '#1B1417', irisC = ['#3A2418', '#2B1C16', '#4A2E1C', '#1F2A3A', '#2A1C14', '#45321E'][L.eye % 6];
  for (const s of [-1, 1]) {
    g.save(); g.translate(s * ex2, ey);
    if (ex === 1 || (ex === 3 && !fem)) { g.strokeStyle = dk; g.lineWidth = 6.5; g.lineCap = 'round'; g.beginPath(); if (ex === 1) g.arc(0, 6, 12.5, Math.PI * 1.12, Math.PI * 1.88); else { g.moveTo(-12, s * -4); g.lineTo(12, s * 4); } g.stroke(); g.restore(); continue; }
    if (ex === 3) { g.strokeStyle = dk; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(0, -3, 12, 0.2, Math.PI - 0.2); g.stroke(); g.restore(); continue; }
    const v = L.eye % 6, w = [12, 13.5, 11, 14, 12.5, 11][v] + (fem ? 2.5 : 0), h = [16.5, 14, 13, 17, 12, 17.5][v] + (fem ? 3 : 0) - (ex === 2 ? 3 : ex === 4 ? 4 : 0);
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, 7); g.fill();
    g.fillStyle = irisC; g.beginPath(); g.ellipse(-s * 1, 1, w * 0.72, h * 0.8, 0, 0, 7); g.fill(); g.fillStyle = '#0E0B0C'; g.beginPath(); g.ellipse(-s * 1, 1.5, w * 0.42, h * 0.5, 0, 0, 7); g.fill();
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.ellipse(-s * 1 + 3.8, -h * 0.34, 3.7, 4.4, 0, 0, 7); g.fill(); g.beginPath(); g.arc(-s * 1 - 3.6, h * 0.36, 1.9, 0, 7); g.fill();
    g.strokeStyle = dk; g.lineCap = 'round'; g.lineWidth = fem ? 5.2 : 4.6; g.beginPath(); const tilt = [0, -2, 3, 0, 4, -1][v] + (ex === 2 ? 5 : ex === 4 ? 7 : 0); g.moveTo(-w - 1, -h * 0.42 + (s > 0 ? tilt : -tilt * 0.3)); g.quadraticCurveTo(0, -h - 3, w + 1, -h * 0.42 + (s > 0 ? -tilt * 0.3 : tilt)); g.stroke();
    if (fem) { g.lineWidth = 3.4; g.beginPath(); g.moveTo(s * w, -h * 0.4); g.lineTo(s * (w + 7), -h * 0.74); g.stroke(); }
    g.restore();
  }
  // 眉
  g.strokeStyle = mix(hair, '#1B1417', 0.35); g.lineCap = 'round'; const bw = fem ? 4 : [8.5, 6.5, 10.5, 7.5][L.brow % 4];
  for (const s of [-1, 1]) { const dy = ex === 4 ? 9 : ex === 2 ? 7 : ex === 1 ? -5 : ex === 3 ? -1 : 0, a = ex === 4 ? 13 : ex === 2 ? 7 : ex === 3 ? -6 : [1, -1, 3, 0][L.brow % 4]; g.lineWidth = bw; g.beginPath(); g.moveTo(s * 18, -25 + dy + a); g.quadraticCurveTo(s * 32, -32 + dy, s * 47, -24 + dy - a * 0.5); g.stroke(); }
  if (ex === 4) { g.lineWidth = 3; g.globalAlpha = 0.75; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 6, -30); g.quadraticCurveTo(s * 3.5, -22, s * 5, -13); g.stroke(); } for (const y of [-47, -56]) { g.beginPath(); g.moveTo(-20, y); g.quadraticCurveTo(0, y - 5, 20, y); g.stroke(); } g.globalAlpha = 1; }
  // 鼻影
  g.fillStyle = sk2; g.beginPath(); g.ellipse(0, 24, 6, 3.4, 0, 0, 7); g.fill();
  // 嘴
  g.strokeStyle = '#7A2F2A'; g.lineWidth = 4.6; const my = 44;
  if (ex === 1) { g.fillStyle = '#8E2B2B'; g.beginPath(); g.moveTo(-20, my - 5); g.quadraticCurveTo(0, my - 1, 20, my - 5); g.quadraticCurveTo(15, my + 20, 0, my + 20); g.quadraticCurveTo(-15, my + 20, -20, my - 5); g.fill(); g.fillStyle = '#FFFFFF'; g.beginPath(); g.moveTo(-17, my - 4); g.quadraticCurveTo(0, my, 17, my - 4); g.lineTo(14, my + 4); g.quadraticCurveTo(0, my + 7, -14, my + 4); g.fill(); g.fillStyle = '#E8736B'; g.beginPath(); g.ellipse(0, my + 16, 8, 4.4, 0, 0, 7); g.fill(); }
  else if (ex === 2) { g.beginPath(); g.moveTo(-11, my + 1); g.lineTo(11, my - 1); g.stroke(); }
  else if (ex === 4) { g.lineWidth = 5; g.beginPath(); g.arc(0, my + 15, 17, Math.PI * 1.22, Math.PI * 1.78); g.stroke(); }
  else if (ex === 3) { g.beginPath(); g.arc(0, my + 9, 10, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); }
  else { const m = L.mouth % 5; g.beginPath(); if (fem || m === 0) { g.arc(0, my - 10, 13, 0.5, Math.PI - 0.5); } else if (m === 1) { g.moveTo(-10, my); g.lineTo(10, my); } else if (m === 2) { g.moveTo(-11, my + 1); g.quadraticCurveTo(2, my + 6, 13, my - 4); } else if (m === 3) { g.arc(0, my - 6, 9, 0.35, Math.PI - 0.35); } else { g.moveTo(-9, my + 2); g.quadraticCurveTo(0, my - 3, 9, my + 2); } g.stroke(); }
  // 鬍子
  if (L.beard && !fem) { const bc = mix(hair, skin, L.beard === 1 ? 0.62 : 0.12); g.fillStyle = bc; if (L.beard === 1) { g.globalAlpha = 0.55; g.beginPath(); g.moveTo(-62, 26); g.quadraticCurveTo(-50, 74, 0, 80); g.quadraticCurveTo(50, 74, 62, 26); g.quadraticCurveTo(40, 58, 18, 58); g.quadraticCurveTo(0, 62, -18, 58); g.quadraticCurveTo(-40, 58, -62, 26); g.fill(); g.globalAlpha = 1; } else if (L.beard === 2) { g.beginPath(); g.moveTo(-17, 34); g.quadraticCurveTo(0, 28, 17, 34); g.quadraticCurveTo(10, 40, 0, 37); g.quadraticCurveTo(-10, 40, -17, 34); g.fill(); g.beginPath(); g.ellipse(0, 66, 11, 9, 0, 0, 7); g.fill(); } else { g.beginPath(); g.moveTo(-70, 14); g.quadraticCurveTo(-66, 78, 0, 88); g.quadraticCurveTo(66, 78, 70, 14); g.quadraticCurveTo(54, 36, 24, 34); g.quadraticCurveTo(0, 26, -24, 34); g.quadraticCurveTo(-54, 36, -70, 14); g.fill(); g.fillStyle = skin; g.beginPath(); g.ellipse(0, my + 1, 15, 6.5, 0, 0, 7); g.fill(); g.strokeStyle = '#7A2F2A'; g.lineWidth = 4; g.beginPath(); g.moveTo(-9, my + 1); g.lineTo(9, my + 1); g.stroke(); } }
  if (L.black && !fem) { g.fillStyle = '#15161B'; for (const s of [-1, 1]) { g.beginPath(); g.roundRect(s * 32 - 13, 21, 26, 7.5, 3); g.fill(); } }
  if (L.glass) { g.strokeStyle = '#1B1D24'; g.lineWidth = 4.6; g.fillStyle = 'rgba(160,205,235,.28)'; for (const s of [-1, 1]) { g.beginPath(); g.roundRect(s * 31 - 21, -17, 42, 38, 13); g.fill(); g.stroke(); } g.beginPath(); g.moveTo(-10, -2); g.lineTo(10, -2); g.stroke(); }
  g.restore();
}
