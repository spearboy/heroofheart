// 효과: 판 한 묶음(연기, 획, 불꽃, 조각, 섬광, 번개, 기둥, 껍질, 바닥)과 활 한 묶음(충격파, 베기)을 두 번에 그린다
import * as THREE from 'three';
import { CALM, FWD, G, HH, PI, UP, V, cos, sin } from './core.js';
import { camera, gfx, hemi, renderer, scene, sun, SUN } from './view.js';
import { floorBelow } from './rays.js';
import { NOISE, U as SURF } from './surface.js';

/* 종류. emit 은 k 가 없으면 넣은 값으로 고른다 */
export const K = { smoke: 0, streak: 1, flame: 2, shard: 3, star: 4, drop: 5, line: 6, column: 7, shell: 8, field: 9, mark: 10, boom: 11, fire: 12, puff: 13, wave: 14, splash: 15 };
const PN = 4200,
  BN = 72, // 오래 남는 큰 면은 알갱이에 밀려 사라지지 않게 자리를 따로 둔다
  AN = 64;
/* 연속 그림(플립북): 블렌더 유체 계산으로 구운 칸 그림(tools/fx). 채널은 R 좌우 빛 차이, G 고른 빛(열이 있는 그림은 위쪽 절반이 열), B 상하 빛 차이, A 짙기.
   [파일, 칸 열, 칸 행, 폭÷높이, 바닥에서 잰 중심, z0, p, 열, 칸 높이] 알맹이는 장마다 z(u)=1-(1-z0)(1-u)^p 배로 당겨 담았다(sheet.py 가 알려 준다).
   읽기 전이거나 읽지 못했으면 예전 셰이더로 그린다 */
const SHEET = [
  ['boom', 8, 8, 1, 0.34, 0.28, 2, 1, 256],
  ['flame', 8, 8, 0.625, 0.2, 1, 1, 1, 256],
  ['smoke', 8, 8, 1, 0.5, 0.48, 2, 0, 256],
  ['ring', 6, 8, 2, 0.36, 0.34, 2, 0, 170],
  ['splash', 6, 6, 1, 0.06, 0.24, 4, 0, 256],
];
const have = [], // 다 읽은 그림
  pic = SHEET.map(() => ({ value: null }));
export const sheets = () => have.filter(Boolean).length;
let asked = false;
async function loadSheets() {
  asked = true;
  if (!renderer.isWebGLRenderer) return;
  const half = gfx() < 2; // 낮은 등급은 절반 크기로 읽는다
  for (const [i, [n, c, r, a, , , , , h]] of SHEET.entries())
    try {
      const e = globalThis.__ASSETS?.['fx/' + n],
        b = e ? Uint8Array.from(atob(e), (q) => q.charCodeAt(0)) : await fetch(`assets/fx/${n}.webp?v=${__VER}`).then((q) => (q.ok ? q.arrayBuffer() : Promise.reject(new Error(q.status)))),
        o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
      if (half) Object.assign(o, { resizeWidth: (c * a * h) >> 1, resizeHeight: (r * h) >> 1, resizeQuality: 'high' });
      const t = new THREE.Texture(await createImageBitmap(new Blob([b], { type: 'image/webp' }), o));
      Object.assign(t, { flipY: false, minFilter: THREE.LinearMipmapLinearFilter, needsUpdate: true });
      renderer.initTexture(t);
      pic[i].value = t;
      have[i] = true;
      await new Promise((q) => setTimeout(q, 30)); // 한꺼번에 올려 멈칫하지 않게
    } catch (e) {
      console.warn('효과 그림을 읽지 못해 예전 방식으로 그립니다', n, e.message);
    }
}
const lamp = new THREE.PointLight(0xffffff, 0, 26, 1.6);
scene.add(lamp);
/* 등은 하나를 둘이 나눠 쓴다: 부르는 쪽이 켜는 순간 조명(spot)과, 타고 있는 불이 스스로 내는 빛(glow). 누가 매 장면 켜 두는 빛은 그 사람의 것이고, 아무도 쥐고 있지 않을 때만 더 밝은 쪽이 등을 차지한다 */
const spot = { p: V(), c: new THREE.Color(), I: 0, d: 26, hit: false, idle: 9, run: 0 }, // hit 이번 장면에 불렸나, idle 안 불린 시간, run 이어서 불린 시간
  glow = { p: V(), c: new THREE.Color(), I: 0, d: 26 },
  hot = [], // 이번 장면의 뜨거운 알갱이
  dep = (G.fxD = { tD: { value: null }, uR: { value: new THREE.Vector4() } }); // 후처리(post.js)가 떠 주는 깊이와 (1/폭, 1/높이, near, far). x 가 0 이면 이번 그림에는 없다
