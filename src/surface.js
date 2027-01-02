// 표면 셰이더: 재질마다 얼룩, 먼지, 젖은 길, 눈, 창문 안쪽 방을 더한다. three 기본 재질에 끼워 넣는다
import * as THREE from 'three';
import { HAZE, onGfx, Q, sky } from './view.js';
import { paint } from './geo.js';

// 얼룩 무늬의 난수 격자. 픽셀마다 난수 8개를 계산하는 대신 그림에서 한 번 읽는다
const grid = new THREE.Data3DTexture(new Uint8Array(64 ** 3), 64, 64, 64);
for (let i = 0, q = 7; i < 64 ** 3; i++) grid.image.data[i] = (q = (q * 16807) % 2147483647) >> 8;
Object.assign(grid, { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true });

// uZone: 세 단(단마다 60줄). 첫 단은 블록마다 가로등 빛깔(rgb)과 구역 성격(a), 둘째 단은 골목이 난 쪽(r 에 비트 넷), 셋째 단은 옥상 작업등 넷의 높이(1.25m 단위, 0 이면 없음)
// uBay: 블록의 네 면을 2m 칸으로 나눠 네온 빛깔(rgb)과 상가 불빛(a). 둘 다 cityDetail.js 의 planCity 가 채운다
// uLamp: 가로등이 켜진 정도, uLit: 시각에 따라 불 켜진 창의 비율에 곱하는 값
const dark = new THREE.DataTexture(new Uint8Array(4), 1, 1);
dark.needsUpdate = true;
export const U = { uN: { value: grid }, uSnow: { value: 0 }, uWet: { value: 0 }, uT: { value: 0 }, uPd: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, uShop: { value: 0.3 }, uDay: { value: 1 }, uCob: { value: null }, uCobN: { value: null }, uLay: { value: null }, uLayN: { value: null }, uZone: { value: dark }, uBay: { value: dark }, uLamp: { value: 0 }, uLit: { value: 1 }, uNear: { value: 0 } };
/* 어깨 너머로 볼 때(uNear 1, 전투 모드 1.5: loop.js 가 켠다) 카메라에 바짝 붙은 몸은 체 무늬로 비운다: 벽에 몰려 카메라가 당겨졌을 때 내 등이, 카메라와 나 사이에 선 사람의 등이 화면을 덮지 않게.
   카메라에서 lo 미터 안쪽은 다 비우고 hi 미터에서 다 찬다. 다른 사람은 거기에 uNear 를 곱한다: 싸울 때는 등 뒤의 적이 2.4m 에서부터 비워져 나와 기술이 비쳐 보인다. 그림자는 그대로 진다(깊이 재질은 건드리지 않는다). 반투명으로 섞지 않으므로 그리는 순서와 깊이 그림이 그대로다 */
export const nearFade = (f, lo = '.8*uNear', hi = '1.6*uNear') =>
  f
    .replace('#include <common>', '#include <common>\nuniform float uNear;')
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif(uNear>0.){float nd=length(vViewPosition);if(nd<${hi}&&smoothstep(${lo},${hi},nd)<=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;}`);
/* 실내 무대(rooms.js) 바닥의 웅덩이 여섯 [x, z, 반지름]. 첫째의 반지름이 0 이면 쓰지 않는다. 방의 셰이더와 후처리의 비침(post.js)이 같은 식을 써야 물 고인 자리에 비친다 */
export const PUD = `
uniform vec3 uPd[6];float pudAt(vec2 p){float m=9.;for(int i=0;i<6;i++)if(uPd[i].z>0.)m=min(m,length((p-uPd[i].xy)*vec2(1.,1.25))/uPd[i].z);return m+.5*(n3(vec3(p*1.9,4.))-.5)+.14*(n3(vec3(p*7.,8.))-.5);}`;
export const NOISE = `
uniform highp sampler3D uN;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=x-i;return textureLod(uN,(i+f*f*(3.-2.*f)+.5)/64.,0.).r;}
float fb(vec3 p){return n3(p)*.55+n3(p*2.1+3.)*.28+n3(p*4.3+7.)*.17;}
float hc(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}`;
/* FINE(그래픽 단계 2 이상)에서만 그리는 결.
   ALLEY: 골목을 낀 1층은 큰 유리 대신 셔터, 벽돌로 막은 창, 철창 두른 젖빛 유리, 널빤지로 바꾸고, 벽등이 닿지 않는 곳에도 골목 어귀와 하늘에서 스며드는 약한 빛을 준다.
     uw 는 화소 하나가 벽에서 차지하는 폭: 비스듬히 먼 곳에서 무늬가 자글거리기 전에 흐린다
   ROOFTOP: 옥상 바닥에 덧댄 방수포 조각과 물이 고인 낮은 자리, 그 가장자리의 마른 때
   BARK: 나무껍질. 잡음이 가운데 값을 지나는 선을 따라 골이 갈라진다 */
const ALLEY = `
#if FINE>0&&(NIGHT&4)!=0
if(vW.y<9.&&abs(vWN.y)<.5){vec2 bi=floor(vW.xz/44.+.5),qb=vW.xz-bi*44.,n2=normalize(vWN.xz);float fo=dot(qb,n2);
if(fo<-.4&&fo>-1.6){bool xs=abs(n2.x)>.5;float l=xs?qb.y:qb.x;if(abs(l)<14.&&bitOf(alleyBits(bi),xs?(l>0.?0.:2.):(l>0.?1.:3.))>.5){
#ifdef BAKED
if(pane>.01&&vW.y<4.2){vec2 m=vec2(l,vW.y);float k=fract(r1*173.3),t=fract(r1*61.7),s,q;vec3 c;
if(k<.36){s=fract(m.y*8.5);q=1.-smoothstep(.3,.75,uw.y*8.5);c=mix(vec3(.105,.11,.115),vec3(.10,.066,.045),step(.5,t))*mix(.8,.45+.75*smoothstep(0.,.45,s)*(1.-smoothstep(.8,1.,s)),q);c*=.72+.5*fb(vec3(m.x*2.2,m.y*.5,bi.x));roughnessFactor=.5;}
else if(k<.6){vec2 b=m*vec2(4.4,12.5);b.x+=.5*mod(floor(b.y),2.);vec2 g=fract(b);q=1.-smoothstep(.3,.8,max(uw.x*4.4,uw.y*12.5));float mo=smoothstep(.0,.07,g.x)*smoothstep(0.,.16,g.y);c=mix(vec3(.118,.07,.055),vec3(.095,.082,.072),step(.5,t))*mix(.9,(.65+.6*hc(floor(b)))*mix(.5,1.,mo),q);roughnessFactor=.9;}
else if(k<.84){vec2 b=fract(m*vec2(6.2,1.05));q=1.-smoothstep(.3,.8,uw.x*6.2);float ba=max(1.-smoothstep(.07,.1,abs(b.x-.5)),1.-smoothstep(.02,.03,abs(b.y-.5))),wi=1.-.35*(1.-smoothstep(.04,.1,min(abs(fract(m.x*26.+m.y*26.)-.5),abs(fract(m.x*26.-m.y*26.)-.5))))*(1.-smoothstep(.1,.4,uw.x*26.));
c=mix(vec3(.05,.058,.06)*wi,vec3(.03,.029,.03),ba*mix(.25,1.,q));roughnessFactor=mix(.32,.55,ba);totalEmissiveRadiance=mix(vec3(1.,.66,.34),vec3(.6,.8,.8),step(.6,t))*.07*step(.45,fract(t*7.3))*wi*(1.-ba)*(.5+.6*fb(vec3(m*1.3,bi.y)))*uLit;}
else{float pl=m.y*5.2,pi=floor(pl);q=1.-smoothstep(.3,.8,uw.y*5.2);c=vec3(.115,.084,.058)*mix(.85,(.6+.7*hc(vec2(pi,bi.x+bi.y)))*mix(.3,1.,smoothstep(0.,.09,fract(pl))),q)*(.75+.5*n3(vec3(m.x*3.,m.y*38.,2.)));roughnessFactor=.85;}
if(k<.6||k>.84)totalEmissiveRadiance=vec3(0.);
diffuseColor.rgb=mix(diffuseColor.rgb,c,pane);metalnessFactor=0.;cov=1.;pane=0.;}
#endif
totalEmissiveRadiance+=diffuseColor.rgb*(vec3(.16,.12,.085)*smoothstep(7.,14.,abs(l))+vec3(.05,.062,.088)*(.35+.09*vW.y))*uLamp+diffuseColor.rgb*vec3(.2,.23,.27)*uDay;}}}
#endif`;
const ROOFTOP = `
#if FINE>0
if(bare>.5&&vWN.y>.985&&vW.y>6.){float ne=1.-smoothstep(50.,120.,vDist);if(ne>0.){
float lv=floor(vW.y+.5);vec2 pq=vW.xz/vec2(5.3,4.1)+lv*.31,pi=floor(pq),pf=abs(fract(pq)-.5)*vec2(5.3,4.1);float ph=hc(pi+lv),bx=max(pf.x-.6-ph*3.,pf.y-.4-fract(ph*7.)*1.1);
if(ph<.36)diffuseColor.rgb*=1.+ne*((.62+.66*fract(ph*13.)-1.)*(1.-smoothstep(0.,.02,bx))-.4*(1.-smoothstep(.03,.06,abs(bx))));
float w=fb(vec3(vW.xz*.19,lv*.37))+.05*n3(vec3(vW.xz*2.7,5.))+.05*uWet,pu=smoothstep(.64,.66,w)*ne,da=smoothstep(.48,.64,w)*ne;
diffuseColor.rgb*=(1.-.34*da)*(1.+.24*smoothstep(.61,.628,w)*(1.-smoothstep(.632,.644,w))*ne)*(1.-.5*pu);roughnessFactor=mix(mix(roughnessFactor,.5,da),.07,pu);}}
#endif`;
const BARK = `
#if FINE>0
{vec3 bp=vO*vec3(10.,1.5,10.);bp.xz+=.9*(n3(vO*vec3(4.,1.3,4.)+2.)-.5);float nb=1.-smoothstep(9.,32.,vDist),hb=min(smoothstep(0.,.4,abs(n3(bp)-.5)*2.),.3+.7*smoothstep(0.,.34,abs(n3(bp*2.3+5.)-.5)*2.));
diffuseColor.rgb*=mix(.8,.22+1.05*hb,.35+.65*nb)*(.8+.4*n3(vO*vec3(34.,12.,34.)));
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.021,.027,.013),(1.-smoothstep(.05,.75,vO.y))*smoothstep(.42,.62,fb(vO*vec3(3.,1.6,3.)))*.75);
vec3 gx=dFdx(vW),gy=dFdy(vW),r1=cross(gy,vWN),r2=cross(vWN,gx);float dt=dot(gx,r1);normal=normalize(normal-(viewMatrix*vec4(sign(dt)*(dFdx(hb)*r1+dFdy(hb)*r2)/max(abs(dt),1e-7),0.)).xyz*.016*nb);roughnessFactor=.92;}
#else
diffuseColor.rgb*=.4+.75*n3(vO*vec3(24.,2.5,24.));
#endif`;
/* 밤거리 빛(도시는 가로세로 59 블록, 블록은 44m 라고 보고 쓴다)
   lampE: 블록 안 자리(절댓값)에 가로등 넷(제 블록 둘, 길 건너 둘)이 내리는 바닥 빛. 등 바로 아래가 1
   lampWall: 벽의 한 점이 제 블록 가로등 둘에게 받는 빛. 등갓 위로는 거의 가지 않는다
   bayAt: 블록 b 의 면 s(0 +z, 1 +x, 2 -z, 3 -x)에서 면을 따라 t 자리의 네온 빛깔과 상가 불빛
   lampC: 그 자리의 가로등 빛깔(구역 경계에서 부드럽게 섞인다), kindOf: 블록의 구역 성격(0 도심 1 주거 2 구시가 3 항만), alleyBits: 블록에서 골목이 난 쪽
   roofLamp: 옥상 작업등(블록을 넷으로 나눈 자리마다 하나)이 높이 y, 방향 n 인 면에 주는 빛. 등 바로 아래 지붕이 1
   alleyLamp: 골목 벽등 둘이 주는 빛. a 골목을 가로지르는 자리, l 블록 가운데에서 잰 거리, na 면이 보는 가로 방향(바닥은 0). 등 바로 아래 바닥이 1 */
