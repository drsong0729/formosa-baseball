// 對話框、提示、確認
import { esc } from '../util.js';
const root = () => document.getElementById('modal'); let st = [];
export function modal({ title = '', html = '', acts = [], cls = '', on = {}, closable = true, mount = null, team = null } = {}) {
  return new Promise((done) => {
    const w = document.createElement('div'); w.className = 'mwrap ' + cls; if (team) w.style.cssText = team; const prev = document.activeElement;
    w.innerHTML = `<div class="mbox" role="dialog" aria-modal="true" aria-label="${esc(title)}">${title ? `<div class="mhd"><h2>${esc(title)}</h2>${closable ? '<button class="mx" data-m="_x" aria-label="關閉"><svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>' : ''}</div>` : ''}<div class="mbd">${html}</div>${acts.length ? `<div class="mft">${acts.map((a) => `<button class="btn ${a.cls || ''}" data-m="${a.v}">${esc(a.t)}</button>`).join('')}</div>` : ''}</div>`;
    const close = (v) => { if (!w.isConnected) return; w.classList.add('out'); setTimeout(() => w.remove(), 140); st = st.filter((x) => x !== w); document.removeEventListener('keydown', key, true); prev?.focus?.({ preventScroll: true }); done(v); }; w._close = close;
    const key = (e) => { if (st.at(-1) !== w) return; if (e.key === 'Escape' && closable) { e.stopPropagation(); e.preventDefault(); close(null); } if (e.key === 'Tab') { const f = [...w.querySelectorAll('button,input,select,a[href],[tabindex="0"]')].filter((x) => !x.disabled && x.offsetParent); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } } }; document.addEventListener('keydown', key, true);
    w.addEventListener('click', (e) => { if (e.target === w && closable) return close(null); const a = e.target.closest('[data-a]'); if (a && on[a.dataset.a]) { on[a.dataset.a](a, w, close, e); return; } const b = e.target.closest('[data-m]'); if (b) close(b.dataset.m === '_x' ? null : b.dataset.m); }); if (on._change) w.addEventListener('input', (e) => on._change(e.target, w, close)); root().append(w); st.push(w); mount?.(w, close); (w.querySelector('.btn.pri') || w.querySelector('.mbd button') || w.querySelector('.mx') || w.querySelector('button'))?.focus({ preventScroll: true }); modal.snd?.('open');
  });
}
export const closeModals = () => { for (const w of [...st]) w._close(null); };
export const confirmBox = (title, html, yes = '確定', no = '取消', cls = 'pri') => modal({ title, html: `<p>${html}</p>`, acts: [{ t: no, v: 'no' }, { t: yes, v: 'yes', cls }] }).then((v) => v === 'yes');
let tt; export function toast(t, team = '') { const e = document.getElementById('toast'); e.textContent = t; e.className = 'show'; e.style.cssText = team; clearTimeout(tt); tt = setTimeout(() => (e.className = ''), 2600); }
