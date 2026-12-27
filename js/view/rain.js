// 雨：跟著鏡頭的雨絲、地面的水花、閃電。雨量越大雨絲越密越長，風會把雨吹斜
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp } from '../util.js';

const BX = [40, 24, 40];
export class Rain {
  constructor(scene, q = 1) {
    const n = (this.max = [1500, 3400, 5600][q] ?? 3400), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.setAttribute('s', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = 0; this.g = g;
    this.u = { t: { value: 0 }, v: { value: new THREE.Vector3(0, -9, 0) }, c: { value: new THREE.Vector3() }, len: { value: 0.5 }, o: { value: 0.3 }, col: { value: new THREE.Color('#DDE8F5') } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, fog: false, vertexShader: `attribute vec4 s; uniform float t,len; uniform vec3 v,c; varying float a; varying float w;
void main(){ vec3 B=vec3(${BX.map((x) => x.toFixed(1)).join(',')}); vec3 vel=v*(.85+s.w*.3); vec3 p=mod(s.xyz*B+vel*t-c,B)-B*.5+c; vec3 d=normalize(vel); vec3 e=cameraPosition-p; float ds=length(e); vec3 sd=normalize(cross(d,e)); float wd=max(.007,ds*.00125); vec3 q=p+sd*position.x*wd+d*position.y*len*(.7+s.w*.6); a=smoothstep(.9,2.6,ds)*(1.-smoothstep(13.,20.,ds)*.75); if(q.y<0.) a=0.; w=position.x; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`, fragmentShader: `varying float a; varying float w; uniform float o; uniform vec3 col; void main(){ gl_FragColor=vec4(col,a*o*(1.-w*w)); }` });
    this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = 30; this.m.visible = false; scene.add(this.m);
    // 水花
    const k = (this.sn = [90, 200, 320][q] ?? 200), h = new THREE.InstancedBufferGeometry(), R = new THREE.RingGeometry(0.62, 1, 14).rotateX(-Math.PI / 2); h.setAttribute('position', R.attributes.position); h.setIndex(R.index); const z = new Float32Array(k * 3); for (let i = 0; i < z.length; i++) z[i] = Math.random(); h.setAttribute('s', new THREE.InstancedBufferAttribute(z, 3)); h.instanceCount = 0; this.sg = h; this.su = { t: { value: 0 }, c: { value: new THREE.Vector2() }, o: { value: 0.4 }, col: this.u.col };
    this.s = new THREE.Mesh(h, new THREE.ShaderMaterial({ uniforms: this.su, transparent: true, depthWrite: false, fog: false, vertexShader: `attribute vec3 s; uniform float t; uniform vec2 c; varying float a; float h(float x){return fract(sin(x)*43758.5453);} void main(){ float q=t*2.6+s.z*7.; float n=floor(q),f=fract(q); vec2 r=vec2(h(s.x*91.7+n*1.31),h(s.y*57.3+n*2.17)); vec2 p=mod(r*44.-c,44.)-22.+c; vec3 w=vec3(p.x,.045,p.y)+position*(.05+.2*f); a=(1.-f)*(1.-smoothstep(15.,22.,length(p-c))); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, fragmentShader: `varying float a; uniform float o; uniform vec3 col; void main(){ gl_FragColor=vec4(col,a*o); }` })); this.s.frustumCulled = false; this.s.renderOrder = 4; this.s.visible = false; scene.add(this.s); this.mm = 0; this.lt = 6; this.fl = 0;
  }
  // wind：場內座標風向量；nt 夜晚程度。回傳閃電亮度
  update(dt, mm, wind, cam, nt, thunder, onThunder) {
    this.mm += (mm - this.mm) * Math.min(1, dt * 1.4); const r = this.mm, on = r > 0.05; this.m.visible = on; this.s.visible = on; if (on) {
      const k = clamp(Math.log(1 + r) / Math.log(42), 0, 1), u = this.u; this.g.instanceCount = Math.round(this.max * clamp(0.05 + k * 0.95, 0, 1)); u.t.value += dt; if (u.t.value > 600) u.t.value -= 600; u.v.value.set(wind[0] * 0.95, -lerp(5.5, 10.5, k), wind[1] * 0.95); u.c.value.copy(cam); u.c.value.y = Math.max(BX[1] * 0.42, cam.y); u.len.value = lerp(0.26, 1.15, k); u.o.value = lerp(0.26, 0.66, k) * lerp(1, 0.85, nt); this.sg.instanceCount = Math.round(this.sn * clamp(k * 1.15 - 0.08, 0, 1)); this.su.t.value = u.t.value; this.su.c.value.set(this.fx ?? 0, this.fz ?? -10); this.su.o.value = lerp(0.18, 0.5, k);
    }
    // 雷陣雨：雲層閃光，隔一兩秒才聽到雷聲
    if (thunder && r > 9) { this.lt -= dt; if (this.lt <= 0) { this.lt = 7 + Math.random() * 17; this.fs = 0.42; const far = 0.7 + Math.random() * 2.6; onThunder?.(far); } } if (this.fs > 0) { this.fs -= dt; const x = 0.42 - this.fs; this.fl = x < 0.07 ? 1 : x < 0.13 ? 0.15 : x < 0.2 ? 0.85 : Math.max(0, 0.85 * (1 - (x - 0.2) / 0.22)); } else this.fl = 0; return this.fl;
  }
  focus(x, z) { this.fx = x; this.fz = z; }
}