const GLOW_FN = `
uniform sampler2D uZone,uBay;uniform float uLamp,uLit;
float lampE(vec2 a){vec2 l1=a-vec2(11.5,17.45),l2=a-vec2(17.45,11.5),l3=a-vec2(11.5,26.55),l4=a-vec2(26.55,11.5);
vec4 d=vec4(dot(l1,l1),dot(l2,l2),dot(l3,l3),dot(l4,l4))+10.;d=31.62/(d*sqrt(d));return d.x+d.y+d.z+d.w;}
float lampWall(vec2 a,float y,vec2 n){vec3 v=vec3(11.5-a.x,5.2-y,17.45-a.y);float d=dot(v,v),i=inversesqrt(d),e=max(0.,dot(v.xz,n))*i/d*smoothstep(-.25,.45,v.y*i);
v=vec3(17.45-a.x,5.2-y,11.5-a.y);d=dot(v,v);i=inversesqrt(d);return 12.*(e+max(0.,dot(v.xz,n))*i/d*smoothstep(-.25,.45,v.y*i));}
vec4 bayAt(vec2 b,float s,float t){return textureLod(uBay,vec2(((b.x+29.)*16.+1.+(t+14.)*.5)/944.,((b.y+29.)*4.+s+.5)/236.),0.);}
vec3 lampC(vec2 w){return textureLod(uZone,(w/44.+29.5)/vec2(59.,180.),0.).rgb;}
float kindOf(vec2 b){return textureLod(uZone,(b+29.5)/vec2(59.,180.),0.).a*3.;}
float alleyBits(vec2 b){return textureLod(uZone,(b+vec2(29.5,89.5))/vec2(59.,180.),0.).r*15.;}
float bitOf(float v,float s){return mod(floor((v+.5)/exp2(s)),2.);}
float roofLamp(vec2 b,vec2 q,float y,vec3 n){float sz=step(0.,q.y),e=0.;vec4 hs=textureLod(uZone,(b+vec2(29.5,149.5))/vec2(59.,180.),0.)*318.75;
for(int k=0;k<2;k++){float hl=hs[k+int(sz)*2];vec3 v=vec3(float(k)*15.-2.7-q.x,hl+2.3-y,sz*15.-7.2-q.y);float d=dot(v,v)+.2;
if(hl>1.)e+=5.3*max(dot(n,v),0.)/(d*sqrt(d))*smoothstep(-.25,.3,v.y*inversesqrt(d));}return e;}
float alleyLamp(float a,float l,float y,float na){vec3 v=vec3(.8-a,2.7-y,5.6-l),w=vec3(-.8-a,2.7-y,9.8-l);float d=dot(v,v)+.15,e=dot(w,w)+.15;
return 7.3*(max(na==0.?v.y:na*v.x,0.)/(d*sqrt(d))+max(na==0.?w.y:na*w.x,0.)/(e*sqrt(e)));}`;
// 창문 뒤의 방: 시선과 상자의 교점을 구해 깊이가 느껴지게 한다. p2 칸 안 좌표, d 칸 기준 시선, r 칸마다 다른 수
const ROOM_FN = `
vec4 room(vec2 p2,vec3 d,float r){vec3 p=vec3(p2,0.);float dep=.7+r*.7;
vec3 tt=vec3((d.x>0.?1.-p.x:p.x)/max(abs(d.x),1e-3),(d.y>0.?1.-p.y:p.y)/max(abs(d.y),1e-3),dep/d.z);
float k=min(tt.x,min(tt.y,tt.z));vec3 h=p+d*k,wall=mix(vec3(.62,.55,.47),mix(vec3(.42,.5,.58),vec3(.66,.6,.62),step(.5,fract(r*7.))),step(.4,r)),c;
if(k==tt.z){c=wall;float a=step(.18+r*.3,h.x)*step(h.x,.42+r*.35)*step(h.y,.34);c=mix(c,vec3(.2,.13,.1),a);
float pic=step(.55-r*.2,h.x)*step(h.x,.8-r*.2)*step(.45,h.y)*step(h.y,.7);c=mix(c,vec3(.25,.33,.4)+r*.3,pic*.8);}
else if(k==tt.y)c=d.y<0.?vec3(.24,.17,.13)*(1.+.25*step(.5,fract(h.x*6.))):vec3(.72);
else c=wall*.72;
c*=1.15-h.z/dep*.6;return vec4(c,max(.15,1.15-.75*distance(h,vec3(.5,.95,dep*.5))));}`;
const ROOM = `
#ifdef ROOMS
{float gl=(1.-smoothstep(.07,.2,rough0))*(1.-smoothstep(70.,130.,vDist));
if(bare<.5&&gl>.01&&abs(vWN.y)<.5){vec3 nn=normalize(vWN),t=normalize(cross(vec3(0.,1.,0.),nn)),V=normalize(vW-cameraPosition);

#ifdef BAKED
vec2 q=cu;float rr=fract(r1*91.7);gl*=1.-cov;
#else
vec2 q=vMapUv*8.;float rr=hc(floor(q)+floor(vW.xz/44.));
#endif
vec4 c=room(fract(q),vec3(dot(V,t),V.y,max(.02,-dot(V,nn))),rr);
float lit=smoothstep(.02,.2,dot(totalEmissiveRadiance,vec3(.33)));
diffuseColor.rgb=mix(diffuseColor.rgb,c.rgb*.16,gl*.85);
totalEmissiveRadiance=mix(totalEmissiveRadiance,totalEmissiveRadiance*c.rgb*c.a*2.2+c.rgb*.012,gl*(.25+.75*lit));}}
#endif`;
// 낮의 창유리는 하늘을 비춘다. 비스듬히 볼수록 밝다(안개색이 곧 지평선의 하늘색이다). 밤에는 아무것도 더하지 않는다
const GLASS = `
#if defined(BAKED)&&defined(USE_FOG)
if(pane>.01&&uDay>.01){float fr=1.-abs(dot(normalize(vViewPosition),normal));totalEmissiveRadiance+=fogColor*(.07+.6*fr*fr*fr)*pane*(1.-cov)*uDay;}
#endif`;
// 구운 외벽(tools/mat): 창마다 불빛과 블라인드와 커튼을 난수로 정한다. 벽마다 달라 같은 무늬가 되풀이되지 않는다. 뒤에 얼룩 변수 a, st 를 받아 때가 끼는 자리(dirt)를 고르지 않게 드러낸다
const WALL = `
#ifdef BAKED
float bAO=mix(texelRoughness.r,1.,bare),dirt=texelRoughness.b*(1.-bare),pane=(1.-smoothstep(.07,.2,rough0))*(1.-bare),cov=0.,r1=0.;vec2 cu=vMapUv*2.;
if(bare<.5){vec2 ci=floor(cu),cf=cu-ci,wn=floor(vWN.xz*3.+.5);r1=hc(ci+mod(floor(dot(vW.xz,vWN.xz)+.37),97.)*vec2(3.,1.)+wn.x*11.+wn.y*vec2(5.,17.));
float r2=fract(r1*57.31),r3=fract(r1*913.7),r4=fract(r1*331.9),r5=fract(r1*1741.3),far=smoothstep(.02,.06,fwidth(cu.y)),slat=1.;
vec3 bc=mix(vec3(.62,.56,.48),vec3(.30,.285,.33),step(.6,r5));
if(r4<.3){cov=step(.76-.46*r5,cf.y);slat=mix(.55+.45*smoothstep(.1,.4,abs(fract(cf.y*44.)-.5)),.85,far);}
else if(r4<.5){float cx=abs(cf.x-.5);cov=step(uHalf*(.45+.4*r5),cx);slat=mix(.75+.25*sin(cx*150.+2.*sin(cx*37.)),.75,far);bc=r5<.3?vec3(.25,.13,.11):r5<.6?vec3(.19,.21,.25):bc;}
cov*=pane;diffuseColor.rgb=mix(diffuseColor.rgb,bc*slat*vec3(.34),cov);
vec3 lc=r2<.2?vec3(1.,.407,.084):r2<.4?vec3(.807,.296,.068):r2<.6?vec3(1.,.565,.188):r2<.8?vec3(.694,.423,.202):vec3(.275,.485,.584);
// 구역마다 창 불빛이 다르다: 도심은 층째로 켜진 찬 사무실 불, 주거는 드문드문 텔레비전 불빛, 구시가는 호박색, 항만은 거의 꺼져 있다
vec2 zb=floor(vW.xz/44.+.5);float kd=kindOf(zb),th=.2,br=pow(.22+.78*r3*r3,2.6)*1.7;
if(kd<.5){float fl=hc(vec2(ci.y*3.+wn.x,zb.x*7.+zb.y*13.+wn.y));th=.24;if(fl>.7){th=.8;br=.2+.26*r3;}if(fl>.7||r2<.55)lc=mix(vec3(.5,.78,1.),vec3(.86,.93,1.),r5);}
else if(kd<1.5){th=.27;if(r2>.86)lc=vec3(.3,.45,.85)*(.55+.45*hc(vec2(floor(uT*4.),r1*77.)));}
else if(kd>2.5){th=.07;lc=r2<.5?vec3(.5,.85,.6):vec3(1.,.5,.12);}
totalEmissiveRadiance*=lc*step(r1,th*uLit)*br*pane*mix(1.,.5*slat,cov);
metalnessFactor=mix(metalnessFactor,.22,pane);diffuseColor.rgb*=mix(1.45,1.45*bAO,.35);
float nr=1.-smoothstep(3.,16.,vDist);if(nr>0.)diffuseColor.rgb*=1.+(n3(vW*83.)*.6+n3(vW*31.)*.4-.5)*.45*nr*(1.-pane);}
#endif`;
/* 가게 안: 간판 이름마다 블렌더로 짓고 그린 방이 한 장(assets/mat/shop_c, tools/shop/rooms.py)에 4×4 칸으로 들어 있다. 칸의 위 3/4 은 방, 아래 1/4 은 유리 바로 뒤 진열대(투명 바탕, 알파를 곱해 둔 색).
   사진기가 유리에서 4.5m 앞에 있었으므로, 시선이 닿은 벽이나 바닥의 자리를 그 눈으로 되돌리면 한 번만 읽고도 깊이가 생긴다. 방은 폭 3.9 높이 2.925 깊이 2.6m.
   자리마다 좌우를 뒤집고 밝기를 달리한다. 폐점책방과 열둘에 하나쯤은 불을 끈 가게다
   nameAt: 물건이 선 자리(1/12m 눈금)로 정하는 이름 번호. cityDetail.js 의 nameAt 과 같은 셈이라 가로 간판, 세로 간판, 가게 안이 어긋나지 않는다. KD: 이름 번호 → 칸 */
