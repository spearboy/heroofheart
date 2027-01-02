// 이야기 장면의 실내 무대: 천막 밑 얼음 창고(cellar)와 구덩이(pit), 네크로스의 서재(study), 경찰청장실(office), 다섯 사람의 아지트(den).
// 플레이어가 닿지 못하는 먼바다에 한 번에 하나만 선다. 꺼져 있을 때는 scene 에 없어 장면 밖의 프레임 비용이 없다.
// 도형과 빛은 tools/props/rooms.py 가 블렌더로 굽는다(assets/room_*.glb). 되풀이 재질과 그림은 assets/rooms.glb 한 장을 다섯 무대가 함께 쓴다.
// 빛 그림의 세 칸은 등 무리 셋이다: 여기서 무리마다 색과 세기를 곱해 불빛이 흔들리고 맥박친다. 도형은 통째로 한 덩어리라 그리기 호출은 몇 번뿐이다
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { G, PI, V, clamp, sin } from './core.js';
import { EDGE } from './city.js';
import { emit } from './fx.js';
import { bytes } from './models.js';
import { NOISE, PUD, U } from './surface.js';
import { loadStory, storyProp } from './storyProps.js';
import { night } from './time.js';
import { Q, SUN, camera, hemi, onGfx, renderer, rim, scene, sun, warm } from './view.js';

export const ROOM = V(EDGE + 330, 1, -420), // 무대 한가운데. 장면 동안 세계의 중심(G.taleP)이 된다
  IN = (x, y, z) => V(ROOM.x + x, y, ROOM.z + z); // 무대 좌표(x 오른쪽, y 위, z 카메라 쪽, 바닥 y 0) → 세계 좌표

const S5 = (u) => ((u = clamp(u, 0, 1)), u * u * u * (u * (u * 6 - 15) + 10)); // acting.js 의 것과 같은 완만한 곡선

/* ───── 무대마다의 등 ─────
   L: 등 무리 셋 [색, 세기, 등 자리, 등의 크기]. 첫째가 배우를 비추는 주된 등이다(굽는 등의 세기와 자리는 tools/props/roomset.py 의 *_lamps 와 같다)
   key: 배우가 받는 주된 빛 [세기, 가장 가까운 거리], hemi: 그늘의 빛 [위, 아래, 세기], rim: 등 뒤의 빛 [색, 세기], face: 얼굴을 밝히는 빛의 색
   wet: 바닥이 비치는 정도(post.js 가 길의 물웅덩이처럼 비춘다), amb: 방의 소리(ambience.js) */
