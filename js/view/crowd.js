// 觀眾：每種髮型一批一起畫。看台切成小格，每格依在畫面上的大小選模型精細度，鏡頭外的格子不送進顯示卡。
// 頂點著色器負責坐站、手臂姿勢與看球，片段著色器畫五官、表情與衣服花樣
// 座位分區：一壘側與右外野是主隊球迷，三壘側與左外野是客隊球迷，本壘後方兩隊都有
import * as THREE from '../vendor/three.module.min.js';
import { TEAMS } from '../data.js';
import { rgb } from './build.js';
import { RNG, clamp, lerp } from '../util.js';
import { fanGeo } from './fangeo.js';
import { drawLogo } from './art.js';
import { Walkers } from './walkers.js';

const SKIN = ['#F3C9A5', '#F3C9A5', '#E9BC95', '#E9BC95', '#DDA87E', '#FBDCC0', '#FBDCC0', '#F7D3B4', '#F7D3B4', '#CD9870'], DARK = ['#17161B', '#221C1C', '#2B211E', '#1C1A22'], BROWN = ['#4A3226', '#5E3D28', '#6E4A30'], DYE = ['#A8703C', '#C99A56', '#8C4A3A', '#7A3550', '#B8A27E', '#4B5A8C', '#C97A9A'], GREY = ['#8E8C8C', '#B9B7B4', '#DAD8D4'];
const CASUAL = ['#F2F4F5', '#2C3A4B', '#D8C7A6', '#7D8B98', '#C85A4A', '#3E6A8E', '#5C7F5A', '#E3B24A', '#1F2329', '#C9D6DE', '#A9C4B4', '#D9A7A0', '#6B4E71', '#EFE3CF', '#8A5A3C'];
const isDark = (c) => c === '#1D1E2A' || c === '#1B1B22' || c === '#3A2416';
export const MOOD = { calm: 0, hope: 1, joy: 2, wild: 3, down: 4, sad: 5 };

// 應援毛巾：每隊四款，畫在同一張貼圖（左欄主隊、右欄客隊）
const TW = 512, TH = 152; function towels(home, away) {
  const cv = document.createElement('canvas'); cv.width = TW * 2; cv.height = TH * 4; const g = cv.getContext('2d'), fit = (s, x, y, w, px, c, ls = 0) => { g.font = `900 ${px}px GoRound, sans-serif`; g.letterSpacing = ls + 'px'; const m = g.measureText(s).width; if (m > w) g.font = `900 ${Math.floor((px * w) / m)}px GoRound, sans-serif`; g.fillStyle = c; g.fillText(s, x, y); };
  g.textBaseline = 'middle'; g.textAlign = 'center'; [home, away].forEach((id, col) => { const T = TEAMS[id], dk = isDark(T.c2), a = T.c1, b = dk ? '#FFFFFF' : T.c2, ink = isDark(T.c1) ? T.c2 : T.c1; const D = [[a, '#FFFFFF', b, T.nick, 1], ['#FFFFFF', ink, a, T.slogan, 0], [isDark(T.c1) ? T.c2 : T.dark, '#FFFFFF', '#FFFFFF', '必勝', 1], ['#FFFFFF', ink, ink, `${T.city}加油`, 1]];
    D.forEach(([bg, fg, ln, s, logo], i) => { const x = col * TW, y = i * TH; g.fillStyle = bg; g.fillRect(x, y, TW, TH); g.fillStyle = ln; g.fillRect(x + 14, y, 9, TH); g.fillRect(x + TW - 23, y, 9, TH); g.fillRect(x, y + 9, TW, 5); g.fillRect(x, y + TH - 14, TW, 5); if (logo) for (const q of [38, TW - 128]) drawLogo(g, id, x + q, y + 31, 90, { ring: bg === '#FFFFFF' ? null : '#FFFFFF' }); fit(s, x + TW / 2, y + TH / 2 + 4, logo ? 236 : 420, 104, fg, logo ? 6 : 0); }); }); g.letterSpacing = '0px';
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; return t;
}

// 是主隊球迷的機率：依座位相對本壘的方位
export function homeOdds(s) { if (s.z0 === 'ofR') return 1; if (s.z0 === 'ofL') return 0; const a = Math.atan2(s.x, s.z + 6), k = clamp((Math.abs(a) - 0.5) / 0.22, 0, 1); return a > 0 ? lerp(0.5, 1, k) : lerp(0.5, 0, k); }

