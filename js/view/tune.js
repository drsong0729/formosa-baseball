// three.js 的每格開銷調整：看不見的物件（板凳球員、收起來的道具）整棵略過，不算矩陣
import * as THREE from '../vendor/three.module.min.js';

THREE.Object3D.prototype.updateMatrixWorld = function (force) {
  if (this.matrixAutoUpdate) this.updateMatrix();
  if (this.matrixWorldNeedsUpdate || force) { if (this.matrixWorldAutoUpdate) { if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); } this.matrixWorldNeedsUpdate = false; force = true; }
  const L = this.children; for (let i = 0, n = L.length; i < n; i++) { const c = L[i]; if (c.visible) c.updateMatrixWorld(force); else if (force) c.matrixWorldNeedsUpdate = true; }
};
// 不會動的東西：矩陣算一次就固定