// 알갱이가 내는 열: 폭발은 불덩이인 동안만, 불길은 타는 내내
const heatOf = (q) => (q.k === 11 ? 1 - (q.t / q.life) * 2 : q.k === 12 ? 0.5 - (q.t / q.life) * 0.5 : q.k === 2 ? 0.3 - (q.t / q.life) * 0.3 : 0);
const uni = {
  uN: SURF.uN,
  uH: { value: 1 },
  uT: { value: 0 },
  uSun: { value: new THREE.Color() },
  uSky: { value: new THREE.Color() },
  uSd: { value: SUN },
  uM: { value: 1 }, // 앞뒤 칸을 섞는가(낮은 등급은 한 칸만 읽는다)
  uL: { value: lamp.position },
  uLc: { value: new THREE.Color() },
  tD: dep.tD,
  uR: dep.uR,
  tB: pic[0],
  tF: pic[1],
  tS: pic[2],
  tR: pic[3],
  tW: pic[4],
  uS: { value: SHEET.flatMap(([, c, r, a, y, z, p, e, h]) => [new THREE.Vector4(c, r, a, y), new THREE.Vector4(z, p, e, h)]) },
};
const LIB = `${NOISE}
uniform float uT;uniform vec3 uSun,uSd;
// 짙은 가장자리 → 진한 주색 → 아주 밝은 심지. 심지는 좁게 써야 빛처럼 보인다
vec3 rm2(vec3 c,float h){return mix(mix(c*c*.3,c*1.5,smoothstep(0.,.6,h)),mix(c,vec3(1.),.6)*2.2,smoothstep(.8,1.4,h));}
// 노이즈의 등고선 둘레로 번지는 가는 빛줄기
float fil(float n,float w){float d=abs(n-.5);return w/(d+w)*smoothstep(.22,.0,d);}
float hh(float x){return fract(sin(x*91.7)*437.58);}
// 어두운 끝, 주색, 흰 심지의 세 단계
vec3 rmp(vec3 c,float h){return mix(mix(c*c*.55+c*.05,c*1.35,smoothstep(0.,.5,h)),mix(c,vec3(1.),.8)*2.6,smoothstep(.6,1.1,h));}
`;
const END = `
gl_FragColor=vec4(o,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor=vec4(gl_FragColor.rgb*a,a*cov);}`;
const OPT = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, uniforms: uni };
// 인스턴스마다 넣는 값은 vec4 n 개를 이어 붙인 한 덩어리로 올린다
function batch(g, names, n, mat) {
  const G = new THREE.InstancedBufferGeometry(),
    b = new THREE.InstancedInterleavedBuffer(new Float32Array(n * names.length * 4), names.length * 4).setUsage(THREE.DynamicDrawUsage);
  G.setAttribute('position', g.attributes.position);
  G.setIndex(g.index);
  names.forEach((k, i) => G.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4)));
  G.instanceCount = 0;
  const m = new THREE.Mesh(G, new THREE.ShaderMaterial({ ...OPT, ...mat }));
  m.frustumCulled = false;
  m.renderOrder = 4;
  scene.add(m);
  return {
    g: G,
    m,
    a: b.array,
    up(k) {
      G.instanceCount = k;
      b.clearUpdateRanges();
      b.addUpdateRange(0, k * names.length * 4);
      b.needsUpdate = k > 0;
    },
  };
}
const quads = batch(new THREE.PlaneGeometry(2, 2), ['aP', 'aQ', 'aC', 'aM'], PN + BN, {
  vertexShader: `attribute vec4 aP,aQ,aC,aM;uniform float uH,uM;uniform vec3 uSky,uL,uLc,uSd;uniform vec4 uS[10];
varying vec4 t;flat varying vec4 o0,o1,o2;
varying vec2 q,e;varying vec3 nn;varying float wy,vd;flat varying vec4 c,m;flat varying vec3 l;flat varying float k;
void main(){k=aP.w;c=aC;m=aM;q=position.xy;e=q;nn=vec3(0.,1.,0.);vec3 p=aP.xyz,F=cameraPosition-p,R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),T=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
float s=m.x*.5,d=length(F),u=m.y,ln=length(aQ.xyz),px=1.1*d/(projectionMatrix[1][1]*uH);
l=uSky+uLc/(pow(distance(p,uL),1.6)+1.5);
// 눈앞에서 화면을 덮지 않게 가까우면 옅어진다. 기둥은 축까지의 거리로 본다: 밑동에서 멀어져도 축 위에 서 있으면 화면 전체를 덮는다
if(k==2.)c.a*=smoothstep(1.,3.4,d);
if(k>10.5)c.a*=smoothstep(.3+s*.25,.9+s*.9,d);
else if(k<8.5)c.a*=k<.5||k>6.5||(k==4.&&s>.5)?smoothstep(.4+s*.4,1.+s*1.6,k==7.?length(cross(F,aQ.xyz))/max(ln,1e-4):d):smoothstep(.25,.9,d);
if(c.a<.004){gl_Position=vec4(2.,2.,2.,1.);return;}
if(k>10.5){int i=int(k-10.5)*2;vec4 S=uS[i],Z=uS[i+1];float N=S.x*S.y,lp=step(k,12.5)*step(11.5,k),
w=k==11.?1.-pow(1.-u,1.7):u, // 폭발은 순식간에 부풀고 천천히 식는다
f=lp>.5?mod(m.z*N*7.+m.w,N):w*(N-1.),f0=floor(f),f1=lp>.5?mod(f0+1.,N):min(f0+1.,N-1.),z=1.-(1.-Z.x)*pow(1.-w,Z.y),z0=1.-(1.-Z.x)*pow(1.-f0/(N-1.),Z.y),z1=1.-(1.-Z.x)*pow(1.-f1/(N-1.),Z.y);
// 한 그림이 되풀이돼 보이지 않게 입자마다 뒤집고 돌린다. 불길, 고리, 물보라는 서 있고 불길은 바람에 눕는다
float mr=fract(m.z*17.)<.5?-1.:1.,a=k==13.?m.z*6.283+u*(m.z-.5)*.9:k==11.?(fract(m.z*5.3)-.5)*.7:0.;vec3 X=R,Y=T;
if(k==12.){Y=ln>1e-4?aQ.xyz/ln:T;X=normalize(cross(Y,F)+R*1e-4);}else if(k>13.5){Y=normalize(mix(vec3(0.,1.,0.),T,.45));}
vec3 X1=X*cos(a)+Y*sin(a),Y1=Y*cos(a)-X*sin(a);
float yl=(q.y+1.-2.*S.w)*s*z;p+=X1*q.x*S.z*s*z*(k==12.?.8+.45*fract(m.z*31.7):1.);
// 고리와 물보라의 앞쪽 바닥은 땅속으로 내리지 않고 땅 위를 따라 보는 쪽으로 당긴다. 그래야 길에 잘리지 않는다
if(k>13.5&&yl<0.)p+=normalize(vec3(F.x,0.,F.z)+1e-4)*-yl/max(.25,F.y/d)+vec3(0.,.04,0.);else p+=Y1*yl;vec2 v=vec2(.5+.5*q.x*mr,.5+.5*q.y),b=vec2(.5,S.w);
t=vec4(b+(v-b)*z/z0,b+(v-b)*z/z1);o0=vec4(mod(f0,S.x),floor(f0/S.x)+1.,mod(f1,S.x),floor(f1/S.x)+1.);
o1=vec4(dot(uSd,X1)*mr,dot(uSd,Y1),dot(uSd,F/d),clamp(log2(Z.w*d/max(1.,2.*s*z*projectionMatrix[1][1]*uH))-.35,0.,3.));o2=vec4(uM*clamp((f-f0-.15)/.7,0.,1.),Z.z,1./S.xy);
wy=k>13.5?1.:(p.y-aQ.w)/(.25+s*.22);vec4 mv=viewMatrix*vec4(p,1.);vd=-mv.z;gl_Position=projectionMatrix*mv;return;}
// 섬광은 맞은 몸이나 벽에 반쯤 묻히지 않게 보는 쪽으로 당겨 그린다(크기는 보이는 그대로). m.w 가 1 인 것(star 의 ex)은 거꾸로 뒤로 민다
if(k<.5||k==4.||k==8.){if(k==4.){float pl=m.w>.5?-min(1.,d*.3):min(s,d*.4);p+=F/d*pl;s*=(d-pl)/d*mix(.5,1.,min(1.,u*7.))*(1.-u*.3);}float a=k==8.?0.:m.z*6.283+(k<.5?u*(m.z-.5)*1.4:0.);vec2 r=mat2(cos(a),sin(a),-sin(a),cos(a))*q;e=r;p+=(R*r.x+T*r.y)*s;}
else if(k==3.){vec3 w=normalize(vec3(fract(m.z*7.1),fract(m.z*13.7),fract(m.z*29.3))-.5);float a=m.z*40.+m.w;vec3 v=vec3(q*s,0.),z=vec3(0.,0.,1.);p+=v*cos(a)+cross(w,v)*sin(a)+w*dot(w,v)*(1.-cos(a));nn=z*cos(a)+cross(w,z)*sin(a)+w*w.z*(1.-cos(a));}
else if(k>8.5){vec4 r=aQ;vec3 v=vec3(q*s,0.);p+=v+2.*cross(r.xyz,cross(r.xyz,v)+r.w*v);}
else{vec3 ax=ln>1e-4?aQ.xyz/ln:T,sd=normalize(cross(ax,F)+R*1e-4);
float hl=k==7.?ln*.5:k==6.?ln*.5+s*.12:k==2.?s*1.45:s+ln*.5;if(k==7.)p+=ax*ln*.5;if(k==2.)p+=ax*hl*.42;
if(k==1.||k==5.){m.w=hl/s;if(k==1.){float z=1.4-.4*smoothstep(1.2,2.4,m.w);s*=z;hl*=z;}float w=max(s,px);c.a*=s/w;s=w;}
p+=sd*q.x*s+ax*q.y*hl;}
if(k==7.)e=vec2(ln,m.x*.5);wy=p.y;vec4 mv=viewMatrix*vec4(p,1.);vd=-mv.z;gl_Position=projectionMatrix*mv;}`,
  fragmentShader: `varying vec2 q,e;varying vec3 nn;varying float wy,vd;flat varying vec4 c,m;flat varying vec3 l;flat varying float k;varying vec4 t;flat varying vec4 o0,o1,o2;uniform sampler2D tB,tF,tS,tR,tW,tD;uniform vec4 uR;
${LIB}
vec4 cel(vec2 v,vec2 o){v=clamp(v,.006,.994);v=vec2(o.x+v.x,o.y-v.y)*o2.zw;float L=o1.w;vec4 x=k<11.5?textureLod(tB,v,L):k<12.5?textureLod(tF,v,L):k<13.5?textureLod(tS,v,L):k<14.5?textureLod(tR,v,L):textureLod(tW,v,L);return vec4(x.rgb*x.a,x.a);}
void main(){float u=m.y,s=m.z*50.,r=length(q),a=0.,cov=0.,h;vec3 o=c.rgb;
if(k>10.5){vec4 x=o2.x<.001?cel(t.xy,o0.xy):o2.x>.999?cel(t.zw,o0.zw):mix(cel(t.xy,o0.xy),cel(t.zw,o0.zw),o2.x);if(x.a<.004)discard;x.rgb/=x.a;
float g=x.g*(1.+o2.y),e=max(0.,g-1.),b=min(1.,g),z=o1.z,L=b*.85+((x.r-.5)*o1.x+(x.b-.5)*o1.y)*.95;
// 해가 앞에 있으면 고르게 밝고, 해를 등진 연기는 속이 어둡고 얇은 가장자리가 빛난다
L=max(0.,L+max(0.,z)*.22*(1.-b)-max(0.,-z)*.3*x.a*b)+pow(max(0.,-z),3.)*(1.-x.a)*.9;
a=x.a*smoothstep(0.,1.,wy);cov=1.;
float v=q.y*.5+.5;
if(k==12.){a*=min(1.,u*7.)*(1.-smoothstep(.55,1.,u))*smoothstep(0.,.13,v+.01-q.x*q.x*.3);e=max(e*.86,.04);}else if(k==13.)a*=smoothstep(0.,.07,u)*(1.-smoothstep(.55,1.,u));else a*=1.-smoothstep(.72,1.,u);
if(k==11.||k==13.)a=1.-pow(1.-a,k==13.?1.7:1.+u*1.5); // 겹치는 장수를 줄인 만큼 한 장을 짙게
if(k==15.){a*=smoothstep(0.,.14,v-.03-q.x*q.x*.13)*(.55+.45*b);b=.3+.7*b;}
vec3 w=o;if(o2.y>.5)o=vec3(.05,.047,.046)+w*w*.004;
o*=l*(.25+.75*b)+uSun*L;
if(k==11.)o+=w*b*.3*exp(-u*9.); // 갓 생긴 연기는 불빛에 물든다
if(o2.y>.5){float h=pow(e,1.6)*1.17;vec3 y=w*2.4+dot(w,vec3(.3,.5,.2))*vec3(1.5,1.3,.9),i=mix(w*w*.9,w*2.3,smoothstep(.04,.4,h));i=mix(i,y*1.15,smoothstep(.38,.75,h));i=mix(i,y*1.5+.8,smoothstep(.72,1.,h));
float n=smoothstep(.02,.22,e);if(k==12.)i*=1.3;o=mix(o,i,n);cov=mix(1.,k==12.?.58:.72,n);}}
else if(k<.5){if(r>1.)discard;float n=n3(vec3(q*1.5,s+u*.9))*.6+n3(vec3(q*4.,s+u*1.6))*.4;h=(1.-r)*1.25+(n-.5)*1.7;
a=smoothstep(u*.75,u*.75+.55,h)*min(1.,u*10.)*(1.-u*u)*smoothstep(-.02,.45,wy);
vec3 N=normalize(vec3(e+(n-.5)*1.3,.7)),S=(viewMatrix*vec4(uSd,0.)).xyz;o*=l+uSun*(.22+.78*max(0.,dot(N,S)*.7+.3));o*=.72+.5*n;cov=1.;}
else if(k==1.){float y=q.y*.5+.5,w=smoothstep(0.,.8,y)*(1.-smoothstep(.86,1.,y));h=mix(exp(-r*r*14.)*1.2+pow(max(0.,1.-r),2.)*.3,(1.-abs(q.x)/max(w,.04))*(.3+.75*y),smoothstep(1.2,2.4,m.w)); // 느려져 둥글어진 알갱이는 하얀 공이 아니라 가운데만 뜨겁고 둘레가 스러지는 빛점이다
a=smoothstep(0.,mix(.8,.3,smoothstep(1.2,2.4,m.w)),h)*(1.-u*u);o=rmp(c.rgb,h*(1.35-u*.8));cov=.4;}
else if(k==2.){float y=q.y*.5+.5,n=n3(vec3(q.x*2.1,y*2.4-u*3.,s))-.5,n2=n3(vec3(q.x*5.4,y*5.2-u*6.,s+9.))-.5,n4=n3(vec3(q.x*11.,y*9.-u*9.,s+3.))-.5;
h=(1.-abs(q.x+n*.9*y)*(1.1+y*1.3))*smoothstep(0.,.2,y-.02-q.x*q.x*.3+n2*.12)*(1.2-y*.95)+n*1.25*(.25+y)+n2*.95*(.2+y)+n4*.4*y-u*.75;
float e=smoothstep(.0,.42,h);a=e*e*(3.-2.*e)*smoothstep(1.,.7,y)*smoothstep(-.02,.3,wy)*(1.-u*u*.6);
vec3 w=c.rgb*2.2+dot(c.rgb,vec3(.3,.5,.2))*vec3(1.5,1.3,.9);o=mix(c.rgb*c.rgb*.5,c.rgb*2.1,smoothstep(.05,.5,h));o=mix(o,w,smoothstep(.42,.9,h));o=mix(o,w+.7,smoothstep(.95,1.5,h));if(c.a<0.)a=0.;cov=.34;}
else if(k==3.){float b=0.;for(int i=0;i<4;i++){float t=float(i)*1.571+hh(s+float(i))*1.2;b=max(b,dot(q,vec2(cos(t),sin(t)))/(.4+.5*hh(s*3.+float(i))));}if(b>1.)discard;
float L=dot(normalize(nn),uSd);o*=l*(.8+.3*nn.y)+uSun*abs(L);o+=(uSun+l*.4)*pow(abs(L),18.)*.8;a=1.-smoothstep(.75,1.,u);cov=1.;}
else if(k==4.){vec2 w=vec2(q.x+q.y,q.x-q.y)*.7071;float A=max(0.,1.-abs(q.x))/(1.+abs(q.y)*46.),B=max(0.,1.-abs(q.y)*1.5)/(1.+abs(q.x)*46.),C=max(0.,1.-abs(w.x)*2.1)/(1.+abs(w.y)*34.),D=max(0.,1.-abs(w.y)*2.6)/(1.+abs(w.x)*34.);
h=(A*A+B*B+.7*(C+D)+.75*smoothstep(.3,0.,r))*(1.-u*u);a=smoothstep(.03,.55,h);o=rmp(c.rgb,h*1.15);cov=.45;}
else if(k==5.){float y=q.y*.5+.5,w=max(.12,smoothstep(0.,.75,y)*(1.-smoothstep(.85,1.,y)));h=1.-abs(q.x)/w;a=smoothstep(0.,.5,h)*(1.-u*u);o*=l*1.2+uSun*(.45+.9*smoothstep(.55,1.,h));cov=.85;}
else if(k==6.){float w=(n3(vec3(q.y*2.6+s,s,u*9.))-.5)*m.w*(1.-q.y*q.y),d=abs(q.x-w*1.1);h=exp(-d*d*95.)*1.15+exp(-d*8.)*.42;h*=(1.-u)*mix(1.,.6+.4*hh(floor(u*7.)+s),m.w);
a=smoothstep(.04,.75,h)*(1.-smoothstep(.9,1.,abs(q.x)));o=rmp(c.rgb,h*1.1);cov=.35;}
else if(k==7.){float y=q.y*.5+.5,x=q.x/mix(m.w,1.,y*(1.6-.6*y));if(abs(x)>1.)discard;float t=asin(x)*.7,T=uT;
float H=y*e.x,W=t*e.y*1.5+t,n;
// 깔때기는 감겨 오르는 가는 바람결, 나머지는 타오르는 덩어리
float S=1.-x*x;
if(m.w<.45){float A=W*1.5-H*.95+T*5.5,B=W*.3+H*.3-T*1.2;n=n3(vec3(A*1.1,B*.8,s));float n2=n3(vec3(A*3.1,B*1.5,s+7.)),n5=n3(vec3(A*8.,B*2.4,s+2.));
h=fil(n,.018)*.75+fil(n2,.012)*.45+max(0.,n5-.52)*1.2*n;a=(h*.85+(n*.6+n2*.4)*.34)*(.35+.65*pow(abs(x),1.4));o=rm2(c.rgb,h*1.05)+c.rgb*.18;cov=.3;}
else{n=n3(vec3(W*1.1+H*.9-T*4.2,H*.55-T*1.8,s))*.5+n3(vec3(W*2.6-H*1.3+T*7.,H*1.5-T*3.4,s+7.))*.3+n3(vec3(W*5.6+H*2.4-T*11.,H*2.6-T*5.,s+2.))*.2;
h=(n-.38)*2.6+S*.35-y*.35;a=smoothstep(0.,.75,h);a*=a;o=rm2(c.rgb,h*.95);cov=.22;}
a*=smoothstep(0.,.14,y)*smoothstep(1.,.45,y+(n-.5)*.5)*(1.-pow(abs(x),5.))*min(1.,u*14.)*(1.-smoothstep(.55,1.,u));}
else if(k==8.){if(r>1.)discard;float z=sqrt(1.-r*r),n=n3(vec3(q*2.2,z*2.2+uT*.6+s)),n2=n3(vec3(q*5.5,z*5.5-uT*.9+s)),f=pow(r,5.),v=fil(n,.012)*.8+fil(n2,.01)*.35,p=fract(uT*.55+s)*2.6-.8,w=exp(-pow((e.y-p)*5.,2.));
h=f*.62+v*(.12+f*.6+w*.5)+w*.03;a=clamp(h,0.,1.)*smoothstep(1.,.97,r)*min(1.,u*16.)*(1.-smoothstep(.6,1.,u))*smoothstep(0.,.35,wy);o=rm2(c.rgb,h*1.1);cov=.14;}
else if(k==9.){if(r>1.)discard;float R=m.x*.5,g=atan(q.y,q.x)+(1.-r)*m.w*3.2+uT*m.w*1.5;vec2 d=vec2(cos(g),sin(g))*r*R;
float n=n3(vec3(d*.8,s+uT*.22)),n2=n3(vec3(d*2.3,s-uT*.35)),f=min(1.,u*14.)*(1.-smoothstep(.75,1.,u)),x=(1.-r)*R;
if(m.w<.01){
// 달궈진 땅: 그을린 판이 갈라지고 그 금으로 불빛이 샌다. 뜨거운 자리는 천천히 옮겨 다니고 가장자리에는 가는 테 하나만 둔다
vec2 P=d*1.3+s+(vec2(n3(vec3(d*2.1,s)),n3(vec3(d*2.1+7.,s+3.)))-.5)*.62,I=floor(P),Fr=P-I;float A=8.,B=8.;
for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 G=vec2(float(i),float(j)),O=vec2(hc(I+G),hc(I+G+17.3));float D=length(G+O-Fr);if(D<A){B=A;A=D;}else if(D<B)B=D;}
float e=B-A,ht=smoothstep(.36,.7,n+(1.-r)*.08),ed=smoothstep(1.,.7,r+(n2-.5)*.32),ck=1.-smoothstep(0.,.025+.1*ht*n2,e);
h=((ck*(.05+.95*ht)+(1.-smoothstep(0.,.5,e))*.34*ht*ht+max(0.,n-.66)*1.5)*ed+exp(-abs(x-.1)*26.)*.5)*f;
a=clamp(.55*ed*f+h,0.,1.)*smoothstep(1.,.985,r);o=rm2(c.rgb,h*1.1)*smoothstep(0.,.2,h)+vec3(.016,.012,.012);cov=.92-.5*min(1.,h);}
else{float v=fil(n,.014)*.95+fil(n2,.012)*.5*smoothstep(.35,.7,n),b=exp(-abs(x-.14)*24.)*.85+exp(-abs(x-.42)*34.)*.4+exp(-x*2.2)*.16,pu=exp(-pow((r-fract(uT*.45+s))*7.,2.))*.35;
h=(v*(.35+.5*r+pu)+b+pu*.25)*f;a=clamp(h*.95+.1*(1.-r)*f,0.,1.)*smoothstep(1.,.985,r);o=rm2(c.rgb,h*1.05);cov=.16;}}
else{if(r>1.)discard;float R=m.x*.5,n=n3(vec3(q*R*1.1,s))*.6+n3(vec3(q*R*3.4,s+5.))*.4;h=1.-r+(n-.5)*1.1;a=smoothstep(.08,.6,h)*.8*(1.-smoothstep(.55,1.,u));
float w=n3(vec3(q*R*1.5+3.,s+20.)),w2=n3(vec3(q*R*3.6,s+30.)),g=(fil(w,.012)+fil(w2,.008)*.45)*smoothstep(.05,.7,h)*pow(max(0.,1.-u*2.2),1.6);
o=vec3(.012,.01,.012)+rm2(c.rgb,g*1.1)*g*1.5;a=max(a,clamp(g*1.2,0.,1.));cov=1.-min(1.,g*1.4)*.7;}
a*=c.a;
// 부피가 있는 것은 벽이나 몸과 만나는 자리에서 칼같이 잘리지 않고 스며든다
if(uR.x>0.&&(k<.5||k==2.||k==4.||k==7.||k==8.||(k>10.5&&k<13.5)))a*=clamp((uR.z*uR.w/(uR.w-textureLod(tD,gl_FragCoord.xy*uR.xy,0.).r*(uR.w-uR.z))-vd)/clamp(m.x*.16,.1,.6),0.,1.);
if(a<.003)discard;${END}`,
});
let nd = 0, // 깊이를 읽는 알갱이 수. 없으면 깊이를 뜨지 않는다
  lampK = 0.3; // 등이 알갱이를 비추는 세기
