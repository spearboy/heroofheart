import { makePost } from './post.js';
import * as THREE from 'three';
import { G, V, clamp } from './core.js';

/* 그래픽 등급. 0 매우 낮음 … 4 매우 높음 */
export const GFX = ['매우 낮음', '낮음', '중간', '높음', '매우 높음'];
// near: 영웅 둘레 near 미터는 촘촘한 그림자 지도를 따로 쓴다. 4096 한 장보다 선명하고 훨씬 싸다
// mp: 그리는 픽셀 수의 상한(백만). 화면이 넓을수록 해상도만 낮추고, 음영과 빛 번짐과 색 보정은 어느 등급에서도 끄지 않는다
// night: 밤거리 빛 가운데 표면 셰이더가 그릴 부분(surface.js 의 NIGHT). 1 길 바닥의 가로등 빛, 2 길가 상가빛, 4 골목, 8 외벽, 16 옥상과 높은 곳.
//   지금은 모든 등급이 전부(31) 그린다. 잰 값: 낮음(1)에서 골목과 옥상 빛을 빼면(11) 그래픽카드 0.3~0.44ms(4~5%)가 줄지만 골목이 매우 낮음보다 밋밋해져 빼지 않았다.
//   외벽과 상가빛은 빼도 0.1ms 가 안 되고, 매우 낮음(0)에서는 무엇을 빼도 잡음에 묻힌다. 더 느린 기기가 나오면 낮은 등급의 값을 11 로 내린다
// far: view 밖으로 이 거리(m)까지는 벽과 지붕만 남긴 가벼운 먼 도시를 세운다(city.js). 하늘 지붕(반지름 800)이 그 밖을 덮는다. 0 이면 세우지 않는다
const LV = [
  { ratio: 0.8, mp: 0.95, shadow: 1024, area: 40, near: 0, msaa: 0, post: 1, tex: 1, detail: 0, rooms: 1, view: 250, far: 0, aniso: 4, night: 31 },
  { ratio: 1, mp: 1.4, shadow: 1024, area: 50, near: 0, msaa: 0, post: 1, tex: 1, detail: 1, rooms: 1, view: 340, far: 0, aniso: 4, night: 31 },
  { ratio: 1, mp: 2.3, shadow: 2048, area: 60, near: 0, msaa: 0, post: 2, tex: 1, detail: 1, rooms: 1, view: 460, far: 800, aniso: 4, night: 31 },
  { ratio: 1.25, mp: 3.7, shadow: 2048, area: 90, near: 24, msaa: 2, post: 2, tex: 2, detail: 1, rooms: 1, view: 460, far: 800, aniso: 16, night: 31 },
  { ratio: 2, mp: 8.3, shadow: 2048, area: 110, near: 19, msaa: 4, post: 3, tex: 2, detail: 1, rooms: 1, view: 560, far: 800, aniso: 16, night: 31 },
];
let level = 3,
  chosen = false;
