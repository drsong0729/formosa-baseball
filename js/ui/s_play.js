// 挑戰模式入口
import { reg } from './app.js';
import { X, today, best } from '../ext.js';
import { STAGES } from './tour.js';
import './s_daily.js';
import './s_derby.js';
import './s_tour.js';
import './s_room.js';
reg('play', {
  title: () => '挑戰模式', nocash: true, html: () => { const d = X('day')[today()], T = Object.keys(X('tour')).length, n = Object.keys(X('card')).length, K = (a, k, t, s, e, o = '#fff') => `<button data-a="go" data-v="${a}" style="--k:${k};--o2:${o}"><b>${t}</b><small>${s}</small><em>${e}</em></button>`; return `<main class="scr"><div class="in"><div class="chl">${K('daily', '#D8232A', '今日關鍵打席', '全臺灣同一題，每天一次機會，看看你排第幾。', d ? `今天 ${d.s} 分` : '今天還沒挑戰')}${K('derby', '#FFC72C', '全壘打大賽', '60 秒連續揮棒，連轟越多分數越高。', `最佳 ${best('mxdb')} 分`, '#0E1B2C')}${K('tour', '#1E7A46', '環島征服', '走訪 11 座球場，打倒各地魔王，解鎖球衣、應援曲與夜市道具。', `完成 ${T} / ${STAGES.length} 站`)}${K('cards', '#0E1B2C', '球員卡冊', '把精彩的一刻收成卡片。', `${n} 張卡片`)}${K('room', '#3A5A78', '榮譽室', '獎盃、全壘打球與你的球棒，都在這裡。', '走進去看看')}</div></div></main>`; }, on: {},
});