quads.m.onBeforeRender = () => {
  dep.uR.value.x = 0;
  if (nd) G.grabDepth?.();
};
/* 열 아지랑이: 뜨거운 알갱이만 작은 그림에 따로 그려 두면 후처리가 그만큼 뒤의 풍경을 흔든다(post.js). 같은 묶음을 다른 셰이더로 한 번 더 그릴 뿐이다 */
const heat = (G.fxHeat = { scene: new THREE.Scene(), on: false });
{
  const m = new THREE.Mesh(
    quads.g,
    new THREE.ShaderMaterial({
      uniforms: uni,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      vertexShader: `attribute vec4 aP,aQ,aC,aM;varying vec2 q;varying vec3 w;varying float vd,A;
void main(){float k=aP.w,u=aM.y,s=aM.x*.5;q=position.xy;vec3 p=aP.xyz;
A=(k==12.?(1.-u)*min(1.,u*5.):k==11.?max(0.,1.-u*2.5)*1.3:k==2.?(1.-u)*.6:0.)*min(1.,aC.a)*smoothstep(1.,3.,distance(cameraPosition,p));
if(A<.02){gl_Position=vec4(2.,2.,2.,1.);return;}
vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),T=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
// 더운 공기는 불 위로 길게 오른다
p.y+=k==11.?s*.15:k==12.?s:s*1.1;p+=R*q.x*(k==11.?s*1.1:k==12.?s*.7:s*1.4)+T*q.y*(k==11.?s*1.1:k==12.?s*1.5:s*2.);
w=p;vec4 mv=viewMatrix*vec4(p,1.);vd=-mv.z;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `uniform sampler2D tD;uniform vec4 uR;varying vec2 q;varying vec3 w;varying float vd,A;
${LIB}
void main(){float r=dot(q,q);if(r>=1.)discard;
// 더운 공기보다 앞에 있는 것은 흔들리지 않는다
float f=(1.-r)*(1.-r)*A*clamp((uR.z*uR.w/(uR.w-textureLod(tD,gl_FragCoord.xy*uR.xy*4.,0.).r*(uR.w-uR.z))-vd)*1.5,0.,1.);
vec3 p=vec3(w.x*2.3,w.y*1.5-uT*2.6,w.z*2.3);gl_FragColor=vec4((vec2(n3(p),n3(p.zyx+vec3(11.,3.,7.)))-.5)*f*2.6,0.,1.);}`,
    }),
  );
  m.frustumCulled = false;
  heat.scene.add(m);
}
// 활: 고리는 한 바퀴, 베기는 일부. 세로 단 두 줄뿐이라 빈 화소를 거의 칠하지 않는다
const arcs = batch(new THREE.PlaneGeometry(1, 1, 56, 1).translate(0.5, 0.5, 0), ['aP', 'aQ', 'aC', 'aM', 'aW'], AN, {
  vertexShader: `attribute vec4 aP,aQ,aC,aM,aW;varying vec2 v,d;varying float F;flat varying vec4 c,m;flat varying float R;
void main(){v=position.xy;c=aC;m=aM;R=m.x;float full=step(6.2,abs(m.w)),g=(v.x-.5)*m.w,hd=min(1.,m.y*4.2),w=aW.x*mix(pow(max(0.,sin(min(1.,v.x/hd*.94)*3.14159)),.55),1.,full);
d=vec2(sin(g),cos(g));float rr=max(0.,R-w*(1.-v.y));vec3 o=vec3(d*rr,aW.y*v.y*v.y),p=aP.xyz,z=vec3(0.,0.,1.);vec4 r=aQ;p+=o+2.*cross(r.xyz,cross(r.xyz,o)+r.w*o);z+=2.*cross(r.xyz,cross(r.xyz,z)+r.w*z);
// 옆에서 보이는 면은 판으로 드러나지 않게 지우고 날의 빛만 남긴다
F=abs(dot(normalize(cameraPosition-p),z));c.a*=smoothstep(.3,1.3,distance(p,cameraPosition));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader: `varying vec2 v,d;varying float F;flat varying vec4 c,m;flat varying float R;
${LIB}
void main(){float u=m.y,s=m.z*50.,y=clamp(v.y,0.,1.),h,a,f=max(fwidth(v.y),.004),cov; // 가장자리 화소는 y 가 0 밑으로 조금 벗어나고, 음수를 거듭제곱하면 검은 점이 된다
if(abs(m.w)>6.2){float n=n3(vec3(d*(3.+R*1.6),s+y*.7-u*1.5))*.55+n3(vec3(d*(9.+R*4.),s+y*1.6+4.))*.45,e=smoothstep(.8,.955,y)*smoothstep(1.,.965,y),b=pow(y,3.2)*(.12+.95*smoothstep(.42,.8,n));
float k=(1.-u)*(1.-u);h=e*(.55+.75*n)+b*.55;a=clamp(e*(.35+.6*n)+b*.6,0.,1.)*k;cov=.12;}
else{float L=abs(m.w)*R,t=v.x,hd=min(1.,u*4.2),q=clamp(t/hd,0.,1.),er=smoothstep(0.,.55,q+.12-max(0.,u-.2)*1.6);
float n=n3(vec3(t*L*.32-u*.8,y*11.,s))*.5+n3(vec3(t*L*.7,y*27.,s+9.))*.32+n3(vec3(t*L*1.8,y*46.,s+3.))*.18,z=smoothstep(.03,.34,F);
float e=smoothstep(.9-.05*q,.975,y)*smoothstep(1.,.985,y),e2=smoothstep(.02,.0,abs(y-.74-.08*q)-.006)*smoothstep(.45,.7,n),b=pow(y,1.25)*smoothstep(.3,.72,n)*(.35+.65*q);
h=(e*(.75+.65*q)+e2*.5+b*.8)*er;a=clamp((e*(.7+.3*z)+(e2*.5+b*.95+.1*y*q)*z)*er,0.,1.)*step(t,hd)*smoothstep(0.,.05,hd-t+.03)*pow(1.-u,1.3);cov=.22;}
a*=smoothstep(1.,1.-f*1.6,y)*c.a;if(a<.004)discard;vec3 o=rm2(c.rgb,h);${END}`,
});

// 손발 끝을 따라가는 띠도 같은 결로 녹아 사라진다. 꼭짓점 색에 세기가 곱해져 들어온다
export const ribbonMat = () =>
  new THREE.ShaderMaterial({
    ...OPT,
    vertexShader: 'attribute vec3 color;varying vec3 v;varying vec2 t;void main(){v=color;t=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    // t.x 끝(1)에서 안쪽(0), t.y 새것(0)에서 옛것(1): 끝을 따라 가는 심지와 뒤로 흐르는 결
    fragmentShader: `varying vec3 v;varying vec2 t;
${LIB}
void main(){float w=max(v.r,max(v.g,v.b));if(w<.004)discard;float y=clamp(t.x,0.,1.),n=n3(vec3(t.y*3.-uT*3.,y*9.,1.))*.6+n3(vec3(t.y*7.-uT*5.,y*21.,7.))*.4,k=clamp(1.-t.y,0.,1.);
float e=smoothstep(.86,.96,y)*smoothstep(1.,.985,y),b=pow(y,1.5)*smoothstep(.38,.8,n);float h=e*1.1+b*.6,a=clamp(e*.9+b*.6,0.,1.)*k*min(1.,w*1.4);vec3 o=rm2(v/w,h);float cov=.15;${END}`,
  });

// 비와 바람결: 카메라를 따라다니는 상자(box) 안을 도는 가는 줄기 n 개. o 를 옮기면 흐르고 d 는 방향과 길이다. 계산은 모두 그래픽카드가 한다
export function streaks(n, box, w) {
  const g = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(2, 2),
    u = { o: { value: V() }, d: { value: V(0, 1, 0) }, B: { value: V(...box) }, w: { value: w }, a: { value: 0 }, c: { value: new THREE.Color(0xffffff) }, uH: uni.uH };
  g.setAttribute('position', q.attributes.position);
  g.setIndex(q.index);
  g.setAttribute('s', new THREE.InstancedBufferAttribute(new Float32Array(n * 3).map(() => Math.random()), 3));
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      ...OPT,
      uniforms: u,
      vertexShader: `attribute vec3 s;uniform vec3 o,d,B;uniform float w,a,uH;varying vec2 q;varying float A;
void main(){vec3 p=cameraPosition+(fract(s+(o-cameraPosition)/B)-.5)*B,F=cameraPosition-p;float l=length(F),W=max(w,.8*l/(projectionMatrix[1][1]*uH));q=position.xy;
A=a*w/W*smoothstep(.7,2.4,l)*(1.-smoothstep(B.x*.34,B.x*.5,l));p+=normalize(cross(d,F)+1e-4)*q.x*W+d*q.y*(.3+.4*s.y);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform vec3 c;varying vec2 q;varying float A;void main(){float k=A*(1.-q.x*q.x)*(1.-q.y*q.y);gl_FragColor=vec4(c*k,k*.35);}`,
    }),
  );
  m.frustumCulled = m.visible = false;
  m.renderOrder = 4;
  scene.add(m);
  return { m, u, g };
}
export const rv = () => Math.random() * 2 - 1;
const slot = () => ({ p: V(), v: V(), x: V(), q: new THREE.Quaternion(), c: new THREE.Color(), t: 1, life: 1, on: null, far: 0, fl: 0 }),
  pt = Array.from({ length: PN }, slot),
  big = Array.from({ length: BN }, slot),
  arc = Array.from({ length: AN }, slot);
