// 全螢幕切換：選單與比賽畫面共用同一種按鈕，整個遊戲頁面一起放大
import { toast } from './kit.js';

const D = document, E = D.documentElement;
const IN = '<svg class="fi" viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>', OUT = '<svg class="fo2" viewBox="0 0 24 24"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>';
export const isFull = () => !!(D.fullscreenElement || D.webkitFullscreenElement);
const label = () => (isFull() ? '離開全螢幕' : '全螢幕');
export const fsBtn = (cls = '') => `<button class="fsb ${cls}" data-fs aria-label="${label()}" title="${label()}">${IN}${OUT}</button>`;

export async function toggleFull() {
  const go = E.requestFullscreen || E.webkitRequestFullscreen, off = D.exitFullscreen || D.webkitExitFullscreen;
  try {
    if (isFull()) return await off.call(D);
    if (!go) return toast('這個瀏覽器不支援網頁全螢幕');
    await go.call(E, { navigationUI: 'hide' });
  } catch { toast(isFull() ? '請按 Esc 離開全螢幕' : '目前的視窗不允許全螢幕，請用瀏覽器直接開啟遊戲'); }
}
const sync = () => { E.classList.toggle('full', isFull()); for (const b of D.querySelectorAll('[data-fs]')) { b.setAttribute('aria-label', label()); b.title = label(); } };
export function initFull() {
  for (const e of ['fullscreenchange', 'webkitfullscreenchange']) D.addEventListener(e, sync);
  // 按完就放開焦點，比賽中按空白鍵才不會又切換一次
  D.addEventListener('click', (e) => { const b = e.target.closest?.('[data-fs]'); if (!b) return; if (b.closest('#hud')) b.blur(); toggleFull(); });
}