const SEAT_FN = `
flat varying vec2 vSeat;
int nameAt(vec2 s){uvec2 q=uvec2(ivec2(round(s*12.)));uint h=(q.x*374761393u)^(q.y*668265263u);h=(h^(h>>13u))*1274126177u;return int((h^(h>>16u))%18u);}`;
const STORE_FN = `
uniform sampler2D uRoom;
const int KD[18]=int[18](0,1,2,3,4,5,6,7,8,9,10,1,11,12,13,7,14,15);
vec3 store(vec2 p,vec3 d,int k,vec2 gx,vec2 gy){vec2 o=vec2(k&3,k>>2)*.25;
vec3 t=vec3((d.x>0.?1.95-p.x:p.x+1.95)/max(abs(d.x),1e-3),(d.y>0.?2.925-p.y:p.y)/max(abs(d.y),1e-3),2.6/d.z);float n=min(t.x,min(t.y,t.z));vec3 h=vec3(p,0.)+d*n;float q=4.5/(4.5+h.z);
vec3 c=textureGrad(uRoom,o+min(max(vec2(.5+h.x/3.9*q,.375-(h.y-1.4625)/3.9*q),.004),vec2(.996,.746))*.25,gx,gy).rgb*(1.-.12*h.z);
float s=.3/d.z;vec2 g=p+d.xy*s;if(s<n&&abs(g.y-.9625)<.48&&abs(g.x)<1.94){vec4 a=textureGrad(uRoom,o+vec2(.5+g.x/3.9,1.-(g.y-.475)/3.9)*.25,gx,gy);c=a.rgb+c*(1.-a.a);}
return c;}`;
U.uRoom = { value: null }; // city.js 의 dress 가 읽어 넣는다
// 1층 진열창: 상가 유리색(#27324a)인 면을 찾아 안쪽 매장을 보여 준다
const SHOP = `
{float gl=step(distance(vColor.rgb,vec3(.0203,.0319,.0685)),.006);vec2 gx=dFdx(vO.xy)/15.6,gy=dFdy(vO.xy)/15.6;
if(gl>.5&&abs(vWN.y)<.5){roughnessFactor=.07;metalnessFactor=.25;
#ifdef ROOMS
vec3 nn=normalize(vWN),V=normalize(vW-cameraPosition);int nm=nameAt(vSeat);float hv=hc(round(vSeat*3.));vec2 mi=vec2(fract(hv*29.)<.5?-1.:1.,1.);
vec3 c=store(vO.xy*mi,vec3(dot(V,cross(vec3(0.,1.,0.),nn))*mi.x,V.y,max(.02,-dot(V,nn))),KD[nm],gx*mi,gy*mi);
diffuseColor.rgb=c*.24;totalEmissiveRadiance+=c*uShop*(nm==11||hv<.08?.12:2.4+1.4*fract(hv*7.));
#else
totalEmissiveRadiance+=vec3(.5,.4,.26)*uShop*.5;
#endif
}}`;
// 공원 바닥: 가운데 광장과 네 갈래 돌길, 나머지는 잔디. 도형을 더하지 않고 블록(44m) 안 좌표로 그린다
const GARDEN_FN = `
void garden(vec3 w,float fine,inout vec3 col,inout float rough,inout vec3 N){vec2 q=w.xz-round(w.xz/44.)*44.;float r=length(q),m=min(abs(q.x),abs(q.y));
float d=min(r-9.4,max(m-1.35,8.-r)),aa=max(fwidth(d),.01);float path=1.-smoothstep(-aa,aa,d),kerb=path*smoothstep(-.2-aa,-.2+aa,d);
float big=fb(w*.16),mid=fb(w*vec3(.9,1.,.9)+4.);
vec3 g=mix(vec3(.044,.084,.024),vec3(.108,.152,.044),big*.65+mid*.35);
g*=1.+.07*sin(q.x*1.9)*fine;g=mix(g,vec3(.115,.088,.05),smoothstep(.62,.8,mid)*.5);
if(fine>0.&&path<1.){float a=n3(w*vec3(31.,1.,31.)),b=n3(w*vec3(73.,1.,73.)+5.);g*=1.+((a-.5)*.9+(b-.5)*.7)*fine;
N=normalize(N+(viewMatrix*vec4(a-.5,0.,b-.5,0.)).xyz*.55*fine);
vec2 c=floor(w.xz*5.),e=fract(w.xz*5.)-.5;float h=hc(c);if(h>.985)g=mix(g,h>.993?vec3(.75,.72,.68):vec3(.8,.55,.06),(1.-smoothstep(.1,.22,length(e)))*fine);}
vec2 t=r<9.4?vec2(r/.82,atan(q.y,q.x)*(floor(r/.82)*.82+.4)/1.1):q/vec2(.9);
if(r>=9.4)t.y+=.5*mod(floor(t.x),2.);vec2 f=abs(fract(t)-.5);float gap=smoothstep(.44,.485,max(f.x,f.y))*fine,h2=hc(floor(t));
vec3 s=vec3(.235,.215,.19)*(.82+.3*h2+.25*(mid-.5))*(1.-.5*gap);
#ifdef BAKED
vec2 cq=w.xz*.25,cx=dFdx(cq),cy=dFdy(cq);s=textureGrad(uCob,cq,cx,cy).rgb*(.95+.8*mid);vec3 cn=textureGrad(uCobN,cq,cx,cy).xyz*2.-1.;N=normalize(mix(N,normalize((viewMatrix*vec4(cn.x,cn.z,cn.y,0.)).xyz),path*(1.-kerb)));
#endif
s=mix(s,vec3(.33,.31,.285),kerb);
if(fine>0.)s*=1.+(n3(w*39.)-.5)*.25*fine;
col=mix(g,s,path);rough=mix(.96,.8,path);}`;
// 차 유리 너머: 물체 좌표에서 시선을 따라가 좌석, 계기판, 반대쪽 창을 찾는다. b 창턱 높이, up 천장까지
const CAB_FN = `
varying vec3 vCam;
vec3 cabin(vec3 p,vec3 d,float b,float up){vec3 c=vec3(.02,.021,.025);float best=9.,t;vec3 e;
t=((d.x>0.?.76:-.76)-p.x)/d.x;if(t>0.){best=t;e=p+d*t;c=e.y>b&&e.y<b+up-.04&&abs(e.z+.3)>.06?vec3(.062,.078,.088)*(.3+uDay):vec3(.02);}
t=(b-.42-p.y)/d.y;if(t>0.&&t<best){best=t;c=vec3(.018);}
t=(b+up-p.y)/d.y;if(t>.02&&t<best){best=t;c=vec3(.055,.053,.05);}
for(int i=0;i<2;i++){t=((i==0?-.12:-1.08)-p.z)/d.z;if(t>0.&&t<best){e=p+d*t;float x=abs(abs(e.x)-.37),h=e.y-b;
if((x<.25-max(0.,h)*.5&&h<.14)||(x<.13&&h>.1&&h<.3)){best=t;c=vec3(.05,.044,.04)*(.45+.9*smoothstep(-.3,.25,h))*(x<.17?1.:.72);}}}
t=(.72-p.z)/d.z;if(t>0.&&t<best){e=p+d*t;if(e.y<b+.05+.06*smoothstep(.2,.1,abs(e.x-.37)))c=vec3(.028);}
return c;}`;
// 간판: 물건이 선 자리로 이름을 고르고(그림의 여섯 줄 × 빨강, 초록, 파랑) 바탕 밝기에 맞춰 글자색을 정한다
const SIGN = `
{float hs=float(nameAt(vSeat))+.5;vec3 tx=texture2D(map,vec2(vMapUv.x,(vMapUv.y+floor(hs/3.))/6.)).rgb;
float on=smoothstep(.3,.62,dot(tx,vec3(equal(vec3(floor(mod(hs,3.))),vec3(0.,1.,2.))))),lum=dot(vColor.rgb,vec3(.3,.6,.1));
vec3 ink=lum>.3?vec3(.03,.028,.03):vec3(.93,.87,.74);diffuseColor.rgb=mix(diffuseColor.rgb,ink,on);roughnessFactor=mix(roughnessFactor,.35,on);
totalEmissiveRadiance+=(lum>.3?diffuseColor.rgb*.9:mix(diffuseColor.rgb*.5,ink*1.7,on))*(1.-uDay);}`;
// 세로 네온: 글자와 테두리 관이 밤에 스스로 빛나고 이따금 깜빡인다
const NEON = `
{float hs=float(nameAt(vSeat))+.5;vec3 tx=texture2D(map,vec2((vMapUv.x+floor(hs/3.))/6.,vMapUv.y)).rgb;
float on=vMapUv.x<-.5?.75:smoothstep(.3,.62,dot(tx,vec3(equal(vec3(floor(mod(hs,3.))),vec3(0.,1.,2.))))),fl=hs>13.?.25+.75*step(.22,hc(vec2(floor(uT*11.),hs))):1.;
vec3 nc=vColor.rgb;diffuseColor.rgb=mix(vec3(.018,.018,.022),nc*.35,on);roughnessFactor=.4;totalEmissiveRadiance+=(nc*on*4.+nc*.035)*(1.-uDay*.8)*fl;}`;
/* 종류: wall 외벽, street 길, paint 색칠한 물건, shop 상가와 옥상 설비, car 차 유리와 부속, sign 간판, leaf 잎
   finish() 로 마감한 물건은 꼭짓점 색의 알파에 재질을 담는다: 소수부 거칠기, 1 대 금속, 2 대 나무, 3 이상 차 유리(천장 높이별). 음수면 인스턴스 색을 입히지 않는다 */
