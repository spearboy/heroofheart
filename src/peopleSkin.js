// 시민과 적의 몸: 메시 한 벌을 여러 사람이 나눠 쓴다(인스턴스 스키닝). 만드는 법은 tools/char/people.py
// 사람마다 뼈 행렬, 체형, 색표를 그림(float 텍스처) 한 칸에 적고 정점 셰이더가 제 칸을 읽어 몸을 굽힌다
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { G, clamp, lerp } from './core.js';
import { camera, renderer, scene } from './view.js';
import { bytes, faceOf } from './models.js';
import { nearFade, surf } from './surface.js';

const PX = 97, // 한 사람이 쓰는 텍셀: 뼈 25 × 3줄, 체형 1, 입은 부품 1, 색 16, 얼굴 3, 손가락 1
  PER = 16, // 텍스처 한 줄에 들어가는 사람. 줄 단위로만 부분 전송이 되므로 나란히 채운다
  CAP = 240;
const NEAR = 14,
  MID = 38; // 카메라에서 이만큼 멀어지면 단순한 메시로 바꾼다(m)
const COL = { SKIN: 0, HAIR: 1, TOP: 2, LOW: 3, SHOE: 4, SHIRT: 5, HAT: 6, ITEM: 7, PACK: 8, TIE: 9, GLOVE: 10, DARK: 11, IRIS: 12, LIP: 13, WHITE: 14, METAL: 15 }; // people.py 와 같은 순서
export const RIGID = /^(mark|item_(suitcase|tote|shopping|phone|coffee|guitar|cane|balloon|umbrella|board|flowers|parcel|umbo|bat|gun|hammer|shield|knifeR|knifeL|bottle|rack|gasmask|rifle|stick|pistol|band|bandbig))$/; // 손에 드는 단단한 물건은 예전 방식 그대로

let kit = null;
export const people = () => (kit && !G.classic ? kit : null);
export async function loadPeople() {
  try {
    kit = prepare(await new GLTFLoader().parseAsync(await bytes('people'), ''));
  } catch (e) {
    console.warn('사람 모델을 읽지 못해 예전 모델을 씁니다', e.message);
  }
}

