// 手機切到背景時，瀏覽器可能清掉放在顯示卡上的 2D 畫布，回來後貼圖會變黑。
// 這裡讓所有 2D 畫布都留在一般記憶體，3D 畫面重建時才有正確的圖可以重新上傳。必須最先載入
for (const K of [globalThis.HTMLCanvasElement, globalThis.OffscreenCanvas]) {
  if (!K) continue; const get = K.prototype.getContext;
  K.prototype.getContext = function (t, o) { return t === '2d' ? get.call(this, t, { willReadFrequently: true, ...o }) : get.call(this, t, o); };
}
