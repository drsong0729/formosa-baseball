// 意見回饋：登入後送出；管理員可以看到所有意見與提出的帳號
import { reg, toast, confirmBox, CL } from './app.js';
import { esc } from './fmt.js';
import { google } from './s_acct.js';

const MAX = 1000, URL_G = 'https://drsong0729.github.io/formosa-baseball/'; let last = 0;
const when = (at) => (at ? new Date(at).toLocaleString('zh-TW', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const denied = (e) => /permission-denied/.test(e?.code || '');
const form = (p) => {
  const a = CL.acct; if (p.sent) return '<p class="lead">收到了，謝謝你的意見！</p><button class="btn mt" data-a="again">再寫一則</button>';
  if (a.kind === 'google') return `<p class="lead">遇到問題、想要的功能、覺得不好玩的地方，都可以寫在這裡。</p><label class="fl mt">你的意見<textarea rows="7" maxlength="${MAX}" data-i="txt" data-f="txt" placeholder="例如：在哪個模式、做了什麼、發生什麼事">${esc(p.t || '')}</textarea></label><p class="mut"><span class="fbn">${(p.t || '').length}</span> / ${MAX} 字</p><p class="mut">會和你的 Google 名稱、信箱（${esc(a.email)}）一起送出，只有遊戲管理員看得到。</p><button class="btn pri mt" data-a="send" data-s="ok">送出意見</button>`;
  if (CL.canGoogle()) return !a.ready ? '<p class="lead">讀取帳號中</p>' : '<p class="lead">登入後就能留言。你的名稱和信箱只有遊戲管理員看得到。</p><button class="btn pri glg mt" data-a="in" data-s="ok">使用 Google 帳號登入</button>';
  return `<p class="lead">意見回饋要用 Google 帳號登入，請到遊戲網站留言。</p><a class="btn pri mt" href="${URL_G}" target="_blank" rel="noopener">開啟遊戲網站</a>`;
};
const list = (p) => {
  if (p.err) return `<p class="empty">${esc(p.err)}</p><button class="btn" data-a="load">重新讀取</button>`; if (!p.rows) return '<p class="empty">讀取中</p>'; if (!p.rows.length) return '<p class="empty">還沒有人留下意見。</p>';
  return `<div class="fbl">${p.rows.map((r) => `<article><header><span><b>${esc(r.name || '沒有名稱')}</b><small>${esc(r.email)}</small></span><time>${when(r.at)}</time></header><p>${esc(r.text)}</p><button class="btn sm dan" data-a="del" data-v="${esc(r.id)}">刪除</button></article>`).join('')}</div>${p.more ? '<button class="btn mt" data-a="more">看更早的意見</button>' : ''}`;
};
async function load(app, p, more) {
  if (p.busy) return; p.busy = true; p.err = ''; if (!more) p.rows = null; try { const r = await CL.fbList(more ? p.last : null); p.rows = [...(more ? p.rows : []), ...r.rows]; p.last = r.last; p.more = r.more; } catch (e) { const m = denied(e) ? '資料庫規則還沒更新，所以讀不到意見。' : CL.msg(e); if (more) toast(m); else p.err = m; } p.busy = false; if (app.p === p) app.render();
}
const accs = (p) => {
  const q = p.acc; if (!q || q.busy) return '<p class="empty">讀取中</p>'; if (q.err) return `<p class="empty">${esc(q.err)}</p><button class="btn" data-a="aload">重新讀取</button>`;
  return `<p class="lead">帳號總數 <b class="num" style="font-size:1.6em;color:var(--red)">${q.n.toLocaleString('en-US')}</b> 個</p><p class="mut">玩家用 Google 登入並開啟新版遊戲後，才會列在這裡。</p>${q.rows.length ? `<div class="fbl mt">${q.rows.map((r) => `<article><header><span><b>${esc(r.name || '沒有名稱')}</b><small>${esc(r.email)}</small></span><span><small>首次記錄 ${when(r.at)}</small><small>最近登入 ${when(r.seen)}</small></span></header></article>`).join('')}</div>` : '<p class="empty">還沒有帳號。</p>'}${q.more ? '<button class="btn mt" data-a="amore">看更多帳號</button>' : ''}`;
};
async function loadAcc(app, p, more) {
  if (p.acc?.busy || p.acc?.mb) return; const old = p.acc; if (more) old.mb = 1; else p.acc = { busy: 1 }; try { const [r, n] = await Promise.all([CL.accList(more ? old.last : null), CL.accCount()]); p.acc = { n, rows: [...(more ? old.rows : []), ...r.rows], last: r.last, more: r.more }; } catch (e) { const m = denied(e) ? '資料庫規則還沒更新，所以讀不到帳號。' : CL.msg(e); if (more) { old.mb = 0; toast(m); } else p.acc = { err: m }; } if (app.p === p) app.render();
}
reg('feed', {
  title: () => '意見回饋', nocash: true, html: (app, p) => { const ad = CL.isAdmin(), tab = p.tab || 'all', tb = (k, t) => `<button data-a="tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`; return `<main class="scr"><div class="in">${ad ? `<div class="tabs">${tb('all', '所有意見')}${tb('acc', '帳號')}${tb('new', '寫意見')}</div>` : ''}${ad && tab === 'all' ? list(p) : ad && tab === 'acc' ? accs(p) : form(p)}</div></main>`; },
  after: (app, p) => { if (CL.isAdmin() && (p.tab || 'all') === 'all' && !p.rows && !p.err) load(app, p); if (CL.isAdmin() && p.tab === 'acc' && !p.acc) loadAcc(app, p); if (!CL.acct.ready && !p.wait) { p.wait = 1; CL.whenReady.then(() => { if (app.p === p) app.render(); }); } },
  on: {
    in: (app) => google(app), tab: (app, b, v) => { app.p.tab = v; app.render(); }, load: (app) => { app.p.err = ''; app.p.rows = null; app.render(); }, more: (app) => load(app, app.p, true), aload: (app) => { app.p.acc = null; app.render(); }, amore: (app) => loadAcc(app, app.p, true), again: (app) => { app.p.sent = 0; app.render(); },
    txt: (app, el) => { app.p.t = el.value; const n = app.ui.querySelector('.fbn'); if (n) n.textContent = el.value.length; },
    send: async (app, b) => { const p = app.p, t = (p.t || '').trim(); if (!t) return toast('先寫下你的意見'); if (Date.now() - last < 20000) return toast('剛剛才送出一則，等幾秒再送'); if (p.sending) return; p.sending = 1; b.disabled = true; b.textContent = '送出中'; try { await CL.fbSend(t); last = Date.now(); p.t = ''; p.sent = 1; p.rows = null; } catch (e) { toast(denied(e) ? '意見回饋還沒開通，請晚點再試。你寫的內容還在' : CL.msg(e)); } p.sending = 0; if (app.p === p) app.render(); },
    del: async (app, b, v) => { const p = app.p; if (!(await confirmBox('刪除這則意見？', '刪除後無法復原。', '刪除', '取消', 'dan'))) return; try { await CL.fbDel(v); p.rows = p.rows.filter((r) => r.id !== v); } catch (e) { toast(CL.msg(e)); } if (app.p === p) app.render(); },
  },
});