/* ───── 셰이더 ───── */
// 화면은 aRow, 그림자는 aRowS 의 사람을 그린다(그림자는 한 단계 단순한 메시면 충분하다)
const pars = (row) => /* glsl */ `
attribute vec4 aBone,aWgt,aSlot;attribute vec3 aFem,aFat,aNFem;attribute float ${row};
#ifdef FACE
attribute vec3 aGasp,aOld;
#endif
#ifdef FACES
uniform highp sampler2D tFace;
#endif
uniform highp sampler2D tPeople;
vec4 pp(int k){int r=int(${row}+.5);return texelFetch(tPeople,ivec2((r%${PER})*${PX}+k,r/${PER}),0);}
`;
// 뼈 네 개를 섞은 행렬. 안 입은 부품은 한 점으로 접어 그려지지 않게 한다
const BASE = /* glsl */ `
vec4 pS=pp(75),pM=pp(76),k0=vec4(0.),k1=vec4(0.),k2=vec4(0.);
int pn=int(aSlot.z+.5)-1;
int pw=int((pn<16?pM.x:pn<32?pM.y:pn<48?pM.z:pM.w)+.5);
if(((pw>>(pn%16))&1)==1){
for(int i=0;i<4;i++){float w=aWgt[i];if(w>0.){int b=int(aBone[i]+.5)*3;k0+=w*pp(b);k1+=w*pp(b+1);k2+=w*pp(b+2);}}
float ws=1./dot(aWgt,vec4(1.));k0*=ws;k1*=ws;k2*=ws;}
#ifdef FACES
// 가까이 잡는 사람의 손가락: 손마디 줄(높이 -0.15)과 가운데 마디(-0.198)를 축으로 손바닥 쪽으로 굽힌다. 엄지는 그대로 둔다. pp(96): 왼손 검지, 나머지, 오른손 검지, 나머지
vec4 hP=vec4(0.,0.,0.,1.),hQ=hP;
if(pn+1==HAND&&position.y<-.15){vec4 g=pp(96);float s=sign(position.x),a=position.z>.052?(s>0.?g.x:g.z):(s>0.?g.y:g.w),w=-s*(1.-smoothstep(.08,.092,position.z)),
b=1.2*a*w*(1.-smoothstep(-.185,-.15,position.y)),c=1.3*max(a,0.)*w*(1.-smoothstep(-.215,-.185,position.y));
hP=vec4(s*.305,-.15,sin(b),cos(b));hQ=vec4(s*.3,-.198,sin(c),cos(c));}
#endif
`;
const POS = /* glsl */ `
#ifdef FACES
if(hP.z!=0.){vec2 q=transformed.xy-hQ.xy;q=hQ.xy+vec2(hQ.w*q.x-hQ.z*q.y,hQ.z*q.x+hQ.w*q.y)-hP.xy;transformed.xy=hP.xy+vec2(hP.w*q.x-hP.z*q.y,hP.z*q.x+hP.w*q.y);}
#endif
transformed+=aFem*(.125*pS.x)+aFat*(.04*pS.y);
#ifdef FACE
transformed+=aGasp*(.04*max(pS.w,0.))+aOld*(.04*pS.z);
#endif
#ifdef FACES
{vec4 f[3]=vec4[3](pp(93),pp(94),pp(95));ivec2 fs=textureSize(tFace,0);int fx=gl_VertexID%fs.x,fy=gl_VertexID/fs.x,fh=fs.y/12; // 얼굴 모양키 열둘: 사람마다 세기 열두 개, 점마다 이동량(tFace)
for(int i=0;i<12;i++){float w=f[i/4][i%4];if(w!=0.)transformed+=w*texelFetch(tFace,ivec2(fx,fy+i*fh),0).xyz;}}
#endif
{vec4 q=vec4(transformed,1.);transformed=vec3(dot(k0,q),dot(k1,q),dot(k2,q));}
`;
const NORMAL = /* glsl */ `
#ifdef FACES
if(hP.z!=0.){vec2 q=objectNormal.xy;q=vec2(hQ.w*q.x-hQ.z*q.y,hQ.z*q.x+hQ.w*q.y);objectNormal.xy=vec2(hP.w*q.x-hP.z*q.y,hP.z*q.x+hP.w*q.y);}
#endif
{vec3 q=normalize(objectNormal+aNFem*(2.*pS.x));objectNormal=vec3(dot(k0.xyz,q),dot(k1.xyz,q),dot(k2.xyz,q));}
{int ab=int(aSlot.x+.5);vA=pp(77+ab%16);vB=pp(77+ab/16);vC=pp(77+int(aSlot.y+.5));vAO=aSlot.w/255.;}
#ifdef FACES
vFace=vec4(pS.z,pS.x,max(-pS.w,0.),dot(pp(95).xyz,vec3(1.)));
#endif
`;
/* 가까이 잡은 얼굴(FACES)의 살결. p 는 얼굴 그림 위의 자리(0~1000, 한 칸이 약 0.24mm)이고 얼굴은 가운데(x 0)에서 접은 반쪽이다:
   눈썹 (30~320, 265), 눈 (80~200, 332), 코밑 465, 입 (0~90, 515), 턱 끝 620, 그 아래는 목.
   vFace: 나이(0~1, 아이는 음수), 여자, 챙 그늘, 입 벌린 정도 */
