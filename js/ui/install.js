// 安裝到手機桌面：從桌面圖示開啟時直接全螢幕。只有網站版能安裝，Claude 裡的預覽頁不行
import { modal, toast } from './kit.js';
const mq = (q) => { try { return matchMedia(q).matches; } catch { return false; } }, UA = navigator.userAgent || '';
const top = (() => { try { return window.top === window.self; } catch { return false; } })();
export const SITE = 'https://drsong0729.github.io/formosa-baseball/';
const APP = navigator.standalone === true || mq('(display-mode: fullscreen)') || mq('(display-mode: standalone)');
export const inApp = () => APP; // 已經是從桌面開啟
const web = () => top && location.protocol === 'https:' && !/claude|anthropic/i.test(location.hostname);
const ios = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1), line = /\bLine\//i.test(UA), wv = line || /FBAN|FBAV|Instagram|Threads|MicroMessenger/i.test(UA);
let ask = null;
export const canInstall = () => web() && !APP && (ios || wv || !!ask || /Android/.test(UA));
export function initInstall(redraw) {
  document.documentElement.classList.toggle('app', APP); addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; redraw?.(); }); addEventListener('appinstalled', () => { ask = null; toast('已安裝到桌面，下次從圖示開啟就是全螢幕'); redraw?.(); });
  if (web() && 'serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {})), document.readyState === 'complete' && navigator.serviceWorker.register('sw.js').catch(() => {});
}
const steps = (L) => `<ol class="stp">${L.map((x) => `<li>${x}</li>`).join('')}</ol>`;
export async function installBox() {
  if (!web()) { await modal({ title: '安裝到手機桌面', html: `<p>這個功能要在網站版使用。用手機瀏覽器打開下面的網址，標題畫面就會有「安裝到手機桌面」。</p><p class="mt" style="word-break:break-all;user-select:all"><b>${SITE}</b></p>` }); return; }
  if (wv) { const u = new URL(location.href); u.searchParams.set('openExternalBrowser', '1'); await modal({ title: '請改用瀏覽器開啟', html: `<p>${line ? 'LINE' : '社群軟體'}裡的瀏覽器不能安裝到桌面。${line ? '按下面的按鈕，會改用手機的瀏覽器開啟。' : `從選單選擇「在瀏覽器開啟」，再回到標題畫面安裝。`}</p>${line ? `<p class="mt"><a class="btn pri" href="${u.href}">用瀏覽器開啟</a></p>` : ''}` }); return; }
  if (ask) { const e = ask; ask = null; try { e.prompt(); const r = await e.userChoice; if (r?.outcome !== 'accepted') ask = e; } catch { /* 使用者關掉了 */ } return; }
  if (ios) { await modal({ title: '加入 iPhone 主畫面', html: steps(['用 Safari 開啟這個頁面', '按下方（iPad 在上方）的分享按鈕，也就是方框加上箭頭的圖示', '往下找到「加入主畫面」，按「加入」', '從主畫面點「全島開打！」圖示開啟，就是全螢幕']) + '<p class="mut mt">iPhone 會把桌面版和 Safari 的資料分開存。請先在這裡登入帳號，從桌面開啟後再登入一次，進度就會接上。</p>' }); return; }
  await modal({ title: '安裝到手機桌面', html: steps(['用 Chrome 開啟這個頁面', '按右上角的選單按鈕（三個點）', '選「安裝應用程式」或「加到主畫面」', '從桌面點「全島開打！」圖示開啟，就是全螢幕']) });
}
