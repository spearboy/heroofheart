// 표면 셰이더: 재질마다 얼룩, 먼지, 젖은 길, 눈, 창문 안쪽 방을 더한다. three 기본 재질에 끼워 넣는다
import * as THREE from 'three';
import { onGfx, Q } from './view.js';

// 얼룩 무늬의 난수 격자. 픽셀마다 난수 8개를 계산하는 대신 그림에서 한 번 읽는다
const grid = new THREE.Data3DTexture(new Uint8Array(64 ** 3), 64, 64, 64);
for (let i = 0, q = 7; i < 64 ** 3; i++) grid.image.data[i] = (q = (q * 16807) % 2147483647) >> 8;
Object.assign(grid, { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true });

export const U = { uN: { value: grid }, uSnow: { value: 0 }, uWet: { value: 0 }, uT: { value: 0 }, uShop: { value: 0.3 }, uDay: { value: 1 } };
export const NOISE = `
uniform highp sampler3D uN;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=x-i;return textureLod(uN,(i+f*f*(3.-2.*f)+.5)/64.,0.).r;}
float fb(vec3 p){return n3(p)*.55+n3(p*2.1+3.)*.28+n3(p*4.3+7.)*.17;}
float hc(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}`;
// 창문 뒤의 방: 시선과 상자의 교점을 구해 깊이가 느껴지게 한다. p2 칸 안 좌표, d 칸 기준 시선, r 칸마다 다른 수
const ROOM_FN = `
vec4 room(vec2 p2,vec3 d,float r,float shop){vec3 p=vec3(p2,0.);float dep=.7+r*.7;
vec3 tt=vec3((d.x>0.?1.-p.x:p.x)/max(abs(d.x),1e-3),(d.y>0.?1.-p.y:p.y)/max(abs(d.y),1e-3),dep/d.z);
float k=min(tt.x,min(tt.y,tt.z));vec3 h=p+d*k,wall=mix(vec3(.62,.55,.47),mix(vec3(.42,.5,.58),vec3(.66,.6,.62),step(.5,fract(r*7.))),step(.4,r)),c;
if(k==tt.z){c=wall;
if(shop>.5){float row=floor(h.y*5.),cl=floor(h.x*11.);vec2 g=fract(vec2(h.x*11.,h.y*5.));float it=step(.14,g.x)*step(g.x,.86)*step(.1,g.y)*step(g.y,.35+.5*hc(vec2(cl,row+r*9.)));
vec3 ic=.25+.65*vec3(hc(vec2(cl,row)),hc(vec2(cl+3.,row)),hc(vec2(cl,row+5.)));c=mix(vec3(.3,.22,.16),ic,it*step(row,3.));}
else{float a=step(.18+r*.3,h.x)*step(h.x,.42+r*.35)*step(h.y,.34);c=mix(c,vec3(.2,.13,.1),a);
float pic=step(.55-r*.2,h.x)*step(h.x,.8-r*.2)*step(.45,h.y)*step(h.y,.7);c=mix(c,vec3(.25,.33,.4)+r*.3,pic*.8);}}
else if(k==tt.y)c=d.y<0.?vec3(.24,.17,.13)*(1.+.25*step(.5,fract(h.x*6.))):vec3(.72)+shop*2.*smoothstep(.1,.06,abs(fract(h.x*2.)-.5));
else c=wall*.72;
c*=1.15-h.z/dep*.6;return vec4(c,max(.15,1.15-.75*distance(h,vec3(.5,.95,dep*.5))));}`;
const ROOM = `
#ifdef ROOMS
{float gl=(1.-smoothstep(.07,.2,rough0))*(1.-smoothstep(70.,130.,vDist));
if(bare<.5&&gl>.01&&abs(vWN.y)<.5){vec3 nn=normalize(vWN),t=normalize(cross(vec3(0.,1.,0.),nn)),V=normalize(vW-cameraPosition);
vec2 q=vMapUv*8.;vec4 c=room(fract(q),vec3(dot(V,t),V.y,max(.02,-dot(V,nn))),hc(floor(q)+floor(vW.xz/44.)),0.);
float lit=smoothstep(.02,.2,dot(totalEmissiveRadiance,vec3(.33)));
diffuseColor.rgb=mix(diffuseColor.rgb,c.rgb*.16,gl*.85);
totalEmissiveRadiance=mix(totalEmissiveRadiance,totalEmissiveRadiance*c.rgb*c.a*2.2+c.rgb*.012,gl*(.25+.75*lit));}}
#endif`;
// 1층 진열창: 상가 유리색(#27324a)인 면을 찾아 안쪽 매장을 보여 준다
const SHOP = `
{float gl=step(distance(vColor.rgb,vec3(.0203,.0319,.0685)),.006);
if(gl>.5&&abs(vWN.y)<.5){roughnessFactor=.07;metalnessFactor=.25;
#ifdef ROOMS
vec3 nn=normalize(vWN),t=normalize(cross(vec3(0.,1.,0.),nn)),V=normalize(vW-cameraPosition);
vec2 q=vec2(dot(vW,t)/4.,vW.y/2.9);vec4 c=room(vec2(fract(q.x),clamp(q.y,0.,1.)),vec3(dot(V,t)*.8,V.y*1.1,max(.02,-dot(V,nn))),hc(vec2(floor(q.x),floor(vW.x/44.)+floor(vW.z/44.)*7.)),1.);
diffuseColor.rgb=c.rgb*.22;totalEmissiveRadiance+=c.rgb*c.a*vec3(1.,.84,.62)*uShop;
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
vec3 s=vec3(.235,.215,.19)*(.82+.3*h2+.25*(mid-.5))*(1.-.5*gap);s=mix(s,vec3(.33,.31,.285),kerb);
if(fine>0.)s*=1.+(n3(w*39.)-.5)*.25*fine;
col=mix(g,s,path);rough=mix(.96,.8,path);}`;
/* 종류: wall 외벽, street 길, paint 색칠한 물건, leaf 잎 */
export function surf(m, kind) {
  const old = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    old?.call(m, s, r);
    Object.assign(s.uniforms, U);
    s.vertexShader =
      'varying vec3 vW,vWN,vO;varying float vDist;uniform float uT;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `${kind === 'leaf' ? 'transformed.xz+=vec2(sin(uT*1.7+position.y*2.1+position.x*3.),cos(uT*1.3+position.z*2.7))*.035*smoothstep(-.4,1.6,position.y);' : ''}
vec4 wp4=vec4(transformed,1.);vec3 wn=objectNormal;
#ifdef USE_INSTANCING
wp4=instanceMatrix*wp4;wn=mat3(instanceMatrix)*wn;
#endif
vW=(modelMatrix*wp4).xyz;vWN=normalize(mat3(modelMatrix)*wn);vO=position;vDist=distance(vW,cameraPosition);
#include <project_vertex>`,
      );
    const F = {
      wall: `float bare=step(length(fwidth(vMapUv)),length(fwidth(vW))*.004);
if(bare>.5){normal=nonPerturbedNormal;metalnessFactor=0.;roughnessFactor=.88;totalEmissiveRadiance=vec3(0.);
float up=step(.5,vWN.y),big=fb(vW*.35),fine=1.-smoothstep(14.,60.,vDist);
vec3 roof=vec3(0.);
if(up>.5&&vW.y>1.){roof=mix(vec3(.125,.122,.128),vec3(.185,.176,.168),big);
if(DETAIL>0){float gr=n3(vW*41.)*.6+n3(vW*17.)*.4;roof*=1.+(gr-.5)*.42*fine;
roof*=1.-.3*smoothstep(.56,.74,fb(vW*.55+11.));}
vec2 sq=vec2(vW.x/3.2,vW.z/9.+floor(vW.x/3.2)*.5),sm=abs(fract(sq)-.5)*vec2(3.2,9.),se=vec2(1.6,4.5)-sm;
float sd=min(se.x,se.y);roof*=1.-.4*(1.-smoothstep(.015,.05,sd))*fine;roof*=1.+.16*smoothstep(.05,.07,sd)*(1.-smoothstep(.09,.13,sd))*fine;}
diffuseColor.rgb=mix(vColor.rgb*(.8+.25*big),mix(roof,vColor.rgb*(.8+.3*big),step(vW.y,1.)),up);
#ifdef GARDEN
if(up>.5&&vW.y<1.&&vColor.g>vColor.r*1.5)garden(vW,fine,diffuseColor.rgb,roughnessFactor,normal);
#endif
if(up<.5&&vW.y>4.&&abs(vColor.r-.272)<.012)diffuseColor.rgb*=mix(1.,mix(.5,1.08,smoothstep(.12,.42,fract(vW.y*5.5))),fine);}
if(DETAIL>0){float a=fb(vW*vec3(.09,.07,.09)),st=fb(vec3(vW.x*1.3,vW.y*.09,vW.z*1.3));
float ws=smoothstep(.12,.4,rough0);
diffuseColor.rgb*=.78+.42*a;diffuseColor.rgb*=1.-.26*smoothstep(.5,.78,st)*step(abs(vWN.y),.5)*ws;
diffuseColor.rgb*=mix(.62,1.,smoothstep(0.,3.2,vW.y+a*1.4));
diffuseColor.rgb*=.93+.14*n3(vW*7.)*ws;}`,
      street: `if(DETAIL>0){float a=fb(vec3(vW.xz*.11,1.)),b=fb(vec3(vW.xz*.9,5.));
diffuseColor.rgb*=.74+.34*a+.2*b;
float pud=uWet>.01?uWet*smoothstep(.62-uWet*.12,.72-uWet*.1,fb(vec3(vW.xz*.17,9.))+.08*b)*step(.5,vWN.y):0.;
float nr=1.-smoothstep(5.,26.,vDist);if(nr>0.){float gr=n3(vec3(vW.xz*52.,3.))*.6+n3(vec3(vW.xz*23.,8.))*.4;diffuseColor.rgb*=1.+(gr-.5)*.5*nr;roughnessFactor*=1.-(gr-.5)*.25*nr;}
roughnessFactor=mix(roughnessFactor*(.88+.2*b),.035,pud);diffuseColor.rgb*=1.-pud*.55;
if(pud>.02){vec3 fl=normalize((viewMatrix*vec4(vWN,0.)).xyz);vec2 rq=vW.xz*2.6,ri=floor(rq);float rt=fract(uT*1.3+hc(ri));vec2 rd=fract(rq)-.5;float rl=length(rd);
float wv=sin((rl-rt*.5)*46.)*smoothstep(.1,0.,abs(rl-rt*.5))*(1.-rt)*step(.75,uWet);
fl=normalize(fl+(viewMatrix*vec4(rd.x/max(rl,.01)*wv*.25,0.,rd.y/max(rl,.01)*wv*.25,0.)).xyz);
normal=normalize(mix(normal,fl,pud));}}`,
      paint: `if(DETAIL>0){float a=fb(vO*5.5),b=n3(vO*34.);float fade=1.-smoothstep(12.,45.,vDist);
diffuseColor.rgb*=1.+((a-.5)*.3+(b-.5)*.1)*fade;roughnessFactor=clamp(roughnessFactor*(1.+(a-.5)*.7*fade),.04,1.);}`,
      leaf: `if(vMapUv.y>.975&&vMapUv.x<.025)diffuseColor.rgb*=.4+.75*n3(vO*vec3(24.,2.5,24.));else diffuseColor.rgb*=1.15+.5*h3(floor(vO*3.));totalEmissiveRadiance+=diffuseColor.rgb*uDay*.2;`,
    }[kind === 'shop' ? 'paint' : kind];
    s.fragmentShader =
      'varying vec3 vW,vWN,vO;varying float vDist;uniform float uSnow,uWet,uT,uShop,uDay;\n' +
      NOISE +
      ROOM_FN +
      (kind === 'wall' ? '\n#define GARDEN' + GARDEN_FN : '') +
      '\n' +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float rough0=roughnessFactor;