const FACE = /* glsl */ `
#ifdef FACES
flat varying vec4 vFace;
float gv(float d,float w){d/=w;return exp(-d*d);}
float band(float a,float b,float c,float d,float x){return smoothstep(a,b,x)*(1.-smoothstep(c,d,x));}
// 살의 높이(칸). 주름은 나이만큼 깊고, 팔자와 눈 밑은 젊은 얼굴에도 옅게 있다
float skinH(vec2 p){
float a=clamp(vFace.x,0.,1.),h=0.;
h-=a*2.4*band(188.,206.,240.,258.,p.y)*(1.-smoothstep(110.,190.,p.x))*pow(.5+.5*cos((p.y+5.*sin(p.x*.028)+3.*sin(p.x*.011+1.)-205.)*.37),5.);
h-=a*3.2*gv(p.x-12.-.06*(285.-p.y),4.)*band(238.,252.,280.,298.,p.y);
vec2 c=p-vec2(203.,334.);float l=length(c),n=atan(c.y,max(c.x,.01));
h-=a*2.2*band(4.,14.,34.,64.,l)*step(0.,c.x)*pow(.5+.5*cos(n*9.),4.)*(1.-smoothstep(.5,.95,abs(n)));
vec2 b=(p-vec2(138.,335.))/vec2(78.,42.);float r=(length(b)-1.)*42.,u=smoothstep(.15,.6,b.y);
h+=(.12+a)*u*(2.4*gv(r+11.,8.)-3.4*gv(r,5.));
float t=clamp((p.y-452.)/105.,0.,1.);
h-=(.16+.84*a)*5.2*gv((p.x-50.-66.*pow(t,.8))*.82,9.)*band(444.,472.,520.,566.,p.y);
h-=a*2.2*gv(p.x-98.-.2*(p.y-525.)-5.*sin((p.y-525.)*.05),10.)*band(516.,536.,548.,592.,p.y);
h-=a*2.6*band(668.,690.,850.,900.,p.y)*pow(.5+.5*cos((p.y+12.*sin(p.x*.012))*.137),8.);
return h+(a*.9+.25)*(n3(vec3(p*.085,2.))-.5)+.2*n3(vec3(p*.55,6.));}
#endif
`;
const swap = (s, a, b) => {
  if (!s.includes(a)) throw new Error('셰이더에 ' + a + ' 자리가 없음');
  return s.replace(a, b);
};
export const skinVertex = (v, color) => {
  v = (color ? 'flat varying vec4 vA,vB,vC;varying float vAO;\n#ifdef FACES\nflat varying vec4 vFace;\n#endif\n' : '') + pars(color ? 'aRow' : 'aRowS') + v;
  v = swap(v, '#include <skinbase_vertex>', BASE);
  if (color) v = swap(v, '#include <skinnormal_vertex>', NORMAL);
  return swap(v, '#include <skinning_vertex>', POS);
};
// 색표의 알파: 소수부=거칠기, 1 이상=금속, 2 이상=스스로 빛남
export const skinFragment = (f) => {
  f = 'flat varying vec4 vA,vB,vC;varying float vAO;\nvec3 dec(float a){return vec3(fract(a),step(1.,a)*step(a,2.),step(2.,a));}\n' + FACE + f;
  f = swap(f, '#include <map_fragment>', `vec4 tA=texture2D(map,vMapUv),tB=texture2D(normalMap,vNormalMapUv);
#ifdef FACES
vec2 fp=vMapUv*1000.,fd=fwidth(fp);bool skin=fp.x<671.&&fp.y<960.;float near=1.-smoothstep(2.,4.5,max(fd.x,fd.y)),sH=0.; // near: 화면에서 작은 얼굴은 잔결을 뺀다(뒷빛에 점점이 반짝인다)
if(!skin&&fp.y<250.&&tA.g<.38)discard; // 수염 조각의 맨살 자리는 비워 아래의 살결이 그대로 보이게 한다
if(skin&&fp.x<336.&&fp.y>236.&&fp.y<294.)tA.g*=(.42+.58*smoothstep(.2,.55,n3(vec3((fp.y+fp.x*.32)*.5,(fp.x-fp.y*.3)*.05,4.))))*(1.-smoothstep(175.,262.,fp.x)); // 눈썹: 붓으로 그은 띠를 털로 가르고 관자놀이로 뻗은 꼬리는 지운다
#endif
vec3 mR=mix(mix(dec(vA.a),dec(vB.a),tA.g),dec(vC.a),tA.b);
diffuseColor.rgb=mix(mix(vA.rgb,vB.rgb,tA.g),vC.rgb,tA.b)*(tA.r*1.6)*mix(.4,1.,vAO);
#ifdef FACES
if(skin){float a=clamp(vFace.x,0.,1.),bare=(1.-tA.g)*(1.-smoothstep(.45,.8,tA.b));sH=skinH(fp);
vec3 k=vec3(1.)-vec3(.05,.066,.07)*clamp(-sH,0.,7.); // 골은 붉은 그늘로
k*=1.-vec3(.3,.37,.33)*(.3+.7*a)*gv(length((fp-vec2(122.,322.))/vec2(112.,56.)),.85); // 눈구멍
k*=1.-vec3(.2,.22,.2)*a*(gv(length((fp-vec2(236.,505.))/vec2(110.,64.)),.9)+.7*gv(length((fp-vec2(330.,262.))/vec2(64.,54.)),.9)); // 꺼진 볼과 관자놀이
k*=mix(vec3(.9,.86,.86),vec3(1.06,1.05,1.05),fb(vec3(fp*.013,3.)));k*=1.-vec3(.09,.15,.19)*a*smoothstep(.64,.88,n3(vec3(fp*.07,9.))*.8+.2*n3(vec3(fp*.3,1.))); // 얼룩과 검버섯
float jaw=max(band(478.,530.,640.,700.,fp.y)*(1.-smoothstep(270.,390.,fp.x)),gv(fp.y-488.,13.)*(1.-smoothstep(56.,92.,fp.x)));
k*=1.-vec3(.3,.27,.23)*(1.-.65*a)*(1.-vFace.y)*step(0.,vFace.x)*jaw*(.45+.55*smoothstep(.3,.7,n3(vec3(fp*.7,5.)))); // 깎은 수염 자국
diffuseColor.rgb*=mix(vec3(1.),k,bare)*(1.-vFace.z*(1.-smoothstep(255.,450.,fp.y)));}
else if(fp.y>249.&&fp.y<376.&&fp.x>796.){
if(fp.x<922.)diffuseColor.rgb*=(1.-.72*vFace.z)*vec3(.82,.78,.76); // 눈은 챙 그늘만큼 어둡다. 흰자는 살결보다 밝게 뜨지 않는다
else if(fp.x<953.)diffuseColor.rgb=vec3(.05,.013,.013); // 입속
else{float x=abs(vO.x);diffuseColor.rgb=vec3(.68,.58,.45)*(.16+.4*smoothstep(.05,.7,vFace.w))*(1.-.8*smoothstep(.008,.034,x))*(1.-.45*(1.-smoothstep(.0003,.001,abs(fract(x/.0078+.5)-.5)*.0078)));}} // 이는 입을 벌린 만큼 빛을 받고 옆으로 갈수록 입속에 묻힌다
#endif`);
  f = swap(f, '#include <roughnessmap_fragment>', `float roughnessFactor=clamp(mR.x*tB.b*2.,.05,1.);
#ifdef FACES
if(skin?fp.x<112.&&abs(fp.y-514.)<9.:fp.x>922.)roughnessFactor=1.; // 입술 사이의 금과 이가 뒷빛을 받아 흰 띠처럼 빛나지 않게
#endif`);
  f = swap(f, '#include <metalnessmap_fragment>', 'float metalnessFactor=mR.y;');
  f = swap(f, '#include <normal_fragment_maps>', `vec3 mapN=vec3((tB.xy*2.-1.)*normalScale,1.);
#ifdef FACES
if(skin&&near>0.)mapN.xy-=vec2(skinH(fp+vec2(1.2,0.))-sH,skinH(fp+vec2(0.,1.2))-sH)*.8*near*(1.-tA.g);
#endif
normal=normalize(tbn*mapN);`);
  f = swap(f, '#include <lights_fragment_end>', `#include <lights_fragment_end>
#ifdef FACES
{float in_=!skin&&fp.x>922.&&fp.y>249.&&fp.y<376.?.22:skin?mix(.25,1.,smoothstep(.1,.4,tA.r)):1.; // 뒷빛은 그림자가 없어서 머리통을 뚫고 이와 입속, 귓구멍을 비춘다
reflectedLight.directDiffuse*=in_;reflectedLight.directSpecular*=in_;if(in_<.23)reflectedLight.indirectSpecular=vec3(0.);}
#endif`);
  return swap(f, '#include <emissivemap_fragment>', `{vec2 q=abs((vMapUv-vec2(.638,.861))/vec2(.0098,.0089)),r=(vMapUv-vec2(.638,.861))/vec2(.0098,.0089); // 고글 유리: 테두리와 치켜뜬 두 눈금만 타오르고 나머지는 그을린 유리
float eye=smoothstep(.26,.1,abs(r.y-(q.x-.5)*.55))*smoothstep(.12,.2,q.x)*smoothstep(.86,.74,q.x),rim=smoothstep(.8,.95,max(q.x,q.y)),scan=.8+.2*sin(r.y*40.);
vec3 hot=diffuseColor.rgb*(.11*scan+rim*.55)+mix(diffuseColor.rgb,vec3(1.,.62,.3),.45)*eye*3.4;
totalEmissiveRadiance+=hot*mR.z;roughnessFactor=mix(roughnessFactor,.12,mR.z);diffuseColor.rgb*=1.-.85*mR.z;}
#include <emissivemap_fragment>`);
};