const VERT = `attribute vec3 iW; attribute vec4 a, iP, iM, iS; attribute vec3 j1,j2,j3,j4,j5,j6; uniform float uT,uB,uW,uR,uNr; uniform vec4 uH; uniform vec4 uP1,uP2,uM0,uM1,uQ0,uQ1; uniform vec2 uC; uniform vec3 uSd,uSun,uAmb,uL; uniform float fogNear,fogFar;
varying vec3 vC,vL,vX,vA,vH; varying float vF; flat varying vec4 vK; flat varying vec3 vG;
vec3 i1,i2,i3,i4,i5,i6; float sd,beat,ph,ty,on,v1,st; vec4 md; bool tow,spin;
float h1(float k){ return fract(sd*k); }
// 手的位置 H、棒子方向 D、手肘外張方向 B；s＝1 左手 -1 右手
void hand(float s, float up, out vec3 H, out vec3 D, out vec3 B){
  float k=sin(beat+ph), ak=abs(k); H=tow?vec3(s*.29,.6,.25):vec3(s*.115,.335,.24); D=normalize(vec3(-s*.3,.35,1.)); B=vec3(s*.5,-.75,-.3);
  if(up>.001){ vec3 h,d; if(v1<.4){ h=vec3(s*(.05+.15*ak),1.0+.05*ak,.27); d=vec3(-s*.12,1.,.12); } else if(v1<.72){ h=vec3(s*(.05+.12*ak),.7+.03*ak,.3); d=vec3(-s*.12,1.,.3); } else { h=vec3(s*.2,.84+.17*s*k,.23); d=vec3(-s*.1,1.,.35); } if(tow) h=vec3(s*.34,1.2+.05*k,.05); H=mix(H,h,up); D=normalize(mix(D,d,up)); }
  if(on>.001){ vec3 h=H,d=D,b=B; float t=uT;
    if(ty<1.5){ if(v1<.36){ h=vec3(s*.125,.8,.2); d=vec3(s*.2,1.,.3); } else if(v1<.7){ h=vec3(s*.075,.66+.008*sin(t*22.),.24); d=vec3(-s*.1,1.,.25); } else if(s<0.){ h=vec3(-.2,.98,.33); d=vec3(0.,.55,1.); } }
    else if(ty<2.5){ if(v1<.3){ h=vec3(s*(.03+.11*abs(sin(t*9.+sd*9.))),.76,.29); d=vec3(s*.15,1.,.1); } else if(v1<.68){ h=vec3(s*(.31+.02*sin(t*9.+sd*7.)),1.05+.05*sin(t*10.+sd*9.),.05); d=vec3(s*.2,1.,.05); } else if(s>0.){ h=vec3(.23,.98+.12*sin(t*8.+sd*9.),.14); d=vec3(.05,1.,.2); } else { h=vec3(-.19,.52,.18); } }
    else if(ty<3.5){ float w=t*12.+sd*9.; if(v1<.55){ h=vec3(s*.3+.09*sin(w*.55),1.08+.05*sin(w+s),.04); d=vec3(.5*sin(w*.55),1.,.05); } else if(v1<.8){ h=vec3(s*.25,1.0+.14*sin(w*.9+s*1.5708),.12); d=vec3(s*.15,1.,.15); } else { h=vec3(s*(.04+.16*abs(sin(w*.6))),1.12,.17); d=vec3(-s*.15,1.,.05); } }
    else if(ty<4.5){ if(v1<.34){ h=vec3(-s*.1,.52+s*.025,.21); d=vec3(-s,.15,.2); } else if(v1<.62&&s>0.){ h=vec3(.07,1.02,.2); d=vec3(.6,.5,-.3); b=vec3(1.,-.3,.2); } else { h=vec3(s*.13,.3,.27); d=vec3(-s*.2,-.4,1.); } }
    else { if(v1<.46){ h=vec3(s*.17,1.09,.06); d=vec3(s*.35,.25,-1.); b=vec3(s,.15,.25); } else if(v1<.76){ h=vec3(s*.075,.86+.008*sin(t*7.),.225); d=vec3(s*.5,-.6,.5); } else if(s>0.){ h=vec3(.085+.015*sin(t*5.),.93,.215); d=vec3(0.,1.,.2); } else { h=vec3(-.13,.3,.26); d=vec3(.2,-.4,1.); } }
    if(tow){ b=vec3(s,-.4,-.1); if(ty<1.5) h=vec3(s*.27,.73,.27); else if(ty<3.5) h=vec3(s*.35,1.22+.05*sin(t*9.+sd*9.),.05); else if(ty<4.5) h=vec3(s*.25,.42,.27); else h=vec3(s*.2,.87,.25); if(spin&&ty>1.5&&ty<3.5) h=s>0.?vec3(.2,.62,.2):vec3(-.24+.05*cos(t*13.+sd*9.),1.24,.05+.05*sin(t*13.+sd*9.)); }
    H=mix(H,h,on); D=normalize(mix(D,d,on)); B=mix(B,b,on); }
  if(iW.x>.01){ H=mix(H,vec3(s*.235,.29,.07+s*.16*sin(iW.y)*iW.z),iW.x); D=vec3(0.,-1.,.2); B=mix(B,vec3(s*.4,-.3,-1.),iW.x); }
}
void frame(vec3 d, out vec3 X, out vec3 Z){ X=normalize(cross(d,vec3(.02,.03,1.))); Z=cross(X,d); }
void main(){ i1=j1*j1; i2=j2*j2; i3=j3*j3; i4=j4*j4; i5=j5*j5; i6=j6*j6; /* 顏色以開根號存成 8 位元 */ sd=iM.x; beat=uB*3.14159; ph=(sd-.5)*.55; v1=h1(7.31); float side=iM.y, part=a.x, slot=a.y; bool photo=iM.z>2.5; tow=abs(iM.z-2.)<.1; spin=h1(9.7)>.62;
  // 這位球迷現在的心情：每個人反應快慢不同，還沒輪到的人維持上一個心情
  md=side<.5?uM0:uM1; float dl=h1(17.3)*(md.x>2.5&&md.x<3.5?.22:.5), mt=uT-md.y-dl; if(mt<0.){ md=side<.5?uQ0:uQ1; mt=min(uT-md.y-dl,md.z+9.); } float ed=md.z+h1(5.13)*1.1, lv=smoothstep(0.,.2,mt)*(1.-smoothstep(ed-.3,ed+.25,mt)); ty=md.x; if(ty<.5||photo||iW.x>.01) lv=0.; on=lv*step(h1(29.7),md.w); float ex=step(h1(29.7),md.w*1.35+.12)*step(.4,lv)*ty;
  { float hk=uT-uH.w; if(hk>-1.&&hk<2.6&&!photo&&iW.x<.01&&distance(iP.xyz,uH.xyz)<2.4+1.6*h1(8.3)){ float q=smoothstep(-1.,-.55,hk)*(1.-smoothstep(2.1,2.6,hk)); if(q>on){ ty=hk<.05&&h1(13.1)>.62?1.:3.; on=q; ex=ty*step(.4,q); } } } // 球飛進來的那一區：周圍的人伸手搶球
 
  float ch=mix(uC.x,uC.y,side), up=smoothstep(.12,.5,ch*1.15-h1(3.7)*.45), low=on*step(3.5,ty); if(photo||iW.x>.01) up=0.; float wv=uW<0.?0.:exp(-pow((atan(iP.x,-iP.z)-uW)*3.2,2.)); if(photo||iW.x>.01) wv=0.;
  float hs=ty<1.5?step(.45,h1(3.1)):1.; st=max(max(up,wv),on*hs*step(ty,3.5)); st*=1.-low*.92; if(photo) st=0.;
  float jp=on*(ty>1.5&&ty<2.5?.09*step(.35,v1):ty>2.5&&ty<3.5?.24:0.)*abs(sin(uT*(7.2+h1(2.3))+sd*6.)); float bo=abs(sin(beat+ph));
  // 頭：看向球；失望時低頭，開心時抬頭
  float c=cos(iP.w), s=sin(iP.w); vec3 to=uL-iP.xyz; float ly=atan(to.x*c-to.z*s,to.x*s+to.z*c), lp=atan(to.y-1.1,length(to.xz)); ly=clamp(ly,-1.05,1.05)*(1.-iW.z); lp=clamp(lp,-.35,.6); if(h1(11.9)>.82&&ex<.5&&up<.3){ ly=(h1(4.1)>.5?1.:-1.)*.75+.15*sin(uT*.7+sd*9.); lp=0.; } /* 有些人和隔壁聊天 */
  float hy=ly, hp=-lp, hr=(sin(uT*.6+sd*20.)*.04+sin(beat*.5+ph)*.09*up); if(on>.01){ float t=uT; if(ty<1.5) hp-=.08*on; else if(ty<2.5) hp-=.14*on; else if(ty<3.5){ hp-=.22*on; hr+=.14*sin(t*6.+sd*9.)*on; } else if(ty<4.5){ hp=mix(hp,.2,on); hy=mix(hy,ly*.35+.1*sin(t*1.6+sd*9.),on); } else { hp=mix(hp,.21,on); hy=mix(hy,.28*sin(t*3.+sd*9.),on*.8); } }
  float low8=0.; if(photo){ low8=smoothstep(.86,.89,fract(uT*.045+h1(6.7)))*(1.-smoothstep(.97,.995,fract(uT*.045+h1(6.7)))); hy=0.; hp=low8*.45-iW.z; hr=0.; }
  vec3 p=position, n=normal, wl=vec3(0.); vX=p;
  if(part>.5&&part<1.5){ vec3 q=p-vec3(0.,.72,0.); vX=(p-vec3(0.,${0.915},0.))/${0.205}; float cr=cos(hr),sr=sin(hr); q.xy=vec2(q.x*cr-q.y*sr,q.x*sr+q.y*cr); n.xy=vec2(n.x*cr-n.y*sr,n.x*sr+n.y*cr); float cp=cos(hp),sp=sin(hp); q.yz=vec2(q.y*cp-q.z*sp,q.y*sp+q.z*cp); n.yz=vec2(n.y*cp-n.z*sp,n.y*sp+n.z*cp); float cy=cos(hy),sy=sin(hy); q.xz=vec2(q.x*cy+q.z*sy,-q.x*sy+q.z*cy); n.xz=vec2(n.x*cy+n.z*sy,-n.x*sy+n.z*cy); p=q+vec3(0.,.72,0.); }
  else if((part>2.5&&part<6.5)||(part>8.5&&part<9.5)){ float lf=mod(part,2.)>.5?1.:-1.; vec3 H,D,B; if(photo){ vec3 o=vec3(0.,-.2,.03)*low8; H=lf>0.?vec3(.03,.815,.47)+o:vec3(-.11,.85,.27)+o; D=vec3(0.,1.,0.); B=vec3(lf*.7,-.8,0.); H.y+=H.z*iW.z; } else hand(lf,max(up,wv),H,D,B);
    if(part<4.5){ vec3 S=vec3(lf*.155,.645,0.), m=H-S; float L=max(.44,length(m)), dd=length(m); vec3 dr=m/max(dd,.01); B-=dr*dot(B,dr); B=normalize(B+vec3(0.,-.001,0.)); vec3 E=S+m*.5+B*sqrt(max(0.,L*L-dd*dd))*.5; float t=a.w; vec3 d=t<.5?normalize(E-S):normalize(H-E); vec3 C=t<.5?mix(S,E,t*2.):mix(E,H,(t-.5)*2.); vec3 X,Z; frame(d,X,Z); p=C+X*p.x+Z*p.z; n=X*n.x+Z*n.z; }
    else if(part<6.5){ if(abs(iM.z-1.)>.1) p=H; else { vec3 X,Z; frame(D,X,Z); p=H+D*(a.w*.46-.04)+X*p.x+Z*p.z; n=X*n.x+Z*n.z; } }
    else { if(!tow) p=H; else { vec3 H2,D2,B2; hand(-lf,max(up,wv),H2,D2,B2); float u=p.x+.5, dn=.5-p.y, sp=spin?on*step(1.5,ty)*step(ty,3.5):0.; vX=vec3(u,dn,floor(h1(21.7)*3.999)); vec3 A=mix(H2,H,u); vec3 q=A+vec3((u-.5)*.1,.115-dn*.235,.04+.022*sin(uT*7.+u*8.+sd*9.)*(.25+st)); if(ty>2.5&&on>.5) q.y+=.03*sin(uT*13.+u*5.); if(sp>.5){ float w=uT*13.+sd*9.-u*1.1; vec3 r=vec3(cos(w),.12*sin(w*2.),sin(w)); q=H2+vec3(0.,.05,0.)+r*u*.62+vec3(0.,-(dn-.5)*.2,0.); } p=q; n=vec3(0.,.1,1.); } } }
  else if(part>6.5&&part<7.5){ p.z=mix(p.z,position.y<.13?p.z-.2:p.z*.35,st); if(iW.x>.01){ // 站起來走路：大腿打直、兩腳交替
    float th=step(.058,abs(abs(position.x)-.085)), sg=sign(position.x); vec3 q=th>.5?vec3(position.x,mix(.52,.22,clamp((position.z+.03)/.36,0.,1.)),position.y-.2):vec3(position.x,position.y*1.15,position.z-.275); float w=sin(iW.y)*sg*iW.z; q.z-=w*.2*(1.-q.y/.52); q.y+=max(0.,cos(iW.y)*sg)*iW.z*.07*(1.-q.y/.52); p=mix(position,q,iW.x); } }
  else if(part>7.5&&part<8.5){ p+=vec3(0.,-.2,.03)*low8; p.y+=p.z*iW.z; }
  // 身體前傾與起身
  float ln=low*.16+(on*step(ty,1.5)*.07); if(part<6.5||part>8.5&&part<9.5){ p.z+=ln*max(0.,p.y-.25)*1.2; p.y-=low*.035; }
  float h=iW.x*(.29+.015*abs(cos(iW.y))*iW.z)+st*.17+bo*.07*up*(1.-on)+jp; float sw=sin(beat*.5+ph*.5)*.07*up*(1.-on)+sin(uT*5.+sd*9.)*.05*on*step(2.5,ty)*step(ty,3.5); if(!photo){ p.x+=sw*p.y; if(part>6.5&&part<7.5&&position.y<.13) p.y+=jp; else p.y+=h; } p*=iM.w; float yw=iP.w; if(photo) yw+=.09*sin(uT*.35+sd*20.)+.04*sin(uT*.9+sd*7.); if(photo&&part>6.5&&part<7.5) yw=iP.w+iW.y*.8; c=cos(yw); s=sin(yw); vec3 w=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c)+iP.xyz; vec3 nn=normalize(vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c));
  // 顏色
  float wd=iS.w; bool lsv=wd>9.5; vec3 sk=i2; vec3 col=slot<.5?i1:slot<1.5?i2:slot<2.5?i3:slot<3.5?i6:slot<4.5?i4:slot<5.5?vec3(0.):slot<6.5?i5:slot<7.5?vec3(.018,.018,.022):slot<8.5?vec3(.78,.77,.72):slot<9.5?vec3(.22,.23,.25):slot<10.5?(abs(iS.x-6.)<.1?i5:i1):(lsv?(abs(iS.x-6.)<.1?i5:i1):i2);
  if(slot>4.5&&slot<5.5){ float q=mod(wd,10.); col=q<.5?vec3(.05,.075,.14):q<1.5?vec3(.012,.013,.018):q<2.5?vec3(.42,.33,.22):q<3.5?vec3(.13,.2,.34):vec3(.5,.5,.5); }
  float kd=a.z, pn=step(h1(13.7),uR); if(pn>.5&&(part<.5||(part>2.5&&part<4.5&&a.w<.87))){ float q=h1(41.3); vec3 pc=q<.4?vec3(.86,.9,.95):q<.7?vec3(.95,.78,.16):q<.87?vec3(.2,.45,.78):vec3(.82,.3,.36); col=mix(col,pc,.86); kd=0.; }
  if(part>3.5&&part<4.5||part>2.5&&part<3.5){ if(abs(iS.x-1.)<.1&&slot>9.5&&slot<10.5&&a.w>.3&&pn<.5) col=i5; }
  float l=max(dot(nn,uSd),0.); float ao=part<.5||part>6.5&&part<7.5?mix(.62,1.,smoothstep(.2,.6,position.y)):1.; vL=(uAmb*(1.05+.12*nn.y)+uSun*l*.95)*ao; vC=col; vA=i5; vH=i3; vK=vec4(kd,ex,sd,part>8.5&&part<9.5?side:iS.x); vG=vec3(iS.y,iS.z,photo?1.:0.);
  vec4 mv=viewMatrix*vec4(w,1.); vF=smoothstep(fogNear,fogFar,-mv.z); gl_Position=projectionMatrix*mv; if(dot(vec4(w,1.),uP1)<0.||dot(vec4(w,1.),uP2)<0.||uNr>0.&&distance(iP.xyz+vec3(0.,.9,0.),cameraPosition)<uNr) gl_Position=vec4(2.,2.,2.,1.); }`;