try {
  if (/^[0-4]$/.test(localStorage.neonGfx)) {
    level = +localStorage.neonGfx;
    chosen = true; // 직접 고른 등급은 자동으로 낮추지 않는다
  }
} catch {}
export const Q = { ...LV[level] };
const hooks = [];
export const onGfx = (f) => hooks.push(f);
export const gfx = () => level;
let composer = null;
export const renderer = globalThis.__renderer?.() ?? new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); // 점검 환경은 가짜 렌더러를 넣는다
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.prepend(renderer.domElement);
export const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe79a86, 90, 430);
// 아주 넓은 화면에서는 가로로 114도까지만 보이게 세로 화각을 줄인다. 그러지 않으면 가장자리가 늘어나고 영웅이 콩알만 해진다
export const fit = (fov) => Math.min(fov, (Math.atan(1.54 / camera.aspect) * 360) / Math.PI);
export const camera = new THREE.PerspectiveCamera(65, 1, 0.15, 900);
let dyn = 1; // 해상도 배율. 화면이 60번을 못 채우면 조금씩 낮추고 여유가 생기면 되돌린다
export const resize = () => {
  renderer.setPixelRatio(Math.min(devicePixelRatio, Q.ratio, Math.sqrt((Q.mp * 1e6) / (innerWidth * innerHeight))) * dyn);
  renderer.setSize(innerWidth, innerHeight);
  composer?.resize();
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);
resize();
export const hemi = new THREE.HemisphereLight(0xffd9c4, 0x54407a, 1.9);
scene.add(hemi);
export const SUN = V(-0.62, 0.55, -0.56).normalize();
export const sun = new THREE.DirectionalLight(0xffc48a, 3.2);
sun.castShadow = true;
// 그림자는 깊이만 읽으므로 색을 쓰지 않는다. 먼 그림자 6.2ms → 1.5ms
THREE.Object3D.prototype.onBeforeShadow = (r, o, c, sc, g, m) => (m.colorWrite = false);
// 먼 그림자 전용 빛. 밝기는 없고 그림자 지도만 쓴다. 그림자를 만드는 빛 가운데 두 번째여야 하므로 해 다음에 넣는다
const sunFar = new THREE.DirectionalLight(0, 0);
sunFar.shadow.autoUpdate = false;
{
  const C = THREE.ShaderChunk,
    at = (i) => `getShadow(directionalShadowMap[${i}],directionalLightShadows[${i}].shadowMapSize,directionalLightShadows[${i}].shadowIntensity,directionalLightShadows[${i}].shadowBias,directionalLightShadows[${i}].shadowRadius,vDirectionalShadowCoord[${i}])`,
    a = C.lights_fragment_begin,
    m = a.match(/directionalLightShadow = directionalLightShadows\[ i \];\s*(directLight\.color \*= [^;]*;)/),
    k = a.indexOf('RE_Direct( directLight', m.index),
    e = a.indexOf(';', k) + 1;
  C.lights_fragment_begin =
    a.slice(0, k) + `\n#if !(defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>1&&UNROLLED_LOOP_INDEX==1)\n${a.slice(k, e)}\n#endif\n` + a.slice(e);
  C.lights_fragment_begin = C.lights_fragment_begin.replace(
    m[1],
    `
#if NUM_DIR_LIGHT_SHADOWS>1
#if UNROLLED_LOOP_INDEX==0
if(directLight.visible&&receiveShadow){vec2 cq=abs(vDirectionalShadowCoord[0].xy-.5);float cf=smoothstep(.41,.48,max(cq.x,cq.y)),c0=1.,c1=1.;
if(cf<1.)c0=${at(0)};if(cf>0.)c1=${at(1)};directLight.color*=mix(c0,c1,cf);}
#endif
#else
${m[1]}
#endif
`,
  );
}
const SH = () => (Q.near ? [[sun, Q.near], [sunFar, Q.area]] : [[sun, Q.area]]);
function shadowQ() {
  sunFar.visible = sunFar.castShadow = !!Q.near;
  for (const [l, a] of SH()) {
    const h = l.shadow;
    h.mapSize.set(Q.shadow, Q.shadow);
    h.bias = -0.00025;
    h.normalBias = (a / Q.shadow) * 1.6;
    Object.assign(h.camera, { left: -a, right: a, top: a, bottom: -a, near: 1, far: 320 });
    h.camera.updateProjectionMatrix();
    h.map?.dispose();
    h.map = null;
    h.needsUpdate = true;
  }
}
shadowQ();
onGfx(shadowQ);
// 그림자 칸에 맞춰 조명을 옮긴다. 이동할 때 그림자 가장자리가 자글거리지 않는다
const _r = V(),
  _u = V(),
  _f = V();
