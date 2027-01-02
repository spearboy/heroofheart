// 달무리 서커스 터: 평소에는 불탄 터, 회상에서는 그날 밤의 천막과 불타는 천막. 좌표는 모두 터 가운데 기준이고 정문이 +z 쪽이다
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, PI, V, clamp, cos, lerp, sin } from './core.js';
import { box as plate, canvasTex, solid } from './city.js';
import { camera, renderer, scene, warm } from './view.js';
import { U, cbox, finish, surf, tube } from './surface.js';
import { box, cyl, join, orb, paint, ringG, turn } from './geo.js';
import { line as strokes } from './letters.js';
import { emit, fire, flash } from './fx.js';

export const LOT = { x: 0, z: -44 };
const TAU = PI * 2,
  GORE = 16, // 천막 한 바퀴의 폭 수. 한 폭이 줄무늬 두 줄이고 폭 사이마다 철골 갈비가 하나 있다
  DA = TAU / GORE,
  FLOOR = 0.127; // 보도 판(0.125) 바로 위. 이 높이까지만 빗물에 불빛이 비친다
let sd = 1;
const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647,
  rr = (a, b) => a + (b - a) * rnd(),
  polar = (a, r, y) => [sin(a) * r, y, cos(a) * r],
  ribAt = (k) => (k + 0.5) * DA,
  mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

/* ───── 천막의 겉면 ───── */
// a 둘레 각, s 꼭대기 0 → 처마 1. 갈비 사이와 받침대 사이가 처진다
function skin(a, s) {
  const b = Math.abs(sin((a / DA + 0.5) * PI)),
    out = s > 0.58,
    q = out ? (s - 0.58) / 0.42 : s / 0.58,
    r = out ? lerp(7.4, 12, q) - 0.42 * b * q * q : lerp(0.75, 7.4, q),
    y = (out ? lerp(8.9, 4.55, q) - 0.42 * sin(PI * q) : lerp(13.9, 8.9, q) - 0.62 * sin(PI * q)) - b * (0.44 * Math.min(1, r / 6) * (0.45 + 0.55 * sin(PI * q)) + 0.12 * q * out);
  return [r, y];
}
const onSkin = (a, s, up = 0) => {
  const [r, y] = skin(a, s);
  return polar(a, r + up * 0.6, y + up * 0.8);
};
// 불타 내려앉은 모양: 뒤 오른편이 크게 무너지고 꼭대기가 미끄러져 내린다
const sag = ([x, y, z]) => {
  const c = Math.max(0, cos(Math.atan2(x, z) - 2.5)) ** 1.4,
    h = Math.max(0, y - 0.2),
    w = sin(x * 1.3 + z * 0.7) * 0.25 + sin(z * 1.9 - x * 0.6) * 0.18;
  return [x + c * h * 0.06, 0.2 + h * (0.9 - 0.5 * c) + w * Math.min(1, h * 0.3), z - c * h * 0.08];
};
// 천 한 장. at(u, v) 자리, info(u, v) [줄무늬 좌표, 길이, 탄 정도, 흔들림, 종류(0 줄무늬 1 처마 장식 2 꼭짓점 색)]
function sheet(nu, nv, at, info, col = '#fff') {
  const P = [],
    T = [],
    B = [],
    C = [],
    I = [],
    c = new THREE.Color(col);
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const q = info(i / nu, j / nv);
      P.push(...at(i / nu, j / nv));
      T.push(q[0], q[1]);
      B.push(q[2] || 0, q[3] || 0, q[4] || 0);
      C.push(c.r, c.g, c.b);
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i,
          b = a + nu + 1;
        I.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [['position', P, 3], ['uv', T, 2], ['aB', B, 3], ['color', C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

/* ───── 재질 ───── */
// 가짜 빛 셋: 진짜 광원을 늘리지 않고 이 터의 물건만 비춘다. uFp 자리와 줄어드는 정도, uFc 색
const F = {
  uFp: { value: [0, 1, 2].map(() => new THREE.Vector4(0, -99, 0, 1)) },
  uFc: { value: [0, 1, 2].map(() => V()) },
  uSoot: { value: 0 }, // 1 이면 까맣게 그을린다
  uBurn: { value: 0 }, // 천이 타들어 간 정도
  uGrit: { value: 1 }, // 겉의 우툴두툴한 정도
  uRim: { value: V() }, // 밤에 가장자리를 훑는 달빛
};
const light = (i, x, y, z, w, r, g, b) => {
  F.uFp.value[i].set(LOT.x + x, y, LOT.z + z, w);
  F.uFc.value[i].set(r, g, b);
};
const HEAD = `uniform vec4 uFp[3];uniform vec3 uFc[3];uniform float uSoot,uBurn,uGrit;uniform vec3 uRim;
vec3 fake(vec3 N){vec3 s=vec3(0.);for(int i=0;i<3;i++){vec3 d=uFp[i].xyz-vW;float q=dot(d,d);s+=uFc[i]*(max(0.,dot(N,d/sqrt(q)))*.78+.22)/(1.+q*uFp[i].w);}return s;}
vec3 bmp(vec3 P,vec3 N,float h){vec3 a=dFdx(P),b=dFdy(P),r=cross(b,N),s=cross(N,a);float d=dot(a,r);return normalize(abs(d)*N-sign(d)*(dFdx(h)*r+dFdy(h)*s));}
`;
// kind 는 surface.js 의 종류. o: vert 꼭짓점, color 색, norm 요철, glow 스스로 내는 빛, end 마지막 손질
function mat(kind, key, o, p = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, ...p }),
    after = (s, at, c) => (c ? s.replace(`#include <${at}>`, `#include <${at}>\n${c}`) : s);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, F);
    const pre = o.cloth ? 'varying vec3 vB;varying vec2 vS;\n' : '';
    s.vertexShader = (pre && 'attribute vec3 aB;') + pre + after(s.vertexShader, 'begin_vertex', o.vert);
    s.fragmentShader = pre + HEAD + after(after(s.fragmentShader, 'color_fragment', o.color), 'normal_fragment_maps', o.norm).replace('#include <lights_physical_fragment>', `{vec3 wN=inverseTransformDirection(normal,viewMatrix);${o.glow || 'totalEmissiveRadiance+=diffuseColor.rgb*fake(wN);'}}\n#include <lights_physical_fragment>\n${o.end || ''}`);
  };
  surf(m, kind);
  m.customProgramCacheKey = () => 'circus' + key;
  return m;
}
const near1 = (a, b) => `(1.-smoothstep(${a}.,${b}.,vDist))`,
  GRIT = `normal=bmp(-vViewPosition,normal,(n3(vO*vec3(13.,5.,13.))*.03+n3(vO*37.)*.012)*uGrit*${near1(10, 40)});`,
  SOOT = `if(uSoot>0.)diffuseColor.rgb*=mix(1.,.14+.4*n3(vW*1.7),uSoot);`;
// 줄무늬 천. mode 0 불탄 조각, 1 불 켜진 천막, 2 타오르는 천막
const clothMat = (mode) =>
  mat(
    'paint',
    'cloth' + mode,
    {
      cloth: true,
      vert: `vB=aB;vS=uv;transformed+=((aB.z<1.5?normal:vec3(0.))*sin(uT*2.1+position.x*1.1+position.y*.9)+vec3(sin(uT*1.3+position.z*.7),.12*sin(uT*2.7+position.x),cos(uT*1.1+position.x*.6))*.6)*aB.y;`,
      color: `float hole=1.;
if(vB.z<1.5){float w=fwidth(vS.x)*.8+.003,x=sin(vS.x*3.14159)/3.14159,red=smoothstep(-w,w,vB.z>.5?x:-x);
diffuseColor.rgb=mix(vec3(.74,.59,.37),vec3(.36,.017,.014),red);
diffuseColor.rgb*=1.-.45*(1.-smoothstep(.012,.022+w,abs(x)))*${near1(14, 45)};
if(vB.z>.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.38,.09),smoothstep(.76,.8,vS.y)*step(vS.y,.97));
diffuseColor.rgb*=.72+.5*fb(vO*vec3(.7,.35,.7));}
${mode === 1 ? '' : `float q=fb(vO*${mode ? '.55' : '.8'}+3.)*1.02+(n3(vO*${mode ? '3.1' : '3.4'})-.5)*.16+(n3(vO*13.)-.5)*.05;hole=q-vB.x${mode ? '*uBurn' : ''};if(hole<0.)discard;
diffuseColor.rgb*=mix(vec3(.035,.026,.022),vec3(1.),smoothstep(.0,${mode ? '.16' : '.2'},hole));`}
${mode ? '' : 'if(vB.z<1.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.35,.5,.15))),.42)*.62;'}`,
      norm: `if(vB.z<1.5)normal=bmp(-vViewPosition,normal,(n3(vec3(vS.x*6.,vS.y*.7,3.))*.05+n3(vec3(vS.x*17.,vS.y*2.1,9.))*.022)*${near1(16, 60)});`,
      glow: [
        '',
        // 바깥에서는 안쪽 불빛이 천을 뚫고 비치고, 안에서는 조명을 바로 받는다. 벽 아래쪽에는 계단석과 관객의 그늘이 진다
        `vec3 al=diffuseColor.rgb;if(vB.z>1.5||!gl_FrontFacing)totalEmissiveRadiance+=al*fake(wN);
else{float h=vW.y,rb=abs(fract(vS.x*.5+.25)-.5)*2.,crowd=smoothstep(-.35,.5,h-2.35-.55*n3(vec3(vS.x*5.,1.,2.))-.4*n3(vec3(vS.x*13.,4.,2.)));
float g=(.42+.95*exp(-pow((h-5.4)/3.6,2.)))*mix(.38,1.,crowd)*(.78+.44*n3(vec3(vS.x*4.,vS.y*.35,uT*.25)))*mix(.5,1.,smoothstep(0.,.07,rb));
if(vB.z>.5)g*=.55;totalEmissiveRadiance+=(al*.8+al*al*.9)*vec3(1.75,.98,.46)*g*.62+al*fake(wN)*.35;}`,
        // 타는 천. 밝은 곳은 구멍 가장자리의 가는 불씨 선과 그 위의 천을 핥아 오르는 불길뿐이다(천막 전체가 하얗게 뜨지 않게).
        // 가장자리 바깥은 검게 탄 띠와 누렇게 그을린 띠, 띠 안에는 숨 쉬는 잔불과 불티. 성한 천에는 안쪽의 불빛이 줄무늬째 붉게 비쳐 나온다.
        // 불길: 0.9m 아래가 타고 있으면(bl 이 작으면) 가장자리에서 d 미터 위라고 보고, 멀수록 가늘어지는 혀 모양을 위로 흘린다. 뿌리는 노랗고 끝은 붉다
        `diffuseColor.rgb*=mix(vec3(.5,.36,.27),vec3(1.),smoothstep(.1,.42,hole));
vec3 em=vec3(0.);
if(gl_FrontFacing&&vB.z<1.5)em+=diffuseColor.rgb*vec3(1.5,.4,.07)*(.25+.5*n3(vec3(vO.x*.5,vO.y*.22-uT*.35,vO.z*.5)))*mix(1.,.45,smoothstep(2.,12.,vW.y));
if(hole<.36){vec3 lo=vO-vec3(0.,.9,0.),fp=vec3(vO.x*2.3+.5*sin(vO.y*.9+uT*1.7),vO.y*.62-uT*2.6,vO.z*2.3+.5*cos(vO.y*.8+uT*1.3));
float bl=fb(lo*.55+3.)*1.02+(n3(lo*3.1)-.5)*.16-vB.x*uBurn,d=hole>bl?hole*.9/(hole-bl):9.,r=d/2.4;
float fl=n3(fp)*.52+n3(fp*2.2+5.)*.31+n3(fp*4.9+9.)*.17,it=smoothstep(.2+.62*r,.42+.62*r,fl)*smoothstep(1.1,.6,r),ht=it*(1.-.7*r);
vec3 fc=mix(mix(vec3(.8,.07,0.),vec3(1.,.36,.05),smoothstep(0.,.5,ht)),vec3(1.,.6,.2),smoothstep(.55,1.,ht));
float ed=smoothstep(.03,0.,hole),sm=smoothstep(.16,.02,hole)*smoothstep(.45,.8,n3(vO*6.+vec3(0.,uT*.25,0.)));
float sp=step(.86,n3(vO*19.+vec3(0.,uT*.6,0.)))*smoothstep(.22,.03,hole)*max(0.,.4+.6*sin(uT*7.+vO.x*31.+vO.y*17.));
em+=fc*it*(.8+.9*ht)+vec3(1.,.3,.04)*ed*(1.1+1.7*fl)+vec3(.9,.09,.01)*sm*.8+vec3(1.,.45,.1)*sp*1.4;}
totalEmissiveRadiance+=em+diffuseColor.rgb*fake(wN);`,
      ][mode],
    },
    { side: THREE.DoubleSide },
  );