/* ───── 준비 ───── */
function prepare(g) {
  const X = g.parser.json.extras,
    tex = new THREE.DataTexture(new Float32Array(PX * PER * (CAP / PER) * 4), PX * PER, CAP / PER, THREE.RGBAFormat, THREE.FloatType),
    uni = { tPeople: { value: tex } },
    maps = g.parser.json.meshes.length && Object.values(g.scene.children.find((o) => o.isMesh).material);
  tex.needsUpdate = true;
  const src = maps.filter((t) => t?.isTexture),
    by = (n) => src.find((t) => t.name === n) || src[0];
  const own = g.scene.getObjectByName('c_body')?.material; // 가까이 잡는 머리는 얼굴이 두 배로 촘촘한 제 그림을 쓴다
  const material = (face) => {
    const [map, normalMap] = face > 1 && own?.map ? [own.map, own.normalMap] : [by('people_a'), by('people_b')];
    for (const t of [map, normalMap]) {
      t.colorSpace = THREE.NoColorSpace; // 색이 아니라 밝기와 자리 표시라서 그대로 읽는다
      t.anisotropy = Math.min(4, renderer.capabilities?.getMaxAnisotropy?.() || 1);
    }
    const m = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 1, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.BackSide }); // 치마나 깃은 안쪽도 보인다
    if (face) m.defines.FACE = 1;
    if (face > 1) Object.assign(m.defines, { FACES: 1, HAND: g.parser.json.extras.parts.indexOf('hand') + 1 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uni);
      s.vertexShader = skinVertex(s.vertexShader, true);
      s.fragmentShader = nearFade(skinFragment(s.fragmentShader)); // 카메라에 바짝 붙은 사람은 비운다(uNear 는 surf 가 넣는다)
    };
    surf(m, 'paint'); // 비, 눈, 거리별 얼룩은 다른 물체와 같게
    m.customProgramCacheKey = () => 'people';
    const d = new THREE.MeshDepthMaterial();
    if (face) d.defines = { FACE: 1 };
    d.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uni);
      s.vertexShader = skinVertex(s.vertexShader, false);
    };
    d.customProgramCacheKey = () => 'peopleDepth';
    return [m, d];
  };
  const mats = [material(0), material(1), material(2)], // 보통 옷, 얼굴(놀람·노인 이동량), 가까이 잡는 얼굴(모양키)
    M = {},
    at = [[], [], []]; // 거리 단계마다 부품이 들어 있는 메시
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    const a = o.geometry.attributes,
      geo = new THREE.InstancedBufferGeometry(),
      close = o.name[0] === 'c', // 가장 가까이 잡는 머리. 살아 있는 얼굴(liveFace)을 가진 사람만 쓴다
      face = close ? 2 : +!!a._gasp,
      row = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setIndex(o.geometry.index);
    for (const [k, n] of Object.entries({ position: 'position', normal: 'normal', uv: 'uv', aBone: '_bone', aWgt: '_wgt', aSlot: '_slot', aFem: '_fem', aNFem: '_nfem', aFat: '_fat', aGasp: '_gasp', aOld: '_old' })) if (a[n]) geo.setAttribute(k, a[n]);
    geo.setAttribute('aRow', row);
    geo.instanceCount = 0;
    const m = new THREE.Mesh(geo, mats[face][0]);
    m.customDepthMaterial = mats[face][1];
    m.name = 'people_' + o.name;
    m.frustumCulled = false; // 어디에 서 있는지는 텍스처에만 있다
    m.receiveShadow = true;
    m.visible = false;
    const lv = close ? 0 : 'nmf'.indexOf(o.name[0]),
      q = { m, geo, row, live: 0, s: null };
    if (lv && !o.name.endsWith('_prop')) {
      // 안경, 넥타이 같은 작은 것은 그림자를 만들지 않는다
      const s = (q.s = { row: new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1).setUsage(THREE.DynamicDrawUsage), live: 0 });
      geo.setAttribute('aRowS', s.row);
      m.castShadow = true;
      m.onBeforeShadow = () => (geo.instanceCount = s.live);
      m.onAfterShadow = () => (geo.instanceCount = q.live);
    }
    M[o.name] = q;
    if (!close) for (let i = 0; i < a._slot.count; i++) (at[lv][a._slot.getZ(i) - 1] = o.name);
    else {
      // 모양키의 이동량을 그림 한 장에 담는다: 가로는 점 번호, 세로는 모양키마다 h 줄
      const n = a.position.count,
        w = Math.min(n, 2048),
        h = Math.ceil(n / w),
        d = new Float32Array(w * h * 12 * 4);
      X.face.keys.forEach((_, t) => {
        const e = a['_e' + t],
          s = X.face.scale[t];
        for (let i = 0; i < n; i++) d.set([e.getX(i) * s, e.getY(i) * s, e.getZ(i) * s], ((t * h + ((i / w) | 0)) * w + (i % w)) * 4);
      });
      uni.tFace = { value: new THREE.DataTexture(d, w, h * 12, THREE.RGBAFormat, THREE.FloatType) };
      uni.tFace.value.needsUpdate = true;
    }
  });
  // 뼈는 묶을 때의 역행렬(회전과 이동만 있다)
  const bind = X.bind.map((e) => new THREE.Matrix4().fromArray(e).invert().elements.slice());
  const bones = X.bones.map((n, i) => ({ i, n, half: X.half[n], inv: bind[i], thin: /^(head|neck|wr|an)/.test(n), side: /^(sh|el|wr)/.test(n) ? (n.endsWith('L') ? 1 : -1) : 0, joint: n.replace(/^wr/, 'el') }));
  return { M, at, tex, bones, part: Object.fromEntries(X.parts.map((n, i) => [n, i])), shx: X.shx, live: 0, D: tex.image.data, close: M.c_body, fk: X.face && Object.fromEntries([...X.face.keys, 'grit'].map((k, i) => [k, i])) };
}
// 장면에 넣는다. 예전 방식과 바꿔 가며 볼 수 있게 둘 다 넣고 개수로 켜고 끈다
export const stagePeople = () => kit && Object.values(kit.M).forEach((q) => scene.add(q.m));