let odd = 0;
export function aimSun(p) {
  _r.set(SUN.z, 0, -SUN.x).normalize();
  _u.crossVectors(SUN, _r);
  for (const [l, a] of SH()) {
    const s = (2 * a) / Q.shadow,
      x = Math.round(p.dot(_r) / s) * s,
      y = Math.round(p.dot(_u) / s) * s;
    _f.copy(SUN).multiplyScalar(p.dot(SUN)).addScaledVector(_r, x).addScaledVector(_u, y);
    l.target.position.copy(_f);
    l.position.copy(_f).addScaledVector(SUN, 160);
  }
  if ((odd ^= 1)) sunFar.shadow.needsUpdate = true; // 먼 그림자는 두 프레임에 한 번
}
export const rim = new THREE.DirectionalLight(0xbfd0ff, 1.1);
scene.add(sun, sun.target, sunFar, sunFar.target, rim, rim.target);
/* 지평선 쪽 하늘빛. 하늘과, 안개에 잠기는 먼 건물과 길(surface.js 의 FOG)이 함께 쓴다: 다 잠긴 것은 그 뒤의 하늘과 한 빛깔이라 도시가 끝나는 곳이 드러나지 않는다
   n 보는 방향, s 해, c 그 높이의 하늘빛, f 안개색, b 맑은 낮에 해 쪽 지평선에 서는 밝은 띠(빛깔 × 세기) */
