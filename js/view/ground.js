// 球場地面：以著色器直接計算草皮、紅土、白線與警戒區，任何距離都清晰
import * as THREE from '../vendor/three.module.min.js';
import { D, RUBBER } from '../match/field.js';
import { rgb } from './build.js';

const LOOK = {
  grass: { a: '#5FA83F', b: '#4C9235', dirt: '#B5653C', track: '#A85F3B' }, art: { a: '#4FA04A', b: '#418F42', dirt: '#B0603A', track: '#A65A38' }, mix: { a: '#58A544', b: '#479238', dirt: '#B8673F', track: '#AB6240' }, dome: { a: '#86AE4C', b: '#7CA544', dirt: '#C5693E', track: '#D0683B' },
};
export function makeGround(field, park, time = 'day') {
  const L = LOOK[park.turf] || LOOK.grass, N = 256, R = 136; // 距離邊界的貼圖：0..1 對應 0..12 公尺
  const segs = []; const F = field; const poly = []; for (let a = -45; a <= 45; a += 3) { const r = F.fence(a), t = (a * Math.PI) / 180; poly.push([r * Math.sin(t), -r * Math.cos(t)]); } for (const p of F.side.poly) poly.push(p); for (let i = 0; i < poly.length; i++) segs.push([poly[i], poly[(i + 1) % poly.length]]);
  const inside = (x, z) => { let c = false; for (const [a, b] of segs) if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; return c; };
  const data = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = ((i + 0.5) / N) * 2 * R - R, z = ((j + 0.5) / N) * 2 * R - R - 50; let d = 1e9; for (const [a, b] of segs) { const vx = b[0] - a[0], vz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1))); const q = Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t); if (q < d) d = q; } data[j * N + i] = Math.max(0, Math.min(255, 128 + (inside(x, z) ? 1 : -1) * d * 10)); }
  const tex = new THREE.DataTexture(data, N, N, THREE.RedFormat); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const u = { uNt: { value: time === 'night' ? 1 : time === 'dusk' ? 0.45 : 0 }, uD: { value: tex }, uGa: { value: new THREE.Vector3(...rgb(L.a)) }, uGb: { value: new THREE.Vector3(...rgb(L.b)) }, uDi: { value: new THREE.Vector3(...rgb(L.dirt)) }, uTr: { value: new THREE.Vector3(...rgb(L.track)) }, uMow: { value: { 0: 0, 1: 1, 2: 2, 3: 3, 4: 1, 5: 2, 6: 4, 7: 0, 8: 1, 9: 3 }[park.id] }, uPits: { value: park.turf === 'dome' ? 1 : 0 }, uTown: { value: ['yangming', 'dense', 'airport', 'taichung', 'lake'].includes(park.backdrop) ? 1 : 0 }, uOut: { value: new THREE.Vector3(...rgb({ dome: '#5B6066', yangming: '#6E9A4E', eastmt: '#6FA04E', balloon: '#7DA653', forest: '#5F8C46' }[park.roof === 'dome' ? 'dome' : park.backdrop] || '#8C9089')) } };
  u.uWet = { value: 0 }; u.uSky = { value: new THREE.Vector3(0.5, 0.6, 0.7) };
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = `varying vec3 vWp; uniform sampler2D uD; uniform vec3 uGa,uGb,uDi,uTr,uOut; uniform float uMow,uPits,uTown,uNt,uWet; uniform vec3 uSky;
float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float aas(float d,float w){return clamp(.5-d/max(w,1e-4),0.,1.);}
float seg(vec2 p,vec2 a,vec2 b){vec2 v=b-a,q=p-a;return length(q-v*clamp(dot(q,v)/dot(v,v),0.,1.));}
float bx(vec2 p,vec2 c,vec2 h){vec2 q=abs(p-c)-h;return max(q.x,q.y);}
vec3 fieldC(vec2 p){
 float w=max(length(fwidth(p)),.004); const float D=${D.toFixed(4)}; float R=${RUBBER.toFixed(3)};
 float bd=(texture2D(uD,(p-vec2(0.,-50.))/${(R * 2).toFixed(1)}+.5).r*255.-128.)/10.;
 float st; float r=length(p); float th=atan(p.x,-p.y);
 if(uMow<.5) st=sin(p.x*.58); else if(uMow<1.5) st=sin(p.x*.5)*sin(p.y*.5)*1.6; else if(uMow<2.5) st=sin(r*.55); else if(uMow<3.5) st=sin((p.x+p.y)*.42)*sin((p.x-p.y)*.42)*1.6; else st=0.;
 float n=vn(p*.22)*.5+vn(p*1.7)*.3+vn(p*9.)*.2*clamp(1.-w*4.,0.,1.);
 vec3 g=mix(uGb,uGa,smoothstep(-.25,.25,st)*.8+.1)*(.9+n*.2);
 float gr=vn(p*26.)*clamp(1.-w*14.,0.,1.); g*=1.+(gr-.5)*.16;
 vec3 di=uDi*(.86+vn(p*.6)*.14+vn(p*5.)*.1+(h21(floor(p*34.))-.5)*.09*clamp(1.-w*20.,0.,1.));
 float dr=length(p-vec2(0.,R)); float dm; // 紅土遮罩
 float hp=length(p)-3.96, md=dr-2.75; float b1=length(p-vec2(D,-D))-3.6,b2=length(p-vec2(0.,-2.*D))-3.6,b3=length(p-vec2(-D,-D))-3.6;
 float foul=max(p.y+abs(p.x)*1.0-1.35,-1e3); // 邊線外側
 if(uPits>.5){ dm=min(min(hp,md),min(b1,min(b2,b3))); dm=max(dm,-1e3); }
 else { float dia=(abs(p.x)+abs(p.y+D))*.70711-(D*.70711-.95); float inner=max(dia,-min(b1+.1,min(b2+.1,min(b3+.1,hp+.05)))); float arc=max(dr-28.96,foul*.70711); dm=max(arc,-inner); float path=max(min(seg(p,vec2(0.),vec2(D,-D)),seg(p,vec2(0.),vec2(-D,-D)))-1.0,-1e3); dm=min(dm,path); dm=min(min(dm,hp),md); }
 float pd=smoothstep(.50,.66,vn(p*.27)*.62+vn(p*1.05)*.38)*uWet*uWet; g*=1.-.2*uWet; di=mix(di*(1.-.46*uWet),uSky*.5+di*.12,pd*.62); float e=w+.05; vec3 c=mix(g,di,aas(dm,e)); c=mix(c,c*.86,aas(abs(dm)-.05,e)*.5);
 c=mix(c,uTr*(.88+n*.2),aas(bd-4.4,w+.12));
 float lw=.055+w*.12; float L=0.; // 白線
 float fl=min(abs(p.x+p.y),abs(p.x-p.y))*.70711; if(p.y<0.&&r>1.7&&bd>-.05) L=max(L,aas(fl-lw,w));
 for(int i=0;i<2;i++){ float sx=i==0?-1.:1.; vec2 q=p-vec2(sx*.98,-.05); L=max(L,aas(abs(bx(q,vec2(0.),vec2(.61,.92)))-lw,w)*.95); L=max(L,aas(abs(seg(p,vec2(sx*(D+4.6),-D+1.2),vec2(sx*(D+7.8),-D-2.)) - 1.6)-lw,w)*.7); }
 L=max(L,aas(abs(bx(p,vec2(0.,1.75),vec2(.55,.95)))-lw,w)*step(1.,p.y)); L=max(L,aas(seg(p,vec2(D*.5+.65,-D*.5+.65),vec2(D+.65,-D+.65))-lw,w));
 c=mix(c,vec3(.93),L*(uPits>.5?1.:.93)); vec3 oc=uOut*(.92+n*.16); { vec2 q=(p+vec2(12.,52.))/72.; vec2 id=floor(q),f=(fract(q)-.5)*72.; float rk=max(abs(f.x),abs(f.y)); float hh=h21(id+7.); vec3 bc=uTown>.5?mix(oc,mix(vec3(.30,.42,.20),vec3(.56,.54,.50),step(.3,hh)),.7)*(.85+hh*.25):mix(vec3(.26,.42,.16),vec3(.45,.55,.22),hh)*(.85+vn(p*.4)*.2); float rd=smoothstep(31.,31.6,rk); vec3 road=vec3(.17,.18,.195); float ln=step(35.6,rk)*step(.5,fract((f.x+f.y)*.12)); vec3 twn=mix(bc,mix(vec3(.45,.45,.43),road,smoothstep(32.4,32.8,rk)),rd*(uTown>.5?1.:.75)); twn=mix(twn,vec3(.85),ln*.7*clamp(1.-w*1.2,0.,1.)); oc=mix(oc,twn,uPits>.5?0.:smoothstep(118.,132.,length(p-vec2(0.,-48.)))); vec2 g2=(fract((p+vec2(12.,52.))/24.)-.5)*24.; float lm=exp(-dot(g2,g2)*.022)*smoothstep(28.,33.,rk)*(1.-uPits); oc=mix(oc,oc*vec3(.27,.31,.42)+lm*vec3(.62,.46,.22),uNt); } c=mix(oc,c,aas(-bd,w));
 return c; }
` + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = fieldC(vWp.xz);');
  };
  mat.customProgramCacheKey = () => 'ground6';
  const g = new THREE.PlaneGeometry(2600, 2600); g.rotateX(-Math.PI / 2); g.translate(0, 0, -50); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false;
  // 投手丘、本壘板與壘包
  const G = new THREE.Group(); G.add(m); const white = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const md = new THREE.SphereGeometry(8.6, 26, 6, 0, Math.PI * 2, 0, 0.325); md.translate(0, -8.36, 0); md.scale(1, 1, 1); const mm = new THREE.Mesh(md, new THREE.MeshLambertMaterial({ color: L.dirt })); mm.position.set(0, 0.0, RUBBER); mm.receiveShadow = true; G.add(mm);
  const rb = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.05, 0.15), white); rb.position.set(0, 0.255, RUBBER); G.add(rb);
  const sh = new THREE.Shape([[-0.24, -0.48], [0.24, -0.48], [0.24, -0.2], [0, 0.03], [-0.24, -0.2]].map(([a, b]) => new THREE.Vector2(a, -b))); const hp = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), white); hp.position.y = 0.022; G.add(hp);
  const bg = new THREE.BoxGeometry(0.46, 0.1, 0.46); for (const [x, z] of [[D - 0.16, -D - 0.0], [0, -2 * D + 0.1], [-D + 0.16, -D]]) { const b = new THREE.Mesh(bg, white); b.position.set(x, 0.05, z); b.rotation.y = Math.PI / 4; b.castShadow = true; G.add(b); }
  G.userData.u = u; G.userData.mound = mm; return G;
}