/* 눈: 바람에 쓸려 고르지 않고 가까이서는 반짝인다. 찻길에는 바퀴가 지난 두 줄로 젖은 길이 드러나고 눈이 잿빛으로 뭉개지며, 연석 앞에는 밀린 눈이, 보도에는 밟힌 길이 난다
   (블록 44m, 찻길 반폭 5m, 차선 가운데는 길 가운데에서 2.2m, 바퀴는 거기서 0.82m) */
const SNOW = (kind) => `
if(uSnow>.01){float sn=uSnow*smoothstep(.45,.85,vWN.y+(n3(vW*1.7)-.5)*.35);vec3 sc=vec3(.84,.88,.95);
#if DETAIL>0
float sa=fb(vW*.42),sb=n3(vW*5.);sc*=mix(.7,1.06,sa)*(.95+.1*sb);sn*=mix(.35,1.,smoothstep(.27,.4,sa+.1*uSnow));
${kind === 'street' ? `{vec2 id=floor(vW.xz/44.+.5),q=abs(vW.xz-id*44.),d=22.-q,on=step(d,vec2(5.)),l=vW.zx*.13+id*5.1,e=vec2(.045+vDist*.004),w=d-2.2+(sb-.5)*.1;
vec2 tr=on*max(1.-smoothstep(.17-e,.17+e,abs(abs(w+.22*sin(l))-.82)),.75-.75*smoothstep(.15-e,.15+e,abs(abs(w+.3*sin(l*1.7+2.)+.3*sin(l*.6))-.86))),ln=(1.-smoothstep(1.,1.9,abs(d-2.2)))*on;
float tk=max(tr.x,tr.y)*(.6+.4*smoothstep(.3,.55,sa)),md=max(ln.x,ln.y),walk=(1.-max(on.x,on.y))*(1.-smoothstep(.4,1.3,abs(max(q.x,q.y)-15.6))),one=step(on.x+on.y,1.5);
sc=mix(sc,vec3(.5,.5,.52),min(1.,.5*md+.3*tk)*(.6+.4*sb)+.35*walk);
sc*=1.+.16*one*max(on.x*smoothstep(3.7,4.7,d.x),on.y*smoothstep(3.7,4.7,d.y));
if(walk>.02)sn*=1.-.45*walk*smoothstep(.5,.72,n3(vec3(vW.xz*2.4,11.)));
sn*=(1.-.9*tk)*(1.-.25*md);roughnessFactor*=1.-.45*tk;}` : ''}
{vec3 gx=dFdx(vW),gy=dFdy(vW),r1=cross(gy,vWN),r2=cross(vWN,gx);float dt=dot(gx,r1);normal=normalize(normal-(viewMatrix*vec4(sign(dt)*(dFdx(sa)*r1+dFdy(sa)*r2)/max(abs(dt),1e-6),0.)).xyz*sn*(1.-smoothstep(30.,70.,vDist)));}
if(vDist<8.)totalEmissiveRadiance+=vec3(.8,.88,1.)*step(.997,h3(floor(vW*150.)))*sn*uDay*.6*(1.-smoothstep(2.,8.,vDist));
#endif
diffuseColor.rgb=mix(diffuseColor.rgb,sc,sn*.92);roughnessFactor=mix(roughnessFactor,.85,sn);}`;
/* 안개: three 의 것은 화면 깊이로 재어 화면 가장자리로 갈수록 옅어진다. 여기서는 눈까지의 거리로 재고, 다 잠기면 그 뒤의 하늘빛이 된다.
   창과 간판과 등불은 밤안개를 뚫고 표면보다 멀리까지 비친다(1-f², cityDetail.js 의 먼 불빛과 같다) */