let pi = 0,
  bi = 0,
  ai = 0;
const _e = V(),
  _f = V(),
  _b = V(),
  _c = new THREE.Color(),
  _q = new THREE.Quaternion(),
  _look = V(),
  soft = [], // 짙은 것들. 길이는 지금 겹친 정도이기도 하다
  rest = [],
  FLOW = [2, 7]; // 그림 축이 속도와 다른 종류
const guess = (v, o) =>
  o.fire ? (o.size > 0.13 ? 2 : 1) : o.grow > 1 ? 0 : o.add ? (o.life <= 0.35 && o.size >= 0.4 && v.lengthSq() < 9 ? (o.size >= 0.9 ? 4 : 6) : 1) : o.g ? ((o.a ?? 0.8) > 0.85 ? 3 : 5) : 0;
export function emit(p, v, o) {
  const q = pt[(pi = (pi + 1) % PN)],
    j = 0.7 + Math.random() * 0.6,
    k = (q.k = o.k ?? guess(v, o));
  q.p.copy(p);
  q.v.copy(v);
  q.t = 0;
  q.life = (o.life || 0.6) * (0.7 + Math.random() * 0.6);
  q.size = (o.size || 0.3) * j * (k === 1 ? 0.42 : k === 5 ? 0.5 : k === 2 ? 1.35 : 1);
  if (k === 1) q.size = Math.min(0.09, Math.max(0.02, q.size));
  q.grow = o.grow || (k === 0 ? 0.6 : 0);
  q.g = o.g || 0;
  q.drag = o.drag ?? 2;
  q.a = o.a ?? 0.8;
  q.c.setHex(o.fire ? 0xff8a2a : o.c);
  q.sw = o.swirl ?? (o.grow > 1 ? 0.9 : o.add ? 1.6 : 0);
  q.r = Math.random();
  q.ex = o.ex ?? (k === 6 ? 1 : 0);
  q.fix = o.x ? 1 : 0; // 축을 직접 준 획은 속도를 따라 돌지 않는다
  if (o.x) q.x.copy(o.x);
  else if (k === 6) q.x.set(rv() * 0.5, 1.4, rv() * 0.5);
  q.fl = o.fl ?? 0; // 연기가 스러지는 바닥 높이
  if (k > 10) q.size = o.size * 2 * (0.88 + Math.random() * 0.24);
  else if (k === 0 && have[2] && !o.raw) {
    q.k = K.puff;
    q.size *= 1.55;
    q.a = Math.min(1, q.a * 1.3);
  } else if (k === 2 && have[1] && !o.x && q.size > 0.35) {
    // 분사구처럼 작거나 방향이 정해진 불은 예전 획이 낫다
    q.k = K.fire;
    q.size *= 2.5 * (0.62 + Math.random() ** 2 * 1.15); // 키가 제각각이어야 같은 불길을 줄지어 찍은 것처럼 보이지 않는다(평균은 그대로)
    q.life *= 1.3;
    q.v.multiplyScalar(0.5).setY(q.v.y * 0.3); // 치솟고 너울거리는 것은 그림 안에 있다. 뿌리는 제자리에 둔다
    q.x.copy(UP);
  }
  return q;
}
/* 큰 면 하나. x 는 기둥의 축과 길이 또는 바닥의 법선, on 은 따라다닐 위치 */
export function surface(k, p, o) {
  const q = big[(bi = (bi + 1) % BN)];
  q.k = k;
  q.on = o.on || null;
  q.p.copy(p);
  if (q.on) q.p.sub(q.on);
  q.t = 0;
  q.life = o.life || 0.6;
  q.size = o.size * 2;
  q.grow = o.grow || 0;
  q.a = o.a ?? 1;
  q.c.setHex(o.c);
  q.r = Math.random();
  q.ex = o.ex || 0;
  q.x.copy(o.x || UP);
  if (k > 8) {
    q.q.setFromUnitVectors(FWD, q.x);
    q.p.addScaledVector(q.x, 0.05); // 보도 턱에 묻히지 않게
  }
  return q;
}
// ex 1 이면 그 자리보다 뒤쪽에 그린다: 영웅 몸에서 터지는 빛이 몸을 덮지 않고 윤곽 뒤에서 번진다
export const star = (p, size, c, life = 0.16, ex = 0) => emit(p, _f.set(0, 0, 0), { k: 4, c, size: size * 2, life, drag: 0, a: CALM ? 0.45 : 1, swirl: 0, ex });
// 보는 쪽에서 볼 때 p 의 m 미터 뒤. 영웅 자리에 서는 기둥과 불덩이는 여기에 세워 몸 앞을 비운다. 눈이 그 자리에 있으면(1인칭) 그대로 둔다
export function rear(p, m = 0.7) {
  const x = p.x - camera.position.x,
    z = p.z - camera.position.z,
    l = Math.hypot(x, z);
  return l > 0.8 ? V(p.x + (x / l) * m, p.y, p.z + (z / l) * m) : V(p.x, p.y, p.z);
}
export const mark = (p, size, c, n = UP, life = 3.6) => surface(K.mark, _f.copy(p).addScaledVector(n, 0.03), { size, c, x: n, life });
// 두 점을 잇는 획. w 폭, ex 1 이면 번개처럼 떨린다
export const line = (a, b, w, c, life = 0.18, ex = 0, al = 1) =>
  emit(_f.addVectors(a, b).multiplyScalar(0.5), _e.set(0, 0, 0), { k: 6, x: V().subVectors(b, a), c, size: w, life, ex, drag: 0, a: al, swirl: 0 });