export const HAZE = `vec3 hazeC(vec3 n,vec3 s,vec3 c,vec3 f,vec3 b){float h=max(n.y,0.),z=max(dot(normalize(n.xz+1e-4),normalize(s.xz)),0.);return mix(c,f,exp(-h*6.)*.88)+b*z*z*z*exp(-h*3.5);}`;
export const sky = new THREE.Mesh(
  new THREE.SphereGeometry(800, 24, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false, // 안개도 톤매핑을 거치지 않으므로 지평선 색을 맞춘다
    uniforms: {
      s: { value: SUN },
      a: { value: new THREE.Color() },
      b: { value: new THREE.Color() },
      c0: { value: new THREE.Color() },
      g: { value: new THREE.Color() },
      f: { value: scene.fog.color },
      bd: { value: new THREE.Color(0) },
      st: { value: 0 },
      cl: { value: 0.2 },
      tt: { value: 0 },
    },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 s,a,b,c0,g,f,bd;uniform float st,cl,tt;
  ${HAZE}
  float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2(1.,0.)),f.x),mix(hash2(i+vec2(0.,1.)),hash2(i+vec2(1.,1.)),f.x),f.y);}
  float fbm(vec2 p){float v=0.,k=.5;for(int i=0;i<4;i++){v+=k*noise2(p);p=p*2.03+17.;k*=.5;}return v;}
  void main(){vec3 n=normalize(d);float h=max(n.y,0.);
  vec3 c=mix(a,b,smoothstep(0.,.3,h));c=mix(c,c0,smoothstep(.25,.85,h));
  float k=max(dot(n,s),0.);c+=g*(pow(k,14.)*.35+smoothstep(.9965,.998,k));
  vec3 p3=n*250.,q3=floor(p3),e3=p3-q3-.5;float r3=hash2(q3.xy+q3.z*17.3);c+=st*step(.991,r3)*(.25+fract(r3*7919.))*smoothstep(.36,.04,dot(e3,e3)*4.)*smoothstep(.02,.3,n.y)*mix(vec3(1.,.84,.66),vec3(.72,.86,1.),fract(r3*313.));
  if(n.y>.02){vec2 q=n.xz/(n.y+.12)*1.7+tt*.006;float w=fbm(q)+.35*fbm(q*2.7+7.);float m=smoothstep(.72-cl*.5,1.12-cl*.55,w)*smoothstep(.02,.16,n.y)*(1.-smoothstep(.5,.95,n.y)*.6);c=mix(c,mix(b*.75,g*.75+a*.45,pow(k,3.)*.7+.25),m*(.45+cl*.45));}
  gl_FragColor=vec4(hazeC(n,s,pow(max(c,0.),vec3(2.2))*.95,f,bd),1.); // 지평선은 안개에 잠긴다
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`,
  }),
);
sky.renderOrder = 2; // 건물과 길이 가린 곳은 칠하지 않게 맨 나중에
scene.add(sky);
export function lock() {
  if (!G.locked)
    try {
      renderer.domElement.requestPointerLock()?.catch?.(() => {});
    } catch {}
} // 실패해도 마우스 이동만으로 회전

/* 하늘을 비추는 환경맵과 빛 번짐. 실제 그래픽 장치가 있을 때만 만든다 */
let bake = null;
export const bakeEnv = () => bake?.();
export function initLook() {
  if (!renderer.isWebGLRenderer) return;
  const s = new THREE.Scene(),
    d = new THREE.Mesh(sky.geometry, sky.material),
    f = new THREE.Mesh(
      new THREE.CircleGeometry(700, 24).rotateX(-Math.PI / 2).translate(0, -30, 0),
      new THREE.MeshBasicMaterial({ color: 0x4a3c4c }),
    );
  s.add(d, f);
  const g = new THREE.PMREMGenerator(renderer);
  let old = null;
  bake = () => {
    const n = g.fromScene(s, 0, 1, 900);
    scene.environment = n.texture;
    f.material.color.copy(scene.fog.color).multiplyScalar(0.45);
    old?.dispose();
    old = n;
  };
  buildPost();
  onGfx(buildPost);
}
function buildPost() {
  composer?.free();
  composer = null;
  if (Q.post) composer = makePost(renderer, scene, camera, Q);
}
// 큰 모델이 나타나는 순간 멈추지 않도록 무늬와 셰이더를 미리 준비한다
export async function warm(o) {
  if (!renderer.isWebGLRenderer) return;
  const pics = new Set();
  o.traverse((m) => m.material && Object.values(m.material).forEach((v) => v?.isTexture && pics.add(v)));
  for (const t of pics) {
    renderer.initTexture(t);
    if (!document.hidden) await new Promise((r) => setTimeout(r, 25));
  }
  await (composer ? composer.warm(o) : renderer.compileAsync(o, camera, scene));
}
export function draw() {
  if (composer) composer.render();
  else renderer.render(scene, camera);
}
export function setGfx(i, auto, over) { // over: 성능 측정 때 항목 하나만 바꿔 본다
  if (!LV[i]) return;
  level = i;
  Object.assign(Q, LV[i], over);
  if (!auto) {
    chosen = true;
    try {
      localStorage.neonGfx = i;
    } catch {}
  }
  dyn = 1;
  for (const f of hooks) f();
  resize();
}
let up = false;
// 등급을 직접 고르지 않았으면 느린 컴퓨터에서 한 단계씩 낮춘다 (0.2초 넘게 멈춘 프레임은 창이 가려진 것이므로 제외)
let slow = 0,
  seen = 0,
  sum = 0,
  num = 0,
  good = 0,
  hold = 6;
export function watchSpeed(ms) {
  if (ms > 200) return;
  sum += ms;
  if (++num === 40) {
    const avg = sum / num,
      was = dyn;
    sum = num = 0;
    good = avg < 17.4 ? good + 1 : 0;
    if (avg > 18.6 && dyn > 0.7) {
      if (up) hold = Math.min(90, hold * 2); // 올리자마자 느려졌으면 다음에는 더 오래 기다린다
      dyn = Math.max(0.7, dyn * clamp(Math.sqrt(17 / avg), 0.75, 0.92)); // 바꿀 때마다 살짝 멈칫하므로 한 번에 필요한 만큼 낮춘다
    } else if (good >= hold && dyn < 1 && !(G.rush > 14)) dyn = Math.min(1, dyn / 0.9);
    up = dyn > was;
    if (dyn !== was) {
      good = 0;
      resize();
    }
  }
  if (chosen || level === 0 || dyn > 0.7) return;
  seen++;
  if (ms > 25) slow++;
  if (seen < 150) return;
  if (slow > 90) setGfx(level - 1, true);
  seen = slow = 0;
}