const FOG = `
#ifdef USE_FOG
{float vd=vDist,f=smoothstep(fogNear,fogFar,vd);if(f>0.){vec3 n=(vW-cameraPosition)/vd;
gl_FragColor.rgb=mix(gl_FragColor.rgb,hazeC(n,uSs,pow(mix(uSa,uSb,smoothstep(0.,.3,n.y)),vec3(2.2))*.95,fogColor,uSd),f)+totalEmissiveRadiance*(f*(1.-f)*uLamp);}}
#endif`;
export function surf(m, kind) {
  const old = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    old?.call(m, s, r);
    const k = sky.material.uniforms;
    Object.assign(s.uniforms, U, { uHalf: { value: m.userData.half }, uSs: k.s, uSa: k.a, uSb: k.b, uSd: k.bd });
    s.vertexShader =
      (kind === 'car' ? 'varying vec3 vCam;' : /shop|sign|neon/.test(kind) ? 'flat varying vec2 vSeat;' : '') +
      'varying vec3 vW,vWN,vO;uniform float uT;\n' +
      s.vertexShader.replace(
        '#include <color_vertex>',
        `#include <color_vertex>
#if defined(USE_COLOR_ALPHA)&&defined(USE_INSTANCING_COLOR)
if(color.a<0.)vColor.rgb=color.rgb;
#endif`,
      ).replace(
        '#include <project_vertex>',
        `${kind === 'car' ? 'vCam=(inverse(instanceMatrix)*vec4(cameraPosition,1.)).xyz;' : /shop|sign|neon/.test(kind) ? `
#ifdef USE_INSTANCING
vSeat=instanceMatrix[3].xz${kind === 'neon' ? '-1.95*abs(instanceMatrix[0].xz)' : ''};
#endif
` : ''}${kind === 'leaf' ? 'transformed.xz+=vec2(sin(uT*1.7+position.y*2.1+position.x*3.),cos(uT*1.3+position.z*2.7))*.035*smoothstep(-.4,1.6,position.y);' : ''}
vec4 wp4=vec4(transformed,1.);vec3 wn=objectNormal;
#ifdef USE_INSTANCING
wp4=instanceMatrix*wp4;wn=mat3(instanceMatrix)*wn;
#endif
vW=(modelMatrix*wp4).xyz;vWN=normalize(mat3(modelMatrix)*wn);vO=position;
#include <project_vertex>`,
      );
    const F = {
      sea: `float nf=1.-smoothstep(12.,90.,vDist),ff=1.-smoothstep(90.,330.,vDist);vec2 wq=vW.xz;
vec2 wd=(vec2(n3(vec3(wq*vec2(.16,.42),uT*.45)),n3(vec3(wq.yx*vec2(.2,.38),uT*.45+7.)))-.5)*.22*ff+(vec2(n3(vec3(wq*vec2(.9,2.3),uT*.9+3.)),n3(vec3(wq.yx*vec2(1.1,2.1),uT*.9+11.)))-.5)*.26*nf;
normal=normalize((viewMatrix*vec4(wd.x,1.,wd.y,0.)).xyz);roughnessFactor=mix(.46,.2,ff*.5+nf*.5);diffuseColor.rgb*=.8+.5*n3(vec3(wq*.03,2.));`,
      wall: `vec2 uw=vec2(length(fwidth(vW.xz)),fwidth(vW.y));float bare=step(length(fwidth(vMapUv)),length(fwidth(vW))*.004);
if(bare>.5){normal=nonPerturbedNormal;metalnessFactor=0.;roughnessFactor=.88;totalEmissiveRadiance=vec3(0.);
float up=step(.985,vWN.y),slope=step(.1,vWN.y)*(1.-up),big=fb(vW*.35),fine=1.-smoothstep(14.,60.,vDist);
vec3 roof=vec3(0.);
if(up>.5&&vW.y>1.){roof=mix(vec3(.125,.122,.128),vec3(.185,.176,.168),big);
// 지붕 마감은 건물마다 다르다: 타르, 자갈, 밝은 방수포, 붉은 칠, 그리고 초록 방수 페인트(주거 구역과 구시가에 많다)
{vec2 rb=floor(vW.xz/44.+.5);float kz=kindOf(rb),rk=hc(vec2(rb.x*7.+rb.y*13.,floor(vW.y+.5))),pg=kz<.5?.06:kz<1.5?.42:kz<2.5?.22:.1;
if(rk<pg)roof*=vec3(.58,1.05,.7);else{rk=(rk-pg)/(1.-pg);roof*=rk<.45?vec3(1.):rk<.72?vec3(1.3,1.24,1.14):rk<.88?vec3(1.45,1.47,1.52):vec3(1.3,.82,.68);}roof*=.62+.24*uDay;}
if(DETAIL>0){float gr=n3(vW*41.)*.6+n3(vW*17.)*.4;roof*=1.+(gr-.5)*.42*fine;
roof*=1.-.3*smoothstep(.56,.74,fb(vW*.55+11.));}
vec2 sq=vec2(vW.x/3.2,vW.z/9.+floor(vW.x/3.2)*.5),sm=abs(fract(sq)-.5)*vec2(3.2,9.),se=vec2(1.6,4.5)-sm;
float sd=min(se.x,se.y);roof*=1.-.4*(1.-smoothstep(.015,.05,sd))*fine;roof*=1.+.16*smoothstep(.05,.07,sd)*(1.-smoothstep(.09,.13,sd))*fine;}
diffuseColor.rgb=mix(vColor.rgb*(.8+.25*big),mix(roof,vColor.rgb*(.8+.3*big),step(vW.y,1.)),up);
#ifdef GARDEN
if(up>.5&&vW.y<1.&&vColor.g>vColor.r*1.5)garden(vW,fine,diffuseColor.rgb,roughnessFactor,normal);
#endif
if(distance(vColor.rgb,vec3(.0437,.0232,.0908))<.004&&up<.5){float al=abs(vWN.x)>abs(vWN.z)?vW.z:vW.x;vec2 q=vec2(al*2.4+vW.y*1.2,al*2.4-vW.y*1.2),e=abs(fract(q)-.5);float r=hc(floor(q)+3.),ld=1.-smoothstep(.4,.46,max(e.x,e.y))*(1.-smoothstep(30.,90.,vDist));
vec3 gc=r<.4?vec3(1.,.42,.08):r<.6?vec3(.85,.07,.04):r<.8?vec3(.1,.22,.75):vec3(1.,.72,.3);diffuseColor.rgb=gc*.08;roughnessFactor=.25;totalEmissiveRadiance=gc*ld*(.3+.4*n3(vW*.8))*(1.1-uDay);}
else if(up<.5){float hiC=max(vColor.r,max(vColor.g,vColor.b)),loC=min(vColor.r,min(vColor.g,vColor.b)),al=abs(vWN.x)>abs(vWN.z)?vW.z:vW.x;
if(slope>.5){float ry=vW.y*3.4,sx=al*2.6+floor(ry)*.5;diffuseColor.rgb*=mix(1.,(.72+.5*hc(vec2(floor(sx),floor(ry))))*mix(.55,1.,smoothstep(.0,.22,fract(ry)))*mix(.7,1.,smoothstep(0.,.1,fract(sx))),1.-smoothstep(25.,90.,vDist));}
else if(hiC>.05){if((hiC-loC)/hiC<.34){float ry=vW.y*1.6,sx=al*.8+floor(ry)*.5;diffuseColor.rgb*=mix(1.,(.84+.3*hc(vec2(floor(sx),floor(ry))))*mix(.55,1.,smoothstep(0.,.07,fract(ry))*smoothstep(0.,.045,fract(sx))),1.-smoothstep(40.,130.,vDist));}
else diffuseColor.rgb*=mix(1.,.62+.5*smoothstep(.1,.45,abs(fract(al*2.9)-.5)),fine);}}}
${WALL}
${ALLEY}
if(DETAIL>0){float a=fb(vW*vec3(.09,.07,.09)),st=fb(vec3(vW.x*1.3,vW.y*.09,vW.z*1.3));
float ws=smoothstep(.12,.4,rough0);
diffuseColor.rgb*=.78+.42*a;diffuseColor.rgb*=1.-.26*smoothstep(.5,.78,st)*step(abs(vWN.y),.5)*ws;
diffuseColor.rgb*=mix(.62,1.,smoothstep(0.,3.2,vW.y+a*1.4));
diffuseColor.rgb*=.93+.14*n3(vW*7.)*ws;
#ifdef BAKED
dirt=smoothstep(.2,.95,dirt*(.2+1.5*a)+.4*(st-.5)*step(.02,dirt));
#endif
}
#ifdef BAKED
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.2+vec3(.004,.0035,.003),dirt*.85);roughnessFactor=mix(roughnessFactor,.93,dirt*.6*(1.-pane));
#endif
${ROOFTOP}
#if NIGHT>0
if(uLamp>.01){vec2 bi=floor(vW.xz/44.+.5),qb=vW.xz-bi*44.;vec3 zc=lampC(vW.xz),rc=mix(zc,vec3(1.,.8,.55),.6)*.5,gl=vec3(0.);
if(abs(vWN.y)<.5){
#if (NIGHT&8)!=0
vec2 n2=normalize(vWN.xz);float fo=dot(qb,n2);
if(vW.y<16.){gl=zc*lampWall(abs(qb),vW.y,n2*sign(qb))*.36;
if(fo>13.4&&fo<15.){bool xs=abs(n2.x)>.5;vec4 by=bayAt(bi,xs?(n2.x>0.?1.:3.):(n2.y>0.?0.:2.),xs?qb.y:qb.x);float yy=vW.y-6.4;
gl+=by.rgb*1.2*exp(-yy*yy*.12);
// 멀어서 상가 모형이 그려지지 않을 때의 진열창 불빛: 칸마다 밝기와 빛깔이 다르고 꺼진 가게도 있다
#ifdef BAKED
float bq=vMapUv.x*2.;
#else
float bq=vMapUv.x*8.;
#endif
float bf=fract(bq),bh=hc(vec2(floor(bq)+bi.x*31.+n2.x*3.,bi.y*17.+n2.y*5.));
totalEmissiveRadiance+=(bh<.55?vec3(1.,.8,.52):bh<.8?vec3(.8,.92,1.):vec3(1.,.66,.42))*by.a*uShop*.5*step(.16,bh)*(.4+.6*fract(bh*7.3))*smoothstep(.04,.1,bf)*smoothstep(.96,.9,bf)*smoothstep(.5,.7,vW.y)*smoothstep(3.,2.8,vW.y)*(1.-bare)*uLamp;}
#if (NIGHT&4)!=0
else if(fo<-.4&&fo>-1.6){bool xs=abs(n2.x)>.5;float l=xs?qb.y:qb.x;
if(abs(l)<14.&&bitOf(alleyBits(bi),xs?(l>0.?0.:2.):(l>0.?1.:3.))>.5)gl+=vec3(1.,.6,.28)*alleyLamp(xs?qb.x:qb.y,abs(l),vW.y,xs?n2.x:n2.y)*.45;}
#endif
}
gl+=zc*.06*exp(-vW.y*.05)*(.3+.7*max(dot(n2,normalize(qb+1e-4)),0.));
#endif
}
else if(vWN.y>.5)gl=vW.y>1.?vec3(.018,.028,.05)
#if (NIGHT&16)!=0
+rc*roofLamp(bi,qb,vW.y,vec3(0.,1.,0.))
#endif
:zc*lampE(abs(qb))*.36;
totalEmissiveRadiance+=diffuseColor.rgb*gl*uLamp;}
#endif`,
      street: `
#ifdef BAKED
float bAO=texelRoughness.r;diffuseColor.rgb*=mix(1.,bAO,.5);
#ifndef LAY
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.019,.011)*diffuse,texelRoughness.b*smoothstep(.35,.7,fb(vec3(vW.xz*.5,21.)))*.85);
#endif
#endif
#ifdef LAY
{vec2 b=fract(vMapUv/16.)*44.,x=dFdx(vMapUv)*2.75,y=dFdy(vMapUv)*2.75;b-=44.*step(22.,b);float side=step(5.,abs(b.x))*step(5.,abs(b.y));
if(abs(b.y)>5.5){b=vec2(b.y,-b.x);x=vec2(x.y,-x.x);y=vec2(y.y,-y.x);}
bool turn=abs(fract(vMapUv.y/16.)*44.-44.*step(22.,fract(vMapUv.y/16.)*44.))>5.5;
const vec2 k=1./vec2(44.,11.);vec4 c=textureGrad(uLay,b*k+.5,x*k,y*k);vec3 n=textureGrad(uLayN,b*k+.5,x*k,y*k).xyz;n.xy=n.xy*2.-1.;if(turn)n.xy=vec2(-n.y,n.x);
diffuseColor.rgb*=1.-.75*texelRoughness.b*smoothstep(.5,.68,fb(vec3(vW.xz*.13,31.)));
float pt=smoothstep(.1,.25,c.r),al=mix(c.a,smoothstep(.15,.6,c.a-.7*(1.-bAO)),pt);
diffuseColor.rgb=mix(diffuseColor.rgb,c.rgb*diffuse,al);roughnessFactor=mix(roughnessFactor,n.z*roughness,al);
vec3 up=(viewMatrix*vec4(n.x,1.,-n.y,0.)).xyz;normal=normalize(mix(normal,normalize(up),max(al*.6,min(1.,length(n.xy)*2.))));
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.136,.124,.113)*diffuse,side);roughnessFactor=mix(roughnessFactor,.84*roughness,side);}
#endif
if(DETAIL>0){float a=fb(vec3(vW.xz*.11,1.)),b=fb(vec3(vW.xz*.9,5.));
diffuseColor.rgb*=(.74+.34*a+.2*b)*(.82+.36*n3(vec3(vW.xz*.021,4.))); // 뒤의 것은 블록 크기의 큰 얼룩: 길마다 포장한 때가 달라 보인다
float pud=uWet>.01?uWet*smoothstep(.62-uWet*.12,.72-uWet*.1,fb(vec3(vW.xz*.17,9.))+.08*b)*step(.5,vWN.y):0.;
float nr=1.-smoothstep(5.,26.,vDist);
#ifdef BAKED
nr*=.35;
#endif
if(nr>0.){float gr=n3(vec3(vW.xz*52.,3.))*.6+n3(vec3(vW.xz*23.,8.))*.4;diffuseColor.rgb*=1.+(gr-.5)*.5*nr;roughnessFactor*=1.-(gr-.5)*.25*nr;}
roughnessFactor=mix(roughnessFactor*(.88+.2*b),.035,pud);diffuseColor.rgb*=1.-pud*.55;
if(pud>.02){vec3 fl=normalize((viewMatrix*vec4(vWN,0.)).xyz);vec2 rq=vW.xz*2.6,ri=floor(rq);float rt=fract(uT*1.3+hc(ri));vec2 rd=fract(rq)-.5;float rl=length(rd);
float wv=sin((rl-rt*.5)*46.)*smoothstep(.1,0.,abs(rl-rt*.5))*(1.-rt)*step(.75,uWet);
fl=normalize(fl+(viewMatrix*vec4(rd.x/max(rl,.01)*wv*.25,0.,rd.y/max(rl,.01)*wv*.25,0.)).xyz);
normal=normalize(mix(normal,fl,pud));}}
#if NIGHT>0
{vec2 bi=floor(vW.xz/44.+.5),qb=vW.xz-bi*44.,ab=abs(qb);float le=lampE(ab),df=max(ab.x,ab.y)-14.,am=min(ab.x,ab.y);vec3 lp=lampC(vW.xz)*le*uLamp,gl=lp*.36;
#if (NIGHT&2)!=0
if(df>-.4&&df<8.){bool zs=ab.y>ab.x;float t=zs?qb.x:qb.y,d0=max(df,0.);vec4 by=bayAt(bi,zs?(qb.y>0.?0.:2.):(qb.x>0.?1.:3.),t);
gl+=(vec3(1.,.78,.5)*by.a*uShop*.6*exp(-d0*.8)+by.rgb*.8/(1.+d0*d0*.12))*(1.-uDay)*smoothstep(16.,13.2,abs(t));}
#else
if(false){}
#endif
// 골목: 바닥은 때가 타고 군데군데 물이 고였다. 벽등 아래에만 빛이 고인다
#if (NIGHT&4)!=0
else if(am<1.7){bool zs=ab.x<ab.y;float l=zs?qb.y:qb.x;
if(bitOf(alleyBits(bi),zs?(l>0.?0.:2.):(l>0.?1.:3.))>.5){float ai=smoothstep(1.7,1.1,am);
diffuseColor.rgb*=mix(1.,.42+.4*fb(vec3(vW.xz*1.3,3.)),ai);roughnessFactor=mix(roughnessFactor,.16,ai*smoothstep(.5,.66,fb(vec3(vW.xz*.8,17.))));
gl+=vec3(1.,.6,.28)*alleyLamp(zs?qb.x:qb.y,abs(l),vW.y,0.)*.45*uLamp*ai;}}
#endif
// 어두운 아스팔트에서도 등 바로 아래는 빛이 고여 보이게 바탕색과 상관없는 빛을 조금 더한다
totalEmissiveRadiance+=diffuseColor.rgb*gl+lp*(.01+.05*le);}
#endif`,
      paint: `
#ifdef USE_COLOR_ALPHA
float ma=abs(vColor.a),mk=floor(ma);roughnessFactor=ma-mk;metalnessFactor=mk==1.?1.:0.;${kind === 'car' ? '' : 'if(mk==3.)totalEmissiveRadiance+=diffuseColor.rgb*(1.-uDay)*3.;'}
if(mk==2.&&DETAIL>0){float g=n3(vO*vec3(2.5,55.,55.))*.65+n3(vO*vec3(7.,140.,140.))*.35;diffuseColor.rgb*=.62+.72*g;roughnessFactor+=.2*(g-.5);}
diffuseColor.rgb*=mix(.72,1.,smoothstep(.1,.55,vW.y));
#endif
if(DETAIL>0){float a=fb(vO*5.5),b=n3(vO*34.);float fade=1.-smoothstep(12.,45.,vDist);
diffuseColor.rgb*=1.+((a-.5)*.3+(b-.5)*.1)*fade;roughnessFactor=clamp(roughnessFactor*(1.+(a-.5)*.7*fade),.04,1.);}${kind === 'car' ? `
if(mk>=3.){vec3 cb=cabin(vO,normalize(vO-vCam),fract(ma)+.5,mk==3.?.46:mk==4.?.62:.95);diffuseColor.rgb=vec3(.01);roughnessFactor=.045;totalEmissiveRadiance+=cb*(.06+.62*uDay);}` : ''}${/^(shop|paint)$/.test(kind) ? `
#if (NIGHT&20)!=0
if(uLamp>.01){vec2 bi=floor(vW.xz/44.+.5),qb=vW.xz-bi*44.,ab=abs(qb);float hi=smoothstep(7.,13.,vW.y);
if(hi>0.){
#if (NIGHT&16)!=0
vec3 zc=lampC(vW.xz);
totalEmissiveRadiance+=diffuseColor.rgb*((zc*.22*(1.-abs(vWN.y))*(.25+.75*max(dot(normalize(vWN.xz+1e-4),normalize(qb+1e-4)),0.))+vec3(.02,.03,.055)*max(vWN.y,0.))*hi+mix(zc,vec3(1.,.8,.55),.6)*.6*roofLamp(bi,qb,vW.y,vWN))*uLamp;
#endif
}
#if (NIGHT&4)!=0
else if(min(ab.x,ab.y)<1.25&&max(ab.x,ab.y)<13.9){bool zs=ab.x<ab.y;float l=zs?qb.y:qb.x;
if(bitOf(alleyBits(bi),zs?(l>0.?0.:2.):(l>0.?1.:3.))>.5)totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.6,.28)*alleyLamp(zs?qb.x:qb.y,abs(l),vW.y,zs?vWN.x:vWN.z)*.45*uLamp;}
#endif
}
#endif` : ''}`,
      leaf: `if(vMapUv.y>.975&&vMapUv.x<.025){if(vColor.r>vColor.b*1.6){${BARK}
}else diffuseColor.rgb*=.85+.3*fb(vO*7.);}else diffuseColor.rgb*=1.15+.5*h3(floor(vO*3.));totalEmissiveRadiance+=diffuseColor.rgb*uDay*.2;`,
    }[/shop|car|sign|neon/.test(kind) ? 'paint' : kind];
    // vDist(카메라까지 거리)는 화소마다 잰다. 꼭짓점에서 재어 이으면 길과 벽처럼 큰 면에서는 바로 앞도 수백 m 로 나와 가까운 결이 통째로 빠졌다
    s.fragmentShader =
      'varying vec3 vW,vWN,vO;\n#define vDist distance(vW,cameraPosition)\nuniform float uSnow,uWet,uT,uShop,uDay,uHalf;uniform vec3 uSs,uSa,uSb,uSd;uniform sampler2D uCob,uCobN,uLay,uLayN;\n' +
      HAZE +
      NOISE +
      GLOW_FN +
      ROOM_FN +
      (kind === 'wall' ? '\n#define GARDEN' + GARDEN_FN : kind === 'car' ? CAB_FN : /sign|neon/.test(kind) ? SEAT_FN : kind === 'shop' ? SEAT_FN + STORE_FN : '') +
      '\n' +
      // 나무는 카메라 검사에 들지 않는다: 어깨 너머 카메라가 수관 속을 지날 때 눈앞의 잎과 줄기는 비운다
      (/sign|neon/.test(kind) ? s.fragmentShader.replace('#include <map_fragment>', '') : kind === 'leaf' ? nearFade(s.fragmentShader, '1.2', '2.4') : s.fragmentShader).replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float rough0=roughnessFactor;