export function burst(p, n, o) {
  for (let i = 0; i < n; i++)
    emit(
      p,
      _e
        .set(rv(), rv(), rv())
        .normalize()
        .multiplyScalar((o.sp || 5) * (0.3 + Math.random() * 0.7)),
      o,
    );
}
// 연기와 불이 스러질 바닥. 지붕 위에서도 칼같이 잘리지 않는다
const _g = V(),
  under = (p) => floorBelow(_g.copy(p).setY(p.y + HH));
export function dust(p, n, sp, size, c = 0xd9c2b4) {
  const m = Math.min(n, 26),
    fine = have[2],
    fl = under(p);
  size *= 1 + (n - m) * 0.012;
  if (have[3] && n >= 9 && p.y - fl < 1.2) emit(rear(_f.copy(p).setY(Math.max(fl, p.y - 0.2)), 0.8), _e.set(0, 0, 0), { k: K.wave, c, size: 0.35 + size * 0.7 + sp * 0.16, life: 0.75 + sp * 0.03, a: 0.8, drag: 0, fl: fl - 0.3 });
  for (let i = 0; i < m; i++) {
    const a = Math.random() * 2 * PI,
      k = sp * (0.4 + Math.random() * 0.6);
    _f.copy(p);
    _f.x += sin(a) * 0.3;
    _f.z += cos(a) * 0.3;
    // 구운 먼지는 한 장이 진하므로 셋에 하나만 뿌린다
    if (!fine || i % 3 === 0) emit(_f, _e.set(sin(a) * k, Math.random() * sp * 0.25 + 0.3, cos(a) * k), { c, size: size * (fine ? 1.4 : 1.25), life: fine ? 1.15 : 0.95, grow: fine ? 1.8 : 2.4, drag: 3.2, a: fine ? 0.46 : 0.5, fl });
    if (i % 2) emit(_f, _e.set(sin(a) * k * 1.5, Math.random() * sp * 0.5 + 0.6, cos(a) * k * 1.5), { c: i % 4 > 1 ? 0x9a8a82 : c, size: 0.07, life: 0.7, g: 9, drag: 1.4, a: 0.95 });
  }
}
/* 활 면. q 면의 회전, r 반지름, w 띠 폭, arc 벌어진 각(음수는 반대로 휘두름), v 날아가는 속도 */
export function band(p, o) {
  const q = arc[(ai = (ai + 1) % AN)];
  q.p.copy(p);
  if (o.v) q.v.copy(o.v);
  else q.v.set(0, 0, 0);
  q.q.copy(o.q);
  q.t = -(o.wait || 0);
  q.life = o.life || 0.4;
  q.size = o.r;
  q.w = o.w;
  q.up = o.up || 0;
  q.arc = o.arc || 6.2832;
  q.grow = o.grow ?? 0;
  q.a = o.a ?? 1;
  q.c.setHex(o.c);
  q.r = Math.random();
  q.on = o.on || null;
  if (q.on) q.p.sub(q.on);
  return q;
}
export function ring(p, n, size, life, c, wait = 0) {
  _q.setFromUnitVectors(FWD, n);
  return band(_f.copy(p).addScaledVector(n, 0.05), { q: _q, r: size, w: Math.min(size * 0.42, 2), up: Math.min(size * 0.1, 0.7), life: life * 1.15, c, grow: 1, wait });
}
/* 초승달 베기. f 앞, roll 면의 기울기(0 수평, π/2 수직), arc 양수는 왼쪽에서 오른쪽 */
const _X = V(),
  _Y = V(),
  _Z = V(),
  _r = new THREE.Quaternion(),
  _M = new THREE.Matrix4();