const SET = {
  cellar: {
    size: [4.5, 3.5],
    L: [[0xffcf96, 2.5, [-0.02, 2.31, 0], 0.05], [0xffa04a, 1.5, [-3.8, 3, -2.7], 0.6], [0x7fa3cc, 0.15, [2, 2.9, 3], 2]],
    key: [6.6, 0.9, 0.42, 0xffd6a4], hemi: [0x8a8a8c, 0x5a4a3c, 0.7], rim: [0xff9a52, 0.9], face: 0xffdcb0, wet: 1, pud: [[-0.95, 0.75, 0.75], [2.1, 0.35, 0.6], [3.2, 1.5, 0.6], [-2.2, -1.5, 0.5], [0.5, 2.5, 0.55]],
    build: (R) => loadStory().then(() => { const o = storyProp('sbomb'); o.position.set(0.9, 0.602, -0.9); o.rotation.y = 0.12; R.root.add(o); }), // 시계 달린 기폭 장치
    amb: { house: 0.16, fair: 0.1 }, // 천막의 말소리와 음악이 문틈으로 샌다
    tick: (R, f, T, t) => {
      // 전구가 조금 흔들린다. 줄이 짧아 눈에 잘 띄지 않으므로 벽에 지는 빛은 몇 배로 흔든다
      const a = (0.045 + 0.3 * Math.min(1, R.kick)) * sin(t * 2.5),
        b = (0.03 + 0.2 * Math.min(1, R.kick)) * sin(t * 2.2 + 1.3);
      R.live.bulb?.rotation.set(b, 0, a);
      R.live.lid?.rotation.set(R.lid < 0 ? 0 : -1.15 * S5((t - R.lid - 0.7) / 1.3), 0, 0);
      R.u.uP.value[0].set(ROOM.x - 0.02 + a * 1.3, 2.31, ROOM.z - b * 1.3, 0.05);
      f[0] = 0.97 + 0.03 * sin(t * 31) * sin(t * 7.3) - (R.kick > 0.25 && sin(t * 41) * sin(t * 17) > 0.45 ? 0.55 * Math.min(1, R.kick) : 0);
      f[1] = 0.86 + 0.14 * sin(t * 1.9) * sin(t * 3.1 + 1); // 문 너머에서 사람들이 오간다
    },
  },
  study: {
    size: [4, 3],
    win: [2, 40],
    L: [[0xffa25a, 9, [-3.45, 0.55, 0], 0.5], [0xffd9ac, 13, [2.14, 1.03, -1.4], 0.06], [0x8fb0e6, 5, [1.75, 1.9, -3.6], 1.3]],
    far: [3.6, 6.4, 0.34], // 난로 불빛이 닿는 거리 [줄기 시작하는 곳 m, 다 준 곳 m, 남는 몫]. 맞은편 벽까지 고르게 밝으면 밤 서재로 보이지 않는다
    key: [8.5, 1.1, 0.2, 0xffbd86], hemi: [0x6a7078, 0x6a4a34, 0.75], rim: [0x9ab4e8, 1.1], face: 0xffbf88, amb: { fire: 0.2 },
    build: (R) => {
      R.fire = fire(R, -3.74, 0.1, 0, 0.66, 0.62, 1.2);
      pane(R, 1.75, 1.75, -3.24, 2.5, 2.4);
      motes(R, [-3.4, 0.2, -2], [1.5, 2.6, 2], 0xff9a50, 0.1, 60);
    },
    tick: (R, f, T, t) => ((f[0] = flick(t)), (f[2] = 1 + T.flash * 9)),
  },
  office: {
    size: [4, 3],
    win: [1, 3.1], // 창으로 빛이 드는 무리와 낮의 세기
    blind: -3.06, // 블라인드가 선 z
    L: [[0xc9dcea, 3, [0, 3.02, 0.5], 0.5], [0xffb25e, 3, [1.9, 3.3, -6.2], 0.3], [0xffe0ac, 9, [-0.62, 1.13, -1.2], 0.07]],
    key: [6.5, 1.2, 0.42, 0xdbe8f2], hemi: [0x93a0a8, 0x5c6260, 0.75], rim: [0xffb870, 1.1], face: 0xdfe8ee, amb: { vent: 0.07 },
    build: (R) => (pane(R, 0, 1.8, -3.24, 3.2, 1.7), motes(R, [-2, 0.3, -2.6], [2, 2.6, 1], 0xffc890, 0.05, 60)),
    tick: (R, f, T, t) => ((f[0] = 1 - (sin(t * 61) * sin(t * 1.3) > 0.985 ? 0.25 : 0)), (f[1] = 1 + T.flash * 3)), // 천장 등이 드물게 깜박인다
  },
  den: {
    size: [6, 4.5],
    win: [2, 9],
    L: [[0xffc88c, 2.1, [0, 2.02, 0], 0.2], [0xffc08e, 4.7, [4.6, 0.62, -2.0], 0.3], [0x8fabd6, 3, [0, 4.4, -2], 1.2]],
    key: [6.5, 0.9, 0.42, 0xffd3a0], hemi: [0x66727f, 0x5c4430, 0.65], rim: [0xffa05a, 0.9], face: 0xffcd9c, amb: { fire: 0.1 },
    build: (R) => (pane(R, 0, 4.06, -1.96, 2.2, 1.45, 1, 1.33), cone(R, 0, 2.02, 0, 0.2, 1.5, 1.25, 0xffb468, 0.05), motes(R, [-1.6, 0.8, -1.2], [1.6, 2.1, 1.2], 0xffb870, 0.2, 80)),
    tick: (R, f, T, t) => {
      const a = 0.02 * sin(t * 1.7),
        b = 0.016 * sin(t * 1.5 + 2);
      R.live.lamp?.rotation.set(b, 0, a);
      R.u.uP.value[0].set(ROOM.x + a * 1.4, 2.02, ROOM.z - b * 1.4, 0.2);
      f[1] = 0.55 + 0.45 * flick(t * 0.8); // 난로만 일렁이고 줄전구는 거의 그대로다
      f[2] = 1 + T.flash * 9;
    },
  },
  pit: {
    size: [4.5, 3.5],
    L: [[0xffdcb0, 2.2, [-2.05, 1.72, -2.3], 0.12], [0x8a4cff, 2.6, [0, -0.5, -0.8], 0.5], [0x7fa3cc, 0.2, [2, 2.9, 3], 2]],
    key: [6.5, 1.3, 0.35, 0xffe0b8], hemi: [0x76767c, 0x3a3240, 0.6], rim: [0x8a50ff, 1.2], face: 0xffdcb8, up: 0x7a34ff, wet: 0.6, pud: [[2.9, 1.5, 0.6]],
    build: (R) => motes(R, [-1.1, -1, -1.9], [1.1, 1.9, 0.3], 0x9a5cff, 0.5, 90),
    tick: (R, f, T, t) => {
      // 심장처럼 느리게 두 번씩 뛴다. beat() 를 부르면 한 번 세게 뛴다
      const q = t % 4.2,
        p = Math.exp(-(((q - 0.3) / 0.16) ** 2)) + 0.6 * Math.exp(-(((q - 0.78) / 0.22) ** 2));
      f[0] = 1 - 0.55 * Math.min(1, R.pulse);
      f[1] = 0.3 + 0.55 * p + 3.4 * R.pulse;
      R.u.uV.value = 0.12 + 0.6 * p + 3.5 * R.pulse;
    },
  },
};

