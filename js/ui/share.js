// 戰績圖：畫成一張直式圖片，讓玩家儲存或分享
import * as SV from '../save.js';
import { SITE } from '../ext.js';
import { modal, toast } from './kit.js';
export const F = (w, s) => `${w} ${s}px GoRound,"Chiron GoRound TC","PingFang TC","Noto Sans TC",sans-serif`, N = (s) => `700 ${s}px "Barlow Condensed",GoRound,sans-serif`;
export function text(g, t, x, y, font, col, al = 'left', max = 0) { g.font = font; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'alphabetic'; if (max) { let s = +/(\d+)px/.exec(font)[1]; while (g.measureText(t).width > max && s > 14) { s -= 2; g.font = font.replace(/\d+px/, s + 'px'); } } g.fillText(t, x, y); }
export function wrap(g, t, x, y, font, col, max, lh) { g.font = font; g.fillStyle = col; g.textAlign = 'left'; let l = ''; for (const c of t) { if (g.measureText(l + c).width > max) { g.fillText(l, x, y); y += lh; l = c; } else l += c; } g.fillText(l, x, y); return y; }
// o：{kicker,title,big,unit,rows:[[標題,值]],line,photo,hero,col}
export async function poster(o) {
  await document.fonts?.ready; const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const g = c.getContext('2d'), col = o.col || '#D8232A'; g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 1080, 1350);
  if (o.photo) { const k = Math.max(1080 / o.photo.width, 640 / o.photo.height); g.save(); g.beginPath(); g.rect(0, 0, 1080, 640); g.clip(); g.drawImage(o.photo, (1080 - o.photo.width * k) / 2, (640 - o.photo.height * k) / 2, o.photo.width * k, o.photo.height * k); g.restore(); } else { g.fillStyle = '#EEF2F5'; g.fillRect(0, 0, 1080, 640); }
  if (o.hero) g.drawImage(o.hero, 1080 - 500, 640 - 640, 520, 650); g.fillStyle = col; g.fillRect(0, 640, 1080, 8);
  text(g, o.kicker, 64, 730, F(700, 36), '#4A5A69', 'left', 950); text(g, o.title, 64, 806, F(900, 60), '#0E1B2C', 'left', 950); text(g, String(o.big), 58, 1010, N(230), col); const w = g.measureText(String(o.big)).width; text(g, o.unit || '分', 74 + w, 1006, F(900, 52), '#0E1B2C');
  (o.rows || []).slice(0, 3).forEach(([a, b], i) => { const x = 64 + i * 320; text(g, a, x, 1090, F(500, 30), '#4A5A69'); text(g, String(b), x, 1144, F(900, 42), '#0E1B2C', 'left', 300); });
  g.fillStyle = '#D3DCE3'; g.fillRect(64, 1190, 952, 2); text(g, '全島開打！', 64, 1262, F(900, 44), '#0E1B2C'); text(g, o.line || '', 64, 1306, F(500, 28), '#4A5A69', 'left', 560); text(g, SITE.replace('https://', '').replace(/\/$/, ''), 1016, 1262, F(700, 26), '#4A5A69', 'right'); return c;
}
export async function shareCanvas(c, name, msg = '') {
  const url = c.toDataURL('image/png'), blob = await new Promise((r) => c.toBlob(r, 'image/png')), file = typeof File === 'function' ? new File([blob], name + '.png', { type: 'image/png' }) : null, can = !!(file && navigator.canShare?.({ files: [file] }));
  const v = await modal({ title: '分享圖片', html: `<img src="${url}" alt="${name}" style="display:block;width:min(100%,46vh);margin:0 auto;border-radius:8px;box-shadow:0 2px 14px rgba(14,27,44,.25)">`, acts: [{ t: '儲存圖片', v: 'save', cls: can ? '' : 'pri' }, ...(can ? [{ t: '分享', v: 'share', cls: 'pri' }] : [])], on: {} }); if (!v) return;
  if (v === 'share') { try { await navigator.share({ files: [file], text: msg + ' ' + SITE }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  try { const d = await SV.cap('downloads'); if (d) await d.save({ filename: name + '.png', data: blob }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + '.png'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); } toast('圖片已儲存'); } catch { toast('這個瀏覽器不能直接儲存，請長按圖片儲存'); }
}