let hardMat; // 나무와 쇠. 모든 상태가 함께 쓴다
const hard = () => (hardMat ??= mat('paint', 'hard', { color: SOOT, norm: GRIT, glow: `totalEmissiveRadiance+=diffuseColor.rgb*fake(wN)+uRim*(1.-uDay)*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.5)*(.35+.65*max(0.,wN.y));` }));
// 물에 젖어도 하늘빛으로 하얗게 뜨지 않게 비스듬한 반사를 줄인다
const groundMat = (map) => mat('street', 'ground', { color: SOOT + `diffuseColor.rgb*=1.+${near1(6, 30)}*(.7*smoothstep(.62,.8,n3(vW*vec3(9.,1.,13.)))-.55*smoothstep(.6,.75,n3(vW*vec3(17.,1.,11.)+9.))+.5*(n3(vW*31.)-.5));`, norm: `normal=bmp(-vViewPosition,normal,(n3(vW*7.)*.05+n3(vW*21.)*.022+n3(vW*55.)*.008)*${near1(12, 50)});`, end: 'material.specularF90=.28;' }, { map, vertexColors: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 });
const paperMat = (map, lit) => mat('paint', 'paper' + lit, { color: SOOT, glow: lit ? 'totalEmissiveRadiance+=diffuseColor.rgb*(fake(wN)*.5+diffuseColor.rgb*(1.-uSoot)*.42);' : '' }, { map, vertexColors: false, side: THREE.DoubleSide });
const CHAR = '#1a1614',
  CHAR2 = '#262120',
  RUST = '#45291f',
  RUST2 = '#2c211d',
  ASH = '#6b665f',
  DUST = '#3a322c',
  OX = '#4c1a16',
  WOOD = '#7d6149',
  WOOD2 = '#57442f',
  GOLD = '#c9a14a',
  RED = '#b5231c',
  CREAM = '#e9dcc0',
  NAVY = '#16213f',
  STEEL = '#8b9099',
  // 색마다 [거칠기, 1 금속 2 나무, 구석 그늘]
  MATS = { [CHAR]: [0.93], [CHAR2]: [0.9], [DUST]: [0.95], [RUST]: [0.82], [RUST2]: [0.78], [ASH]: [0.96], [OX]: [0.8], [WOOD]: [0.72, 2], [WOOD2]: [0.75, 2], '#a8875f': [0.6, 2], [GOLD]: [0.32, 1], [STEEL]: [0.38, 1], [RED]: [0.5], [CREAM]: [0.55], [NAVY]: [0.45], '#d8c9a4': [0.9], '#efe6d2': [0.5], '#d9a184': [0.6], '#3a2a20': [0.8], '#20222b': [0.75], '#ffffff': [0.8] };

/* ───── 빛나는 점: 전구, 촛불, 바닥에 번진 빛. 모두 한 번에 그린다 ───── */
const glowU = { uT: U.uT, uH: { value: 360 } };
const glowMat = new THREE.ShaderMaterial({
  uniforms: glowU,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  // iP 자리와 크기, iC 색과 종류(0 전구 1 촛불 2 바닥 빛 3 둥근 빛무리)+박자
  vertexShader: `attribute vec4 iP,iC;uniform float uT,uH;varying vec2 q;varying vec3 c;varying float k,z;
float h(float x){return fract(sin(x*91.7)*437.58);}
void main(){vec3 p=(modelMatrix*vec4(iP.xyz,1.)).xyz,R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),T=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
float s=iP.w,d=distance(p,cameraPosition),a=1.;k=floor(iC.w);z=fract(iC.w);q=position.xy;
if(k<.5){s=max(s,3.2*d/(projectionMatrix[1][1]*uH));a*=(.8+.2*sin(uT*3.1+z*40.))*(z>.93?step(.3,h(z*37.+floor(uT*9.)*.17)):1.);p+=(cameraPosition-p)/d*.09;}
else if(k<1.5){a*=.82+.18*sin(uT*(9.+z*7.)+z*50.);p+=vec3(0.,1.,0.)*s*.9*(q.y+.75)*(.9+.12*sin(uT*11.+z*60.))+R*(q.x*.5+sin(uT*5.+z*30.)*.12*(q.y+1.))*s;}
else a*=.92+.08*sin(uT*7.+z*30.);
if(k>1.5&&k<2.5)p+=vec3(q.x,0.,-q.y)*s;else if(k<.5||k>2.5)p+=(R*q.x+T*q.y)*s;
c=iC.rgb*a*(1.-smoothstep(140.,250.,d));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader: `varying vec2 q;varying vec3 c;varying float k,z;void main(){float r=length(q),a;vec3 o=c;
if(k<.5){a=smoothstep(.34,.12,r)*3.+pow(max(0.,1.-r),3.)*.55;o=mix(c,vec3(dot(c,vec3(.4))),smoothstep(.3,.0,r)*.55);}
else if(k<1.5){float y=q.y*.5+.5,w=.62*sqrt(max(0.,y))*(1.-y)*2.3,h=1.-abs(q.x)/max(w,.02);a=smoothstep(0.,.55,h)*smoothstep(.0,.12,y)*3.;o=mix(c,vec3(1.,.93,.72)*c.r,smoothstep(.35,.95,h));o=mix(o,vec3(.12,.2,.6)*c.r,smoothstep(.22,.05,y)*.8);}
else{a=max(0.,1.-r);a*=a;if(k>2.5)a*=a;}
if(a<.003)discard;gl_FragColor=vec4(o*a,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
});
function glows(L) {
  const q = new THREE.PlaneGeometry(2, 2),
    g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', q.attributes.position);
  g.setIndex(q.index);
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((l) => l.slice(0, 4))), 4));
  g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((l) => l.slice(4))), 4));
  const m = new THREE.Mesh(g, glowMat);
  m.frustumCulled = false;
  m.renderOrder = 4;
  return m;
}