/* ───── 불, 비 내리는 창, 떠다니는 먼지, 빛기둥 ───── */
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  VP = 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  air = (frag, u, vert = VP) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag + END, uniforms: { uT: U.uT, uN: U.uN, ...u }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }),
  put = (R, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    R.root.add(m);
    return m;
  },
  FIRE = `varying vec2 v;uniform float uT,uK;${NOISE}
void main(){vec2 p=v;float a=fb(vec3(p.x*3.2,p.y*2.1-uT*1.7,uT*.35)),b=fb(vec3(p.x*7.+4.,p.y*4.-uT*3.1,uT*.6));
float x=abs(p.x-.5+(a-.5)*.55*p.y),w=.40*pow(max(0.,1.-p.y),.7)*(.55+.9*fb(vec3(p.x*2.6+uT*.25,uT*.9,3.))),f=(1.-smoothstep(w*.25,w,x))*(1.-smoothstep(.45,1.,p.y+(b-.5)*.8))*smoothstep(0.,.05,p.y);
f*=.55+.9*b;gl_FragColor=vec4(mix(vec3(1.,.16,.015),vec3(1.,.66,.2),f*f)*f*uK,1.);`,
  // 불꽃: 엇갈려 세운 얇은 막 셋. w 는 z 쪽 너비, d 는 x 쪽 깊이
  fire = (R, x, y, z, w, h, k, ry = PI / 2) => {
    const m = air(FIRE, { uK: { value: k } }),
      g = (a, s) => put(R, new THREE.PlaneGeometry(w * s, h * (0.75 + 0.25 * s)).translate(0, (h * (0.75 + 0.25 * s)) / 2, 0).rotateY(ry + a), m, x, y, z);
    g(0, 1), g(0.5, 0.8), g(-0.5, 0.7);
    return m.uniforms.uK;
  },
  // 창: 밤의 도시 불빛이 흐리게 번지고, 비가 오면 물줄기가 흘러내리며 그 불빛을 일그러뜨린다. up 1 이면 지붕창(하늘만)
  PANE = `varying vec2 v;uniform float uT,uRain,uDayL,uFl,uUp;uniform vec2 uS;${NOISE}
float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
vec3 town(vec2 p){vec3 c=mix(vec3(.075,.062,.07),vec3(.016,.022,.04),smoothstep(0.,2.6,p.y));if(uUp>.5)c=vec3(.02,.028,.045)*(.6+.8*fb(vec3(p*1.4,uT*.03)));
c=mix(c,vec3(.55,.6,.66),uDayL)+vec3(.7,.8,1.)*uFl*.8;if(uUp>.5)return c;
for(int k=0;k<2;k++){float K=float(k),s=.36+.3*K,i=floor(p.x/s+K*7.3),H=1.75-.75*K+.85*h2(vec2(i,K+2.));float in_=1.-smoothstep(H-.03,H+.03,p.y);c=mix(c,vec3(.011,.012,.018)*(1.+K*.4)+vec3(.13,.14,.16)*uDayL,in_*.94);
vec2 q=p*vec2(13.,10.)*(1.-.25*K),id=floor(q);float o=step(.74,h2(id+K*31.))*(1.-.75*uDayL);c+=in_*o*mix(vec3(1.,.55,.2),vec3(.6,.75,1.),step(.8,h2(id+5.)))*(.10+.5*h2(id+9.))*(1.-smoothstep(.10,.62,length(fract(q)-.5)))*.75;}
for(int j=0;j<7;j++){float J=float(j);vec2 o=vec2(h2(vec2(J,1.))*3.,.12+.75*h2(vec2(J,2.)));float r=.05+.06*h2(vec2(J,3.)),d=length(p-o);c+=(1.-smoothstep(r*.82,r,d))*(.35+.65*smoothstep(r*.5,r,d))*mix(vec3(1.,.5,.16),j%3==0?vec3(1.,.08,.06):vec3(.95,.8,.6),h2(vec2(J,4.)))*.20*(1.-uDayL);}
return c;}
vec3 drops(vec2 p){vec2 o=vec2(0.);float m=0.;for(int k=0;k<2;k++){float K=float(k),s=8.+7.*K,cx=floor(p.x*s),r0=h2(vec2(cx,K+7.)),y=p.y*1.5+uT*(.10+.34*r0)*(.6+.4*sin(uT*.7+r0*40.)*.5),cy=floor(y),r=h2(vec2(cx,cy+K*17.));if(r>uRain*.95)continue;
float fx=(fract(p.x*s)-.5-(r-.5)*.5)/s+.004*sin(p.y*23.+r*50.)+.002*sin(p.y*61.),fy=(fract(y)-.3)/1.5,R=.0055+.005*r0;float d=length(vec2(fx,fy*.8))/R,hd=1.-smoothstep(.75,1.05,d),tr=(1.-smoothstep(R*.15,R*.5,abs(fx)))*step(0.,fy)*(1.-smoothstep(.0,.42,fy))*.8;o+=vec2(fx,fy)*hd*14.+vec2(fx*9.,0.)*tr;m=max(m,max(hd,tr));}
vec2 g=p*46.,id=floor(g);float a=h2(id+floor(uT*.06+h2(id)*4.)*3.),rr=.08+.3*h2(id+2.);vec2 f=fract(g)-.5-(vec2(h2(id+3.),h2(id+4.))-.5)*.4;float q=(1.-smoothstep(rr*.8,rr,length(f)))*step(a,uRain*.75);o+=f*q*.9;m=max(m,q*.8);return vec3(o,m);}
void main(){vec2 p=v*uS;vec3 d=drops(p);vec3 c=mix(town(p),town(vec2(p.x,p.y)-d.xy*1.9)*1.35+.006,clamp(d.z,0.,1.));c+=vec3(.5,.6,.75)*d.z*max(0.,-d.y)*.03;c*=.9+.2*n3(vec3(p*3.,2.));gl_FragColor=vec4(c,1.);`,
  pane = (R, x, y, z, w, h, up = 0, rx = 0) => {
    const u = { uS: { value: new THREE.Vector2(w, h) }, uRain: { value: 0 }, uDayL: { value: 0 }, uFl: { value: 0 }, uUp: { value: up } },
      m = new THREE.ShaderMaterial({ vertexShader: VP, fragmentShader: PANE + END, uniforms: { uT: U.uT, uN: U.uN, ...u }, fog: false });
    put(R, new THREE.PlaneGeometry(w, h).rotateX(rx), m, x, y, z);
    (R.pane ??= []).push(u);
  },
  // 불빛 속을 떠다니는 먼지
  motes = (R, lo, hi, c, k = 1, n = 110) => {
    const g = new THREE.BufferGeometry(),
      a = new Float32Array(n * 3).map(() => Math.random());
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    g.boundingSphere = new THREE.Sphere(V(), 20);
    const m = air('varying float f;uniform vec3 uC;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(uC*f*(1.-smoothstep(.1,.5,d)),1.);', { uA: { value: V(...lo) }, uB: { value: V(...hi) }, uC: { value: new THREE.Color(c).multiplyScalar(k) } }, `uniform vec3 uA,uB;uniform float uT;varying float f;
void main(){vec3 r=position,p=fract(r+vec3(sin(uT*.07+r.y*40.)*.05+uT*.004,-uT*(.004+.008*r.x),cos(uT*.06+r.x*30.)*.05));f=smoothstep(0.,.12,p.y)*(1.-smoothstep(.85,1.,p.y))*(.35+.65*sin(uT*(.5+r.z)+r.x*50.)*sin(uT*(.5+r.z)+r.x*50.));vec4 q=modelViewMatrix*vec4(mix(uA,uB,p),1.);gl_PointSize=clamp((1.2+2.2*r.z)*3.4/-q.z,1.,5.);gl_Position=projectionMatrix*q;}`),
      o = new THREE.Points(g, m);
    R.root.add(o);
  },
  // 갓 아래로 퍼지는 빛기둥. 가장자리로 갈수록 옅다
  cone = (R, x, y, z, r0, r1, h, c, k) =>
    put(R, new THREE.CylinderGeometry(r0, r1, h, 28, 1, true).translate(0, -h / 2, 0), air('varying vec2 v;varying vec3 n,w;uniform vec3 uC;void main(){float f=abs(dot(normalize(n),normalize(w)));gl_FragColor=vec4(uC*pow(f,2.2)*pow(max(v.y,0.),1.6),1.);', { uC: { value: new THREE.Color(c).multiplyScalar(k) } }, 'varying vec2 v;varying vec3 n,w;void main(){v=uv;vec4 q=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;w=q.xyz;gl_Position=projectionMatrix*q;}'), x, y, z),
  flick = (t) => 0.84 + 0.1 * sin(t * 9.1 + sin(t * 3.7) * 2) + 0.06 * sin(t * 23 + sin(t * 5.3) * 3); // 불의 일렁임