const FRAG = `varying vec3 vC,vL,vX,vA,vH; varying float vF; flat varying vec4 vK; flat varying vec3 vG; uniform vec3 fogColor; uniform float uT; uniform sampler2D uTw;
float aa; float S(float d){ return 1.-smoothstep(-aa,aa,d); } // d<0 在圖形內
float el(vec2 p, vec2 r){ return (length(p/r)-1.)*min(r.x,r.y); }
vec3 face(vec3 c){ if(vX.z<.1) return c; vec2 p=vX.xy; aa=max(fwidth(p.x)+fwidth(p.y),.004)*.55; if(aa>.4) return c; float e=vK.y, sd=vK.z, fd=1.-smoothstep(.2,.4,aa); vec3 o=c, ink=vec3(.022,.016,.018), red=vec3(.24,.02,.025), hair=min(vH*.6,vec3(.1,.075,.06)); vec2 q=vec2(abs(p.x)-(.33+.05*fract(sd*3.3)),p.y-.02); float ew=.085+.03*fract(sd*8.9), eh=.13+.06*fract(sd*6.1);
  o=mix(o,vec3(.75,.2,.17),.32*S(el(vec2(q.x-.17,p.y+.24),vec2(.17,.1)))*(e>1.5&&e<3.5?1.:fract(sd*23.)>.6?.8:.25)); // 腮紅
  if(vG.y>.5&&vG.y<1.5){ float b=S(max(p.y+.3-.12*smoothstep(.4,.75,abs(p.x)),0.02-length(p-vec2(0.,-.42))+.12)); o=mix(o,hair,b*.38); } if(vG.y>1.5&&vG.y<2.5) o=mix(o,hair,S(el(p-vec2(0.,-.29),vec2(.2,.045)))*.85); // 鬍子
  if(vG.y>2.5){ float b=S(max(abs(q.x-.24)-.13,abs(abs(p.y+.2)-.055)-.03)); o=mix(o,vA,b*.95); } // 臉上的彩繪
  float br=e<.5?0.:e<1.5?.1:e<3.5?.05:0., tl=e>4.5?-.55:e>3.5?-.35:e>.5&&e<1.5?0.:.08; if(e>3.5) tl=-tl; float bw=p.x*sign(p.x); o=mix(o,hair,S(max(abs(p.y-(.3+br+(e>3.5?-(bw-.33)*.55:-(bw-.33)*.12)))-.028-.012*fract(sd*9.7),abs(q.x)-.135))); // 眉毛
  if(e<.5){ bool bl=fract(uT*.23+sd*7.)>.965; if(bl) o=mix(o,ink,S(max(abs(q.y)-.022,abs(q.x)-.1))); else { o=mix(o,ink,S(el(q,vec2(ew,eh)))); o=mix(o,vec3(1.),S(length(q-vec2(-.02,.055))-.034)); } float m=abs(p.y+.43-1.1*p.x*p.x); o=mix(o,ink,S(max(m-.022,abs(p.x)-.15))); }
  else if(e<1.5){ o=mix(o,vec3(.95),S(el(q,vec2(.155,.19)))); o=mix(o,ink,S(length(q)-.085)); o=mix(o,vec3(1.),S(length(q-vec2(-.02,.03))-.03)); float m=S(el(p-vec2(0.,-.47),vec2(.1,.14))); o=mix(o,red,m); }
  else if(e<3.5){ float w=e>2.5?1.25:1.; if(e>2.5&&fract(sd*31.)>.6){ float g=abs(q.x*sign(p.x)*sign(p.x)); float f=abs(abs(q.y)-.55*(q.x+.12)*1.)-.026; o=mix(o,ink,S(max(f,abs(q.x)-.12))); } else o=mix(o,ink,S(max(abs(q.y-.06+4.6*q.x*q.x)-.028,abs(q.x)-.14))); vec2 r=vec2(.25,.26)*w; float my=p.y+.29; float m=max(el(vec2(p.x,my),r),my); o=mix(o,red,S(m)); o=mix(o,vec3(.93),S(max(m+.012,-my-.075))); o=mix(o,vec3(.72,.2,.2),S(max(m+.02,el(vec2(p.x,my+.24*w),vec2(.15,.1))))); }
  else if(e<4.5){ o=mix(o,ink,S(max(el(q,vec2(ew,eh*.9)),q.y-.02))); o=mix(o,ink,S(max(abs(q.y-.025)-.022,abs(q.x)-.13))); float m=abs(p.y+.5+1.7*p.x*p.x-.05); o=mix(o,ink,S(max(m-.024,abs(p.x)-.15))); }
  else { o=mix(o,ink,S(max(abs(q.y+.03-3.6*q.x*q.x)-.027,abs(q.x)-.135))); float tr=S(max(abs(q.x)-.045,max(p.y+.06,-(p.y+.62+.1*sin(uT*4.+sd*20.))))); o=mix(o,vec3(.42,.72,.95),tr*.85*step(.35,fract(sd*19.))); float my=p.y+.56; float m=max(el(vec2(p.x,my),vec2(.17,.17)),-my); o=mix(o,red,S(m)); }
  if(vG.x>.5&&vG.x<1.5){ float g=S(abs(length(q*vec2(1.,1.08))-.2)-.022); g=max(g,S(max(abs(p.y-.05)-.02,abs(p.x)-.15))); o=mix(o,vec3(.03,.03,.04),g); } if(vG.x>1.5){ float g=S(el(q-vec2(0.,0.),vec2(.23,.18))); g=max(g,S(max(abs(p.y-.08)-.025,abs(p.x)-.3))); o=mix(o,vec3(.015,.017,.022),g); o=mix(o,vec3(.35,.42,.5),S(max(abs(q.x+q.y*.6+.05)-.025,abs(q.y)-.1))*.6); }
  return mix(c,o,fd*smoothstep(.1,.3,vX.z)); }
vec3 shirt(vec3 c){ vec3 p=vX; float k=vK.w; aa=max(fwidth(p.x)+fwidth(p.y),.0008)*.6; if(aa>.12) return c; vec3 o=c; bool f=p.z>0.; if(p.y>.7) return k>2.5&&k<3.5?mix(vA,vec3(1.),.3):c*.9;
  if(k<.5){ if(f) o=mix(o,vA,S(max(abs(p.y-.52)-.035,abs(p.x)-.065))*step(.45,fract(vK.z*37.))); }
  else if(k<1.5){ if(f){ o=mix(o,vA,S(abs(p.x)-.007)*.9); float w=floor((p.x+.12)*25.); o=mix(o,vA,S(max(abs(p.y-.535-.02*p.x)-.026,abs(p.x)-.115))*step(.2,fract((p.x+.12)*25.))); if(p.x<0.) o=mix(o,vA,S(max(abs(p.y-.45)-.03,abs(p.x+.06)-.02))); } else { o=mix(o,vA,S(max(abs(p.y-.46)-.075,abs(abs(p.x)-.045)-.026))); o=mix(o,vA,S(max(abs(p.y-.6)-.016,abs(p.x)-.09))); } o=mix(o,vA,S(abs(p.y-.27)-.012)); o=mix(o,vA,S(.63-p.y)*S(p.y-.655)); }
  else if(k<2.5) o=mix(o,vA,S(abs(fract(p.y*9.)-.5)*.111-.026)); else if(k<3.5){ if(f){ o=mix(o,mix(vA,vec3(1.),.35),S(abs(p.x)-.05+.05*(p.y-.4))); o*=1.-.35*S(abs(abs(p.x)-.055+.05*(p.y-.4))-.006); } }
  else if(k<4.5){ float g=step(.5,fract(p.x*11.))+step(.5,fract(p.y*11.)); o=mix(o,vA,g*.42); } else if(k<5.5){ float b=f?min(max(abs(p.x)-.1,p.y-.55),abs(abs(p.x)-.085)-.02):max(abs(p.x)-.1,p.y-.5); o=mix(o,vA,max(S(b),S(p.y-.38))); if(f) o=mix(o,vec3(.8,.7,.3),S(length(vec2(abs(p.x)-.085,p.y-.545))-.012)); }
  else if(k<6.5){ if(f) o=mix(o,vA,S(length(p.xy-vec2(0.,.52))-.045)*.8); } else { if(f){ o=mix(o,vA,S(max(abs(p.x)-.012,.54-p.y))); o=mix(o,vA,S(.655-p.y)*.9); } }
  return o; }
void main(){ vec3 c=vC; float k=vK.x; if(k>.5&&k<1.5) c=face(c); else if(k>1.5&&k<2.5) c=shirt(c); else if(k>2.5&&k<3.5){ float g=abs(vX.y-.72-.1*vX.x)/.3; c=c*(.86+.24*smoothstep(-.6,.9,vX.y))*(1.+.5*max(0.,1.-g*g)*step(.0,vX.z+.3))+vec3(.012)*max(0.,1.-g*g); } else if(k>3.5&&k<4.5){ float u=gl_FrontFacing?vX.x:1.-vX.x; c=texture2D(uTw,vec2((u+vK.w)*.5,(vX.y+floor(vX.z+.5))*.25)).rgb; } else if(k>4.5){ if(vX.z>.6&&vX.y>.2){ aa=max(fwidth(vX.x)+fwidth(vX.y),.01)*.6; c=mix(c,vA,S(length(vec2(vX.x,vX.y-.6))-.15)); } }
  gl_FragColor=vec4(mix(c*vL,fogColor,vF),1.);
  #include <colorspace_fragment>
}`;