export function slash(p, f, o) {
  _Y.copy(f).normalize();
  _Z.copy(Math.abs(_Y.y) > 0.98 ? FWD : UP);
  _X.crossVectors(_Y, _Z).normalize();
  _Z.crossVectors(_X, _Y);
  const roll = o.roll || 0;
  _q.setFromRotationMatrix(_M.makeBasis(_X, _Y, _Z)).multiply(_r.setFromAxisAngle(_e.set(0, 1, 0), roll));
  const flat = Math.abs(roll) < 0.4,
    tilt = flat ? 0.3 : 0.62;
  _q.multiply(_r.setFromAxisAngle(_e.set(1, 0, 0), tilt)); // 뒤에서 봐도 칼날 면이 보이게 눕힌다
  if (flat) p = _f.copy(p).setY(p.y - o.r * 0.24); // 들린 앞쪽이 손 높이에 오게
  return band(p, { w: o.r * 0.42, up: o.r * 0.06, life: 0.34, ...o, q: _q });
}
// 조금 뒤에 이어질 여운
let later = [];
export const after = (t, f) => later.push({ t, f });
// 싸움이 끊기면 남은 여운과 큰 면을 모두 지운다
export function clearFx() {
  later.length = 0;
  for (const q of [...big, ...arc]) q.t = q.life;
}

// 화면을 약하게 일그러뜨리는 충격파. 후처리(post.js)가 읽는다: p 중심, r 반지름, a 세기
const warp = (G.warp = { p: V(), r: 0, a: 0, t: 1, life: 1, size: 0, k: 0 });
export function bend(p, size, k = 1, life = 0.5) {
  if (CALM) return;
  Object.assign(warp, { t: 0, life, size, k });
  warp.p.copy(p);
}

