// 比賽操作：滑鼠鍵盤與觸控共用同一組指令
import { device, onDevice } from './device.js';
import { clamp } from '../util.js';

export class Controls {
  constructor({ hud, core, view, canvas, on = () => {} }) {
    Object.assign(this, { hud, core, view, cv: canvas, on }); this.keys = {}; this.ptr = new Map(); this.joy = null; this.off = []; this.en = true; const L = (t, e, f, o) => { t.addEventListener(e, f, o); this.off.push(() => t.removeEventListener(e, f, o)); };
    L(canvas, 'pointerdown', (e) => this.down(e)); L(window, 'pointermove', (e) => this.move(e)); L(window, 'pointerup', (e) => this.up(e)); L(window, 'pointercancel', (e) => this.up(e)); L(canvas, 'contextmenu', (e) => e.preventDefault());
    L(hud.root, 'pointerdown', (e) => { const b = e.target.closest('[data-h]'); if (b) { e.preventDefault(); b.classList.add('dn'); setTimeout(() => b.classList.remove('dn'), 130); this.btn(b.dataset.h, b.dataset.v); } }); L(hud.root, 'contextmenu', (e) => e.preventDefault());
    L(hud.root, 'keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') { const b = e.target.closest?.('[data-h]'); if (b && e.code === 'Enter') this.btn(b.dataset.h, b.dataset.v); } });
    L(window, 'keydown', (e) => this.key(e, true)); L(window, 'keyup', (e) => this.key(e, false)); L(window, 'blur', () => { this.keys = {}; this.core.mv.x = this.core.mv.z = 0; }); this.off.push(onDevice((d) => { hud.setDevice(d); this.joy = null; this.on('device', d); })); hud.setDevice(device.kind);
  }
  btn(h, v) {
    if (!this.en) return; const c = this.core; if (h === 'swing') c.swing(v); if (h === 'bunt') this.bunt(); if (h === 'steal') { const on = !c.stealReq[+v]; c.setSteal(+v, on); this.on('ui', 'tick'); if (on && c.stealReq[+v]) this.on('stealTip'); this.hud.setMode(this.hud.mode, true); } if (h === 'ptype') { c.selectPitch(v); c.selT = v; this.hud.selPitch(); this.on('ui', 'tick'); } if (h === 'throwp') this.throwP(); if (h === 'tout') { c.callTime(); this.on('ui', 'tick'); } if (h === 'pick') { c.pickoff(+v); } if (h === 'base') { c.throwTo(+v); this.on('ui', 'tick'); } if (h === 'mate') { c.throwTo('m'); this.on('ui', 'tick'); } if (h === 'dive') c.dive(); if (h === 'adv') c.advance(); if (h === 'ret') c.retreat(); if (h === 'slide') c.slide(v || 'foot');
  }
  bunt() { const c = this.core; if (!c.userBat() || c.state === 'flight' || c.state === 'inplay') return; c.bunt = !c.bunt; const b = this.hud.root.querySelector('[data-h="bunt"]'); b?.classList.toggle('sel', c.bunt); this.on('ui', 'tick'); }
  throwP() { const c = this.core; if (c.state !== 'ready') return; c.pressPitch(); }
  aimAbs(x, y) { const [px, py] = this.view.toPlate(x, y); this.setAim(px, py); }
  setAim(x, y) { const m = this.hud.mode, c = this.core; if (m === 'bat') c.aimBat(x, y); else if (m === 'pitch' || m === 'callp') { if (!c.meter) c.aimPitch(x, y); } }
  cur() { const c = this.core; return this.hud.mode === 'bat' ? c.cur : c.aim; }
  down(e) {
    if (!this.en) return; const m = this.hud.mode; this.on('tap'); if (e.pointerType === 'mouse') { if (m === 'bat') { this.aimAbs(e.clientX, e.clientY); this.core.swing(e.button === 2 ? 'p' : e.button === 1 ? 'c' : 'n'); } else if (m === 'pitch' || m === 'callp') { this.aimAbs(e.clientX, e.clientY); this.throwP(); } return; }
    const w = innerWidth; if (m === 'field' && e.clientX < w * 0.56 && !this.joy) { this.joy = { id: e.pointerId, x: e.clientX, y: e.clientY }; this.joyEl(e.clientX, e.clientY); } else if (m === 'bat' || m === 'pitch' || m === 'callp') this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), d: 0 });
  }
  move(e) {
    if (!this.en) return; const m = this.hud.mode; if (e.pointerType === 'mouse') { if (m === 'bat' || m === 'pitch' || m === 'callp') this.aimAbs(e.clientX, e.clientY); return; }
    if (this.joy?.id === e.pointerId) { const R = this.joyR(); let dx = (e.clientX - this.joy.x) / R, dy = (e.clientY - this.joy.y) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } this.joy.dx = dx; this.joy.dy = dy; const i = this.hud.root.querySelector('.joy i'); if (i) i.style.transform = `translate(${dx * R * 0.62}px,${dy * R * 0.62}px)`; return; }
    const p = this.ptr.get(e.pointerId); if (!p) return; const a = this.view.toPlate(p.x, p.y), b = this.view.toPlate(e.clientX, e.clientY), k = 1.35, c = this.cur(); p.d += Math.hypot(e.clientX - p.x, e.clientY - p.y); this.setAim(c.x + (b[0] - a[0]) * k, c.y + (b[1] - a[1]) * k); p.x = e.clientX; p.y = e.clientY;
  }
  up(e) { if (this.joy?.id === e.pointerId) { this.joy = null; this.joyEl(null); } this.ptr.delete(e.pointerId); }
  joyR() { const j = this.hud.root.querySelector('.joy'); return j ? j.offsetWidth / 2 : 60; }
  joyEl(x, y) { const j = this.hud.root.querySelector('.joy'); if (!j) return; if (x == null) { j.style.cssText = ''; j.firstChild.style.transform = ''; } else { j.style.left = x + 'px'; j.style.top = y + 'px'; j.style.bottom = 'auto'; j.style.marginBottom = '0'; } }
  key(e, on) {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '')) return; const k = e.code, m = this.hud.mode; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) e.preventDefault(); this.keys[k] = on; if (!on || e.repeat) return; if (k === 'Escape' || k === 'KeyP') { this.on('pause'); return; } if (!this.en) return; if (k === 'KeyV') { this.on('view', this.core.ctl.mode === 'watch' ? '+' : undefined); return; } if (k === 'Space' || k === 'Enter') this.on('tap'); const c = this.core;
    if (m === 'bat') { if (k === 'Space' || k === 'KeyJ') c.swing('n'); if (k === 'KeyX' || k === 'KeyK') c.swing('p'); if (k === 'KeyC' || k === 'KeyL') c.swing('c'); if (k === 'KeyB') this.bunt(); }
    if (m === 'bat' || m === 'watch') { const i = ['KeyQ', 'KeyW', 'KeyE'].indexOf(k); if (i >= 0 && this.hud.root.querySelector(`[data-h="steal"][data-v="${i + 1}"]`)) this.btn('steal', i + 1); }
    if (m === 'base' && (k === 'Space' || k === 'KeyW' || k === 'KeyQ' || k === 'KeyE')) { const q = this.hud.root.querySelector('[data-h="steal"]'); if (q) this.btn('steal', q.dataset.v); }
    if (m === 'pitch' || m === 'callp') { const d = /^Digit(\d)$/.exec(k); if (d) { const p = this.hud.get(c.gs.pitcher()).pit[+d[1] - 1]; if (p) this.btn('ptype', p.t); } if (k === 'Space') this.throwP(); if (k === 'KeyT' && m === 'callp') this.btn('tout'); const i = ['KeyQ', 'KeyW', 'KeyE'].indexOf(k); if (i >= 0 && m === 'pitch') c.pickoff(i + 1); }
    if (m === 'field') { const d = /^(?:Digit|Numpad)([1-4])$/.exec(k); if (d) this.btn('base', d[1]); const r = this.hud.rot, A = r ? { ArrowUp: 4, ArrowLeft: 1, ArrowRight: 3, ArrowDown: 2 } : { ArrowUp: 2, ArrowRight: 1, ArrowLeft: 3, ArrowDown: 4 }; if (A[k]) this.btn('base', A[k]); if (k === 'Space') c.dive(); if (k === 'KeyE') this.btn('mate'); }
    if (m === 'run') { if (k === 'KeyW' || k === 'ArrowUp') c.advance(); if (k === 'KeyS' || k === 'ArrowDown') c.retreat(); if (k === 'Space') c.slide('foot'); if (k === 'KeyX' || k === 'KeyK') c.slide('head'); } if (k === 'KeyF') this.on('ff');
  }
  update(dt) {
    const c = this.core, K = this.keys, m = this.hud.mode; let x = 0, y = 0;
    if (m === 'field') { x = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0); y = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0); if (this.joy) { x = this.joy.dx || 0; y = -(this.joy.dy || 0); } const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } const w = this.view.yaw ?? Math.PI, s = Math.sin(w), q = Math.cos(w); c.mv.x = s * y - q * x; c.mv.z = q * y + s * x; return; }
    c.mv.x = c.mv.z = 0; if (m === 'bat' || m === 'pitch' || m === 'callp') { x = (K.ArrowRight ? 1 : 0) - (K.ArrowLeft ? 1 : 0); y = (K.ArrowUp ? 1 : 0) - (K.ArrowDown ? 1 : 0); if (x || y) { const p = this.cur(), f = this.view.vside(); this.setAim(p.x + x * f * 1.15 * dt, clamp(p.y + y * 1.15 * dt, 0, 2)); } }
  }
  dispose() { this.off.forEach((f) => f()); }
}