${F}
${kind === 'wall' ? ROOM + GLASS : kind === 'shop' ? SHOP : kind === 'sign' ? SIGN : kind === 'neon' ? NEON : ''}
${SNOW(kind)}
{vec3 dx=dFdx(normal),dy=dFdy(normal);roughnessFactor=min(1.,sqrt(roughnessFactor*roughnessFactor+min(.3,.6*(dot(dx,dx)+dot(dy,dy)))));}`,
      );
    s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', FOG);
    if (/wall|street/.test(kind)) s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', '#ifdef BAKED\nreflectedLight.indirectDiffuse*=.15+.85*bAO;reflectedLight.indirectSpecular*=bAO;\n#endif');
    if (kind === 'sea') s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular*=.12;'); // 보조광이 물 위에 둥근 얼룩으로 뜨지 않게
    if (kind === 'street') s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular/=1.+dot(reflectedLight.directSpecular,vec3(.2));'); // 젖은 길에 가로등이 하얀 덩어리로 뜨지 않게 밝은 쪽만 눌러 준다
  };
  m.customProgramCacheKey = () => kind + (old ? old.toString().length : '');
  const set = () => {
    m.defines = { ...(m.defines || {}), DETAIL: Q.detail };
    if (/wall|leaf/.test(kind)) m.defines.FINE = +(Q.post > 1); // 골목 벽, 옥상 바닥, 나무껍질의 잔무늬
    if (/^(wall|street|shop|paint)$/.test(kind)) m.defines.NIGHT = Q.night; // 밤거리 빛의 어느 부분을 그릴지(view.js 의 night)
    if (Q.rooms && (kind === 'wall' || kind === 'shop')) m.defines.ROOMS = 1;
    else delete m.defines.ROOMS;
    m.needsUpdate = true;
  };
  set();
  onGfx(set);
  return m;
}

/* 잎 다발 그림: 흰 잎에 투명 배경. 색은 꼭짓점 색으로 입힌다 */
function leafTex() {
  const n = 256,
    c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  let sd = 5;
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  g.clearRect(0, 0, n, n);
  for (let i = 0; i < 165; i++) {
    const a = rnd() * 6.283,
      q = Math.sqrt(rnd()) * 106,
      v = (150 + rnd() * 105) | 0;
    g.save();
    g.translate(128 + Math.cos(a) * q, 128 + Math.sin(a) * q);
    g.rotate(a + 1.57 + (rnd() - 0.5) * 1.6);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath();
    const w = 5 + rnd() * 3.5,
      l = 9.5 + rnd() * 6.5;
    g.moveTo(0, -l);
    g.quadraticCurveTo(w, -l * 0.2, 0, l);
    g.quadraticCurveTo(-w, -l * 0.2, 0, -l);
    g.fill();
    g.strokeStyle = `rgba(${v - 60},${v - 60},${v - 60},.6)`;
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(0, -l * 0.9);
    g.lineTo(0, l * 0.9);
    g.stroke();
    g.restore();
  }
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 10, 10); // 줄기와 가지가 쓰는 불투명 칸
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export const LEAF = leafTex();
export const leafMaterial = () => surf(new THREE.MeshStandardMaterial({ vertexColors: true, map: LEAF, alphaTest: 0.38, roughness: 0.8, side: THREE.DoubleSide }), 'leaf');
// 잎 카드 n장으로 된 수관. 법선은 바깥을 향해 둥글게 빛을 받는다
export function crown(n, size, r = [1.25, 1.05, 1.25], y0 = 0, lumps = 0) {
  const P = [],
    N = [],
    U2 = [],
    C = [],
    m = new THREE.Matrix4(),
    e = new THREE.Euler(),
    v = new THREE.Vector3(),
    o = new THREE.Vector3(),
    d = new THREE.Vector3(),
    c0 = new THREE.Vector3(),
    b0 = new THREE.Vector3();
  let sd = 11;
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2,
      q = Math.sqrt(1 - y * y),
      a = i * 2.39996,
      k = i % 4 === 0 ? 0.4 : 0.72 + rnd() * 0.3,
      s = size * (0.8 + rnd() * 0.45);
    o.set(Math.sin(a) * q * r[0] * k, y0 + y * r[1] * k, Math.cos(a) * q * r[2] * k);
    let lit = y * 0.5 + 0.5; // 덩어리로 뭉친 나무는 덩어리마다 위가 밝고 아래가 어둡다
    if (lumps) {
      const j = i % lumps,
        Y = 0.95 - (j / (lumps - 1)) * 1.45,
        A = j * 2.39996,
        W = Math.sqrt(1 - Math.min(1, Y * Y)) * (j ? 0.68 : 0),
        big = r[0] * (0.31 + 0.08 * Math.sin(j * 5.1));
      o.set(Math.sin(a) * q * big, y * big * 0.8, Math.cos(a) * q * big);
      c0.set(Math.sin(A) * W * r[0], y0 + Y * 0.62 * r[1], Math.cos(A) * W * r[2]);
      o.add(c0);
      lit = y * 0.42 + 0.42 + Y * 0.16;
    }
    m.makeRotationFromEuler(e.set((rnd() - 0.5) * 2.2, rnd() * 6.3, (rnd() - 0.5) * 2.2));
    const sh = 0.5 + 0.5 * k * (lumps ? 0.3 + 0.7 * lit : 0.62 + 0.38 * lit); // 안쪽과 아래쪽은 어둡게
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      v.set((x * s) / 2, (z * s) / 2, 0).applyMatrix4(m).add(o);
      d.set(v.x, (v.y - y0) * 1.1 + 0.25, v.z).normalize();
      if (lumps) d.addScaledVector(b0.subVectors(v, c0).normalize(), 1.1).normalize();
      P.push(v.x, v.y, v.z);
      N.push(d.x, d.y, d.z);
      U2.push(x * 0.5 + 0.5, z * 0.5 + 0.5);
      C.push(sh, sh, sh);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, w] of [['position', P, 3], ['normal', N, 3], ['uv', U2, 2], ['color', C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, w));
  return g;
}

/* ───── 물건 마감 ───── */
// 모서리를 깎은 상자(삼각형 44개). 넓은 면은 평평하고 깎은 면에서 빛이 둥글게 꺾인다
export function cbox(c, w, h, d, b = 0.012, x = 0, y = 0, z = 0) {
  const S = [w / 2, h / 2, d / 2],
    P = [],
    N = [],
    // 모서리 (sx, sy, sz) 에서 축 a 면에 놓인 점
    v = (s, a) => [S.map((q, i) => s[i] * (i === a ? q : q - b)), [0, 1, 2].map((i) => (i === a ? s[i] : 0))],
    tri = (...t) => {
      const [p, q, r] = t.map((k) => k[0]),
        n = [0, 1, 2].map((i) => (q[(i + 1) % 3] - p[(i + 1) % 3]) * (r[(i + 2) % 3] - p[(i + 2) % 3]) - (q[(i + 2) % 3] - p[(i + 2) % 3]) * (r[(i + 1) % 3] - p[(i + 1) % 3]));
      if (n[0] * (p[0] + q[0] + r[0]) + n[1] * (p[1] + q[1] + r[1]) + n[2] * (p[2] + q[2] + r[2]) < 0) t.reverse();
      for (const [p1, n1] of t) (P.push(p1[0] + x, p1[1] + y, p1[2] + z), N.push(...n1));
    },
    quad = (a, e, f, g) => (tri(a, e, f), tri(a, f, g)),
    at = (a, s, u, t) => { const r = [0, 0, 0]; r[a] = s; r[(a + 1) % 3] = u; r[(a + 2) % 3] = t; return r; };
  for (let a = 0; a < 3; a++)
    for (const s of [-1, 1]) {
      quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, t]) => v(at(a, s, u, t), a)));
      for (const u of [-1, 1]) {
        const e = at(a, -1, s, u),
          f = at(a, 1, s, u);
        quad(v(e, (a + 1) % 3), v(f, (a + 1) % 3), v(f, (a + 2) % 3), v(e, (a + 2) % 3));
        tri(...[0, 1, 2].map((k) => v(at(a, 1, s, u), k)));
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return paint(g, c);
}
// 점을 부드럽게 잇는 관
// k(u): 처음(0)에서 끝(1)으로 가며 굵기에 곱할 값
export const tube = (c, pts, r, seg = 8, n = 5, k) => {
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))),
    g = new THREE.TubeGeometry(cv, seg, r, n),
    P = g.attributes.position,
    o = new THREE.Vector3(),
    q = new THREE.Vector3();
  for (let i = 0; k && i < P.count; i++) {
    const u = ((i / (n + 1)) | 0) / seg;
    cv.getPointAt(u, o);
    q.fromBufferAttribute(P, i).sub(o).multiplyScalar(k(u)).add(o);
    P.setXYZ(i, q.x, q.y, q.z);
  }
  return paint(g, c);
};
// 재질표 { 색: [거칠기, 종류] } 를 꼭짓점 알파에 적고 구석을 어둡게 한다. size 3 이면 색만 남긴다(잎 재질). 구석은 거친 격자에 물건을 채워 넣고 빛줄기를 몇 가닥 쏘아 찾는다
const DIRS = Array.from({ length: 14 }, (_, i) => {
  const y = (i + 0.5) / 14,
    r = Math.sqrt(1 - y * y),
    a = i * 2.39996;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});
export function finish(g, M, { ao = 0.8, floor = true, cell = 0, size = 4 } = {}) {
  const P = g.attributes.position.array,
    N = g.attributes.normal.array,
    C = g.attributes.color.array,
    n = P.length / 3,
    out = new Float32Array(n * size),
    c = new THREE.Color(),
    T = new Map(Object.entries(M).map(([k, v]) => [c.set(k).getHex(), v])),
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < P.length; i++) ((lo[i % 3] = Math.min(lo[i % 3], P[i])), (hi[i % 3] = Math.max(hi[i % 3], P[i])));
  const h = cell || Math.min(0.12, Math.max(0.018, Math.max(...hi.map((v, i) => v - lo[i])) / 44)),
    D = hi.map((v, i) => Math.ceil((v - lo[i]) / h) + 3),
    G = new Uint8Array(D[0] * D[1] * D[2]),
    at = (x, y, z) => {
      const i = ((x - lo[0]) / h + 1) | 0,
        j = ((y - lo[1]) / h + 1) | 0,
        k = ((z - lo[2]) / h + 1) | 0;
      return i < 0 || j < 0 || k < 0 || i >= D[0] || j >= D[1] || k >= D[2] ? -1 : i + D[0] * (j + D[1] * k);
    };
  if (ao)
    for (let t = 0; t < P.length; t += 9) {
      const e = (a, b) => Math.hypot(P[t + a] - P[t + b], P[t + a + 1] - P[t + b + 1], P[t + a + 2] - P[t + b + 2]),
        m = Math.min(60, Math.ceil(Math.max(e(0, 3), e(3, 6), e(6, 0)) / h) + 1);
      for (let u = 0; u <= m; u++)
        for (let v = 0; v <= m - u; v++) {
          const a = u / m,
            b = v / m,
            q = 1 - a - b;
          G[at(P[t] * q + P[t + 3] * a + P[t + 6] * b, P[t + 1] * q + P[t + 4] * a + P[t + 7] * b, P[t + 2] * q + P[t + 5] * a + P[t + 8] * b)] = 1;
        }
    }
  let was = '',
    m;
  for (let i = 0; i < n; i++) {
    const o = i * 3,
      k = C[o] + ',' + C[o + 1] + ',' + C[o + 2];
    if (k !== was) {
      was = k;
      const x = c.setRGB(C[o], C[o + 1], C[o + 2]).getHex(),
        [r, kind = 0, dark = 1] = T.get(x) ?? [0.62];
      m = [(Math.min(0.98, Math.max(0.03, r)) + kind) * (x === 0xffffff ? 1 : -1), dark];
    }
    let s = 1;
    if (ao && m[1]) {
      const nx = N[o],
        ny = N[o + 1],
        nz = N[o + 2];
      // 법선 둘레 좌표
      const f = Math.abs(ny) > 0.9 ? [1, 0, 0] : [0, 1, 0],
        l = Math.hypot(ny * f[2] - nz * f[1], nz * f[0] - nx * f[2], nx * f[1] - ny * f[0]),
        ux = (ny * f[2] - nz * f[1]) / l,
        uy = (nz * f[0] - nx * f[2]) / l,
        uz = (nx * f[1] - ny * f[0]) / l,
        wx = ny * uz - nz * uy,
        wy = nz * ux - nx * uz,
        wz = nx * uy - ny * ux;
      let hit = 0,
        sum = 0;
      for (const [a, b, q] of DIRS) {
        const dx = ux * a + nx * b + wx * q,
          dy = uy * a + ny * b + wy * q,
          dz = uz * a + nz * b + wz * q;
        sum += b;
        for (let j = 0, r = 1; j < 5; j++, r *= 1.65) {
          const y = P[o + 1] + (ny * 1.3 + dy * r) * h,
            p = at(P[o] + (nx * 1.3 + dx * r) * h, y, P[o + 2] + (nz * 1.3 + dz * r) * h);
          if ((floor && y < lo[1]) || (p >= 0 && G[p])) {
            hit += b * (1 - j * 0.17);
            break;
          }
        }
      }
      s = 1 - Math.min(0.85, (hit / sum) * ao);
    }
    out.set([C[o] * s, C[o + 1] * s, C[o + 2] * s, m[0]].slice(0, size), i * size);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, size));
  return g;
}