export function updateParticles(dt) {
  for (const o of later) if ((o.t -= dt) <= 0) o.f();
  if (later.length) later = later.filter((o) => o.t > 0);
  warp.t += dt;
  const w = Math.min(1, warp.t / warp.life);
  warp.r = warp.size * (1 - (1 - w) ** 3);
  warp.a = warp.k * (1 - w) ** 1.5;
  spot.I = spot.I < 0.05 ? 0 : spot.I * Math.exp(-10 * dt);
  spot.idle = spot.hit ? 0 : spot.idle + dt;
  spot.run = spot.idle < 0.1 ? spot.run + dt : 0;
  spot.hit = false;
  hot.length = nd = 0;
  uni.uM.value = gfx() < 2 ? 0 : 1;
  uni.uH.value = renderer.domElement.height * 0.5;
  uni.uT.value = (uni.uT.value + dt) % 600;
  uni.uSun.value.copy(sun.color).multiplyScalar(sun.intensity * 0.28);
  uni.uSky.value.copy(hemi.color).lerp(hemi.groundColor, 0.3).multiplyScalar(hemi.intensity * 0.3).add(_c.setScalar(0.02));
  uni.uLc.value.copy(lamp.color).multiplyScalar(lamp.intensity * lampK);
  if (!asked) loadSheets();
  camera.getWorldDirection(_look);
  soft.length = rest.length = 0;
  const A = quads.a,
    E = camera.position;
  let n = 0;
  const put = (q, u) => {
    const i = n++ * 16,
      f = q.k > 8 && q.k < 11;
    A[i] = q.p.x;
    A[i + 1] = q.p.y;
    A[i + 2] = q.p.z;
    if (q.on) {
      A[i] += q.on.x;
      A[i + 1] += q.on.y;
      A[i + 2] += q.on.z;
    }
    A[i + 3] = q.k;
    if (q.k < 1 || q.k === 2 || q.k === 4 || q.k === 7 || q.k === 8 || (q.k > 10 && q.k < 14)) nd++;
    A[i + 4] = f ? q.q.x : q.x.x;
    A[i + 5] = f ? q.q.y : q.x.y;
    A[i + 6] = f ? q.q.z : q.x.z;
    A[i + 7] = f ? q.q.w : q.fl || 0;
    A[i + 8] = q.c.r;
    A[i + 9] = q.c.g;
    A[i + 10] = q.c.b;
    A[i + 11] = q.a;
    A[i + 12] = q.size * (1 + q.grow * u);
    A[i + 13] = u;
    A[i + 14] = q.r;
    A[i + 15] = q.k === 3 ? q.t * (6 + q.r * 9) : q.k === K.fire ? q.t * (26 + q.r * 12) : q.ex;
  };
  for (const q of big) if (q.t < q.life) put(q, Math.min(1, (q.t += dt) / q.life));
  for (const q of pt) {
    if (q.t >= q.life) continue;
    q.t += dt;
    const v = q.v;
    v.multiplyScalar(Math.exp(-q.drag * dt));
    v.y -= q.g * dt;
    if (q.sw) {
      const w = q.r * 6.3 + q.t * 7 + q.p.y * 2.2;
      v.x += sin(w) * q.sw * dt;
      v.z += cos(w * 1.13) * q.sw * dt;
    }
    q.p.addScaledVector(v, dt);
    if ((q.k === 1 || q.k === 3) && q.g && q.p.y < 0.03 && v.y < 0) {
      // 불똥과 조각은 길에서 한 번 튄다
      q.p.y = 0.03;
      v.y *= -0.35;
      v.x *= 0.6;
      v.z *= 0.6;
    }
    if (!q.fix) {
      if (q.k === 1 || q.k === 5) q.x.copy(v).multiplyScalar(q.k === 1 ? 0.05 : 0.034);
      else if (q.k === FLOW[0] || q.k === K.fire) q.x.set(v.x * 0.16, 1, v.z * 0.16);
    }
    if (q.t <= 0) continue;
    if ((q.k === 2 || q.k === 11 || q.k === 12) && q.a > 0) {
      const h = heatOf(q);
      // 가까운 불, 그리고 지금 비추고 있는 불을 먼저 친다(두 불 사이를 오가며 깜빡이지 않게)
      if (h > 0.02) hot.push(q), (q.w = ((h * q.a * q.size * q.size) / (1 + E.distanceToSquared(q.p) * 0.004)) * (glow.I && q.p.distanceToSquared(glow.p) < 36 ? 1.6 : 1));
    }
    if (q.k === 0 || q.k > 10) {
      q.far = (q.p.x - E.x) * _look.x + (q.p.y - E.y) * _look.y + (q.p.z - E.z) * _look.z - (q.k === 12 ? 0.6 : 0);
      soft.push(q);
    } else rest.push(q);
  }
  // 짙은 연기와 불은 먼 것부터, 빛나는 잔 알갱이는 그 위에
  soft.sort((a, b) => b.far - a.far);
  for (const q of soft) put(q, Math.min(1, q.t / q.life));
  for (const q of rest) put(q, Math.min(1, q.t / q.life));
  quads.up(n);
  // 가장 뜨거운 불 둘레의 무게중심에 등을 둔다. 불이 타는 동안 둘레가 함께 밝고, 알갱이가 나고 지는 대로 일렁인다
  let top = null,
    I = 0;
  for (const q of hot) if (!top || q.w > top.w) top = q;
  if (top) {
    let W = 0;
    _f.set(0, 0, 0);
    for (const q of hot)
      if (q.p.distanceToSquared(top.p) < 36) {
        _f.addScaledVector(q.p, q.w);
        W += q.w;
      }
    _f.multiplyScalar(1 / W);
    if (top.k !== 11) _f.y += top.size * 0.2; // 불길은 뿌리가 바닥이다
    if (glow.I && glow.p.distanceToSquared(_f) > 36) glow.I = 0; // 다른 불로 옮겨 갈 때는 꺼졌다 켜진다
    if (glow.I) glow.p.lerp(_f, 1 - Math.exp(-12 * dt));
    else glow.p.copy(_f);
    glow.c.copy(top.c);
    glow.d = Math.min(40, 6 + top.size * 4);
    I = 13 * top.size * Math.sqrt(heatOf(top) * Math.min(1, top.a)) * (E.distanceToSquared(_f) < 4 ? 0.25 : 1);
  }
  glow.I += (I - glow.I) * (1 - Math.exp(-(I > glow.I ? 40 : 8) * dt));
  if (glow.I < 0.05) glow.I = 0;
  heat.on = !CALM && hot.length > 0;
  // 매 장면 켜 두는 빛(서커스의 연출 조명, 대화의 얼굴 보조광, 장판)은 부르는 쪽이 쥐고 있다. 타는 불이 그 자리를 빼앗으면 장면의 빛이 두 자리를 오가며 깜박인다.
  // 쥔 빛이 약하고 바로 곁에서 불이 타면 자리는 그대로 두고 불의 밝기까지만 끌어올린다(lift). 아무도 쥐지 않았을 때는 눈에 더 밝게 보이는 쪽이 등을 갖는다
  const held = spot.run > 0.25,
    g = !held && glow.I / (1 + E.distanceToSquared(glow.p) / 150) > spot.I ? glow : spot,
    lift = held && spot.I < 12 && glow.I > spot.I ? Math.max(0, Math.min(1, 1.6 - spot.p.distanceToSquared(glow.p) / 64)) : 0;
  lamp.position.copy(g.p);
  lamp.color.copy(g.c);
  if (lift) lamp.color.lerp(glow.c, lift * (1 - spot.I / glow.I));
  lamp.intensity = g.I + (glow.I - g.I) * lift;
  lamp.distance = g.d + Math.max(0, glow.d - g.d) * lift;
  lampK = g === glow ? 0.1 : 0.3 - 0.2 * lift * (1 - spot.I / Math.max(spot.I, glow.I, 1e-3)); // 제 불빛에 연기가 온통 주황으로 물들지 않게
  const B = arcs.a;
  n = 0;
  for (const q of arc) {
    if (q.t >= q.life) continue;
    q.t += dt;
    if (q.t <= 0) continue;
    const u = Math.min(1, q.t / q.life),
      i = n++ * 20;
    q.p.addScaledVector(q.v, dt);
    B[i] = q.p.x + (q.on?.x || 0);
    B[i + 1] = q.p.y + (q.on?.y || 0);
    B[i + 2] = q.p.z + (q.on?.z || 0);
    B[i + 3] = 0;
    B[i + 4] = q.q.x;
    B[i + 5] = q.q.y;
    B[i + 6] = q.q.z;
    B[i + 7] = q.q.w;
    B[i + 8] = q.c.r;
    B[i + 9] = q.c.g;
    B[i + 10] = q.c.b;
    B[i + 11] = q.a;
    const e = 1 - (1 - u) ** 3;
    B[i + 12] = q.size * (q.grow > 0 ? 0.12 + 0.88 * e : q.grow < 0 ? 1 - 0.85 * u * u : 0.92 + 0.12 * e); // 퍼지는 고리, 모여드는 고리, 제자리 베기
    B[i + 13] = q.grow < 0 ? 0.55 * (1 - u) : u;
    B[i + 14] = q.r;
    B[i + 15] = q.arc;
    B[i + 16] = q.w * (q.grow > 0 ? 0.35 + 0.65 * e : 1);
    B[i + 17] = q.up;
  }
  arcs.up(n);
}