/* ───── 그림: 바닥, 간판과 사진 ───── */
const GP = 1024 / 33.4; // 바닥 그림 1m 의 점 수
const blot = (g, x, y, r, c, a) => {
  const d = g.createRadialGradient(x, y, 0, x, y, r);
  d.addColorStop(0, `rgba(${c},${a})`);
  d.addColorStop(0.55, `rgba(${c},${a * 0.55})`);
  d.addColorStop(1, `rgba(${c},0)`);
  g.fillStyle = d;
  g.fillRect(x - r, y - r, r * 2, r * 2);
};
function floorTex(burnt) {
  sd = 4021;
  return canvasTex(1024, 1024, (g) => {
    const M = 512,
      at = (a, r) => [M + sin(a) * r * GP, M + cos(a) * r * GP],
      each = (n, f) => {
        for (let i = 0; i < n; i++) f(rnd() * TAU, i);
      },
      arc = (r, a0, a1) => {
        g.beginPath();
        g.arc(M, M, r * GP, a0, a1);
      };
    g.fillStyle = burnt ? '#4b443c' : '#5d4f3e';
    g.fillRect(0, 0, 1024, 1024);
    each(420, () => blot(g, rnd() * 1024, rnd() * 1024, rr(14, 70), burnt ? (rnd() < 0.5 ? '32,28,25' : '104,97,88') : rnd() < 0.5 ? '58,47,36' : '128,108,80', rr(0.08, 0.26)));
    if (burnt) each(90, (a) => blot(g, ...at(a, rr(13.2, 21)), rr(10, 34), '62,74,40', rr(0.15, 0.4))); // 가장자리에 돌아온 풀
    // 가운데 둥근 무대의 모래
    const s = g.createRadialGradient(M, M, 0, M, M, 4.6 * GP);
    s.addColorStop(0, burnt ? '#3f352b' : '#c9a673');
    s.addColorStop(0.8, burnt ? '#584a3a' : '#b98f5c');
    s.addColorStop(1, burnt ? '#2a2420' : '#8f6b42');
    g.fillStyle = s;
    arc(4.6, 0, 7);
    g.fill();
    if (!burnt) {
      // 갈퀴로 고른 결과 별 무늬, 정문에서 무대까지 깐 붉은 깔개
      g.strokeStyle = 'rgba(96,66,36,.35)';
      g.lineWidth = 1.2;
      for (let r = 0.5; r < 4.4; r += 0.16) (arc(r, 0, 7), g.stroke());
      g.fillStyle = 'rgba(150,34,24,.62)';
      g.beginPath();
      for (let i = 0; i < 16; i++) g.lineTo(...at((i * PI) / 8, i & 1 ? 1.15 : 3));
      g.fill();
      g.fillStyle = '#6e1712';
      g.fillRect(M - 1.15 * GP, M + 4.9 * GP, 2.3 * GP, 9.6 * GP);
      g.fillStyle = '#b48a3c';
      for (const x of [-1.08, 0.98]) g.fillRect(M + x * GP, M + 4.9 * GP, 0.1 * GP, 9.6 * GP);
    } else {
      // 폭발이 바깥으로 쓸고 간 줄과 타 버린 계단석이 남긴 둥근 자국
      each(150, (a) => {
        const r = rr(1, 7),
          [x, y] = at(a, r),
          [X, Y] = at(a + rr(-0.05, 0.05), r + rr(3, 9)),
          d = g.createLinearGradient(x, y, X, Y),
          c = rnd() < 0.72 ? '14,12,11' : '134,127,118';
        d.addColorStop(0, `rgba(${c},${rr(0.12, 0.42)})`);
        d.addColorStop(1, `rgba(${c},0)`);
        g.strokeStyle = d;
        g.lineWidth = rr(2, 15);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(X, Y);
        g.stroke();
      });
      each(54, (a, i) => {
        g.strokeStyle = rnd() < 0.7 ? `rgba(12,10,9,${rr(0.3, 0.7)})` : `rgba(146,139,130,${rr(0.15, 0.4)})`;
        g.lineWidth = rr(3, 9);
        arc(6.1 + (i % 6), a, a + rr(0.12, 0.6));
        g.stroke();
      });
      each(120, (a) => blot(g, ...at(a, Math.sqrt(rnd()) * 12.4), rr(18, 80), '10,9,8', rr(0.14, 0.42)));
      each(160, (a) => blot(g, ...at(a, Math.sqrt(rnd()) * 13), rr(5, 30), '158,150,140', rr(0.1, 0.34)));
      // 사람들이 다녀가며 낸 길
      each(110, (_, i) => {
        const t = rnd();
        i % 2 ? blot(g, M + rr(-0.9, 0.9) * GP, M + lerp(3, 16.6, t) * GP, rr(10, 24), '116,105,90', rr(0.07, 0.2)) : blot(g, M + lerp(-2.5, 5.6, t) * GP, M + (14.6 + rr(-0.6, 0.8)) * GP, rr(10, 26), '122,110,94', rr(0.1, 0.24));
      });
      each(900, (a) => {
        g.fillStyle = rnd() < 0.7 ? 'rgba(9,8,8,.75)' : 'rgba(168,160,150,.5)';
        g.save();
        g.translate(...at(a, Math.sqrt(rnd()) * 14));
        g.rotate(rnd() * 3);
        g.fillRect(0, 0, rr(1, 6), rr(1, 2.4));
        g.restore();
      });
    }
    each(9000, () => {
      const v = (rnd() * 90 + (burnt ? 20 : 50)) | 0;
      g.fillStyle = `rgba(${v + 8},${v + 3},${v},.22)`;
      g.fillRect(rnd() * 1024, rnd() * 1024, rr(1, 2.6), rr(1, 2.6));
    });
  });
}
// 붓글씨: 글자의 획마다 긴 축을 따라 붓털 여러 가닥을 긋는다. 끝으로 갈수록 가늘고 메마르다
function brush(g, text, cx, cy, h, col) {
  const { w, polys } = strokes(text, 4, 17, 14),
    k = h / 100,
    X = (p) => [cx + (p[0] - w / 2) * k, cy + (p[1] - 50) * k],
    mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  g.lineCap = 'round';
  g.strokeStyle = col;
  for (const p of polys) {
    let a = mid(p[0], p[1]),
      b = mid(p.at(-2), p.at(-3)), // 여섯 모 획은 가운데가 꺾인다
      m = p.length === 6 ? mid(p[5], p[2]) : mid(a, b),
      wide = len(p[0], p[1]);
    if (p.length === 4) {
      b = mid(p[3], p[2]);
      if (len(mid(p[0], p[3]), mid(p[1], p[2])) > len(a, b)) ((a = mid(p[0], p[3])), (b = mid(p[1], p[2])), (wide = len(p[0], p[3])));
      m = mid(a, b);
    }
    const l = len(a, b),
      nx = -(b[1] - a[1]) / l,
      ny = (b[0] - a[0]) / l,
      c = mid(a, b).map((v, i) => 2 * m[i] - v),
      bow = rr(-3, 3),
      n = 26;
    wide *= 1.28;
    for (let i = 0; i < n; i++) {
      const o = (i / (n - 1) - 0.5) * wide,
        edge = 1 - Math.abs(i / (n - 1) - 0.5) * 2,
        s = (-rr(0, 5) * edge) / l,
        e = 1 + rr(-0.14, 0.05) + edge * 0.07,
        dry = rnd() < 0.34 ? rr(0.5, 0.85) : 9;
      g.lineWidth = (wide / n) * k * rr(1.1, 2.1);
      let was = null;
      for (let t = 0; t <= 14; t++) {
        const f = lerp(s, e, t / 14),
          q = o * (1 - 0.5 * Math.max(0, f) ** 2.4) + bow * sin(f * PI),
          at = [nx, ny].map((v, j) => (1 - f) ** 2 * a[j] + 2 * f * (1 - f) * c[j] + f * f * b[j] + v * q);
        if (was && !(f > dry && rnd() < 0.6)) {
          g.globalAlpha = f > 0.75 ? rr(0.55, 1) : 1;
          g.beginPath();
          g.moveTo(...X(was));
          g.lineTo(...X(at));
          g.stroke();
        }
        was = at;
      }
    }
  }
  g.globalAlpha = 1;
}
const NAME = '달무리 서커스';
// 위 절반은 간판, 아래 절반은 사진 열 장과 포스터와 쪽지와 이름표
function paperTex(burnt) {
  sd = 90210;
  const oval = (g, c, x, y, w, h) => {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, 7);
    g.fill();
  };
  const into = (g, x, y, w, h, f) => {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    f();
    g.restore();
  };
  return canvasTex(1024, 512, (g) => {
    const b = g.createLinearGradient(0, 0, 0, 256);
    b.addColorStop(0, '#101a38');
    b.addColorStop(1, '#1d2b56');
    g.fillStyle = b;
    g.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(255,236,190,${rr(0.2, 0.8)})`;
      g.fillRect(rnd() * 1024, rnd() * 256, rr(1, 2.6), rr(1, 2.6));
    }
    for (const [r, a] of [[118, 0.5], [104, 0.22], [131, 0.16]]) {
      g.strokeStyle = `rgba(240,206,140,${a})`;
      g.lineWidth = 5;
      g.beginPath();
      g.ellipse(512, 128, r * 3.9, r, 0, 0, 7);
      g.stroke();
    }
    brush(g, NAME, 512, 130, 138, '#f6e6c0');
    if (burnt) {
      for (let i = 0; i < 70; i++) {
        const t = rnd() ** 0.7;
        blot(g, lerp(1024, 250, t), rnd() * 256, rr(24, 95), '9,7,6', rr(0.25, 0.8) * (1 - t * 0.5));
      }
      for (let i = 0; i < 130; i++) {
        g.fillStyle = `rgba(${rnd() < 0.6 ? '10,8,7' : '92,60,40'},${rr(0.2, 0.6)})`;
        g.fillRect(rnd() * 1024, rr(0, 200), rr(1, 4), rr(20, 110));
      }
    }
    // 사진: 바랜 배경 앞에 선 단원들
    for (let i = 0; i < 10; i++) {
      const x = (i % 5) * 128,
        y = 256 + ((i / 5) | 0) * 128,
        kid = i % 3 === 1;
      g.fillStyle = '#efe9db';
      g.fillRect(x, y, 128, 128);
      into(g, x + 8, y + 8, 112, 112, () => {
        g.fillStyle = ['#8e8570', '#6f7a7c', '#a0886a', '#5d6a72', '#93806f'][i % 5];
        g.fillRect(x, y, 128, 128);
        blot(g, x + 64, y + 50, 80, '255,240,210', 0.35);
        for (const o of i % 4 === 2 ? [-24, 22] : [0]) {
          const s = kid ? 0.82 : 1,
            X = x + 64 + o,
            Y = y + (kid ? 66 : 54),
            sk = ['#c79a7c', '#d8b093', '#a87a5c'][(i + (o > 0)) % 3];
          oval(g, i === ASHER ? '#16151a' : ['#3b2f3a', '#6b2f2a', '#2f3f4b', '#5a4a30'][(i + (o > 0) * 2) % 4], X, Y + 62 * s, 36 * s, 40 * s);
          g.fillStyle = sk;
          g.fillRect(X - 7 * s, Y + 12 * s, 14 * s, 16 * s);
          oval(g, '#2a1f1a', X, Y - 4 * s, 20 * s, (i & 1 ? 25 : 21) * s);
          oval(g, sk, X, Y + 2 * s, 15 * s, 19 * s);
          for (const e of [-6, 6]) oval(g, '#1d1512', X + e * s, Y + 1, 1.8, 1.4);
          g.strokeStyle = '#6b3a30';
          g.lineWidth = 1.6;
          g.beginPath();
          if (i === ASHER) g.moveTo(X - 5, Y + 11), g.lineTo(X + 5, Y + 10.5);
          else g.arc(X, Y + 6 * s, 6 * s, 0.5, 2.6);
          g.stroke();
          if (i % 4 === 0) oval(g, RED, X, Y + 5, 4.6, 4.6); // 광대의 빨간 코
        }
      });
    }
    g.fillStyle = '#7c1d17';
    g.fillRect(640, 256, 192, 256);
    g.strokeStyle = '#d9b566';
    g.lineWidth = 4;
    g.strokeRect(649, 265, 174, 238);
    g.beginPath();
    g.arc(736, 376, 43, 0, 7);
    g.stroke();
    oval(g, '#efd9a0', 736, 376, 30, 30);
    oval(g, '#7c1d17', 749, 369, 27, 27);
    brush(g, '달무리', 736, 302, 42, '#f6e6c0');
    brush(g, '하루 더', 736, 444, 32, '#ffd98a');
    brush(g, '1월 31일 무료', 736, 481, 17, '#f6e6c0');
    g.fillStyle = '#e4d8bd';
    g.fillRect(832, 256, 192, 160);
    g.fillStyle = 'rgba(40,46,80,.8)';
    for (let j = 0; j < 6; j++) for (let q = 0; q < 9; q++) if (rnd() < 0.85) g.fillRect(850 + q * 17, 276 + j * 21, rr(7, 14), rr(1.6, 3));
    g.fillStyle = '#efe6d2';
    g.fillRect(832, 416, 192, 96);
    brush(g, '애셔', 928, 464, 62, '#1c1a20');
  });
}
// 그림에서 오려 낸 한 장. i 0~9 사진(ASHER 는 애셔), 10 포스터, 11 쪽지, 12 애셔의 이름표
const ASHER = 3;
const card = (i, w, h) => {
  const g = new THREE.PlaneGeometry(w, h),
    t = g.attributes.uv,
    [x, l, v, m] = i < 10 ? [(i % 5) / 8, 1 / 8, i < 5 ? 0.25 : 0, 0.25] : i > 10 ? [0.8125, 0.1875, ...(i > 11 ? [0, 0.1875] : [0.1875, 0.3125])] : [0.625, 0.1875, 0, 0.5];
  for (let k = 0; k < 4; k++) t.setXY(k, x + t.getX(k) * l, v + t.getY(k) * m);
  return g;
};

/* ───── 모양 도구 ───── */
const _a = V(),
  _b = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  put = (g, x, y, z, yaw = 0, pitch = 0, roll = 0) => g.applyMatrix4(_m.makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')).setPosition(x, y, z));
// 두 점을 잇는 기둥. rough 면 겉이 우툴두툴하고, c2 를 주면 두 색이 나선으로 감긴다
function pole(c, a, b, r0, r1, n = 8, seg = 1, rough = 0, c2) {
  _a.set(...a);
  _b.set(...b).sub(_a);
  const l = _b.length();
  let g = new THREE.CylinderGeometry(r1, r0, l, n, seg, !rough);
  const p = g.attributes.position;
  if (rough) {
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i),
        t = Math.atan2(p.getX(i), p.getZ(i)),
        k = 1 + rough * (sin(t * 3 + y * 2.3) * 0.5 + sin(t * 5 - y * 4.1) * 0.35);
      p.setXYZ(i, p.getX(i) * k, y, p.getZ(i) * k);
    }
    g.computeVertexNormals();
  }
  g = paint(g, c);
  if (c2) {
    // 세로 칸을 비틀고 칸마다 번갈아 칠한다
    const k = new THREE.Color(c2),
      q = g.attributes.position,
      m = g.attributes.normal;
    for (let i = 0; i < q.count; i++) {
      const t = q.getY(i) * 2.6,
        [x, z, X, Z] = [q.getX(i), q.getZ(i), m.getX(i), m.getZ(i)];
      q.setXYZ(i, x * cos(t) + z * sin(t), q.getY(i), z * cos(t) - x * sin(t));
      m.setXYZ(i, X * cos(t) + Z * sin(t), m.getY(i), Z * cos(t) - X * sin(t));
      if (((i / (6 * seg)) | 0) % (n / 2) < n / 4) g.attributes.color.setXYZ(i, k.r, k.g, k.b);
    }
  }
  return g.applyQuaternion(_q.setFromUnitVectors(V(0, 1, 0), _b.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}
// 둥글게 돌린 면의 일부. pts [반지름, 높이]
const arcs = (c, pts, a, len, n) => paint(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n, a, len), c);
// 꼭짓점 색을 자리마다 조금씩 흔든다
function mottle(g, k) {
  const p = g.attributes.position,
    c = g.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const f = 1 + k * (sin(p.getX(i) * 3.1 + p.getY(i) * 2.3) * 0.5 + sin(p.getZ(i) * 4.7 - p.getY(i) * 5.9) * 0.5);
    c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f);
  }
  return g;
}
const MASTS = [[1, -1], [-1, -1], [-1, 1], [1, 1]].map(([x, z]) => [[x * 5, 0.1, z * 1.7], [x * 0.7, 13.5, z * 0.35]]), // 가운데로 기대어 꼭대기를 받치는 큰 기둥 넷
  LEFT = [[2, 0.66], [3, 0.34], [4, 0.5], [6, 0.12], [7, 0.24], [8, 0.36], [9, 0.1], [10, 0.52], [12, 0.42], [13, 0.72]], // 불에 남은 갈비: 번호와 꼭대기 쪽 끝
  SNAP = [mix3(...MASTS[1], 0.36), [3.9, 0.4, -4.5]], // 부러져 무대 뒤쪽에 걸친 기둥
  LOG = [[5.6, 0.32, 0.4], [11.2, 0.6, -3.8]],
  // 남은 무대 테두리: 시작 각과 길이. 앞쪽은 걸어 드나드는 자리라 비워 둔다
  CURB = [[1.3, 0.5], [1.95, 0.3], [2.35, 0.5], [3.45, 0.55], [4.12, 0.72], [4.95, 0.34]];

/* ───── 도시에 놓는 것: 부딪히는 상자와 먼 바닥. buildCity 가 부른다 ───── */
export function circusLot() {
  const at = (x, z, w, d, h, hook, y = 0) => solid(LOT.x + x, LOT.z + z, w, d, y, h, hook),
    along = (a, b, n, w) => {
      for (let i = 0; i < n; i++) {
        const p = mix3(a, b, i / n),
          q = mix3(a, b, (i + 1) / n);
        at((p[0] + q[0]) / 2, (p[2] + q[2]) / 2, Math.abs(p[0] - q[0]) + w, Math.abs(p[2] - q[2]) + w, Math.abs(p[1] - q[1]) + w, true, Math.max(0, Math.min(p[1], q[1]) - w / 2));
      }
    };
  plate(LOT.x, LOT.z, 33, 33, 0, 0.1, '#3b3631', false);
  along(...MASTS[0], 8, 0.34);
  along(MASTS[1][0], SNAP[0], 3, 0.36);
  along(SNAP[0], mix3(...SNAP, 4 / 7), 4, 0.3); // 머리 높이의 한 토막은 비워 밑으로 지나가게 한다
  along(mix3(...SNAP, 5 / 7), SNAP[1], 2, 0.3);
  along(...LOG, 5, 0.3);
  at(-4.95, 1.68, 0.42, 0.42, 1.7);
  for (const [a, l] of CURB)
    for (let i = 0, n = Math.round(l / 0.16); i < n; i++) {
      const [x, , z] = polar(a + ((i + 0.5) * l) / n, 4.65, 0);
      at(x, z, 0.6, 0.6, 0.5);
    }
  for (const [k] of LEFT) {
    const [x, , z] = polar(ribAt(k), 11.95, 0);
    at(x, z, 0.3, 0.3, 4.5, true);
  }
  at(4.7, 12.35, 2.5, 0.6, 1.75);
  at(-6.2, 13.35, 6, 0.5, 2);
  at(-2.8, 13.65, 0.4, 0.4, 3.6);
}

/* ───── 불탄 터 ───── */
// 이야기 장면에서 사람이 서거나 지나가는 자리에는 잔해를 두지 않는다
const clear = (x, z) => (z > -1 && Math.abs(x) < 4.2) || (z > 0.4 && z < 8 && x > 0 && x < 8.2) || (z > 9.5 && Math.abs(x) < 9);
function ruin() {
  sd = 777;
  const H = [],
    soft = [],
    papers = [],
    memo = { H: [], papers: [], soft: [] }, // 불이 난 뒤에 사람들이 두고 간 것과 그 뒤에 돋은 풀. 그 새벽(ash)에는 없다
    L = [];
  // 바닥: 재 더미와 파인 자리
  const g = new THREE.PlaneGeometry(33.4, 33.4, 28, 28).rotateX(-PI / 2),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      r = Math.hypot(x, z),
      e = clamp((14 - Math.max(Math.abs(x), Math.abs(z))) / 2.5, 0, 1) * (clear(x, z) ? 0.15 : 1),
      n = sin(x * 0.9 + 1) * sin(z * 1.1 + 2) + 0.6 * sin(x * 2.3 - z * 1.7);
    p.setY(i, FLOOR + e * Math.max(0, (Math.exp(-((r - 10.8) ** 2) / 1.6) * 0.17 + Math.exp(-((r - 5.3) ** 2) / 0.4) * 0.08) * (0.7 + 0.5 * n) + 0.035 * n));
  }
  g.computeVertexNormals();
  // 갈비뼈처럼 남은 철골: 두 줄의 강관을 가는 대각재로 엮었다. 끝은 열에 녹아 처진다
  for (const [k, end] of LEFT) {
    const a = ribAt(k),
      lean = rr(-0.05, 0.05),
      n = Math.max(4, Math.round((1 - end) * 15)),
      A = [],
      B = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        [r, y] = skin(a, lerp(1, end, t)),
        d = t ** 4 * (0.5 + 1.5 * (1 - end));
      A.push(polar(a + lean * t * t, r - d * 0.25, y - d * 0.62));
      B.push(polar(a + lean * t * t, r - 0.17 - d * 0.32, y - 0.27 - d * 0.62));
    }
    H.push(tube(k % 3 ? RUST : RUST2, A, 0.055, n + 2, 4), tube(RUST2, B, 0.038, n + 1, 3));
    for (let i = 0; i < n; i++) H.push(pole(RUST2, i & 1 ? A[i] : B[i], i & 1 ? B[i + 1] : A[i + 1], 0.02, 0.02, 3));
    const [x, , z] = polar(a, 11.95, 0);
    H.push(pole(RUST, [x, 0.05, z], [x * 1.004, 4.6, z * 1.004], 0.075, 0.065, 6, 4), put(box(RUST2, 0.42, 0.06, 0.42), x, 0.16, z, a));
  }
  // 처마 고리의 토막
  for (const [k, n] of [[3, 1], [6, 3], [12, 1]]) H.push(tube(RUST, Array.from({ length: n * 5 + 1 }, (_, i) => polar(ribAt(k) + (i / 5) * DA, 11.98, 4.6 - 0.18 * sin(((i % 5) / 5) * PI))), 0.045, n * 6, 5));
  // 큰 기둥: 하나는 서 있고, 하나는 부러져 무대 뒤에 걸쳤고, 하나는 그루터기, 하나는 바깥으로 쓰러졌다
  const shards = (b, d, r) =>
      Array.from({ length: 6 }, (_, i) => {
        const o = polar((i / 6) * TAU, r * 0.62, 0);
        return pole(DUST, b.map((v, q) => v - d[q] * 0.1 + o[q]), b.map((v, q) => v + d[q] * rr(0.18, 0.62) + o[q] * 1.05), r * 0.42, 0.004, 4);
      }),
    char = (a, b, r0, r1, seg) => H.push(mottle(pole(CHAR, a, b, r0, r1, 9, seg, 0.1), 0.5)),
    [m0, m1, m2] = MASTS,
    stub = mix3(...m2, 0.11);
  char(...m0, 0.2, 0.13, 14);
  char(m1[0], SNAP[0], 0.21, 0.185, 7);
  char(...SNAP, 0.185, 0.13, 10);
  char(m2[0], stub, 0.21, 0.2, 3);
  char(...LOG, 0.19, 0.14, 8);
  H.push(shards(SNAP[0], [0.25, 0.97, 0.15], 0.19), shards(SNAP[0], [-0.5, 0.35, 0.2], 0.16), shards(stub, [0.25, 0.97, -0.15], 0.2), shards(LOG[0], [-0.8, 0.06, 0.6], 0.17));
  for (const [[x, , z]] of MASTS) H.push(put(cbox(RUST2, 0.8, 0.1, 0.8, 0.03), x, 0.15, z));
  for (const [[x, , z]] of [m0, m1, m2]) H.push(pole(RUST, [x, 0.16, z], [x * 0.985, 0.62, z * 0.985], 0.27, 0.25, 10));
  // 꼭대기 고리가 서 있는 기둥에 매달려 있고, 끊긴 강철 줄이 늘어졌다
  const top = [0.55, 13.3, -0.5];
  H.push(put(ringG(RUST, 0.85, 0.05, 0, 0, 0, 4.6), 0.15, 13.05, -0.2, 0.6, 0.5), pole(RUST2, [0.55, 13.4, -0.5], [0.45, 14.6, -0.42], 0.05, 0.03, 5), orb(GOLD, 0.1, 0.44, 14.66, -0.41, 1, 1, 1, 8, 6));
  for (const b of [polar(ribAt(6), 11.9, 4.5), polar(ribAt(9), 11.9, 4.5), polar(ribAt(4), 9.2, 7)]) H.push(tube(CHAR2, [top, mix3(top, b, 0.5).map((v, i) => (i === 1 ? v - 0.9 : v)), b], 0.014, 8, 3));
  // 무대 테두리: 칠이 그을리고 군데군데 무너졌다
  for (const [a, l] of CURB) {
    const n = Math.max(3, Math.round(l / 0.13)),
      o = rr(0, 0.08);
    H.push(mottle(arcs(rnd() < 0.6 ? OX : DUST, [[4.86, 0], [4.86, 0.4 - o], [4.72, 0.47 - o], [4.5, 0.46 - o], [4.42, 0.36 - o], [4.44, 0]], a, l, n), 0.55));
    H.push(mottle(arcs(CHAR2, [[4.9, 0.42 - o], [4.76, 0.51 - o], [4.5, 0.5 - o], [4.4, 0.4 - o]], a + 0.02, l * 0.8, n), 0.4));
    for (const e of [a, a, a + l, a + l]) H.push(put(box(rnd() < 0.5 ? OX : CHAR2, rr(0.2, 0.45), rr(0.12, 0.28), rr(0.2, 0.4)), ...polar(e + rr(-0.05, 0.05), rr(4.3, 5), 0.18), rnd() * 6, rr(-0.4, 0.4), rr(-0.4, 0.4)));
  }
  // 타다 만 계단석 뼈대
  for (const [a0, n] of [[1.38, 3], [2.35, 3], [4.25, 4]])
    for (let i = 0; i < n; i++) {
      const a = a0 + i * 0.21,
        h = rr(1.3, 2.5),
        r1 = 6.2 + (h - 0.3) * 2.05;
      H.push(pole(CHAR, polar(a, 6.2, 0.2), polar(a, r1, h), 0.06, 0.05, 4), pole(CHAR, polar(a, r1, 0.1), polar(a, r1, h + rr(0, 0.5)), 0.055, 0.04, 4));
      for (let q = 6.6; i && q < r1; q += 1.02) if (rnd() < 0.75) H.push(put(box(rnd() < 0.7 ? CHAR : DUST, 0.24, 0.05, q * 0.21 * rr(0.6, 1.1)), ...polar(a - 0.105, q, 0.35 + (q - 6.2) / 2.05), a - 0.105 + PI / 2 + rr(-0.1, 0.1), rr(-0.12, 0.12), rr(-0.12, 0.12)));
    }
  // 흩어진 널빤지와 잔해, 별 받침대, 외발자전거
  for (let i = 0; i < 60; i++) {
    const [x, , z] = polar(rnd() * TAU, rr(5.4, 12.6), 0);
    if (!clear(x, z)) H.push(put(box([CHAR, CHAR2, DUST, ASH, RUST][(rnd() * 5) | 0], rr(0.08, 0.3), rr(0.04, 0.14), rr(0.35, 1.9)), x, 0.2 + rr(0, 0.1), z, rnd() * 6.3, rr(-0.16, 0.16), rr(-0.3, 0.3)));
  }
  H.push(put(join(turn(OX, [[0, 0.62], [0.05, 0.64], [0.5, 0.48], [0.56, 0.52], [0.62, 0.5], [0.62, 0]], 1, 1, 14), ringG(GOLD, 0.55, 0.025, 0, 0.3, 0)), 2.6, 0.62, -2.2, 0.4, 1.35, 0.1));
  H.push(put(join(ringG(RUST, 0.32, 0.022), Array.from({ length: 7 }, (_, i) => pole(RUST2, [0, 0, 0], polar((i / 7) * TAU, 0.32, 0), 0.006, 0.006, 3)), pole(RUST2, [0, 0, 0], [0.1, 0.05, -0.75], 0.02, 0.02, 5), put(cbox(CHAR, 0.12, 0.06, 0.26, 0.02), 0.1, 0.06, -0.85)), -3.1, 0.21, -1.9, 1.2, 0.08));
  // 정문 아치의 남은 기둥
  H.push(mottle(pole(OX, [-2.72, 0.1, 13.7], [-2.9, 3.5, 13.6], 0.17, 0.14, 8, 6, 0.08), 0.5), shards([-2.9, 3.5, 13.6], [0, 1, 0], 0.14), put(cbox(CHAR2, 0.55, 0.3, 0.55, 0.04), -2.72, 0.25, 13.7));
  H.push(mottle(pole(CHAR2, [2.72, 0.1, 13.7], [2.8, 0.42, 13.73], 0.17, 0.16, 8, 2, 0.12), 0.5), shards([2.8, 0.4, 13.73], [0.06, 0.5, 0], 0.12));
  // 간판: 떨어져 비스듬히 기대었고 오른쪽 위가 녹아 흘러내렸다. u 왼쪽 0 → 오른쪽 1, v 위 0 → 아래 1
  const SX = -6.2,
    SZ = 13.5,
    bend = (u, v) => {
      const melt = clamp((u - 0.52) / 0.48, 0, 1) ** 1.6,
        y = lerp(1.86 + 0.32 * sin(u * PI), 0, v) - melt * (0.5 + 0.35 * sin(u * 31) + 0.2 * sin(u * 57)) * (1 - v) * 0.95;
      return [(u - 0.5) * 6.1 + 0.12 * sin(v * 5 + u * 3) * melt, y, -0.34 * (y / 1.9) + 0.09 * sin(u * 9 + v * 2) * (0.3 + melt) + melt * 0.22 * sin(v * 7)];
    },
    face = sheet(30, 8, bend, (u, v) => [u, 1 - v * 0.5]);
  for (const k of ['aB', 'color']) face.deleteAttribute(k);
  papers.push(put(face, SX, 0.17, SZ, 0.06));
  for (const v of [0, 1]) H.push(put(tube(v ? CHAR2 : RUST, Array.from({ length: 13 }, (_, i) => bend(i / 12, v)), 0.05, 18, 5), SX, 0.17, SZ, 0.06));
  for (const u of [0, 0.36, 0.72, 1]) H.push(put(pole(CHAR2, bend(u, 0.02), bend(u, 1), 0.045, 0.045, 4), SX, 0.17, SZ - 0.07, 0.06));
  for (const x of [-1.9, 1.1]) H.push(pole(CHAR, [SX + x, 0.12, SZ - 1], [SX + x + 0.1, 1.55, SZ - 0.38], 0.06, 0.05, 5));

  // ── 추모 자리: 사진판(가운데 4.7, 12.35), 촛불, 꽃, 두고 간 물건
  {
  const { H, papers } = memo;
  const B = [],
    photo = (i, w, h, x, y, z, yaw = 0, pitch = 0, roll = 0) => papers.push(put(put(card(i, w, h), x, y, z, yaw, pitch, roll), 4.7, 0, 12.3, -0.16));
  B.push(cbox(WOOD2, 2.5, 1.18, 0.05, 0.015, 0, 1.12, -0.04), cbox(WOOD, 2.62, 0.08, 0.1, 0.015, 0, 1.74, -0.03), cbox(WOOD, 2.62, 0.08, 0.12, 0.015, 0, 0.52, -0.02));
  for (const x of [-1.12, 1.12]) B.push(pole(WOOD, [x, 0.12, 0.05], [x, 1.78, -0.1], 0.045, 0.045, 5), pole(WOOD2, [x, 0.12, -0.55], [x, 1.3, -0.1], 0.03, 0.03, 4));
  photo(10, 0.44, 0.58, 0, 1.16, 0.002, 0, 0, 0.02);
  [[-0.98, 1.42, 0.24], [-0.68, 1.38, 0.26], [-0.94, 1.02, 0.28], [-0.55, 0.98, 0.25], [0.5, 1.4, 0.27], [0.83, 1.44, 0.22], [0.52, 1.0, 0.24], [0.88, 1.05, 0.3], [1.08, 0.74, 0.2], [-1.06, 0.72, 0.2]].forEach(([x, y, s], i) => photo(i, s, s, x, y, 0, 0, 0, rr(-0.12, 0.12)));
  photo(12, 0.26, 0.13, -0.55, 0.775, 0.003, 0, 0, -0.04);
  photo(11, 0.24, 0.2, -0.25, 0.72, 0, 0, 0, 0.1);
  photo(11, 0.24, 0.2, 0.3, 0.74, 0, 0, 0, -0.07);
  for (const [x, z, i, s] of [[-1.35, 0.55, 1, 0.34], [1.3, 0.5, 6, 0.36], [-0.5, 0.42, 4, 0.3], [0.62, 0.46, 3, 0.32]]) {
    B.push(put(join(cbox(GOLD, s + 0.05, s + 0.05, 0.03, 0.008), box(CHAR, 0.03, s * 0.9, 0.02, 0, -0.02, -0.1).rotateX(0.35)), x, 0.13 + s / 2, z, 0, -0.24));
    photo(i, s, s, x, 0.135 + s / 2, z + 0.018, 0, -0.24);
  }
  H.push(put(join(B), 4.7, 0, 12.3, -0.16));
  // 정문 앞을 가로지르는 촛불 줄과 사진판 앞의 촛불 무리
  for (let i = 0; i < 44; i++) {
    const row = i < 24,
      t = row ? i / 23 : rnd(),
      x = row ? lerp(-2.3, 3.2, t) + rr(-0.1, 0.1) : rr(3.2, 6.2),
      z = row ? 13.75 + 0.3 * sin(t * 9) + rr(-0.14, 0.2) : rr(13, 14.1),
      h = rr(0.07, 0.28),
      r = rr(0.028, 0.05);
    H.push(cyl(i % 7 === 3 ? RED : i & 1 ? CREAM : '#efe6d2', r * 1.05, r, h, x, 0.12 + h / 2, z, 6), paint(new THREE.CircleGeometry(r * 1.8, 7).rotateX(-PI / 2).translate(x, 0.135, z), CREAM));
    if (i % 5 === 2) H.push(paint(new THREE.CylinderGeometry(r * 1.7, r * 1.6, h * 0.8, 8, 1, true).translate(x, 0.12 + h * 0.4, z), OX));
    if (i % 6 !== 5) L.push([x, 0.125 + h, z, 0.034, 1.5, 0.75, 0.22, 1 + rnd() * 0.98]);
  }
  L.push([1.2, 0.19, 13.7, 4.4, 0.24, 0.11, 0.03, 2.3], [4.7, 0.5, 13.5, 1.7, 0.16, 0.07, 0.018, 3.6], [-0.9, 0.3, 13.8, 0.9, 0.12, 0.05, 0.013, 3.2], [1.3, 0.3, 13.8, 0.9, 0.12, 0.05, 0.013, 3.8]);
  // 꽃다발: 종이로 싼 줄기와 봉오리
  const PET = ['#e9e2d6', '#d8cfe0', RED, '#e6c9a0', '#c98a96'],
    bloom = (c, x, y, z, s) => turn(c, [[-s * 0.7, 0], [s * 0.35, s], [s * 0.1, s * 0.4], [s * 0.5, 0]], 1, 1, 5).translate(x, y, z);
  for (let i = 0; i < 15; i++) {
    const up = i % 3 === 0,
      q = [paint(new THREE.ConeGeometry(0.13, 0.42, 7, 1, true).rotateX(PI).translate(0, 0.21, 0), i & 1 ? '#d8c9a4' : '#efe6d2')];
    for (let k = 0; k < 6; k++) q.push(bloom(PET[i % 5], ...polar(k * 2.4, 0.035 + 0.012 * k, 0.44 + rr(-0.03, 0.05)), rr(0.036, 0.054)));
    for (let k = 0; k < 4; k++) q.push(put(paint(new THREE.ConeGeometry(0.03, 0.2, 3), '#3c5034'), ...polar(k * 1.7, 0.1, 0.4), k, 0.5));
    H.push(put(join(q), i < 6 ? lerp(-2.1, 2.4, i / 5) + rr(-0.2, 0.2) : rr(3.4, 6.1), up ? 0.12 : 0.2, i < 6 ? rr(13.5, 14.1) : rr(12.95, 13.7), rnd() * 6.3, up ? -0.12 : 1.42));
  }
  // 화환
  const W = [[-0.35, 0.05], [0.35, 0.05], [0, -0.5]].map(([x, z]) => pole(WOOD2, [x, -0.75, z], [0, 0.5, -0.1], 0.02, 0.02, 4));
  W.push(put(ringG('#3c5034', 0.36, 0.085), 0, 0, 0, 0, PI / 2 - 0.12));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU,
      r = 0.36 + 0.05 * sin(i * 2.4);
    W.push(bloom(PET[(i * 3) % 4 === 2 ? 1 : i % 3 ? 0 : 3], sin(a) * r, cos(a) * r, 0.075 - cos(a) * 0.04, rr(0.045, 0.065)));
  }
  H.push(put(join(W), 6.7, 0.88, 12.6, -0.35));
  // 곰 인형과 작은 구두
  const bear = (c) => join(orb(c, 0.1, 0, 0.1, 0, 1, 1.1, 0.9, 7, 5), orb(c, 0.075, 0, 0.255, 0.01, 1, 0.95, 0.95, 7, 5), [-1, 1].flatMap((s) => [orb(c, 0.028, s * 0.06, 0.318, 0, 1, 1, 0.6, 5, 3), orb(c, 0.036, s * 0.1, 0.15, 0.05, 1, 1.7, 1, 5, 3), orb(c, 0.044, s * 0.07, 0.04, 0.1, 1, 0.9, 1.7, 5, 3)]), orb('#d8c9a4', 0.03, 0, 0.24, 0.07, 1, 0.8, 0.8, 5, 3), orb(CHAR, 0.01, 0, 0.25, 0.095, 1, 1, 1, 4, 3));
  H.push(put(bear(WOOD), 4.55, 0.13, 12.85, 0.05, -0.12), put(bear('#a8875f').scale(0.75, 0.75, 0.75), 4.86, 0.13, 12.87, -0.4, -0.1));
  for (const s of [-1, 1]) H.push(put(orb(OX, 0.05, 0, 0.03, 0, 0.7, 0.75, 1.7, 7, 5), -1.4 + s * 0.05, 0.12, 13.45, 0.3 + s * 0.1));
  }

  // ── 바람에 흔들리는 것: 천 조각, 풀, 외줄만 남은 그네, 풍선
  // 갈비 사이에 걸린 천
  for (const [k, s0, s1, m, burn, drop] of [[6, 0.3, 0.98, 12, 0.42, 0.5], [7, 0.46, 0.98, 10, 0.47, 0.75], [8, 0.5, 0.9, 8, 0.52, 0.9], [12, 0.62, 0.99, 8, 0.46, 0.8], [3, 0.7, 0.98, 6, 0.5, 0.6]])
    soft.push(
      sheet(
        10,
        m,
        (u, v) => {
          const a = ribAt(k) + u * DA,
            [r, y] = skin(a, lerp(s0, s1, v)),
            d = sin(u * PI) * drop;
          return polar(a, r - d * 0.3, y - d - 0.03);
        },
        (u, v) => [2 * (k + 1 + u) - 0.5, v * 5, burn + 0.5 * (Math.abs(v - 0.5) * 2) ** 3 - 0.12 * Math.abs(u - 0.5), 0.09 * sin(u * PI)],
      ),
    );
  // 갈비 끝과 처마에 걸려 길게 늘어진 조각
  for (const [k, s, w, l] of [[2, 0.68, 0.7, 2.6], [4, 0.54, 0.9, 3.4], [6, 0.2, 0.6, 3], [9, 0.16, 0.8, 4.2], [9, 0.7, 1, 2.6], [10, 0.56, 0.7, 3.2], [13, 0.78, 0.9, 2.4], [13, 1, 0.8, 2.8], [4, 0.98, 1, 2.2]]) {
    const a = ribAt(k),
      [r, y] = skin(a, s),
      st = (rnd() * 6) | 0;
    soft.push(
      sheet(
        4,
        9,
        (u, v) => {
          const o = (u - 0.5) * w * (1 - v * 0.35),
            f = r - 0.05 + 0.16 * sin(u * 7 + v * 3);
          return [sin(a) * f + cos(a) * o, y - 0.05 - v * l, cos(a) * f - sin(a) * o];
        },
        (u, v) => [st + u * w * 0.85, v * l, 0.22 + 0.4 * v * v + 0.3 * Math.abs(u - 0.5), 0.02 + 0.26 * v * v],
      ),
    );
  }
  // 바닥에 구겨진 천
  for (const [x, z, w, d, st] of [[-7.4, 2.6, 4.6, 3.4, 0], [6.6, -6.8, 4.2, 3, 1], [9.6, 3.4, 2.6, 2.2, 0], [-2.2, -8.8, 3.6, 2.8, 1]])
    soft.push(put(sheet(12, 9, (u, v) => [(u - 0.5) * w + 0.2 * sin(v * 9), 0.21 + 0.34 * Math.max(0, sin(u * 11 + v * 4) * 0.5 + sin(v * 8 - u * 5) * 0.4) * sin(u * PI) * sin(v * PI), (v - 0.5) * d + 0.15 * sin(u * 8)], (u, v) => [st + u * 3.4, v * d, 0.24 + 0.71 * Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5))]), x, 0, z, rnd() * 6.3));
  // 꼭대기의 해진 깃발
  soft.push(sheet(8, 3, (u, v) => [0.45 + u * 1.5, 14.5 - v * 0.6 * (1 - u * 0.75) - u * 0.12, -0.42 + 0.12 * sin(u * 6)], (u, v) => [0.5 + u * 0.4, v, 0.12 + 0.5 * u * u, 0.18 * u]));
  // 단단한 모양을 흔들림 묶음에 섞는다. f 는 높이마다 흔들리는 정도
  const wave = (g, c, f, to = soft) => {
    const q = paint(g, c),
      y = q.attributes.position,
      n = y.count;
    q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    q.setAttribute('aB', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [0, f(y.getY(i)), 2]).flat(), 3));
    to.push(q.setIndex([...Array(n).keys()]));
  };
  wave(new THREE.TubeGeometry(new THREE.LineCurve3(V(-0.42, 13, -0.2), V(-0.42, 7.1, -0.2)), 8, 0.014, 3), '#6b5a48', (y) => (13 - y) * 0.022);
  wave(new THREE.CylinderGeometry(0.024, 0.024, 0.95, 6).rotateZ(0.95).translate(-0.15, 6.72, -0.2), '#5a3a2a', () => 0.135);
  wave(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(0.12, 6.34, -0.2), V(0.23, 5.9, -0.15), V(0.14, 5.4, -0.21)), 5, 0.013, 3), '#6b5a48', () => 0.14);
  wave(new THREE.SphereGeometry(0.17, 9, 7).scale(1, 1.16, 1).translate(5.98, 2.72, 12.55), RED, () => 0.07, memo.soft);
  wave(new THREE.TubeGeometry(new THREE.LineCurve3(V(5.8, 1.72, 12.5), V(5.98, 2.54, 12.55)), 3, 0.004, 3), '#d8c9a4', (y) => (y - 1.72) * 0.085, memo.soft);
  // 잿더미에서 돋은 풀과 들꽃
  const bp = [],
    bc = [],
    bw = [],
    c1 = new THREE.Color(),
    blade = (c, w, ...q) => {
      bp.push(...q);
      c1.set(c);
      for (let i = 0; i < 3; i++) (bc.push(c1.r, c1.g, c1.b), bw.push(0, w[i], 2));
    };
  for (let i = 0; i < 90; i++) {
    const [x, , z] = polar(rnd() * TAU, i < 62 ? rr(10.6, 15) : rr(4.9, 9), 0);
    if (Math.max(Math.abs(x), Math.abs(z)) > 14.2 || clear(x, z)) continue;
    for (let k = 0; k < 6; k++) {
      const t = rnd() * TAU,
        h = 0.13 + rr(0.14, 0.46),
        X = x + rr(-0.16, 0.16),
        Z = z + rr(-0.16, 0.16),
        o = rr(0.05, 0.2),
        a = X + sin(t) * o,
        b = Z + cos(t) * o,
        w = 0.014;
      blade(['#5d6640', '#6f6a45', '#48553a'][k % 3], [0, 0, 0.05], X - cos(t) * w, 0.13, Z + sin(t) * w, X + cos(t) * w, 0.13, Z - sin(t) * w, a, h, b);
      if (k || i % 3) continue;
      for (const s of [1, -1]) blade(i % 2 ? '#e9e2d6' : '#d9b54a', [0.05, 0.05, 0.05], a - s * 0.035, h, b, a, h + 0.012, b + s * 0.035, a + s * 0.035, h, b);
    }
  }
  const gr = new THREE.BufferGeometry(),
    gn = bp.length / 3;
  for (const [k, a, n] of [['position', bp, 3], ['normal', bp.map((_, i) => +(i % 3 === 1)), 3], ['uv', new Array(gn * 2).fill(0), 2], ['aB', bw, 3], ['color', bc, 3]]) gr.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  memo.soft.push(gr.setIndex([...Array(gn).keys()]));
  const hm = hard(),
    cm = clothMat(0),
    pm = paperMat(paperTex(true), 0),
    fin = (l) => finish(join(l), MATS, { ao: 0.75, floor: false, cell: 0.12 });
  sets.altar = group([fin(memo.H), hm, 1], [mergeGeometries(memo.soft), cm], [mergeGeometries(memo.papers), pm], L);
  return group([g, groundMat(floorTex(true))], [fin(H), hm, 1], [mergeGeometries(soft), cm], [mergeGeometries(papers), pm]);
}
// [모양, 재질, 그림자] 들과 빛나는 점 목록을 묶는다
function group(...L) {
  const o = new THREE.Group();
  for (const q of L) {
    if (!q[1]?.isMaterial) {
      o.add(glows(q));
      continue;
    }
    const m = new THREE.Mesh(q[0], q[1]);
    m.receiveShadow = true;
    m.castShadow = !!q[2]; // 'ruin' 은 단단한 것만 그림자를 드리운다
    o.add(m);
  }
  return o;
}

/* ───── 그날 밤의 천막 ───── */
const SEAT = [[0.62, PI - 0.9], [PI + 0.28, PI - 0.9]], // 계단석 두 쪽: 시작 각과 길이. 정문 쪽을 더 넓게 틔운다
  gale = (a) => Math.max(0, cos(a - 2.5)) ** 1.4; // 불길이 센 쪽
// 천막의 천. f 로 모양을 바꾸고 burnAt(각, 높이 0~1) 이 타는 정도다
function canvas(mode, f, burnAt) {
  const L = [],
    on = (nu, nv, at, info, col) => L.push(sheet(nu, nv, (u, v) => f(at(u, v)), info, col)),
    st = (a) => (a / DA) * 2 + 0.5;
  on(
    192,
    26,
    (u, v) => onSkin(DA / 2 + u * TAU, v),
    (u, v) => [st(DA / 2 + u * TAU), v * 14, burnAt(DA / 2 + u * TAU, 1 - v), 0.012 * Math.max(0, v - 0.55)],
  );
  // 옆벽: 두 문의 폭만큼 틔우고 문 위는 짧게 내린다
  const wall = (a0, a1, y0, n, m) =>
    on(
      n,
      m,
      (u, v) => {
        const a = lerp(a0, a1, u),
          [r, y] = skin(a, 1),
          h = lerp(y - 0.03, y0, v),
          k = clamp((y - h) / 4.4, 0, 1);
        return polar(a, lerp(r - 0.05, 11.95, k * k * (3 - 2 * k)) + 0.07 * sin(a * GORE * 4) * k, h);
      },
      (u, v) => [st(lerp(a0, a1, u)), 14 + v * 4.4, burnAt(lerp(a0, a1, u), 0.3 * (1 - v)), 0.02 * v],
    );
  const D = 0.128;
  wall(D, PI - D, 0.1, 132, 5);
  wall(PI + D, TAU - D, 0.1, 132, 5);
  wall(-D, D, 3.12, 6, 2);
  wall(PI - D, PI + D, 3.12, 6, 2);
  // 처마 장식: 줄무늬마다 둥글게 늘어지고 끝에 금빛 단을 댄다
  on(
    256,
    4,
    (u, v) => {
      const a = DA / 2 + u * TAU,
        [r, y] = skin(a, 1);
      return polar(a, r + 0.06 + v * 0.07, y + 0.06 - v * (0.4 + 0.3 * Math.abs(sin(st(a) * PI))));
    },
    (u, v) => [st(DA / 2 + u * TAU), v, burnAt(DA / 2 + u * TAU, 0.3), 0.05 * v, 1],
  );
  // 문 양옆에 묶어 둔 붉은 휘장
  for (const z of [1, -1])
    for (const x of [1, -1])
      on(
        14,
        10,
        (u, v) => {
          const tie = 1 - 0.6 * Math.exp(-(((v - 0.6) / 0.17) ** 2));
          return [x * z * (2.45 - (1 - u) * 1.02 * tie), lerp(3.35, 0.13, v), z * (12.02 + 0.075 * sin(u * 25) * tie + 0.05 * v)];
        },
        (u, v) => [u, v, burnAt(z > 0 ? 0 : PI, 0.3), 0.03 * v, 2],
        '#7c120e',
      );
  if (mode === 2) return mergeGeometries(L);
  // 꼭대기 깃발, 매표소의 천, 아치 밑 장식
  on(12, 3, (u, v) => [0.04 + u * 2.3, 16.1 - v * 0.95 * (1 - u * 0.55) - u * 0.25, 0.16 * sin(u * 7)], (u) => [0, 0, 0, 0.16 * u, 2], RED);
  const kiosk = (r, y) => (a) => polar(a, r, y).map((v, i) => v + [-5.5, 0, 12.75][i]),
    ring = (n, m, at, info) => on(n, m, (u, v) => at(u * TAU, v), (u, v) => info(u, v));
  ring(32, 3, (a, v) => kiosk(0.82, lerp(2.45, 0.12, v))(a), (u, v) => [u * 16, v * 2.4]);
  ring(32, 5, (a, v) => kiosk(lerp(0.05, 1.2, v), lerp(3.55, 2.5, v ** 0.7))(a), (u, v) => [u * 16, v * 1.5]);
  ring(64, 3, (a, v) => kiosk(1.22 + 0.03 * v, 2.52 - v * (0.18 + 0.12 * Math.abs(sin(a * 8))))(a), (u, v) => [u * 16, v, 0, 0.02 * v, 1]);
  on(80, 3, (u, v) => [lerp(-2.2, 2.2, u), 4.12 - v * (0.24 + 0.18 * Math.abs(sin(u * PI * 9))), 13.78 + 0.03 * v], (u, v) => [u * 9, v, 0, 0.03 * v, 1]);
  return mergeGeometries(L);
}
// 앉은 관객 셋: 모자 쓴 남자, 머리를 올린 여자, 아이. 자리 높이가 0 이고 +z 를 본다
function sitter(i) {
  const [coat, leg, hair, skinC] = [['#3a2a20', '#20222b', CHAR, '#d9a184'], ['#6d2a34', '#6d2a34', '#3a2a20', '#e0b092'], [NAVY, '#57442f', '#57442f', '#d9a184'], ['#77705f', '#3a322c', CHAR2, '#b98468']][i],
    g = [
      turn(coat, [[0, 0.17], [0.12, 0.19], [0.3, 0.165], [0.48, 0.2], [0.565, 0.12], [0.62, 0.055], [0.67, 0.05]], 1, 0.7, 9),
      orb(skinC, 0.1, 0, 0.76, 0.018, 0.9, 1.18, 1, 8, 7),
      orb(hair, 0.108, 0, 0.785, -0.016, 0.98, 1.12, 1, 8, 6),
    ];
  for (const s of [-1, 1]) {
    g.push(tube(coat, [[s * 0.19, 0.51, 0], [s * 0.26, 0.3, 0.08], [s * 0.18, 0.2, 0.26], [s * 0.05, 0.22, 0.33]], 0.038, 6, 5), orb(skinC, 0.036, s * 0.04, 0.225, 0.345, 1, 0.8, 1.1, 5, 4));
    g.push(pole(leg, [s * 0.09, 0.08, 0.02], [s * 0.1, 0.09, 0.44], 0.085, 0.065, 6), pole(leg, [s * 0.1, 0.11, 0.44], [s * 0.1, -0.36, 0.5], 0.062, 0.05, 6), orb(CHAR, 0.055, s * 0.1, -0.38, 0.55, 0.8, 0.7, 1.7, 5, 4));
  }
  if (!i) g.push(turn(CHAR2, [[0.845, 0.175], [0.86, 0.172], [0.868, 0.108], [0.96, 0.1], [0.985, 0]], 1, 1.1, 10));
  if (i === 1) g.push(orb(hair, 0.06, 0, 0.9, -0.06, 1, 0.9, 1, 6, 5), turn('#d8c9a4', [[0.36, 0.25], [0.5, 0.235], [0.585, 0.14], [0.63, 0.07]], 1, 0.78, 9));
  if (i === 2) g.push(turn(RED, [[0.83, 0.118], [0.9, 0.1], [0.93, 0]], 1, 1.05, 8), orb('#efe6d2', 0.12, 0.3, 0.55, 0.36, 1, 1.15, 1, 7, 6), pole(CREAM, [0.09, 0.2, 0.34], [0.28, 0.45, 0.36], 0.01, 0.01, 3));
  if (i === 3) g.push(orb(hair, 0.066, 0, 0.665, 0.066, 0.95, 0.6, 0.65, 6, 4));
  const o = join(g);
  if (i === 2) o.scale(0.78, 0.78, 0.78);
  return finish(o, { ...MATS, '#6d2a34': [0.8], '#e0b092': [0.6], '#77705f': [0.85], '#b98468': [0.6] }, { ao: 0.7, floor: false });
}
let crowd = [];
function audience() {
  sd = 5150;
  crowd = [];
  for (let t = 0; t < 5; t++)
    for (const [a0, l] of SEAT) {
      const n = Math.round((l * (6.5 + t)) / 1.15);
      for (let i = 0; i < n; i++) {
        const a = a0 + ((i + 0.5 + rr(-0.2, 0.2)) / n) * l;
        if (rnd() < 0.2 || (t < 2 && (a < 1 || a > TAU - 1))) continue; // 이야기 카메라 앞은 비운다
        crowd.push({ p: V(...polar(a, 6.55 + t, 0.1 + (t + 1) * 0.45)), yaw: a + PI + rr(-0.12, 0.12), s: rr(0.94, 1.06), f: rnd() * 9, w: rr(2, 5), k: Math.min(3, (rnd() * 4) | 0) });
      }
    }
  return [0, 1, 2, 3].map((k) => {
    const L = crowd.filter((c) => c.k === k),
      m = new THREE.InstancedMesh(sitter(k), hard(), L.length);
    L.forEach((c, i) => ((c.m = m), (c.i = i)));
    m.receiveShadow = true;
    return m;
  });
}
export const house = (on) => new Set(crowd.map((c) => c.m)).forEach((m) => (m.visible = on)); // 이야기 장면: 공연이 없는 날에는 객석을 비운다
function applaud(t) {
  for (const c of crowd) {
    const b = sin(t * c.w + c.f);
    _m.makeRotationFromEuler(new THREE.Euler(0.05 * b, c.yaw + 0.12 * sin(t * 0.7 + c.f), 0.03 * sin(t * 1.3 + c.f), 'YXZ')).scale(_b.setScalar(c.s));
    c.m.setMatrixAt(c.i, _m.setPosition(c.p.x, c.p.y + 0.012 * Math.max(0, b), c.p.z));
  }
  for (const m of sets.lit.children) if (m.isInstancedMesh) m.instanceMatrix.needsUpdate = true;
}
// 빛줄기: 옆에서 스치면 옅고 끝으로 갈수록 사라진다
const beamMat = new THREE.ShaderMaterial({
  uniforms: { uK: { value: 0.26 } },
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec3 n,v;varying float t;void main(){t=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=p.xyz;gl_Position=projectionMatrix*p;}',
  fragmentShader: 'uniform float uK;varying vec3 n,v;varying float t;void main(){float a=pow(abs(dot(normalize(n),normalize(v))),1.6)*t*t*uK;gl_FragColor=vec4(vec3(1.,.74,.42)*a,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
});
function beam(a, b, r0, r1, mat = beamMat) {
  const l = V(...a).distanceTo(V(...b)),
    m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, l, 28, 1, true).translate(0, -l / 2, 0), mat);
  m.position.set(...a);
  m.quaternion.setFromUnitVectors(V(0, -1, 0), V(...b).sub(m.position).normalize());
  m.renderOrder = 5;
  return m;
}
// 공중그네. 매단 자리가 원점이라 rotation.x 로 앞뒤로 흔들린다
export const trapeze = new THREE.Group();
const sky = [];
// 무대 테두리 한 토막: 붉은 벨벳에 금테와 금별. ends 에는 금빛 마구리를 세운다
function rim(a0, l, ends) {
  const n = Math.round(l * 21),
    H = [[RED, [4.86, 0.1], [4.86, 0.44]], [GOLD, [4.9, 0.44], [4.9, 0.5], [4.82, 0.54]], [RED, [4.82, 0.54], [4.48, 0.54]], [GOLD, [4.48, 0.54], [4.4, 0.5], [4.4, 0.44]], [RED, [4.44, 0.44], [4.44, 0.1]]].map(([c, ...p]) => arcs(c, p, a0, l, n)),
    star = new THREE.Shape(Array.from({ length: 10 }, (_, j) => new THREE.Vector2(sin((j * PI) / 5) * (j & 1 ? 0.05 : 0.12), cos((j * PI) / 5) * (j & 1 ? 0.05 : 0.12)))),
    m = Math.round(l * 5);
  for (const a of ends) H.push(put(cbox(GOLD, 0.52, 0.5, 0.05, 0.015), ...polar(a, 4.65, 0.34), a - PI / 2), orb(GOLD, 0.11, ...polar(a, 4.65, 0.68), 1, 1, 1, 9, 7));
  for (let i = 0; i < m; i++) {
    const a = a0 + ((i + 0.5) / m) * l;
    for (const s of [1, -1]) H.push(paint(put(new THREE.ShapeGeometry(star), ...polar(a, 4.65 + s * 0.22, 0.28), s > 0 ? a : a + PI), GOLD));
  }
  return H;
}
// 'lit' 과 'burn' 이 함께 쓰는 것: 바닥, 기둥, 계단석, 무대, 아치
function frame() {
  sd = 31337;
  const H = [],
    P = [];
  const ground = new THREE.PlaneGeometry(33.4, 33.4, 1, 1).rotateX(-PI / 2).translate(0, FLOOR, 0);
  for (const [a, b] of MASTS) H.push(pole(CREAM, a, b, 0.17, 0.12, 12, 44, 0, RED), put(cbox(CHAR2, 0.7, 0.12, 0.7, 0.03), a[0], 0.17, a[2]), turn(GOLD, [[0.2, 0.26], [0.5, 0.24], [0.56, 0.2]], 1, 1, 12).translate(a[0], 0, a[2]));
  H.push(turn(RED, [[13.1, 0.98], [13.25, 1.06], [13.6, 0.9], [13.95, 0.5], [14.3, 0.12]], 1, 1, 18), ringG(GOLD, 1.03, 0.05, 0, 13.24, 0), paint(new THREE.CircleGeometry(1.02, 18).rotateX(PI / 2).translate(0, 13.5, 0), OX), pole(GOLD, [0, 14.2, 0], [0, 16.3, 0], 0.05, 0.03, 7), orb(GOLD, 0.12, 0, 16.38, 0, 1, 1, 1, 9, 7));
  for (let k = 0; k < GORE; k++) {
    const a = ribAt(k);
    H.push(tube(WOOD2, Array.from({ length: 9 }, (_, i) => onSkin(a, 0.02 + i * 0.122, -0.1)), 0.05, 14, 4));
    const [x, , z] = polar(a, 11.72, 0);
    H.push(pole(WOOD2, [x, 0.1, z], [x, 4.6, z], 0.06, 0.055, 6));
    if (k & 1) H.push(pole(CREAM, polar(a, 7.4, 0.1), polar(a, 7.4, 8.75), 0.075, 0.06, 8, 22, 0, RED));
    // 땅에 박은 말뚝까지 당긴 밧줄
    if (![0, 7, 8, 15].includes(k)) {
      const s = polar(a, 14, 0.42);
      H.push(tube('#d8c9a4', [polar(a, 12, 4.55), polar(a, 13.05, 2.4), s], 0.02, 6, 4), pole(WOOD2, polar(a, 13.85, 0.05), polar(a, 14.08, 0.6), 0.045, 0.05, 5), orb('#d8c9a4', 0.055, ...s, 1, 0.8, 1, 6, 4));
    }
  }
  H.push(rim(0.74, PI - 1.01, [PI - 0.27]), rim(PI + 0.27, PI - 0.54, [PI + 0.27, -0.27]));
  // 계단석: 디딤판과 앞판, 옆막음, 놋쇠 난간
  for (const [a0, l] of SEAT) {
    for (let t = 0; t < 5; t++) {
      const y = 0.1 + t * 0.45,
        r = 6 + t;
      H.push(arcs(t & 1 ? NAVY : OX, [[r, y + 0.41], [r, t ? y - 0.02 : 0.1]], a0, l, 40), arcs(WOOD, [[r - 0.05, y + 0.41], [r - 0.05, y + 0.45]].reverse(), a0, l, 40), arcs(WOOD, [[r + 1, y + 0.45], [r - 0.05, y + 0.45]], a0, l, 40));
      for (const a of [a0, a0 + l]) H.push(put(cbox(OX, 1.02, y + 0.35, 0.06, 0.012), ...polar(a, r + 0.5, (y + 0.45) / 2 + 0.04), a - PI / 2));
    }
    H.push(tube(GOLD, Array.from({ length: 25 }, (_, i) => polar(a0 + (i / 24) * l, 5.86, 1.02)), 0.025, 48, 6));
    for (let i = 0; i < 11; i++) H.push(pole(GOLD, polar(a0 + (i / 10) * l, 5.86, 0.1), polar(a0 + (i / 10) * l, 5.86, 1.02), 0.02, 0.02, 5));
  }
  // 문틀
  for (const z of [11.74, -11.74]) {
    for (const x of [-1.56, 1.56]) H.push(pole(WOOD2, [x, 0.1, z - Math.sign(z) * 0.1], [x, 3.2, z - Math.sign(z) * 0.1], 0.06, 0.06, 6));
    H.push(cbox(WOOD2, 3.3, 0.14, 0.12, 0.02, 0, 3.2, z));
  }
  // 정문 앞 매표 아치
  for (const x of [-2.3, 2.3]) H.push(pole(CREAM, [x, 0.1, 13.7], [x, 4.2, 13.7], 0.15, 0.13, 12, 16, 0, RED), turn(GOLD, [[0.1, 0.27], [0.3, 0.27], [0.36, 0.2], [0.5, 0.18]], 1, 1, 12).translate(x, 0, 13.7));
  H.push(cbox(OX, 6.9, 1.9, 0.1, 0.02, 0, 5.1, 13.62), cbox(WOOD2, 5.2, 0.16, 0.2, 0.02, 0, 4.12, 13.66));
  const arch = (u, v) => [(u - 0.5) * 7.2, lerp(6.15 + 0.42 * sin(u * PI), 4.18, v), 13.75],
    sign = sheet(24, 3, arch, (u, v) => [u, 1 - v * 0.5]);
  for (const k of ['aB', 'color']) sign.deleteAttribute(k);
  P.push(sign);
  for (const v of [0, 1]) H.push(tube(GOLD, Array.from({ length: 13 }, (_, i) => arch(i / 12, v)), 0.055, 24, 6));
  for (const u of [0, 1]) H.push(pole(GOLD, arch(u, 0), arch(u, 1), 0.055, 0.055, 6), orb(GOLD, 0.13, ...arch(u, 0), 1, 1, 1, 9, 7));
  // 매표소, 놋쇠 기둥과 벨벳 줄, 포스터
  H.push(put(cbox(WOOD, 1.15, 0.08, 0.42, 0.02), -5.42, 1.08, 13.62, 0.12), put(cbox(GOLD, 0.92, 0.96, 0.08, 0.02), -5.42, 1.62, 13.53, 0.12), put(cbox(RED, 0.98, 0.2, 0.16, 0.03), -5.41, 2.1, 13.58, 0.12), orb(GOLD, 0.09, -5.5, 3.62, 12.75, 1, 1.2, 1, 8, 6));
  const st = [[-1.3, 12.7], [-1.3, 14.1], [1.3, 12.7], [1.3, 14.1]];
  for (const [x, z] of st) H.push(turn(GOLD, [[0.1, 0.16], [0.14, 0.15], [0.17, 0.03], [0.95, 0.025], [0.97, 0.05], [1.03, 0.05], [1.07, 0]], 1, 1, 10).translate(x, 0, z));
  for (const x of [-1.3, 1.3]) H.push(tube(RED, [[x, 0.95, 12.7], [x, 0.7, 13.1], [x, 0.64, 13.4], [x, 0.7, 13.7], [x, 0.95, 14.1]], 0.03, 10, 6));
  H.push(put(join(cbox(WOOD2, 0.86, 1.14, 0.05, 0.015, 0, 0.95, -0.03), pole(WOOD2, [-0.36, 0, 0.06], [-0.3, 1.6, -0.05], 0.025, 0.025, 5), pole(WOOD2, [0.36, 0, 0.06], [0.3, 1.6, -0.05], 0.025, 0.025, 5), pole(WOOD2, [0, 0, -0.5], [0, 1.4, -0.07], 0.022, 0.022, 5)), -3.75, 0.12, 13.35, 0.2));
  const seller = card(8, 0.8, 0.84), // 매표소 창에는 표 파는 광대. 사진의 흰 테두리는 잘라 낸다
    su = seller.attributes.uv;
  for (let i = 0; i < 4; i++) su.setXY(i, (i & 1 ? 3.92 : 3.08) / 8, i > 1 ? 0.02 : 0.23);
  P.push(put(card(10, 0.76, 1.02), -3.744, 1.07, 13.355, 0.2), put(seller, -5.415, 1.6, 13.576, 0.12));
  // 무대 뒤쪽의 별 받침대와 공, 굴렁쇠
  H.push(put(join(turn(RED, [[0, 0.62], [0.05, 0.64], [0.5, 0.48], [0.56, 0.52], [0.62, 0.5], [0.62, 0]], 1, 1, 20), ringG(GOLD, 0.63, 0.03, 0, 0.05, 0), ringG(GOLD, 0.51, 0.03, 0, 0.58, 0)), 2.5, 0.13, -2.6), orb(CREAM, 0.36, -2.6, 0.49, -2.7, 1, 1, 1, 16, 12), put(ringG(RED, 0.362, 0.02), -2.6, 0.49, -2.7, 0.4, 0.6), put(ringG(GOLD, 0.6, 0.025), -3.3, 0.72, -2.2, 0.5, 1.4));
  // 발판: 앞뒤로 천장에 매달고 왼쪽으로 줄사다리를 내렸다
  for (const z of [5.2, -5.2]) {
    H.push(cbox(WOOD, 1, 0.08, 0.8, 0.015, 0, 7.1, z), cbox(RED, 1.04, 0.14, 0.05, 0.012, 0, 7.06, z - Math.sign(z) * 0.4));
    for (const [x, o] of [[-0.45, -0.36], [0.45, -0.36], [-0.45, 0.36], [0.45, 0.36]]) H.push(pole('#d8c9a4', [x, 7.1, z + o], [x * 1.3, 9.75, z + o * 0.9], 0.014, 0.014, 4));
    for (const x of [-0.98, -0.64]) H.push(pole('#d8c9a4', [x, 0.12, z], [x, 9.7, z], 0.014, 0.014, 4));
    for (let y = 0.45; y < 7.2; y += 0.34) H.push(pole(WOOD, [-1, y, z], [-0.62, y, z], 0.017, 0.017, 5));
  }
  for (const x of [-12.6, 12.6]) H.push(turn(CHAR2, [[0.1, 0.5], [0.2, 0.5], [0.26, 0.2], [0.5, 0.18]], 1, 1, 12).translate(x, 0, -12.6), turn(STEEL, [[0.45, 0.12], [0.55, 0.36], [0.95, 0.42], [1, 0.4], [0.96, 0.36]], 1, 1, 14).translate(x, 0, -12.6)); // 탐조등
  // 조명통 넷
  for (const [a] of SPOTS) H.push(pole(CHAR2, a, V(...a).multiplyScalar(0.94).toArray(), 0.16, 0.2, 10), pole(CHAR2, a, [a[0] * 1.04, a[1] + 0.55, a[2] * 1.04], 0.025, 0.025, 4));
  return group([ground, groundMat(floorTex(false))], [finish(join(H), MATS, { ao: 0.6, floor: false, cell: 0.12 }), hard(), 1], [mergeGeometries(P), paperMat(paperTex(false), 1), 1]);
}
const SPOTS = [[1, -1], [-1, -1], [-1, 1], [1, 1]].map(([x, z]) => [[x * 5, 8.7, z * 4.4], [-x * 0.9, 0.15, -z * 0.8]]);
function lit() {
  const L = [],
    warmC = (k = 1) => [2.3 * k, 1.35 * k, 0.55 * k, rnd() * 0.99],
    o = group([canvas(1, (p) => p, () => 0), clothMat(1), 1]);
  sd = 2024;
  // 전구: 갈비를 따라 꼭대기에서 처마로, 처마에서 말뚝으로, 처마 둘레와 간판 둘레
  for (let k = 0; k < GORE; k++) {
    const a = ribAt(k);
    for (let i = 0; i < 24; i++) L.push([...onSkin(a, 0.03 + (i / 24) * 0.96, 0.1), 0.055, ...warmC()]);
    if (![0, 7, 8, 15].includes(k)) for (let i = 1; i < 8; i++) L.push([...polar(a, lerp(12.1, 14, i / 8), lerp(4.5, 0.6, i / 8) - 0.35 * sin((i / 8) * PI)), 0.045, ...warmC(0.9)]);
  }
  for (let i = 0; i < 128; i++) {
    const a = (i / 128) * TAU,
      [r, y] = skin(a, 1);
    L.push([...polar(a, r + 0.12, y + 0.08), 0.045, ...warmC(0.9)]);
  }
  for (let i = 0; i <= 30; i++) for (const v of [0, 1]) L.push([(i / 30 - 0.5) * 7.2, v ? 4.18 : 6.15 + 0.42 * sin((i / 30) * PI), 13.86, 0.05, ...warmC()]);
  for (const x of [-3.6, 3.6]) for (let i = 1; i < 8; i++) L.push([x, 4.18 + i * 0.25, 13.86, 0.05, ...warmC()]);
  for (let i = 0; i < 20; i++) L.push([...polar((i / 20) * TAU, 1.24, 2.56).map((v, j) => v + [-5.5, 0, 12.75][j]), 0.035, ...warmC(0.8)]);
  // 간판 위의 초승달과 달무리
  const moon = new THREE.Shape();
  moon.absarc(0, 0, 0.8, 0.928, TAU - 0.928, false);
  moon.absarc(0.32, 0, 0.66, TAU - 1.327, 1.327, true);
  const mg = put(new THREE.ExtrudeGeometry(moon, { depth: 0.1, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 20 }), 0, 7.95, 13.66, 0, 0, 0.45),
    uv = mg.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 706 / 1024, 1 - 402 / 512);
  o.add(...group([mg, paperMat(sets.tent.children[2].material.map, 1)]).children);
  for (let i = 0; i < 36; i++) L.push([sin((i / 36) * TAU) * 1.22, 7.95 + cos((i / 36) * TAU) * 1.22, 13.72, 0.042, ...warmC(0.9)]);
  L.push([0, 7.95, 13.6, 2.7, 0.3, 0.21, 0.1, 3.2], [0, 5.2, 14.1, 4.6, 0.05, 0.028, 0.01, 3.4], [-5.42, 1.62, 13.75, 1, 0.5, 0.3, 0.12, 3.6]);
  for (const [a] of SPOTS) L.push([a[0] * 0.92, a[1] * 0.92, a[2] * 0.92, 0.5, 1.6, 1.15, 0.6, 3.1]);
  o.add(glows(L), ...audience(), ...SPOTS.map(([a, b]) => beam(a, b, 0.16, 1.7)));
  // 밤하늘을 훑는 탐조등: 옥상에서도 천막이 있는 자리를 알려 준다
  const dim = beamMat.clone();
  dim.uniforms.uK.value = 0.1;
  for (const x of [-1, 1]) sky.push(beam([x * 12.6, 0.95, -12.6], [x * 24, 80, -20], 0.32, 5, dim));
  // 정문 오른쪽 테두리는 'lit' 에만 있다. 폭발에 날아가 'burn' 에서는 바깥에서 무대 바닥이 보인다
  o.add(new THREE.Mesh(finish(join(rim(0.27, 0.47, [0.27])), MATS, { ao: 0.6, floor: false, cell: 0.12 }), hard()));
  o.add(...sky, trapeze);
  trapeze.position.set(0, 13.2, 0);
  const T = [pole(CREAM, [-0.42, -4.7, 0], [0.42, -4.7, 0], 0.022, 0.022, 8)];
  for (const x of [-0.36, 0.36]) T.push(pole('#d8c9a4', [x, -4.7, 0], [x, 0, 0], 0.014, 0.014, 5), orb(RED, 0.05, x, -4.7, 0, 1, 1, 1, 7, 5));
  trapeze.add(new THREE.Mesh(finish(join(T), MATS, { ao: 0, floor: false, cell: 0.2 }), hard()));
  return o;
}
const FIRES = []; // 불길이 솟는 자리
function burn() {
  sd = 666;
  const o = group([canvas(2, sag, (a, h) => 0.44 + 0.34 * gale(a) + 0.2 * h + 0.1 * sin(a * 5 + h * 4)), clothMat(2), 1]);
  for (let i = 0; i < 30; i++) {
    const a = 2.5 + (rnd() - 0.5) * (i % 3 ? 3.4 : 6.2);
    FIRES.push(i % 3 === 2 ? V(...polar(a, rr(6.5, 11.6), rr(0.3, 2.2))) : V(...sag(onSkin(a, rr(0.15, 1)))));
  }
  return o;
}
// 쇠사슬: 점들을 따라 길쭉한 고리를 번갈아 돌려 잇는다
function chain(pts, r = 0.032, c = RUST2) {
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))),
    n = Math.round(cv.getLength() / (r * 2.3));
  return Array.from({ length: n + 1 }, (_, i) => paint(new THREE.TorusGeometry(r, r * 0.3, 4, 8).scale(1.5, 1, 1).rotateX(i & 1 ? PI / 2 : 0).applyQuaternion(_q.setFromUnitVectors(_a.set(1, 0, 0), cv.getTangentAt(i / n))).translate(...cv.getPointAt(i / n).toArray()), c));
}
// 닫힌 문 두 곳. 가로로 댄 널빤지 두 짝(재질의 나뭇결이 가로로 흐른다)을 안쪽 띠장으로 엮었고, 손잡이 고리에 쇠사슬을 두 번 감아 밖에서 자물쇠를 채웠다. 사슬 한 가닥은 문틈으로 안쪽 고리까지 감겨 있다
function gate() {
  const H = [];
  for (const s of [1, -1]) {
    const z = s * 11.74,
      zo = z + s * 0.07,
      zi = z - s * 0.06;
    for (const x of [-1, 1]) {
      for (let i = 0; i < 10; i++) H.push(cbox(i & 1 ? WOOD : '#a8875f', 1.44, 0.28, 0.05, 0.012, x * 0.76, 0.275 + i * 0.295, z));
      for (const u of [0.14, 1.38]) H.push(cbox('#3a2a20', 0.13, 2.9, 0.04, 0.01, x * u, 1.6, z - s * 0.045));
      H.push(put(cbox('#3a2a20', 0.13, 3.05, 0.035, 0.01), x * 0.76, 1.6, z - s * 0.043, 0, 0, x * s * 0.4));
      for (const q of [zo - s * 0.02, zi]) H.push(paint(new THREE.TorusGeometry(0.075, 0.013, 5, 12).translate(x * 0.22, 1.13, q), STEEL), cbox(STEEL, 0.05, 0.09, 0.02, 0.006, x * 0.22, 1.22, q + (q === zi ? s : -s) * 0.012));
    }
    H.push(chain([[-0.22, 1.06, zo], [-0.1, 0.98, zo + s * 0.012], [0.02, 0.95, zo], [0.13, 0.99, zo + s * 0.012], [0.22, 1.06, zo]]), chain([[-0.22, 1.08, zo + s * 0.03], [0, 1.03, zo + s * 0.04], [0.22, 1.08, zo + s * 0.03]]));
    H.push(cbox(STEEL, 0.1, 0.11, 0.04, 0.012, 0.03, 0.85, zo + s * 0.01), paint(new THREE.TorusGeometry(0.035, 0.009, 5, 10, PI).translate(0.03, 0.905, zo + s * 0.01), STEEL));
    H.push(chain([[-0.22, 1.06, zi], [-0.08, 0.99, zi - s * 0.012], [0.06, 0.98, zi], [0.22, 1.06, zi]]), chain([[0.22, 1.05, zi], [0.25, 0.82, zi - s * 0.02], [0.23, 0.58, zi - s * 0.01]]), chain([[0, 0.99, zi], [0, 0.975, z], [0, 0.97, zo]]));
  }
  return group([finish(join(H), MATS, { ao: 0.6, floor: false, cell: 0.1 }), hard(), 1]);
}

/* ───── 상태 ───── */
let root = null,
  now = 'ruin',
  age = 0, // 지금 상태가 된 뒤 흐른 시간
  owe = [0, 0, 0], // 다음에 뿜을 불, 연기, 불티의 나머지
  hot = 0; // 잿더미에서 다음에 타오를 불씨
const sets = {},
  SHOW = { ruin: ['ruin', 'altar'], ash: ['ruin'], lit: ['tent', 'lit'], burn: ['tent', 'burn', 'gate'] },
  MAKE = { tent: frame, lit, burn, gate };
export const ablaze = () => now === 'burn'; // 둘레 소리(ambience.js)가 불길 소리를 깐다
export function initCircus() {
  root = new THREE.Group();
  root.position.set(LOT.x, 0, LOT.z);
  root.add((sets.ruin = ruin()), sets.altar);
  scene.add(root);
  circus(now);
}
// 'ruin' 일 년 뒤의 불탄 터, 'ash' 불이 꺼진 그 새벽의 터(연기와 잿불), 'lit' 그날 밤의 천막, 'burn' 타오르는 천막. 천막은 처음 부를 때 만든다
export function circus(state, t) {
  if (state !== now) age = 0;
  if (t) age = t; // 이미 t 초 동안 그 상태였던 것으로 한다(두 시간째 타는 천막)
  now = state;
  if (!root) return;
  for (const k of SHOW[now])
    if (!sets[k]) {
      root.add((sets[k] = MAKE[k]()));
      warm(sets[k]);
    }
  for (const k in sets) sets[k].visible = SHOW[now].includes(k);
  F.uSoot.value = { burn: 0.8, ash: 0.35 }[now] || 0;
  F.uGrit.value = { ruin: 1, ash: 1, lit: 0.12, burn: 0.5 }[now];

  SHOW[now][0] === 'ruin' ? F.uRim.value.set(0.06, 0.08, 0.12) : F.uRim.value.set(0, 0, 0);
}
// 그날 밤의 문: 막이 오르면 두 문을 닫고 쇠사슬을 건다(on 이 false 면 뜯겨 나간 문). 상태를 바꾸면 'lit' 은 열리고 'burn' 은 닫힌다
export function shut(on = true) {
  if (!root || SHOW[now][0] === 'ruin') return;
  if (on && !sets.gate) {
    root.add((sets.gate = gate()));
    warm(sets.gate);
  }
  if (sets.gate) sets.gate.visible = !!on;
}
const EMBER = [[-3.2, 8.6], [2.6, 6.4], [5.8, 8.2], [-6.4, 3.5], [0.5, -3], [7.5, 1.5], [-1.5, -6.5], [3.6, 10.2]]; // 불이 꺼진 새벽에 아직 타는 자리
const at = (x, y, z) => _p.set(LOT.x + x, y, LOT.z + z),
  _p = V(),
  _v = V();
export function updateCircus(dt) {
  if (!root) return;
  const c = camera.position,
    x = c.x - LOT.x,
    z = c.z - LOT.z,
    d = Math.hypot(x, z);
  if (!(root.visible = d < 250)) return;
  glowU.uH.value = renderer.domElement.height * 0.5;
  const t = G.clock,
    f = 0.86 + 0.09 * sin(t * 7.3) + 0.05 * sin(t * 12.9);
  age += dt;
  if (now === 'ruin') {
    light(0, 1.8, 0.75, 13.6, 0.24, 1.9 * f, 0.9 * f, 0.3 * f);
    light(1, -16, 32, -26, 0.0004, 0.2, 0.28, 0.43); // 달빛
    F.uFc.value[2].setScalar(0);
    if (d < 45) flash(at(1.8, 0.7, 12.9), 0xffa050, (G.rimAt ? 0.1 : 0.24) * f * (1 - U.uWet.value)); // 앞에 선 사람도 촛불빛을 받는다. 젖은 길에는 점으로 비쳐 끈다
    return;
  }
  if (now === 'ash') {
    light(0, 2.6, 0.7, 6.4, 0.07, 1.5 * f, 0.42 * f, 0.07 * f);
    light(1, -16, 32, -26, 0.0004, 0.2, 0.28, 0.43);
    light(2, -3.2, 0.7, 8.6, 0.09, 1.3 * f, 0.36 * f, 0.06 * f);
    for (owe[0] += dt * 14; owe[0] > 1; owe[0]--) {
      const [x, z] = EMBER[++hot % EMBER.length],
        p = at(x + rr(-0.5, 0.5), 0.25, z + rr(-0.4, 0.4));
      if (hot % 2) fire(p, 1, 0.12, rr(0.2, 0.42), 1.2); // 아직 꺼지지 않은 불
      if (hot % 3 === 0) emit(p, _v.set(rr(0.2, 0.8), rr(0.9, 1.7), rr(-0.3, 0.3)), { k: 0, c: 0x8d847c, size: 1.1, life: 6.5, grow: 2.2, drag: 0.1, a: 0.5, swirl: 0.5 });
      emit(p, _v.set(rr(-0.3, 0.6), rr(0.8, 2.2), rr(-0.3, 0.3)), { k: 1, c: 0xff7a22, size: 0.05, life: 2.4, drag: 0.5, g: -0.6, a: 1, swirl: 4 });
    }
    return;
  }
  // 사람과 둘레 건물까지 밝히는 진짜 빛은 하나뿐이라 카메라 쪽으로 옮긴다
  const inside = d < 11,
    k = inside ? 0.55 : clamp(d * 0.85, 13.5, 19) / d;
  if (now === 'lit') {
    light(0, 0, 7.6, 0, 0.05, 0.78, 0.52, 0.28);
    light(1, 0, 3.8, 16, 0.06, 0.85, 0.56, 0.28);
    light(2, 0, 2.6, 0, 0.09, 0.8, 0.52, 0.28);
    if (!G.rimAt && d < 45) flash(inside ? at(x * 0.2, 4.8, z * k) : at(x * k - z * k * 0.25, 5.4, z * k + x * k * 0.25), 0xffc98a, inside ? 0.95 : 1.5); // 얼굴을 잡는 동안이나 한 블록 떨어진 골목에서는 그곳의 얼굴 조명에 자리를 내준다
    applaud(t);
    trapeze.rotation.x = trapeze.u ?? 0.05 * sin(t * 1.4); // 이야기 장면이 u 로 흔든다
    sky.forEach((m, i) => m.quaternion.setFromUnitVectors(_a.set(0, -1, 0), _b.set((i ? 0.16 : -0.16) + 0.14 * sin(t * 0.23 + i * 2), 1, -0.1 + 0.16 * sin(t * 0.17 + i * 4)).normalize()));
    return;
  }
  F.uBurn.value = lerp(0.72, 1.08, Math.min(1, age / 24));
  light(0, 1, 2.4, -3, 0.05, 1.3 * f, 0.34 * f, 0.05 * f);
  light(1, 5, 2.4, -7, 0.08, 1.9 * f, 0.46 * f, 0.06 * f);
  light(2, -7, 2, 5, 0.09, 1.4 * f, 0.34 * f, 0.05 * f);
  flash(at(x * k, inside ? 3.4 : 5, z * k), 0xff6a28, (inside ? 0.75 : 1.8) * f);
  // 불길은 낱낱이 보일 만큼만: 객석에서 솟는 큰 불과 지붕 살을 타는 작은 불. 한 덩어리로 뭉치면 화면이 하얗게 뜬다
  const n = [15, 16, 55].map((r, i) => {
    const m = Math.floor((owe[i] += r * dt));
    owe[i] -= m;
    return m;
  });
  let j = 0;
  const spot = () => _p.copy(FIRES[(j = (Math.random() * FIRES.length) | 0)]).add(root.position);
  const big = lerp(1, 2.4, clamp((d - 14) / 12, 0, 1)); // 멀리서 천막 전체를 볼 때는 불길을 키운다
  for (let i = 0; i < n[0]; i++) fire(spot(), 2, 0.8, (j % 3 === 2 ? rr(0.6, 1.05) : rr(0.34, 0.68)) * big, 2.4 + 0.9 * big);
  // 연기는 불빛을 받는 밑동만 붉게 보이고 위로 갈수록 밤하늘에 묻힌다
  for (let i = 0; i < n[1]; i++) emit(at(rr(-2, 6), rr(7, 11), rr(-8, 1)), _v.set(rr(-0.4, 2), rr(6, 9), rr(-0.8, 0.8)), { k: 0, c: 0x6e5e52, size: 4.2, life: 7, grow: 1.1, drag: 0.1, a: 0.85, swirl: 0.5 });
  for (let i = 0; i < n[2]; i++) emit(spot(), _v.set(rr(-1.5, 2.5), rr(4, 10), rr(-1.5, 1.5)), { k: 1, c: 0xff8a2a, size: 0.07, life: 2.6, drag: 0.5, g: -1, a: 1, swirl: 4 });
}