/* ───── 사람마다 정해진 것: 입은 부품, 색표, 체형 ───── */
const _c = new THREE.Color(),
  _d = new THREE.Color();
export function look(r) {
  if (!kit) return null;
  const on = new Set(['head', 'hand']),
    C = new Float32Array(64),
    is = Object.fromEntries(r.parts),
    foe = r.foe,
    set = (n, c, rough = 0.85, flag = 0) => {
      _c.set(c);
      C.set([_c.r, _c.g, _c.b, clamp(rough, 0.05, 0.98) + flag], COL[n] * 4);
    };
  const skin = foe ? (r.skin ?? r.face ?? ['#e6b48f', '#a56a45', '#cf9468'][r.type % 3]) : is.head,
    bare = is.shinL === is.head,
    hat = Object.keys(is).some((k) => k.startsWith('hat_')),
    low = Object.keys(is).find((k) => k.startsWith('low_'));
  set('SKIN', skin, 0.55);
  set('HAIR', '#1b1614', 0.66);
  set('DARK', '#17171b', 0.6);
  set('WHITE', '#e4e2dc', 0.7);
  set('METAL', '#a9abb0', 0.36, 1);
  set('IRIS', ['#2a1a10', '#3d2716', '#1c1410'][(r.id ?? 0) % 3], 0.5);
  _c.set(skin).lerp(_d.set(r.fem ? '#a8323c' : '#8e4038'), r.fem ? 0.45 : 0.24);
  C.set([_c.r, _c.g, _c.b, 0.42], COL.LIP * 4);
  for (const n of ['TOP', 'LOW', 'SHOE', 'SHIRT', 'HAT', 'ITEM', 'PACK', 'TIE']) set(n, '#888888');
  set('GLOVE', is.handL ?? skin, foe ? 0.7 : 0.55);
  for (const [k, c] of r.parts) {
    const [a, b] = k.split('_');
    if (a === 'top') (on.add(b), set('TOP', c, b === 'puffer' ? 0.75 : 0.88));
    else if (a === 'low') {
      const under = is.top_coat && b !== 'gown'; // 코트가 치마를 다 덮는다. 비쳐 나오지 않게 붙는 속옷감만 그린다
      for (const n of under ? ['shorts', 'calf'] : [b, 'leg']) on.add(n);
      set('LOW', c, 0.86);
    }
    else if (a === 'hair') (on.add(hat && /short|side|spike|curl/.test(b) ? 'buzz' : b === 'long' && (is.top_puffer || is.top_coat || is.top_hoodie) ? 'bob' : b), // 모자나 두꺼운 옷깃을 뚫지 않게
     set('HAIR', c, 0.66));
    else if (a === 'hat') (on.add(b), set('HAT', c, 0.8));
    else if (k === 'thighL' && !low) (on.add(is.wideL ? 'wide' : bare ? 'shorts' : 'pants'), bare && on.add('calf'), set('LOW', c, 0.9));
    else if (/^(shoe|boot|heel)L$/.test(k)) (on.add(k.slice(0, -1)), set('SHOE', c, 0.6));
    else if (a === 'item' && !RIGID.test(k) && kit.part[b] !== undefined && !foe) {
      on.add(b !== 'backpack' ? b : is.top_puffer || is.top_coat ? 'packpuff' : is.top_hoodie ? 'packwide' : b); // 끈은 옷 두께에 맞는 것으로
      if (b !== 'beard' && b !== 'mask' && b !== 'badge') set({ vshirt: 'SHIRT', tie: 'TIE', scarf: 'TIE', phones: 'TIE', backpack: 'PACK' }[b] ?? 'ITEM', c, b === 'tie' ? 0.6 : 0.85);
    }
  }
  if (is.top_tee || is.top_fem) on.add('arm');
  if ((is.top_coat || is.top_suit) && !on.has('vshirt')) (on.add('vshirt'), set('SHIRT', foe ? '#1d1e24' : '#cfc9bd')); // 코트 앞섶 사이로 보이는 셔츠
  if (foe) {
    if (!r.face) on.delete('head'); // 복면과 고글이 다 덮는다
    for (const k of r.wear) on.add(k);
    set('TIE', r.tie ?? '#1d1c22', r.face ? 0.5 : 0.9);
    set('ITEM', r.item ?? '#32353f', r.metal ? 0.62 : 0.8, r.metal ?? 0);
    set('PACK', '#ff3414', 0.3, 2);
  }
  const bit = new Float32Array(4),
    mesh = [new Set(), new Set(), new Set()];
  for (const n of on) {
    const i = kit.part[n];
    if (i === undefined) continue;
    bit[i >> 4] += 2 ** (i & 15);
    mesh.forEach((s, lv) => kit.at[lv][i] && s.add(kit.M[kit.at[lv][i]]));
  }
  const kid = r.big > 1.1,
    old = r.gait === 'old';
  return {
    C,
    bit,
    mesh: mesh.map((s) => [...s]),
    fem: kid ? 0.3 : r.fem ? 1 : 0,
    old: kid ? -0.7 : old ? 1 : 0,
    fat: clamp((r.w - 1) * 3.5, -0.4, 1),
    w: 1 + (r.w - 1) * 0.62, // 나머지는 살집(fat)이 맡는다
    gasp: 0,
    mute: on.has('mask'), // 입가리개를 쓴 얼굴은 입을 움직이지 않는다(턱이 천을 뚫는다)
  };
}
/* 살아 있는 얼굴: 영웅과 같은 faceOf(models.js)가 모양키 열둘을 움직인다(눈 깜빡임, 눈길, 표정, 말하는 입).
   돌려주는 R 에 장면이 say, look, feel 을 넣고(뜻은 models.js 의 faceOf 설명과 같다) 프레임마다 R.tick(dt) 를 부른다.
   이 얼굴을 가진 사람은 가까이에서 모양키가 있는 머리(c_body)로 그려진다. 거리의 무리는 갖지 않는다 */