${F}
${kind === 'wall' ? ROOM : kind === 'shop' ? SHOP : ''}
if(uSnow>.01){float sn=uSnow*smoothstep(.45,.85,vWN.y+(n3(vW*1.7)-.5)*.35);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.88,.95),sn*.92);roughnessFactor=mix(roughnessFactor,.85,sn);}
{vec3 dx=dFdx(normal),dy=dFdy(normal);roughnessFactor=min(1.,sqrt(roughnessFactor*roughnessFactor+min(.3,.6*(dot(dx,dx)+dot(dy,dy)))));}`,
      );
  };
  m.customProgramCacheKey = () => kind + (old ? old.toString().length : '');
  const set = () => {
    m.defines = { ...(m.defines || {}), DETAIL: Q.detail };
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
export function crown(n, size, r = [1.25, 1.05, 1.25], y0 = 0) {
  const P = [],
    N = [],
    U2 = [],
    C = [],
    m = new THREE.Matrix4(),
    e = new THREE.Euler(),
    v = new THREE.Vector3(),
    o = new THREE.Vector3(),
    d = new THREE.Vector3();
  let sd = 11;
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2,
      q = Math.sqrt(1 - y * y),
      a = i * 2.39996,
      k = i % 4 === 0 ? 0.4 : 0.72 + rnd() * 0.3,
      s = size * (0.8 + rnd() * 0.45);
    o.set(Math.sin(a) * q * r[0] * k, y0 + y * r[1] * k, Math.cos(a) * q * r[2] * k);
    m.makeRotationFromEuler(e.set((rnd() - 0.5) * 2.2, rnd() * 6.3, (rnd() - 0.5) * 2.2));
    const sh = 0.5 + 0.5 * k * (0.62 + 0.38 * (y * 0.5 + 0.5)); // 안쪽과 아래쪽은 어둡게
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      v.set((x * s) / 2, (z * s) / 2, 0).applyMatrix4(m).add(o);
      d.set(v.x, (v.y - y0) * 1.1 + 0.25, v.z).normalize();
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