/* 불똥: 속도 방향으로 늘어난 가는 획 */
export function spark(p, n, sp, dir, c = 0xffb45a) {
  for (let i = 0; i < n; i++) {
    _e.set(rv(), Math.random() * 1.2, rv()).multiplyScalar(sp * (0.4 + Math.random()));
    if (dir) _e.addScaledVector(dir, 0.25);
    emit(p, _e, { k: 1, c, size: 0.07, life: 0.5, g: 16, drag: 0.6, a: 1, swirl: 0 });
  }
}
/* 순간 조명. 약한 빛은 가까이만 비춰 길 전체가 물들지 않게 한다 */
export function flash(p, c, k, near = 0.15) {
  // 1인칭에서 손이 하얗게 타지 않게 눈앞의 빛은 near 배로 줄인다
  const I = k * 60 * Math.min(1, 0.3 + k * 0.15) * (camera.position.distanceToSquared(p) < 4 ? near : 1);
  spot.hit = true;
  if (I < spot.I) return;
  spot.p.copy(p).y += 0.8;
  spot.c.set(c);
  spot.d = Math.min(60, 7 + k * 8);
  spot.I = I;
}
/* 폭발 한 번. R 불덩이 반지름. 번쩍임 → 불덩이 → 파편과 불티 → 검은 연기 → 바닥 그을음. c 를 바꾸면 그 색의 힘이 터진다 */
export function blast(p, R, c = 0xff8a2a, ex = 0) {
  const fl = under(p),
    big = R > 2.4,
    hot = c === 0xff8a2a ? 0xffe2b0 : c,
    life = Math.min(2.3, 0.5 + R * 0.55); // 손끝에서 터지는 작은 것은 금세 걷혀 싸움을 가리지 않는다
  p = _b.copy(p);
  star(p, R * 0.8, hot, 0.11, ex); // ex 1: 번쩍임을 그 자리 뒤에 그린다
  if (!have[0]) {
    // 그림이 없으면 예전처럼 불꽃 여럿과 연기로 때운다
    for (let i = 0; i < 8 + R * 4; i++) emit(p, _e.set(rv(), 0.4 + Math.random(), rv()).multiplyScalar(R * 1.6), { k: 2, c, size: R * 0.45, life: 0.55, grow: 0.45, drag: 1.8, a: 0.85, swirl: 1.6 });
    return smokeUp(p, 3 + R, 0x2a2628, R * 0.5);
  }
  emit(p, _e.set(0, 0.25 + R * 0.08, 0), { k: K.boom, c, size: R * 1.25, life, drag: 1, a: 1, fl });
  // 큰 폭발은 곁에서 조금 늦게 한 번씩 더 터진다
  for (let i = 0; i < (big ? (gfx() < 2 || soft.length > 45 ? 1 : 3) : 0); i++) {
    const a = i * 2.1 + Math.random() * 2;
    emit(_f.set(p.x + sin(a) * R * 0.42, p.y + R * (0.05 + Math.random() * 0.45), p.z + cos(a) * R * 0.42), _e.set(sin(a) * R * 0.25, 0.3 + R * 0.12, cos(a) * R * 0.25), { k: K.boom, c, size: R * (0.6 + Math.random() * 0.3), life: life * 0.85, drag: 1.4, a: 1, fl }).t = -0.03 - i * 0.05;
  }
  for (let i = 0, n = Math.min(26, 5 + R * 4); i < n; i++) emit(p, _e.set(rv(), Math.random() * 1.1, rv()).multiplyScalar(R * (2.4 + Math.random() * 3)), { k: 1, c: i % 3 ? c : hot, size: 0.07, life: 0.55 + R * 0.09, g: 9, drag: 1.5, a: 1, swirl: 2 });
  for (let i = 0; i < Math.min(9, R * 2.2); i++) emit(p, _e.set(rv(), 0.2 + Math.random() * 0.9, rv()).setLength(R * (3.6 + Math.random() * 2)), { k: 3, c: 0x3a322e, size: 0.07 + R * 0.025, life: 1.1, g: 13, drag: 0.6, a: 1, swirl: 0 }).t = -0.16; // 불덩이 밖에서부터 보인다
  // 불덩이가 걷힌 자리에 천천히 떠오르다 꺼지는 잿불
  for (let i = 0, n = Math.min(14, 3 + R * 3); i < n; i++)
    emit(_f.set(p.x + rv() * R * 0.5, p.y + Math.random() * R * 0.6, p.z + rv() * R * 0.5), _e.set(rv() * 0.8, 0.8 + Math.random() * 1.6, rv() * 0.8), { k: 1, c, size: 0.05, life: 1.3 + R * 0.25, g: -0.6, drag: 1.2, a: 1, swirl: 5 }).t = -0.2 - Math.random() * 0.3;
  if (R > 1.2 && p.y - fl < R * 0.7) mark(_g.set(p.x, fl + 0.03, p.z), R * 0.85, c === 0xff8a2a ? 0x8a2c08 : c, UP, 3 + R * 0.5);
  if (big && warp.t > 0.3) bend(p, R * 2.2, Math.min(1.2, 0.35 + R * 0.1), 0.55);
}
let lastT = -9,
  lastR = 0;
const lastP = V();
export function fire(p, n, sp, size = 0.5, up = 2.5) {
  // 여럿을 한꺼번에 뿌리는 것은 폭발, 하나둘씩 이어 뿌리는 것은 타오르는 불길이다
  if (have[0] && n >= 5) {
    // 떨어지는 우두머리처럼 매 장면 부르면 폭발 하나 뒤로 불꼬리만 잇는다
    const R = sp * 0.35 + size * 1.1,
      gap = Math.abs(uni.uT.value - lastT),
      on = R === lastR && gap < 0.12 && lastP.distanceTo(p) < R * (gap ? 3 : 0.5);
    lastT = uni.uT.value;
    lastR = R;
    lastP.copy(p);
    if (!on) return blast(p, R);
    n = 3;
  }
  const fl = under(p) - 0.15;
  for (let i = 0; i < n; i++) {
    if (!(soft.length > 30 && i % 2 === 0 && Math.random() < 0.5)) emit(p, _e.set(rv() * sp, up * (0.5 + Math.random()), rv() * sp), { k: 2, c: 0xff8a2a, size, life: have[1] ? 0.75 : 0.55, grow: have[1] ? 0.25 : 0.45, drag: 1.8, a: 0.85, swirl: have[1] ? 0.5 : 1.6, fl });
    if (i % 2 || (have[1] && Math.random() < 0.4)) emit(p, _e.set(rv() * sp * 1.4, up * (1 + Math.random()), rv() * sp * 1.4), { k: 1, c: 0xff7a22, size: 0.05, life: 0.8, drag: 1.2, a: 1, swirl: 6 }); // 불티
  }
}
export function smokeUp(p, n, c = 0x4a4650, size = 0.8) {
  const s = have[2],
    fl = under(p) - 0.2,
    m = s ? Math.ceil(n * (soft.length > 45 ? 0.22 : 0.34)) : n; // 구운 연기는 한 장이 진해 셋에 하나면 된다
  for (let i = 0; i < m; i++) emit(p, _e.set(rv() * 0.8 * (s ? size : 1), 1 + Math.random() * 1.4, rv() * 0.8 * (s ? size : 1)), { k: 0, c, size: size * (s ? 1.5 : 1.2), life: s ? 2.1 : 1.8, grow: s ? 1.1 : 2.2, drag: 1, a: s ? 0.78 : 0.5, swirl: 0.9, fl });
}
/* 젖은 길에서 바퀴가 끌고 가는 물안개와 튀는 물방울. p 바퀴 뒤의 길바닥, v 탈것의 속도, k 세기(0~1).
   바퀴가 던진 물은 탈것을 잠깐 따라가다 길 위에 남으므로 바퀴 바로 뒤가 짙고 뒤로 길게 끌린다. 안개는 길바닥에서 스러지지 않게 바닥 높이를 길 아래로 둔다 */
export function spray(p, v, k, dt) {
  const sp = Math.hypot(v.x, v.z); // 빠를수록 자주 낸다(같은 거리마다 하나쯤): 그러지 않으면 빠른 오토바이 뒤에서는 드문드문 흩어져 보이지 않는다
  if (Math.random() < dt * (6 + sp * 0.9) * k) emit(_b.copy(p).setY(p.y + 0.2), _e.set(v.x * 0.45 + rv() * 0.4, 0.6 + k * Math.random(), v.z * 0.45 + rv() * 0.4), { k: 0, raw: 1, c: 0xe2eaef, size: 0.43 + 0.25 * k, life: 0.7, grow: 1.2, drag: 2.2, a: 0.4, swirl: 0.4, fl: p.y - 0.3 }); // 잘고 옅게 자주: 크고 짙으면 차가 연기를 뿜는 것처럼, 드물면 연기 뭉치가 줄지어 놓인 것처럼 보였다. 구운 연기 그림(raw 없이)은 누런 흙먼지처럼 보여 쓰지 않는다
  for (let n = dt * (14 + sp * 2.4) * k; Math.random() < n; n--) emit(p, _e.set(v.x * 0.4 + rv() * 0.7, 1 + Math.random() * 2.8 * k, v.z * 0.4 + rv() * 0.7), { k: 5, c: 0xdfeaf0, size: 0.06, life: 0.4, g: 11, drag: 0.5, a: 0.8 }); // 물방울은 잘고 많게(크고 드물면 나뭇잎이 날리는 것처럼 보였다)
}
export const drops = () => pt.filter((q) => q.t < q.life && q.k === 5).length; // 점검용: 살아 있는 물방울 수
export const live = (k) => (k < 0 ? arc : pt).filter((q) => q.t < q.life && (k < 0 || q.k === k)); // 점검용: 살아 있는 알갱이(종류 k). k 가 음수면 고리와 활 면
/* 물보라. p 수면, R 퍼지는 반지름 */
export function splash(p, R, c = 0xcbe4ee) {
  p = _b.copy(p);
  if (have[4]) {
    emit(p, _e.set(0, 0, 0), { k: K.splash, c, size: R * 1.25, life: 0.85 + R * 0.16, drag: 0, a: Math.max(0.6, 1.05 - R * 0.1), fl: p.y - 0.4 });
    emit(p, _e.set(0, 0.6, 0), { k: 0, c, size: R * 0.9, life: 1.3, grow: 1.6, drag: 1, a: 0.28, fl: p.y - 0.3 });
  }
  for (let i = 0; i < (have[4] ? 10 : 26); i++) emit(p, _e.set(rv() * 1.6 * R, (1.6 + Math.random() * 2.6) * R, rv() * 1.6 * R), { k: 5, c: i % 3 ? c : 0xffffff, size: 0.12 + R * 0.05, life: 0.8 + R * 0.12, g: 13, drag: 0.4, a: 0.8 });
}