export class Crowd {
  constructor(st, { home, away, fill = 0.7, max = 4200, low = 0, walk = 0, q = 1, seed = 5 } = {}) {
    const rng = new RNG(seed), rz = Object.values(st.stage || {}), loc = (s, q) => { const dx = s.x - q.x, dz = s.z - q.z; return [dx * Math.sin(q.ry) + dz * Math.cos(q.ry), dx * Math.cos(q.ry) - dz * Math.sin(q.ry)]; }, H = TEAMS[home], A = TEAMS[away];
    const S = st.seats.filter((s) => !rz.some((q) => { const [f, l] = loc(s, q); return f < 3 && ((Math.abs(l) < 7.6 && f > -(q.bk || 4.4)) || (q.bk > 5 && Math.abs(Math.abs(l) - 6.27) < 1 && f > -6.1)); })); const bud = Math.min(S.length, max + low), want = Math.round(bud * fill), /* 坐滿程度照當場進場人數；裝置畫不下全部座位時等比例縮小 */ key = (s) => s.row * 0.05 + (s.z0 === 'up' ? 1.2 : s.z0 === 'in' ? 0 : 0.45) + ((((s.x * 13.7 + s.z * 7.3) % 1) + 1) % 1) * 1.5; // 前排與應援區優先坐滿
    const ord = rng.shuffle(S.map((_, i) => i)).sort((a, b) => key(S[a]) - key(S[b])).slice(0, want), L = ord.map((i) => S[i]); const shots = this.photos(st, rng, q < 2, loc, S); for (const s of shots) if (s.seat) { const i = L.indexOf(s.seat); if (i >= 0) L.splice(i, 1); }
    const WK = walk ? new Walkers(st, L, Math.min(walk, Math.round(want * 0.05)), rng, rz, loc) : null; if (WK) { const X = new Set(WK.list.map((w) => w.s)); for (let i = L.length - 1; i >= 0; i--) if (X.has(L[i])) L.splice(i, 1); }
    const fans = L.map((s) => this.fan(rng, s, rng.chance(homeOdds(s)) ? 0 : 1, H, A)), ph = shots.map((s) => { const o = this.fan(rng, s, s.side, H, A); o.m = [rng.next(), s.side, 3, rng.f(1.2, 1.34)]; o.r = s.r; o.w = [0, s.tw, s.pt]; return o; }); // 拍照的人：iW 改放腿的方向與鏡頭俯仰
    const wf = WK ? WK.list.map((w) => { const o = this.fan(rng, w.s, rng.chance(homeOdds(w.s)) ? 0 : 1, H, A); o.kind = { spiky: 'short', bald: 'short', bun: 'long', twin: 'long', pony: 'long', bob: 'long', curly: 'short', caplong: 'cap', bucket: 'cap' }[o.kind] || o.kind; o.m[2] = 0; o.w = w; o.r = w.s.r; return o; }) : [];
    const e = st.S || {}, v4 = (...q) => ({ value: new THREE.Vector4(...q) }); this.u = { uT: { value: 0 }, uB: { value: 0 }, uC: { value: new THREE.Vector2(0.2, 0.2) }, uM0: v4(0, -99, 0, 0), uM1: v4(0, -99, 0, 0), uQ0: v4(0, -99, 0, 0), uQ1: v4(0, -99, 0, 0), uL: { value: new THREE.Vector3(0, 1.2, -9) }, uSd: { value: new THREE.Vector3(...(e.sd || [0.3, 1, 0.4])).normalize() }, uSun: { value: new THREE.Vector3(...rgb(e.sun || '#ffffff')).multiplyScalar((e.si || 2.4) / 3.1) }, uAmb: { value: new THREE.Vector3(...rgb(e.hs || '#dddddd')).multiplyScalar((e.hi || 1.5) / 3.0 * (st.time === 'night' ? 1.55 : st.time === 'dome' ? 1.3 : 1.1)) }, fogColor: { value: new THREE.Color(e.fog || '#8899aa') }, fogNear: { value: 200 }, fogFar: { value: 900 }, uTw: { value: (this.tw = towels(home, away)) }, uW: { value: -1 }, uR: { value: 0 }, uNr: { value: 0 }, uH: v4(0, -99, 0, -99), uP1: v4(0, 0, 0, 1), uP2: v4(0, 0, 0, 1) };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }); this.mat.defaultAttributeValues.iW = [0, 0, 0]; this.mesh = new THREE.Group(); this.geos = []; this.Q = LQ[q]; this.bias = 1; this.n = fans.length + ph.length + wf.length;
    // 依位置分格：同一格的人在資料裡排在一起
    const C = new Map(); fans.forEach((o) => { const k = Math.floor(o.x / CELL) * 1000 + Math.floor(o.z / CELL) + (o.y > 9 ? 0.5 : 0); if (!C.has(k)) C.set(k, []); C.get(k).push(o); }); const ord2 = [...C.values()].flat(), n = ord2.length; this.F = new Float32Array(n * 8); this.U8 = new Uint8Array(n * 28); this.U32 = new Uint32Array(this.U8.buffer); this.bk = new Uint8Array(n * 5); this.B = []; const ix = new Map();
    const bucket = (k, d) => { const q = k + d; if (!ix.has(q)) { ix.set(q, this.B.length); this.B.push({ k, d, cap: 0, n: 0 }); } return ix.get(q); }; let i = 0; this.cells = [...C.values()].map((q) => { const c = { a: i, b: i + q.length, l: -1, w: -1 }, bs = new THREE.Box3(); for (const o of q) { this.pack(o, i, this.F, this.U8); bs.expandByPoint(TMP.set(o.x, o.y + 0.75, o.z)); for (let l = 0; l < 5; l++) { const j = bucket(l < 2 ? 'low' : KL[l - 2][o.kind] || o.kind, l - 2); this.bk[i * 5 + l] = j; this.B[j].cap++; } i++; } const S2 = bs.getBoundingSphere(new THREE.Sphere()); c.x = S2.center.x; c.y = S2.center.y; c.z = S2.center.z; c.r = S2.radius + 1.1; return c; });
    for (const b of this.B) this.bucketG(b, fanGeo(b.k, b.d)); this.cnt = new Float32Array(5); this.age = 0;
    // 拿大砲的人（兩側各一群）與會走動的人
    for (const side of [0, 1]) { const q = ph.filter((o) => o.m[1] === side); if (!q.length) continue; const b = { cap: q.length, n: q.length }; this.bucketG(b, fanGeo('cap', 2, true), true); q.forEach((o, j) => { this.pack(o, j, b.f.array, b.u.array); b.w.array.set(o.w, j * 3); }); b.g.instanceCount = b.n; b.g.boundingSphere = new THREE.Box3().setFromPoints(q.map((o) => new THREE.Vector3(o.x, o.y + 0.8, o.z))).getBoundingSphere(new THREE.Sphere()); b.g.boundingSphere.radius += 1.6; b.m.frustumCulled = true; b.m.visible = true; }
    this.WB = []; if (wf.length) { this.wF = new Float32Array(wf.length * 8); this.wU = new Uint8Array(wf.length * 28); this.wU32 = new Uint32Array(this.wU.buffer); wf.forEach((o, j) => this.pack(o, j, this.wF, this.wU)); for (const k of new Set(wf.map((o) => o.kind))) { const b = { cap: 0, n: 0, L: [] }; wf.forEach((o, j) => { if (o.kind === k) { b.cap++; b.L.push([o.w, j]); } }); this.bucketG(b, fanGeo(k, q > 1 ? 2 : 1), true); this.WB.push(b); } }
    this.wk = WK; this.shots = shots.length; this.spots = [0, 1].map((k) => { const q = st.stage?.[k ? 'L' : 'R'], T = []; if (q) for (const [r0, d0, d1] of [[3, 12, 24], [2, 10, 40], [0, 8, 99]]) { for (const s of L) { if (s.z0 !== 'in' || s.row < r0 || s.row > 4 || homeOdds(s) !== 1 - k || Math.abs(Math.atan2(s.x, s.z + 6)) < 0.95) continue; const l = Math.abs(loc(s, q)[1]); if (l > d0 && l < d1 && !rz.some((o) => o !== q && Math.abs(loc(s, o)[1]) < 12 && Math.abs(loc(s, o)[0]) < 14)) T.push(s); } if (T.length > 5) break; } return T; }); // 拍觀眾反應用的位置
    this.cheer = [0.2, 0.2]; this.tc = [0.2, 0.2]; this.md = [{ k: 0, e: -9, p: 0 }, { k: 0, e: -9, p: 0 }]; this.look = new THREE.Vector3(0, 1.2, -9); this.lk = this.look.clone();
  }
  // 一位球迷的長相與穿著。side：0 主隊 1 客隊
  fan(rng, s, side, H, A) {
    const T = side ? A : H, fem = rng.chance(0.47), age = rng.next(), old = age > 0.91, kid = age < 0.09, q = rng.next(), tc = isDark(T.c1) ? T.c2 : T.c1, t2 = isDark(T.c2) ? '#FFFFFF' : T.c2; let sh, alt, pat; // 花樣見著色器 shirt()
    if (q < 0.52) { pat = 1; const w = side ? rng.chance(0.3) : rng.chance(0.66); sh = w ? '#FBFBFA' : T.c1; alt = w ? (isDark(T.c1) && rng.chance(0.5) ? T.c2 : T.c1) : isDark(T.c2) ? '#FFFFFF' : T.c2; } else if (q < 0.66) { pat = rng.pick([0, 0, 6, 7]); sh = rng.pick([T.c1, T.c1, T.c2, '#FBFBFA']); alt = sh === T.c1 ? t2 : sh === T.c2 ? (isDark(T.c2) ? '#FFFFFF' : T.c1) : T.c1; } else { pat = rng.pick([0, 0, 2, 3, 3, 4, 5, 6, 7]); sh = rng.pick(CASUAL); do alt = rng.pick(CASUAL); while (alt === sh); }
    const hc = old ? rng.pick(GREY) : rng.chance(0.62) ? rng.pick(DARK) : rng.chance(0.62) ? rng.pick(BROWN) : rng.pick(DYE), hat = rng.next(); let kind; if (hat < 0.3) kind = fem && rng.chance(0.75) ? 'caplong' : 'cap'; else if (hat < (fem ? 0.38 : 0.34)) kind = 'bucket'; else kind = fem ? rng.pick(kid ? ['twin', 'pony', 'bob'] : old ? ['curly', 'bob', 'curly', 'bun'] : ['long', 'long', 'long', 'bob', 'bob', 'pony', 'pony', 'bun', 'twin', 'curly']) : old ? rng.pick(['bald', 'bald', 'short']) : rng.pick(['short', 'short', 'short', 'short', 'spiky', 'spiky', 'curly', 'bald']);
    const team = q < 0.66 || rng.chance(0.5), pr = rng.next(), prop = pr < (q < 0.66 ? 0.5 : 0.28) ? 1 : pr < (q < 0.66 ? 0.76 : 0.42) ? 2 : 0, gl = rng.next() < 0.24 ? 1 : rng.chance(0.05) ? 2 : 0, fc = !fem && !kid && rng.chance(old ? 0.35 : 0.16) ? (rng.chance(0.4) ? 1 : 2) : q < 0.66 && rng.chance(0.2) ? 3 : 0;
    return { kind, x: s.x, y: s.y, z: s.z, r: s.r + rng.f(-0.12, 0.12), c1: sh, c2: rng.pick(SKIN), c3: hc, c4: rng.chance(0.75) ? tc : t2, c5: alt, c6: team ? T.cap : rng.pick(CASUAL), m: [rng.next(), side, prop, kid ? rng.f(0.96, 1.08) : fem ? rng.f(1.13, 1.27) : rng.f(1.2, 1.36)], s: [pat, gl, fc, rng.i(0, 4) + (pat === 3 || rng.chance(0.16) ? 10 : 0)] };
  }
  // 應援台周邊座位上拿長鏡頭相機（大砲）的球迷：坐在位子上，上半身轉向啦啦隊
  photos(st, rng, low, loc, S) {
    const out = [], cap = low ? 7 : 10; for (const [k, side] of [['R', 0], ['L', 1]]) { const q = st.stage?.[k]; if (!q) continue; const c = []; // 左側、右側、後方各一群，越靠近應援台越多
      for (const s of S) { if (s.z0 !== 'in' || s.row > 9) continue; const [f, l] = loc(s, q), al = Math.abs(l), z = al > 7.5 ? (l > 0 ? 1 : 0) : 2; if (al > 13 || f > 3 || (z < 2 ? s.row > 5 : f < -8.5)) continue; c.push({ s, z, w: (z < 2 ? (al - 7.5) * 0.55 + s.row * 0.4 : (-f - 4.4) * 0.8 + 0.6) + rng.f(0, 3) }); }
      c.sort((a, b) => a.w - b.w); const n = [0, 0, 0], got = []; for (const { s, z } of c) { if (n[z] >= (z < 2 ? cap : cap * 0.6) || got.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < 0.8)) continue; n[z]++; const t = rng.f(-4, 4), tx = q.x + Math.cos(q.ry) * t, tz = q.z - Math.sin(q.ry) * t, r = Math.atan2(tx - s.x, tz - s.z), d = Math.hypot(tx - s.x, tz - s.z); got.push({ ...s, seat: s, side, r, tw: Math.atan2(Math.sin(s.r - r), Math.cos(s.r - r)), pt: (q.y + 0.95 - s.y - 1.1) / d }); } out.push(...got); }
    return out;
  }
  // 有球要落在 (x, y, z)，還有 sec 秒
  near(x, y, z, sec) { this.u.uH.value.set(x, y, z, this.u.uT.value + sec); }
  // 天色與雨衣
  setEnv(E) { const u = this.u, k = 1.1 + 0.45 * E.nt; u.uSun.value.set(...E.sun).multiplyScalar(E.si / 3.1); u.uAmb.value.set(...E.hs).multiplyScalar((E.hi / 3) * k); u.uSd.value.copy(E.dir); u.fogColor.value.setRGB(E.fog[0], E.fog[1], E.fog[2], 'srgb-linear'); u.fogNear.value = E.near; u.fogFar.value = E.far; }
  setRain(k) { this.u.uR.value += (k - this.u.uR.value) * 0.02; }
  setCheer(h, a) { this.tc[0] = h; this.tc[1] = a; } // 應援熱度 0~1
  // 心情：side 0 主 1 客；k 見 MOOD；sec 秒數；w 有多少比例的人反應；p 優先序（全壘打時不會被一般事件蓋掉）
  mood(side, k, sec = 2.5, w = 1, p = 1) { const u = this.u, m = this.md[side], t = u.uT.value; if (t < m.e && p < m.p) return; const a = u['uM' + side].value, b = u['uQ' + side].value; if (m.k === k && t < m.e) { a.z = Math.max(a.z, t - a.y + sec); a.w = Math.max(a.w, w); } else { b.copy(a); a.set(k, t, sec, w); } m.k = k; m.e = t + sec; m.p = p; }
  burst(side, sec = 2.5, w = 1) { this.mood(side, sec >= 6 ? MOOD.wild : MOOD.joy, sec, w, sec >= 6 ? 3 : 1); }
  get exc() { const t = this.u.uT.value; return this.md.map((m) => (m.k === MOOD.joy || m.k === MOOD.wild ? Math.max(0, m.e - t) : 0)); } // 還要高興幾秒
  calm() { for (const i of [0, 1]) { this.md[i].e = -9; this.mood(i, 0, 0, 0, 0); } }
  watch(x, y, z) { this.lk.set(x, y, z); } // 大家看向哪裡
  wave() { this.wt = 0; }
  // 一位球迷的資料：8 個浮點數（位置、方向、隨機值、側、道具、大小）＋ 28 位元組（花樣與六個顏色）
  pack(o, i, F, U) { F.set([o.x, o.y, o.z, o.r], i * 8); F.set(o.m, i * 8 + 4); U.set(o.s, i * 28); o6.forEach((c, j) => { const v = rgb(o[c]); for (let k = 0; k < 3; k++) U[i * 28 + 4 + j * 4 + k] = Math.round(Math.sqrt(v[k]) * 255); }); }
  bucketG(b, g, walk = false) {
    const f = (b.f = new THREE.InstancedInterleavedBuffer(new Float32Array(b.cap * 8), 8)), u = (b.u = new THREE.InstancedInterleavedBuffer(new Uint8Array(b.cap * 28), 28)), I = (q, k, o, nm) => new THREE.InterleavedBufferAttribute(q, k, o, nm); b.u32 = new Uint32Array(u.array.buffer); f.setUsage(THREE.DynamicDrawUsage); u.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', I(f, 4, 0)); g.setAttribute('iM', I(f, 4, 4)); g.setAttribute('iS', I(u, 4, 0)); for (let i = 0; i < 6; i++) g.setAttribute('j' + (i + 1), I(u, 3, 4 + i * 4, true)); if (walk) { b.w = new THREE.InstancedBufferAttribute(new Float32Array(b.cap * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iW', b.w); }
    g.instanceCount = 0; b.g = g; b.tri = g.index.count / 3; const m = (b.m = new THREE.Mesh(g, this.mat)); m.frustumCulled = false; m.visible = false; m.matrixAutoUpdate = false; this.mesh.add(m); this.geos.push(g);
  }
  put(b, F, U, i) { const j = b.n++, f = b.f.array, u = b.u32, p = j * 8, q = i * 8, a = j * 7, c = i * 7; for (let k = 0; k < 8; k++) f[p + k] = F[q + k]; for (let k = 0; k < 7; k++) u[a + k] = U[c + k]; }
  flush(b) { b.g.instanceCount = b.n; b.m.visible = b.n > 0; if (!b.n) return; for (const [q, k] of [[b.f, 8], [b.u, 28]]) { q.clearUpdateRanges(); q.addUpdateRange(0, b.n * k); q.needsUpdate = true; } if (b.w) b.w.needsUpdate = true; }
  // 每格畫面更新前呼叫：看哪些格子在鏡頭裡、要用多細的模型。有新格子入鏡才重新整理，鏡頭不動就完全不花時間
  cull(cam, vh) {
    if (!this.mesh.visible) return; cam.updateMatrixWorld(); FR.setFromProjectionMatrix(PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const E = cam.matrixWorld.elements, x = E[12], y = E[13], z = E[14], K = (vh * 1.25) / (2 * Math.tan((cam.fov * Math.PI) / 360)); this.age++; let dirty = false, idle = false;
    const T = this.Q.px, P = FR.planes, inside = (c, m) => { for (let i = 0; i < 6; i++) { const p = P[i], n = p.normal; if (n.x * c.x + n.y * c.y + n.z * c.z + p.constant < -c.r - m) return false; } return true; }, lod = (c, bias) => { const px = K / Math.max(2, Math.sqrt((c.x - x) ** 2 + (c.y - y) ** 2 + (c.z - z) ** 2) - c.r * 0.5) / bias; return px > T[3] ? 4 : px > T[2] ? 3 : px > T[1] ? 2 : px > T[0] ? 1 : 0; };
    for (const c of this.cells) { if (inside(c, 0)) { if (c.l < 0 || lod(c, this.bs * 1.12) > c.l) { dirty = true; break; } } else if (c.l >= 0) idle = true; } if (dirty || (idle && this.age > 40)) this.fill(inside, lod); this.walkers(K, x, y, z);
  }
  tune(k) { this.bias = clamp(this.bias * k, 1, 3); for (const c of this.cells) c.l = -1; } // 裝置跟不上時整體降精細度，順了再調回來
  fill(inside, lod) {
    this.age = 0; let bs = this.bias; const N = this.cnt; for (let it = 0; it < 8; it++, bs *= 1.25) { N.fill(0); for (const c of this.cells) { c.l = inside(c, 5) ? lod(c, bs) : -1; if (c.l >= 0) N[c.l] += c.b - c.a; } let t = 0; for (let i = 0; i < 5; i++) t += N[i] * LT[i]; this.tri = t; if (t <= this.Q.tri) break; } this.bs = bs; // 超過三角形預算就整體降一級
    const { B, F, U32, bk } = this; for (const b of B) b.n = 0; for (const c of this.cells) if (c.l >= 0) for (let i = c.a; i < c.b; i++) this.put(B[bk[i * 5 + c.l]], F, U32, i); for (const b of B) this.flush(b);
  }
  // 走動的人：每格重新整理入鏡的那幾位
  walkers(K, x, y, z) { for (const b of this.WB) { b.n = 0; for (const [w, i] of b.L) { if (w.y < -40 || K / Math.sqrt((w.x - x) ** 2 + (w.y - y) ** 2 + (w.z - z) ** 2) < 7) continue; WS.center.set(w.x, w.y + 0.9, w.z); if (!FR.intersectsSphere(WS)) continue; const p = b.n * 8, q = b.n * 3, f = b.f.array, W = b.w.array; this.put(b, this.wF, this.wU32, i); f[p] = w.x; f[p + 1] = w.y; f[p + 2] = w.z; f[p + 3] = w.r; W[q] = w.up; W[q + 1] = w.ph; W[q + 2] = w.amp; } if (b.n || b.m.visible) this.flush(b); } }
  walk(dt) { this.wk?.update(dt, this.md.some((m) => m.k && this.u.uT.value < m.e)); }
  update(dt, beat) { const u = this.u; u.uT.value += dt; this.walk(dt); u.uB.value = beat; for (const i of [0, 1]) this.cheer[i] += (this.tc[i] - this.cheer[i]) * Math.min(1, dt * 1.6); u.uC.value.set(...this.cheer); this.look.lerp(this.lk, 1 - Math.exp(-7 * dt)); u.uL.value.copy(this.look); if (this.wt != null) { this.wt += dt; u.uW.value = -3.4 + this.wt * 1.5; if (this.wt > 4.6) { this.wt = null; u.uW.value = -1; } } }
  dispose() { for (const g of this.geos) g.dispose(); this.mat.dispose(); this.tw.dispose(); }
}
const o6 = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'], CELL = 7, TMP = new THREE.Vector3(), FR = new THREE.Frustum(), PM = new THREE.Matrix4(), WS = new THREE.Sphere(new THREE.Vector3(), 1.4);
// 精細度 0 極遠 1 遠 2 簡化 3 中等 4 近看：各級的三角形數，與用到哪一級的畫面高度門檻（像素）、三角形預算（依畫質）
const LT = [20, 82, 215, 470, 930], LQ = [{ px: [11, 24, 80, 300], tri: 70000 }, { px: [9, 20, 58, 190], tri: 170000 }, { px: [8, 17, 46, 130], tri: 420000 }];
// 簡化模型共用的髮型
const KL = [{ spiky: 'short', bald: 'short', bun: 'bob', twin: 'pony', caplong: 'cap', bucket: 'cap' }, { spiky: 'short', bald: 'short', bun: 'bob', twin: 'pony', caplong: 'cap' }, {}];
