// 省電：依螢幕更新率與當下的畫面決定每秒畫幾張。投打、守備、跑壘畫滿 60 張，其他時候減半；高更新率螢幕也不會多畫
import { device } from './device.js';

const now = () => performance.now();
export const P = { chg: null, at: 0 }; // chg：是否在充電（瀏覽器沒提供時是 null）；at：最後一次操作的時間
export function initPower() {
  P.at = now(); const f = () => { P.at = now(); }; for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove']) addEventListener(e, f, { capture: true, passive: true });
  navigator.getBattery?.().then((b) => { const g = () => { P.chg = b.charging; }; g(); b.addEventListener('chargingchange', g); }).catch(() => {});
}
// 智慧模式什麼時候要省：手機平板一律省，電腦只有用電池時省
export const saving = (eco) => eco === 'on' || (eco !== 'off' && (device.kind === 'touch' || P.chg === false));
export const hot = (ms = 350) => now() - P.at < ms;
// 選單的 3D 背景：有對話框蓋住，或一陣子沒有操作，就停在原本的畫面
export const resting = (eco) => !!document.querySelector('#modal .mwrap') || (saving(eco) && !hot(eco === 'on' ? 20000 : 45000));

export class Pace {
  constructor() { this.D = 16.7; this.L = []; this.rt = 0; this.last = 0; this.eff = 60; }
  // 這一格該不該畫：該畫就回傳距離上一張的秒數，否則回傳 0
  due(t, fps) {
    if (Pace.raw) { const d = t - this.last; this.last = t; this.eff = 60; return Math.min(0.1, Math.max(0, d / 1000)) || 1e-6; }
    const d = t - this.rt; this.rt = t; if (d > 2 && d < 60) { this.L.push(d); if (this.L.length >= 32) { this.L.sort((a, b) => a - b); this.D = Math.min(16.9, Math.max(4, this.L[8])); this.L.length = 0; } }
    const n = Math.max(1, Math.ceil(1000 / fps / this.D - 0.3)), g = t - this.last; this.eff = 1000 / (n * this.D); if (g < (n - 0.5) * this.D) return 0; this.last = t; return Math.min(0.1, g / 1000);
  }
}
Pace.raw = false; // 測試用：每一格都畫