/* ───── 벽과 물건의 셰이더 ───── */
const VS = `attribute vec2 aL;attribute vec4 aC,aM;varying vec2 vU,vL;varying vec3 vN,vW;varying vec4 vC;flat varying vec4 vM;
#define HAS_NORMAL
#include <common>
#include <shadowmap_pars_vertex>
void main(){vU=uv;vL=aL;vC=aC;vM=aM;vec3 objectNormal=normal,transformedNormal=normalMatrix*normal;vec4 worldPosition=modelMatrix*vec4(position,1.),mvPosition=viewMatrix*worldPosition;
#include <shadowmap_vertex>
vW=worldPosition.xyz;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*mvPosition;}`,
  FS = `precision highp sampler2DArray;
uniform sampler2DArray tC,tN;uniform sampler2D tL;uniform vec3 uC[3],uE[4],uQ,uFar;uniform vec4 uP[3],uBx;uniform float uV,uBl;
varying vec2 vU,vL;varying vec3 vN,vW;varying vec4 vC;flat varying vec4 vM;
#include <common>
#include <packing>
#include <shadowmap_pars_fragment>
${NOISE}${PUD}
void main(){
vec4 e_=vec4(uBx.x-vW.x,vW.x-uBx.y,uBx.z-vW.z,vW.z-uBx.w),o_=vec4(uBx.x-cameraPosition.x,cameraPosition.x-uBx.y,uBx.z-cameraPosition.z,cameraPosition.z-uBx.w);
if(vW.y>.02&&any(greaterThan(step(vec4(-.3),e_)*step(vec4(-.02),o_),vec4(.5))))discard; // 카메라가 벽 밖에 서면 그 벽에 붙은 액자와 몰딩은 비운다
float lay=floor(vM.x+.5),pic=step(15.5,lay),rm=vM.y*.01,mt=vM.z/255.;
vec4 a=texture(tC,vec3(vU,lay));vec3 N=normalize(vN),n=N,V=normalize(cameraPosition-vW);float ro=.78;
#ifndef LOW
{vec3 q=texture(tN,vec3(vU,min(lay,15.))).xyz;if(pic<.5)ro=q.z;
vec2 k=(q.xy*2.-1.)*(1.-pic)*smoothstep(0.,.5,rm);vec3 q0=dFdx(vW),q1=dFdy(vW);vec2 s0=dFdx(vU),s1=dFdy(vU);vec3 a1=cross(q1,N),a0=cross(N,q0),T=a1*s0.x+a0*s1.x,B=a1*s0.y+a0*s1.y;
float d=max(dot(T,T),dot(B,B));if(d>0.)n=normalize(N*sqrt(max(.05,1.-dot(k,k)))+(T*k.x+B*k.y)*inversesqrt(d));}
#endif
float vein=lay==13.?1.-smoothstep(.02,.12,ro):0.; // 검은 돌의 금
ro=clamp(ro*rm,.05,1.);
vec3 alb=a.rgb*vC.rgb*vC.rgb*(pic>.5?1.:2.);alb*=.80+.40*fb(vW*.7);ro=clamp(ro*(.86+.3*n3(vW*3.1)),.05,1.);
vec3 lm=texture2D(tL,vL).rgb;lm*=lm;
if(uPd[0].z>0.&&N.y>.9&&vW.y<.03){float m=pudAt(vW.xz),w=(1.-smoothstep(1.,1.3,m)),u=(1.-smoothstep(.94,1.02,m));alb*=1.-.45*w-.25*u;ro=mix(ro*(1.-.35*w),.05,u);n=normalize(mix(n,N,u*.97));} // 젖은 자리와 물웅덩이
float sh=1.;
#if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
sh=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowIntensity,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius*2.2,vDirectionalShadowCoord[0]);
#endif
vec3 dif=vec3(0.),spc=vec3(0.),F0=mix(vec3(.04),alb,mt);
for(int i=0;i<3;i++){vec3 L=uP[i].xyz-vW;float d2=max(dot(L,L),.01);L*=inversesqrt(d2);float g=dot(N,L),h=dot(n,L),e=lm[i];
if(i==0){e*=mix(1.,uFar.z,smoothstep(uFar.x,uFar.y,sqrt(d2)));vec3 M=uQ-vW;float m2=max(dot(M,M),.01);e*=clamp((max(g,0.)+.1)/d2*m2/(max(dot(N,M)*inversesqrt(m2),0.)+.1),.45,2.);e*=mix(1.,mix(.3,1.,sh),smoothstep(-.1,.15,g));} // 흔들리는 등을 따라 빛도 옮겨 가고, 배우의 그림자가 진다
if(i==1){if(lay==13.)e*=.12; // 검은 돌은 제 빛을 먹는다
if(uBl<0.){float y=mix(vW.y,uP[1].y,(uBl-vW.z)/(uP[1].z-vW.z))/.0525,w=fwidth(y)+.05+.035*(vW.z-uBl);e*=mix(1.,mix(.10,1.5,smoothstep(.42-w,.42+w,abs(fract(y)-.5)*2.)),smoothstep(.02,.14,lm.g)*clamp(1.7-w*1.6,0.,1.));}} // 블라인드의 살 사이로 든 빛줄기
if(i!=1||uV<=0.){float q=max(uC[i].r,max(uC[i].g,uC[i].b))*e;e/=1.+max(0.,q-1.6)*.3;} // 등 바로 곁이 하얗게 타지 않게 누른다(검은 돌의 맥박은 세게 둔다)
dif+=uC[i]*e*clamp((max(h,0.)+.25)/(max(g,0.)+.25),.25,1.9);
#ifndef LOW
vec3 H=normalize(L+V);float r=min(1.,ro+uP[i].w*.35*inversesqrt(d2)),a2=r*r*r*r,nh=max(dot(n,H),0.),D=nh*nh*(a2-1.)+1.;D=min(a2/(D*D),60.)*ro*ro*ro*ro/a2; // 넓은 등은 비친 자리가 넓어지는 만큼 흐려진다
spc+=uC[i]*e*D*(F0+(1.-F0)*pow(1.-clamp(dot(V,H),0.,1.),5.))*.25/mix(r*r,1.,.55)*smoothstep(0.,.12,g);
#endif
}
float fr=pow(1.-clamp(dot(n,V),0.,1.),5.); // 1 을 아주 조금 넘은 값이 pow 에 들면 깨진 화소가 된다
spc+=dif*(F0*.75+(1.-ro)*(1.-ro)*(.03+.3*fr)); // 방 안의 빛이 어렴풋이 비친다
vec3 c=alb*(1.-mt)*dif+spc+alb*vC.a*8.*uE[int(vM.w+.5)];
if(vein>0.)c+=vec3(.42,.07,1.)*vein*uV*(.6+.8*n3(vW*5.+3.));
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
const mats = [];
onGfx(() => mats.forEach((m) => (Q.detail ? delete m.defines.LOW : (m.defines.LOW = 1), (m.needsUpdate = true))));
function material(R) {
  const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, lights: true, defines: Q.detail ? {} : { LOW: 1 }, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...R.u, uN: U.uN, uPd: U.uPd, tC: { value: A.c }, tN: { value: A.n }, tL: { value: R.lm } } });
  Object.assign(m, { _c: A.c, _n: A.n, _l: R.lm }); // warm() 이 재질에 달린 그림만 미리 올린다
  mats.push(m);
  return m;
}
// 세로로 쌓은 그림 한 장 → 칸 배열
function stack(tex, srgb) {
  const im = tex.image,
    w = im.width,
    n = im.height / w,
    c = document.createElement('canvas');
  c.width = w;
  c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, w, im.height).data.buffer), w, w, n);
  Object.assign(t, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: Math.min(8, renderer.capabilities?.getMaxAnisotropy?.() || 1), needsUpdate: true });
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.onUpdate = () => (t.image.data = t.onUpdate = null); // 그래픽카드에 올렸으면 40MB 를 놓아준다
  tex.dispose();
  im.close?.();
  return t;
}
/* ───── 읽기: 조각과 놓는 자리를 읽어 무대 하나를 한 덩어리로 합친다 ───── */
let A = null, // 되풀이 재질
  shared = null,
  now = null; // 지금 선 무대
const jobs = {},
  R_ = {};
const glb = async (n, zip) => {
  const b = await bytes(n);
  return new GLTFLoader().parseAsync(zip ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b, ''); // 무대 파일은 gzip 으로 눌러 두었다
};
const loadA = () =>
  (shared ??= glb('rooms').then((g) => {
    const m = g.scene.children[0].material;
    A = { c: stack(m.map, true), n: stack(m.normalMap) };
  }));
function merge(list) {
  let nv = 0,
    ni = 0;
  for (const o of list) (nv += o.geometry.attributes.position.count), (ni += o.geometry.index.count);
  const P = new Float32Array(nv * 3),
    N = new Int8Array(nv * 4),
    T = new Float32Array(nv * 2),
    L = new Float32Array(nv * 2),
    C = new Uint8Array(nv * 4),
    M = new Uint8Array(nv * 4),
    I = new Uint32Array(ni),
    p = V(),
    nm = new THREE.Matrix3();
  let v = 0,
    k = 0;
  for (const o of list) {
    const a = o.geometry.attributes,
      n = a.position.count,
      { o: [ou, ov], t, c = [1, 1, 1] } = o.userData;
    o.updateMatrix();
    nm.getNormalMatrix(o.matrix);
    for (let i = 0, j = v; i < n; i++, j++) {
      p.fromBufferAttribute(a.position, i).applyMatrix4(o.matrix).toArray(P, j * 3);
      p.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize();
      N.set([p.x * 127, p.y * 127, p.z * 127], j * 4);
      T.set([a.uv.getX(i) * t, a.uv.getY(i) * t], j * 2);
      L.set([a.uv1.getX(i) + ou, a.uv1.getY(i) + ov], j * 2);
      C.set([a.color.getX(i) * 255 * c[0], a.color.getY(i) * 255 * c[1], a.color.getZ(i) * 255 * c[2], a.color.getW(i) * 255], j * 4);
      M.set([a._m.getX(i), a._m.getY(i), a._m.getZ(i), a._m.getW(i)], j * 4);
    }
    const x = o.geometry.index.array;
    for (let i = 0; i < x.length; i++) I[k++] = x[i] + v;
    v += n;
  }
  const g = new THREE.BufferGeometry(),
    at = (n, a, s, z) => g.setAttribute(n, new THREE.BufferAttribute(a, s, z));
  at('position', P, 3), at('normal', N, 4, true), at('uv', T, 2), at('aL', L, 2), at('aC', C, 4, true), at('aM', M, 4);
  return g.setIndex(new THREE.BufferAttribute(I, 1));
}
const box = new THREE.Mesh(new THREE.BoxGeometry(56, 44, 56), new THREE.MeshBasicMaterial({ color: 0, side: THREE.BackSide, fog: false })); // 방 바깥의 바다와 하늘을 가린다
// 무대를 미리 읽고 셰이더를 데운다(tale.js 의 prep). 이름 여럿
export const isRoom = (k) => k in SET;
export const loadRoom = (names) =>
  Promise.all(
    names.map(
      (n) =>
        (jobs[n] ??= (async () => {
          const s = SET[n],
            root = new THREE.Group(),
            R = (R_[n] = { n, s, root, t: 0, lid: -1, live: {}, kick: 0, pulse: 0, u: { uC: { value: [0, 1, 2].map(() => new THREE.Color()) }, uE: { value: [0, 1, 2, 3].map(() => new THREE.Color(0, 0, 0)) }, uP: { value: s.L.map(([, , p, w]) => new THREE.Vector4(ROOM.x + p[0], p[1], ROOM.z + p[2], w)) }, uQ: { value: IN(...s.L[0][2]) }, uFar: { value: V(...(s.far || [98, 99, 1])) }, uV: { value: 0 }, uBl: { value: s.blind ? ROOM.z + s.blind : 0 }, uBx: { value: new THREE.Vector4(ROOM.x - s.size[0], ROOM.x + s.size[0], ROOM.z - s.size[1], ROOM.z + s.size[1]) } } });
          root.position.set(ROOM.x, 0, ROOM.z);
          root.add(box.clone());
          try {
            const [g] = await Promise.all([glb('room_' + n, true), loadA()]),
              L = g.scene.children.filter((o) => o.isMesh),
              m = L[0].material;
            R.lm = m.aoMap;
            R.k = m.userData.lm; // 빛 그림의 배율
            R.per = m.userData.per;
            Object.assign(R.lm, { minFilter: THREE.LinearFilter, generateMipmaps: false, anisotropy: 1 });
            const mat = (R.mat = material(R)),
              body = new THREE.Mesh(merge(L.filter((o) => !o.userData.live)), mat);
            body.receiveShadow = true;
            root.add(body);
            for (const o of L.filter((o) => o.userData.live)) {
              const q = (R.live[o.name] = new THREE.Group()),
                at = o.position.clone();
              o.position.set(0, 0, 0);
              q.add(new THREE.Mesh(merge([o]), mat));
              q.position.copy(at);
              root.add(q);
            }
            L.forEach((o) => o.geometry.dispose());
            s.build?.(R);
          } catch (e) {
            console.warn('실내 무대를 읽지 못해 빈 방에서 찍습니다', n, e.message);
            const q = new THREE.Mesh(new THREE.BoxGeometry(12, 4.5, 9).translate(0, 2.25, 0), new THREE.MeshStandardMaterial({ color: 0x4a4038, side: THREE.BackSide }));
            root.add(q);
          }
          await warm(root);
        })()),
    ),
  );

/* ───── 켜고 끄기 ───── */
const shade = (a) => {
  // 방은 좁으므로 배우 둘레의 그림자 지도를 방 크기로 좁힌다(발밑 그늘이 또렷해진다)
  const h = sun.shadow;
  Object.assign(h.camera, { left: -a, right: a, top: a, bottom: -a });
  h.camera.updateProjectionMatrix();
  h.normalBias = (a / Q.shadow) * 1.6;
};
// name 무대를 세운다. 없으면(null) 치운다. n: 아지트의 증거판에 붙을 간부 수
export function room(name, n = 0) {
  if (now) now.root.removeFromParent();
  if (now && !name) shade(Q.near || Q.area), rim.color.set(0xbfd0ff);
  U.uPd.value.forEach((p) => p.set(0, 0, 0));
  now = G.room = null;
  if (!name || !R_[name]) return;
  now = R_[name];
  now.t = now.kick = now.pulse = 0;
  now.lid = -1; // 들어올 때마다 뚜껑은 닫혀 있다
  board(n);
  now.s.pud?.forEach(([x, z, r], i) => U.uPd.value[i].set(ROOM.x + x, ROOM.z + z, r));
  scene.add(now.root);
  G.room = { light, face: now.s.face, amb: now.s.amb }; // time.js, ambience.js, tale.js 가 읽는다
}
export const roomOn = () => now?.n || null; // 점검용
// 위에서 발을 구른다: 들보에서 먼지가 떨어지고 전구가 흔들린다. k 세기
export function dust(k = 1) {
  if (!now) return;
  now.kick = Math.min(1.6, now.kick + k);
  for (let i = 0; i < 7; i++) {
    const p = IN((Math.random() - 0.4) * 6, 2.5, [-0.95, 0.95, -1.9, 1.9][i % 4] + (Math.random() - 0.5) * 0.2);
    for (let j = 0; j < 5 * k; j++) emit(p, V((Math.random() - 0.5) * 0.3, -0.3 - Math.random() * 0.5, (Math.random() - 0.5) * 0.3), { k: 0, c: 0xa08a6c, size: 0.16 + Math.random() * 0.2, life: 1.9, g: 0.9, drag: 1.4, a: 0.2, grow: 1.6 });
    for (let j = 0; j < 9 * k; j++) emit(p, V((Math.random() - 0.5) * 0.5, -Math.random(), (Math.random() - 0.5) * 0.4), { k: 3, c: 0x6e5d48, size: 0.018 + Math.random() * 0.02, life: 0.8, g: 9, drag: 0.3, a: 1, swirl: 0 });
  }
}
// 얼음 창고의 한 단짜리 상자(3.16, 0, -2.18)의 뚜껑을 연다. 경첩은 뒤쪽 윗모서리이고, 각은 acting.js 의 'lift' 몸짓이 손으로 그리는 호와 같은 식이다
export const lid = () => now && (now.lid = now.t);
// 구덩이 속의 검은 돌이 한 번 세게 뛴다
export const beat = (k = 1) => now && (now.pulse = Math.max(now.pulse, k));
export function board(n) {
  now?.live.board?.children[0].geometry.setDrawRange((10 - clamp(n | 0, 0, 10)) * now.per, Infinity); // 간부마다 사진, 압정, 가위표, 붉은 실이 같은 수(per)로 열째부터 거꾸로 들어 있고 판이 맨 뒤다
}
const _c = new THREE.Color(),
  _p = V(),
  _q = V(),
  lin = (o, c, k) => o.set(c).multiplyScalar(k);
// 매 프레임, 시각과 날씨의 빛이 정해진 뒤(time.js 의 look 끝): 등을 움직이고 해와 하늘빛을 방의 등으로 바꾼다
function light(dt, T) {
  const R = now,
    s = R.s,
    t = (R.t += dt),
    K = R.k || [1, 1, 1],
    f = (R.f ??= [1, 1, 1]);
  f.fill(1);
  R.kick *= Math.exp(-0.5 * dt);
  R.pulse *= Math.exp(-1.5 * dt);
  s.tick?.(R, f, T, t, dt);
  const dy = 1 - night();
  s.L.forEach(([c, k], i) => lin(R.u.uC.value[i], c, k * f[i] * K[i]));
  if (s.win) R.u.uC.value[s.win[0]].lerp(lin(_c, 0xe9eef2, s.win[1] * K[s.win[0]]), dy); // 낮에는 창으로 드는 빛이 햇빛으로 바뀐다
  s.L.forEach(([c], i) => lin(R.u.uE.value[i + 1], c, f[i]));
  // 배우가 받는 빛: 해를 등 쪽으로 돌려 그 색과 거리만큼 비춘다
  const L = R.u.uP.value[0],
    at = G.taleQ || ROOM,
    [k, near, up, tone] = s.key;
  _p.set(L.x - at.x, 0, L.z - at.z);
  _q.subVectors(at, camera.position).setY(0).normalize();
  const back = Math.max(0, _q.dot(_p)) / Math.max(_p.length(), 0.6); // 등을 마주 보고 찍는 만큼(0~1). 얼굴이 그늘지므로 방이 되비추는 빛을 올린다
  const h = Math.max(_p.length(), 0.35);
  _q.set(L.x, L.y, L.z).sub(at);
  const d2 = Math.max(_q.lengthSq(), near * near);
  SUN.copy(_p.setLength(h)).setY(Math.max(L.y - at.y, h * up)).normalize();
  lin(sun.color, tone, 1);
  sun.intensity = (k * f[0]) / d2 ** 0.6; // 방이 되비추는 빛까지 어림해 거리의 제곱보다 천천히 준다
  hemi.color.set(s.hemi[0]);
  hemi.groundColor.set(s.hemi[1]);
  if (s.up) hemi.groundColor.add(lin(_c, s.up, 0.5 * f[1])); // 바닥에서 올라오는 빛
  hemi.intensity = s.hemi[2] * (0.6 + 0.4 * f[0]) * (1 + back);
  for (const u of R.pane || []) (u.uRain.value = T.rain), (u.uDayL.value = dy), (u.uFl.value = T.flash);
  if (R.fire) R.fire.value = 1.2 * f[0];
  rim.color.set(s.rim[0]);
  if (s.win) rim.color.lerp(_c.set(0xe9eef2), dy);
  rim.intensity = (G.rimAt ? G.rimAt[2] * 0.55 : 0.5) * s.rim[1];
  scene.environmentIntensity = 0.1;
  scene.fog.near = 60;
  scene.fog.far = 400;
  U.uWet.value = s.wet || 0;
  U.uDay.value *= 0.001;
  U.uLamp.value = 0;
  if (sun.shadow.camera.right !== 6.5) shade(6.5);
}