export function liveFace(L) {
  if (!kit?.close || !L) return null;
  if (!L.iris) {
    L.iris = 1; // 가까이 잡히는 얼굴은 눈동자 빛깔이 보이게 밝힌다(무리의 눈은 점으로 보여서 그대로 둔다). 한 사람에 한 번만
    for (let i = 0; i < 3; i++) L.C[COL.IRIS * 4 + i] *= 3;
  }
  const I = (L.f = new Float32Array(13)),
    tick = faceOf({ morphTargetDictionary: kit.fk, morphTargetInfluences: I }),
    R = { S: { hp: 1, hpMax: 1 }, say: null, look: null, feel: null, tick: (dt) => tick(R, true, dt) };
  return R;
}

/* ───── 한 사람을 그릴 목록에 넣는다 ───── */
const h = new Float64Array(12);
// 어깨 폭: 메시의 어깨는 게임 관절보다 조금 바깥에 있고, 몸이 넓으면 더 나간다
export const armShift = (L, side) => side * ((kit.shx - 0.012 * L.fem) * L.w - 0.165);
export function put(p, L, wide, dt) {
  if (kit.live >= CAP) return;
  L.gasp += ((wide ? 1 : 0) - L.gasp) * Math.min(1, dt * 14);
  const D = kit.D,
    row = kit.live++;
  let o = ((row / PER) | 0) * PER * PX * 4 + (row % PER) * PX * 4;
  const c = p.J.chest.matrixWorld.elements,
    tall = Math.sqrt(c[0] * c[0] + c[1] * c[1] + c[2] * c[2]); // 팔다리 관절의 배율은 모두 키(r.h)로 같다
  for (const b of kit.bones) {
    const s = b.side ? armShift(L, b.side) : 0,
      w = b.thin ? 1 : L.w;
    if (b.half) {
      // 두 관절의 가운데 회전. 위치는 아래쪽 관절
      const a = p.J[b.half[0]].matrixWorld.elements,
        z = p.J[b.half[1]].matrixWorld.elements;
      for (let k = 0; k < 9; k += 3) {
        const i = (k / 3) * 4,
          x = a[i] + z[i],
          y = a[i + 1] + z[i + 1],
          q = a[i + 2] + z[i + 2],
          n = tall / (Math.sqrt(x * x + y * y + q * q) || 1);
        h[k] = x * n;
        h[k + 1] = y * n;
        h[k + 2] = q * n;
      }
      h[9] = z[12];
      h[10] = z[13];
      h[11] = z[14];
    } else {
      const m = (p.J[b.n] || p.J[b.joint]).matrixWorld.elements; // 손목(wr)은 이야기의 배우(cast.js)만 따로 돌린다. 나머지는 팔꿈치를 따라간다
      for (let k = 0; k < 4; k++) for (let i = 0; i < 3; i++) h[k * 3 + i] = m[k * 4 + i];
    }
    const v = b.inv;
    for (let i = 0; i < 3; i++) {
      const x = h[i] * w,
        y = h[3 + i],
        z = h[6 + i] * w;
      D[o++] = x * v[0] + y * v[1] + z * v[2];
      D[o++] = x * v[4] + y * v[5] + z * v[6];
      D[o++] = x * v[8] + y * v[9] + z * v[10];
      D[o++] = x * v[12] + y * v[13] + z * v[14] + h[9 + i] + c[i] * s;
    }
  }
  D[o++] = L.fem;
  D[o++] = L.fat;
  D[o++] = L.old;
  D[o++] = L.brim ? -L.brim : L.gasp;
  D.set(L.bit, o);
  D.set(L.C, o + 4);
  if (L.f) {
    D.set(L.f.subarray(0, 12), o + 68); // 모양키 열둘의 세기(셰이더의 pp(93~95))
    if (L.rest) for (const i in L.rest) D[o + 68 + +i] += L.rest[i]; // 가만있을 때의 얼굴(cast.js 의 mood)
    for (let i = 0; i < 2; i++) D[o + 68 + i] = lerp(L.lid || 0, 1, clamp((L.f[i] - 0.14) / 0.86, 0, 1)); // 영웅은 쉬는 눈꺼풀이 눈동자 위를 살짝 덮지만(faceOf 의 idle), 시민의 눈은 처음부터 그만큼 좁게 만들어져 있다
    for (let i = 0; i < 4; i++) D[o + 80 + i] = L.fingers ? Math.max(-0.2, (L.fingers[i < 2 ? 'L' : 'R'][i % 2] - 0.42) * 0.95) : 0; // 쉬는 손은 처음부터 조금 굽어 있다
    if (L.mute) D.fill(0, o + 76, o + 80);
    else D[o + 78] += 0.8 * L.f[12]; // 이를 악문 입(grit)은 옆으로 당긴 입(wide)으로 대신한다
  }
  const at = camera.position,
    d = Math.hypot(p.p.x - at.x, p.p.y + 1 - at.y, p.p.z - at.z);
  for (const q of d < NEAR ? (L.f ? (L.cm ??= L.mesh[0].map((q) => (q === kit.M.n_body ? kit.close : q))) : L.mesh[0]) : L.mesh[d < MID ? 1 : 2]) q.row.array[q.live++] = row;
  for (const { s } of L.mesh[d < NEAR ? 1 : 2]) if (s) s.row.array[s.live++] = row;
}
export function beginPeople() {
  if (!kit) return;
  kit.live = 0;
  for (const k in kit.M) {
    const q = kit.M[k];
    q.live = 0;
    if (q.s) q.s.live = 0;
  }
}
export function endPeople() {
  if (!kit) return;
  for (const k in kit.M) {
    const a = kit.M[k];
    a.geo.instanceCount = a.live;
    a.m.visible = a.live > 0 || a.s?.live > 0;
    for (const q of [a, a.s]) {
      if (!q?.live) continue;
      q.row.clearUpdateRanges();
      q.row.addUpdateRange(0, q.live);
      q.row.needsUpdate = true;
    }
  }
  if (!kit.live) return;
  kit.tex.clearUpdateRanges();
  for (let r = 0; r * PER < kit.live; r++) kit.tex.addUpdateRange(r * PER * PX * 4, Math.min(PER, kit.live - r * PER) * PX * 4);
  kit.tex.needsUpdate = true;
}
