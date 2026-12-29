// 更新公告：最新一則放最前面，改 id 就會再跳出一次
import { modal } from './kit.js';
import { esc } from './fmt.js';

const LS = 'formosa-news-off';
export const NEWS = [
  { id: '20261229-6', date: '2026 年 12 月 29 日', name: '看台活起來了', sec: [
    ['觀眾人數', ['看台坐滿的程度，會照當場的進場人數增減', '票房好的比賽幾乎坐滿，人少時上層與後排會空出來', '快速比賽每場的進場人數不再固定']],
    ['觀眾走動', ['觀眾會起立、沿著座位走到走道、上下階梯', '有人會從看台上方的出入口離開，過一會兒再走回自己的位子坐下']],
    ['止滑粉', ['投手剛用完止滑粉，下一球出手會揚起白色粉霧，之後逐球變少', '下雨時粉霧會比較淡']],
    ['捕手面罩', ['面罩與頭盔分開，可以單獨拿下來', '捕手離開本壘接球、找球時，會先把面罩撥掉丟在地上', '處理完或判定界外後，走回來撿起面罩戴上，再蹲回本壘']],
    ['更新公告', ['主畫面新增「更新內容」，隨時可以查看每次改了什麼']],
  ] },
  { id: '20261229-3', date: '2026 年 12 月 29 日', name: '球場、手套與動作大翻新', sec: [
    ['十座球場比照現實重做', ['依空拍圖對準每座球場的方位，看台、頂棚、座椅顏色都重新調整', '草皮割紋與紅土依各球場區分，臺東是全紅土內野', '洲際的紅色長拱、亞太的灰色平頂、嘉義市的外野看台都做出來了']],
    ['場外景色', ['道路、停車場、公園、湖泊、街廓與山，依真實位置擺放', '看得到機場捷運高架、澄清湖、射日塔、港天宮等地標', '路上有車流，球場門口有人潮與攤位，晚上會亮燈', '大巨蛋開場先從館外空拍，再切進場內', '風向與夕陽的位置，跟著各球場的真實方位調整']],
    ['立體手套', ['手指厚度、球袋深度、手腕開口、滾邊與皮繩全部重做', '分成投手、捕手、一壘、二游、三壘、外野六款']],
    ['人物動作更自然', ['頭、腰、肩、肘、手腕、髖、膝、腳踝都有活動範圍限制', '手肘不會突然翻面，揮棒與投球時手臂較不會穿進胸口', '手套的角度會跟著手腕轉動']],
    ['問題修正', ['修正效能較低的裝置在比賽中可能出錯的問題']],
  ] },
  { id: '20261229-2', date: '2026 年 12 月 29 日', name: '真人應援與意見回饋', sec: [
    ['兩好球應援', ['加入真人錄音：「再來一個好球」與「便當便當」輪流帶', '有雙殺機會時會加喊「水果滷味」與「Double play」']],
    ['意見回饋', ['主選單可以留言，把問題或想要的功能告訴我們']],
    ['問題修正', ['修正換投手後，要投一球球種按鈕才會更新']],
  ] },
  { id: '20261229-1', date: '2026 年 12 月 29 日', name: '觀眾、三振重播與捕手', sec: [
    ['觀眾', ['每位球迷有自己的造型與表情，會依戰況開心或失望', '加入應援毛巾，以及應援台旁的長鏡頭相機']],
    ['三振重播', ['追球、打者正面、主審後上方三個慢動作鏡頭']],
    ['投手與捕手', ['捕手會依配球位置擺手套、換姿勢', '投手會聽 PitchCom，緊張或沒體力時會流汗']],
    ['打擊與投球', ['加入打擊冷熱區、揮棒時機圖與「真實球速」難度']],
  ] },
];
const get = () => { try { return localStorage.getItem(LS); } catch { return null; } };
const set = (v) => { try { v ? localStorage.setItem(LS, v) : localStorage.removeItem(LS); } catch { /* 不能儲存就下次再顯示 */ } };
const body = (n) => n.sec.map(([h, L]) => `<section><h4>${esc(h)}</h4><ul>${L.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>`).join('');
let seen = false, open = false;
export async function newsBox() {
  if (open) return; open = true; const [a, ...old] = NEWS;
  try { await modal({ title: '更新內容', cls: 'mid upd', html: `<p class="nwt"><span>最新更新</span><time>${a.date}</time></p><h3>${esc(a.name)}</h3>${body(a)}<h3 class="nwo">先前的更新</h3>${old.map((n) => `<details><summary>${esc(n.name)}<time>${n.date}</time></summary>${body(n)}</details>`).join('')}`, acts: [{ t: '關閉', v: 'ok', cls: 'pri' }], on: { _change: (el) => { if (el.dataset.nw) set(el.checked ? a.id : ''); } },
    mount: (w) => { const f = w.querySelector('.mft'); f?.insertAdjacentHTML('afterbegin', `<label class="nwc"><input type="checkbox" data-nw="1"${get() === a.id ? ' checked' : ''}>不再顯示本次更新公告</label>`); } }); } finally { open = false; }
}
// 每次打開遊戲、進到主畫面時跳一次；勾過就等到下次更新
export function newsAuto() { if (seen || get() === NEWS[0].id) return; seen = true; newsBox(); }
