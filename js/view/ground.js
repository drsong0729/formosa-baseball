// 球場地面：以著色器直接計算草皮、紅土、白線與警戒區，任何距離都清晰
import * as THREE from '../vendor/three.module.min.js';
import { D, RUBBER } from '../match/field.js';
import { rgb } from './build.js';
import { WEAR } from './wear.js';

const LOOK = {
  grass: { a: '#5FA83F', b: '#4C9235', dirt: '#B5653C', track: '#A85F3B' }, art: { a: '#4FA04A', b: '#418F42', dirt: '#B0603A', track: '#A65A38' }, mix: { a: '#58A544', b: '#479238', dirt: '#B8673F', track: '#AB6240' }, dome: { a: '#86AE4C', b: '#7CA544', dirt: '#C5693E', track: '#D0683B' },
};
// 各球場草色與紅土色（依空拍）：草亮、草暗、紅土、警戒區、枯黃程度
const TONE = { 1: ['#5FA047', '#528F3D', '#B98659', '#AE7B50', 0.05], 2: ['#5DA548', '#4C923C', '#A2603F', '#98583B', 0], 3: ['#58A048', '#4E943F', '#B78B62', '#AE8058', 0.04], 4: ['#5CA446', '#4A8F3A', '#AC6740', '#A45F3B', 0], 5: ['#4E9944', '#458D3C', '#A0603E', '#96593A', 0.06], 7: ['#69A049', '#5E9441', '#B5643C', '#AC5D38', 0.32], 8: ['#7FAA4E', '#749F46', '#C08C5C', '#BC8453', 0.24], 9: ['#98A556', '#8C9A4E', '#C68F66', '#C28A60', 0.5], 10: ['#5E9E48', '#54923F', '#B3603C', '#AC5A38', 0.1] };
export function makeGround(field, park, time = 'day') {
  const T0 = TONE[park.id], L = T0 ? { a: T0[0], b: T0[1], dirt: T0[2], track: T0[3] } : LOOK[park.turf] || LOOK.grass, N = 256, R = 136; // 距離邊界的貼圖：0..1 對應 0..12 公尺
  const segs = []; const F = field; const poly = []; for (let a = -45; a <= 45; a += 3) { const r = F.fence(a), t = (a * Math.PI) / 180; poly.push([r * Math.sin(t), -r * Math.cos(t)]); } for (const p of F.side.poly) poly.push(p); for (let i = 0; i < poly.length; i++) segs.push([poly[i], poly[(i + 1) % poly.length]]);
  const inside = (x, z) => { let c = false; for (const [a, b] of segs) if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; return c; };
  const data = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = ((i + 0.5) / N) * 2 * R - R, z = ((j + 0.5) / N) * 2 * R - R - 50; let d = 1e9; for (const [a, b] of segs) { const vx = b[0] - a[0], vz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1))); const q = Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t); if (q < d) d = q; } data[j * N + i] = Math.max(0, Math.min(255, 128 + (inside(x, z) ? 1 : -1) * d * 10)); }
  const tex = new THREE.DataTexture(data, N, N, THREE.RedFormat); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const u = { uNt: { value: time === 'night' ? 1 : time === 'dusk' ? 0.45 : 0 }, uD: { value: tex }, uGa: { value: new THREE.Vector3(...rgb(L.a)) }, uGb: { value: new THREE.Vector3(...rgb(L.b)) }, uDi: { value: new THREE.Vector3(...rgb(L.dirt)) }, uTr: { value: new THREE.Vector3(...rgb(L.track)) }, uMow: { value: { 0: 0, 1: 5, 2: 5, 3: 6, 4: 0, 5: 3, 6: 4, 7: 1, 8: 2, 9: 2, 10: 6 }[park.id] }, uPits: { value: park.turf === 'dome' ? 1 : 0 }, uTown: { value: ['yangming', 'dense', 'taichung', 'none', 'airport'].includes(park.backdrop) ? 1 : 0 }, uOut: { value: new THREE.Vector3(...rgb({ dome: '#5B6066', yangming: '#6E9A4E', eastmt: '#6FA04E', balloon: '#7DA653', forest: '#5F8C46' }[park.roof === 'dome' ? 'dome' : park.backdrop] || '#8C9089')) } };
  u.uWa = { value: null }; u.uWf = { value: null }; u.uWs = { value: new THREE.Vector2(0, 0) }; u.uWet = { value: 0 }; u.uSite = { value: null }; u.uGlow = { value: null }; u.uHas = { value: 0 }; u.uIn = { value: park.roof === 'dome' ? 1 : 0 }; u.uSkin = { value: park.id === 9 ? 1 : 0 }; u.uWorn = { value: T0 ? T0[4] : 0 }; u.uSky = { value: new THREE.Vector3(0.5, 0.6, 0.7) };
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = `varying vec3 vWp; uniform sampler2D uD; uniform vec3 uGa,uGb,uDi,uTr,uOut; uniform float uMow,uPits,uTown,uNt,uWet; uniform vec3 uSky; uniform sampler2D uSite,uGlow; uniform float uHas,uSkin,uWorn,uIn;
float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn2(vec2 p){return vn(p);}
${WEAR}
float aas(float d,float w){return clamp(.5-d/max(w,1e-4),0.,1.);}
float seg(vec2 p,vec2 a,vec2 b){vec2 v=b-a,q=p-a;return length(q-v*clamp(dot(q,v)/dot(v,v),0.,1.));}
// 一個像素在地面上蓋到的範圍，要依「線的垂直方向」來算；低視角時前後與左右差很多，混在一起算，線就會忽粗忽細
vec2 gX,gY; float dM,dW;
float wn(vec2 n){return (abs(dot(n,gX))+abs(dot(n,gY)))*1.3+.0015;}
float ln(float d,float w){float h=.055+w*.34;return clamp((min(d+w*.5,h)-max(d-w*.5,-h))/w,0.,1.);}
float ed(float d,float w){return clamp(.5-d/w,0.,1.);}
float boxL(vec2 q,float wx,float wy){return max(ln(abs(q.x),wx)*ed(q.y-.055,wy),ln(abs(q.y),wy)*ed(q.x-.055,wx));}
float capL(vec2 p,vec2 a,vec2 b,float r){vec2 v=b-a,q=p-a;q-=v*clamp(dot(q,v)/dot(v,v),0.,1.);float l=length(q);return ln(abs(l-r),wn(l>.001?q/l:vec2(0.,1.)));}
// 場外：街道、空地與周邊地圖
vec3 outC(vec2 p,float w,float n){
 vec3 oc=uOut*(.92+n*.16); if(uIn>.5) return oc; vec2 suv=(p-vec2(0.,-50.))/960.+.5; vec2 eq=abs(suv-.5)*2.; float ek=(1.-smoothstep(.90,.99,max(eq.x,eq.y)))*uHas; vec3 twn=vec3(0.),lm=vec3(0.);
 if(ek<1.){ vec2 q=(p+vec2(12.,52.))/72.; vec2 id=floor(q),f=(fract(q)-.5)*72.; float rk=max(abs(f.x),abs(f.y)); float hh=h21(id+7.); vec3 bc=uTown>.5?mix(vec3(.24,.32,.17),vec3(.27,.26,.24),step(.3,hh))*(.85+hh*.25):mix(vec3(.20,.31,.12),vec3(.34,.40,.18),hh)*(.85+vn(p*.4)*.2); float rd=smoothstep(31.,31.6,rk); vec3 road=vec3(.10,.105,.115); twn=mix(bc,mix(vec3(.45,.45,.43),road,smoothstep(32.4,32.8,rk)),rd*(uTown>.5?1.:.6)); }
 if(ek>0.){ vec2 gx=dFdx(p)/960.,gy=dFdy(p)/960.; vec3 sc=textureGrad(uSite,suv,gx,gy).rgb; if(w<.66) sc*=.94+.12*vn(p*1.6)*(1.-w*1.5); else sc*=.94; twn=mix(twn,sc,ek); if(uNt>0.) lm=textureGrad(uGlow,suv,gx,gy).rgb*ek; }
 return mix(twn,twn*vec3(.17,.21,.33)+lm*(.10+twn*1.5),uNt); }
float dirtM(vec2 p){
 const float D=${D.toFixed(4)}; float R=${RUBBER.toFixed(3)}; float r=length(p);
 float dr=length(p-vec2(0.,R)); float dm;
 float hp=r-3.96, md=dr-2.75; float b1=length(p-vec2(D,-D))-3.6,b2=length(p-vec2(0.,-2.*D))-3.6,b3=length(p-vec2(-D,-D))-3.6;
 float foul=p.y+abs(p.x)-1.35; // 邊線外側
 if(uPits>.5) dm=min(min(hp,md),min(b1,min(b2,b3)));
 else { float dia=(abs(p.x)+abs(p.y+D))*.70711-(D*.70711-.95); float inner=max(dia,-min(b1+.1,min(b2+.1,min(b3+.1,hp+.05)))); float arc=max(dr-28.96,foul*.70711); dm=max(arc,-inner); if(uSkin>.5) dm=arc; dm=min(dm,min(seg(p,vec2(0.),vec2(D,-D)),seg(p,vec2(0.),vec2(-D,-D)))-1.0); dm=min(min(dm,hp),md); }
 return dm; }
// 場內：草皮、紅土、警戒區、白線。只算這個點用得到的部分
vec3 inC(vec2 p,float w,float bd,float n){
 const float D=${D.toFixed(4)};
 float st; float r=length(p);
 if(uMow<.5) st=sin(p.x*.58); else if(uMow<1.5) st=sin(p.x*.5)*sin(p.y*.5)*1.6; else if(uMow<2.5) st=sin(r*.55); else if(uMow<3.5) st=sin((p.x+p.y)*.42)*sin((p.x-p.y)*.42)*1.6; else if(uMow<4.5) st=0.; else st=sin((p.x*.42+p.y*.907)*(uMow<5.5?.62:.4));
 vec3 g=mix(uGb,uGa,smoothstep(-.25-w*.4,.25+w*.4,st)*.8+.1)*(.9+n*.2);
 if(uWorn>0.){ float wn=smoothstep(.36,.78,vn(p*.09+3.)*.6+vn(p*.35)*.4)*uWorn; g=mix(g,vec3(.52,.44,.24)*(.8+n*.3),wn*.72); } if(w<.0714) g*=1.+(vn(p*26.)*(1.-w*14.)-.5)*.16; else g*=.92;
 float dm=dM;
 float e=max(dW*1.4,.004)+.05; vec3 c=g*(1.-.2*uWet);
 if(dm<e){ vec3 di=uDi*(.86+vn(p*.6)*.14+mix(vn(p*5.),.5,smoothstep(.05,.3,w))*.1+(h21(floor(p*34.))-.5)*.09*clamp(1.-w*20.,0.,1.)); if(uWet>0.){ float pd=smoothstep(.50,.66,vn(p*.27)*.62+vn(p*1.05)*.38)*uWet*uWet; di=mix(di*(1.-.46*uWet),uSky*.5+di*.12,pd*.62); } c=mix(c,di,aas(dm,e)); }
 c=mix(c,c*.86,aas(abs(dm)-.05,e)*.5); c=mix(c,uTr*(.88+n*.2),aas(bd-4.4,w+.12));
 vec3 wr=p.y>-52.&&p.y<12.?wearC(p):vec3(0.); if(wr.g>.01){ float dk=aas(dm,e); vec3 gc=mix(c,mix(c,uDi*.8,uPits>.5?.12:.5),wr.g*(.5+.5*vn(p*7.))); c=mix(gc,soilW(c,p,wr.g,w),dk); } c=mix(c,vec3(.82,.77,.70),wr.b*.55*vn(p*19.));
 float L=0.; // 白線
 float a1=abs(p.x+p.y),a2=abs(p.x-p.y); if(p.y<0.&&r>1.7) L=ln(min(a1,a2)*.70711,wn(a1<a2?vec2(.70711):vec2(.70711,-.70711)));
 float ax=abs(p.x); if(r<4.+w){ float wx=wn(vec2(1.,0.)),wy=wn(vec2(0.,1.)); L=max(L,boxL(abs(vec2(ax-.98,p.y+.05))-vec2(.61,.92),wx,wy)*.95); L=max(L,boxL(abs(p-vec2(0.,1.75))-vec2(.55,.95),wx,wy)*step(1.,p.y)); } // 打擊區、捕手區（左右對稱，算一次）
 if(ax>D*.4&&p.y<8.){ float sx=sign(p.x); L=max(L,capL(p,vec2(sx*(D+4.6),-D+1.2),vec2(sx*(D+7.8),-D-2.),1.6)*.7); L=max(L,capL(p,vec2(D*.5+.65,-D*.5+.65),vec2(D+.65,-D+.65),0.)); }
 if(wr.r>.01) L*=1.-clamp(wr.r*(.45+1.1*mix(vn(p*13.)*.6+vn(p*37.)*.4,.5,smoothstep(.05,.3,w))),0.,.97); return mix(c,vec3(.93),L*(uPits>.5?1.:.93)); }
vec3 fieldC(vec2 p){
 float w=max(length(fwidth(p)),.004), bd=(texture2D(uD,(p-vec2(0.,-50.))/${(R * 2).toFixed(1)}+.5).r*255.-128.)/10.;
 gX=dFdx(p); gY=dFdy(p); dM=dirtM(p); dW=fwidth(dM); float n=mix(vn(p*.22),.5,smoothstep(1.5,5.,w))*.5+mix(vn(p*1.7),.5,smoothstep(.2,.9,w))*.3; if(w<.25) n+=vn(p*9.)*.2*(1.-w*4.);
 float k=aas(-bd,w); if(k<=0.) return outC(p,w,n); vec3 c=inC(p,w,bd,n); return k>=1.?c:mix(outC(p,w,n),c,k); }
` + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = fieldC(vWp.xz);');
  };
  mat.customProgramCacheKey = () => 'ground11';
  const g = new THREE.PlaneGeometry(2600, 2600); g.rotateX(-Math.PI / 2); g.translate(0, 0, -50); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false;
  // 投手丘、本壘板與壘包
  const G = new THREE.Group(); G.add(m); const white = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const md = new THREE.SphereGeometry(8.6, 26, 6, 0, Math.PI * 2, 0, 0.325); md.translate(0, -8.36, 0); md.scale(1, 1, 1); const mM = new THREE.MeshLambertMaterial({ color: L.dirt }); mM.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uWa: u.uWa, uWf: u.uWf, uWs: u.uWs }); s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;'); s.fragmentShader = `varying vec3 vWp;\nfloat h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);} float vn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}\n${WEAR}` + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb=soilW(diffuseColor.rgb,vWp.xz,wearC(vWp.xz).g,max(length(fwidth(vWp.xz)),.004));'); }; mM.customProgramCacheKey = () => 'mound1'; const mm = new THREE.Mesh(md, mM); mm.position.set(0, 0.0, RUBBER); mm.receiveShadow = true; G.add(mm);
  const rb = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.05, 0.15), white); rb.position.set(0, 0.255, RUBBER); G.add(rb);
  const sh = new THREE.Shape([[-0.24, -0.48], [0.24, -0.48], [0.24, -0.2], [0, 0.03], [-0.24, -0.2]].map(([a, b]) => new THREE.Vector2(a, -b))); const hp = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), white); hp.position.y = 0.022; G.add(hp);
  const bg = new THREE.BoxGeometry(0.46, 0.1, 0.46); for (const [x, z] of [[D - 0.16, -D - 0.0], [0, -2 * D + 0.1], [-D + 0.16, -D]]) { const b = new THREE.Mesh(bg, white); b.position.set(x, 0.05, z); b.rotation.y = Math.PI / 4; b.castShadow = true; G.add(b); }
  G.userData.u = u; G.userData.mound = mm; G.userData.tone = [L.dirt, L.b]; return G;
}
