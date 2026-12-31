import './ctx.js';
import { App } from './ui/app.js';
import * as CL from './cloud.js';
import { visitData } from './ui/s_room.js';
import { initInstall } from './ui/install.js';
import './ui/s_start.js'; import './ui/s_play.js'; import './ui/s_acct.js'; import './ui/s_feed.js'; import './ui/s_hub.js'; import './ui/s_team.js'; import './ui/s_trade.js'; import './ui/s_off.js'; import './ui/s_career.js';
const boot = document.getElementById('boot');
async function start() {
  try { await Promise.race([Promise.all([document.fonts.load('900 40px GoRound', '全島開打'), document.fonts.load('500 16px GoRound', '棒球'), document.fonts.load('700 20px "Barlow Condensed"', '0123')]), new Promise((r) => setTimeout(r, 6000))]); } catch { /* 用系統字型 */ }
  const app = (window.app = new App()); initInstall(() => { if (app.stack.at(-1)?.n === 'title') app.render(); }); app.go('title', {}, { root: true }); { const v = visitData(); if (v) app.go('room', { v }); } boot?.remove(); CL.init(); window.ready = 1;
}
start().catch((e) => { console.error(e); if (boot) boot.querySelector('p').textContent = '這個瀏覽器無法啟動 3D 畫面。請更新瀏覽器，或換一台裝置再試。'; });
