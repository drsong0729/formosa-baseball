// 自動偵測裝置：先看指標能力，之後依玩家實際使用的輸入即時切換
const mq = (q) => { try { return matchMedia(q).matches; } catch { return false; } };
export const device = { kind: mq('(pointer: coarse)') && !mq('(any-pointer: fine) and (any-hover: hover)') ? 'touch' : 'desk', ls: new Set(), lock: 0 };
export function onDevice(f) { device.ls.add(f); return () => device.ls.delete(f); }
export function setDevice(k) { if (device.kind === k || (device.force && device.force !== k)) return; device.kind = k; document.documentElement.dataset.dev = k; for (const f of device.ls) f(k); }
export function initDevice() {
  document.documentElement.dataset.dev = device.kind; const t = () => performance.now();
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { device.lock = t(); setDevice('touch'); } else if (e.pointerType === 'mouse' && t() - device.lock > 900) setDevice('desk'); }, { capture: true, passive: true });
  let mx = 0; addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && t() - device.lock > 1500 && (e.movementX || e.movementY) && ++mx > 3) setDevice('desk'); }, { capture: true, passive: true });
  addEventListener('keydown', (e) => { if (!e.repeat && t() - device.lock > 900 && /^(Arrow|Space|Key|Digit)/.test(e.code) && !/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '')) setDevice('desk'); }, { capture: true, passive: true });
}
export function force(k) { device.force = k || null; if (k) { device.kind = k === 'touch' ? 'desk' : 'touch'; setDevice(k); } }
