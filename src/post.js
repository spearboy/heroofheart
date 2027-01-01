// 후처리: 구석 음영(AO), 햇빛 줄기, 해를 향한 대기 빛, 빛 번짐, 톤매핑, 색 보정, 선명화와 계단 지우기.
// 화면 전체를 칠하는 횟수는 두 번뿐이다. LOOK 이 톤매핑과 색 보정까지 끝내 8비트로 적고(알파에는 밝기), FINAL 은 그 그림만 읽는다
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { G } from './core.js';
import { SUN, sun } from './view.js';
import { NOISE, U as SURF } from './surface.js';
import { SEA } from './land.js';

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const COMMON = `varying vec2 vUv;uniform sampler2D tDepth;uniform vec2 px;uniform float near,far;uniform mat4 ip;
float vz(vec2 u){float d=textureLod(tDepth,u,0.).r;return near*far/((far-near)*d-far);}
vec3 vp(vec2 u){float z=vz(u);vec4 r=ip*vec4(u*2.-1.,.5,1.);vec3 q=r.xyz/r.w;return q*(z/q.z);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
const AO = (n) => `${COMMON}
void main(){vec3 p=vp(vUv);if(-p.z>140.){gl_FragColor=vec4(1.);return;}
vec3 r=vp(vUv+vec2(px.x,0.))-p,l=p-vp(vUv-vec2(px.x,0.)),u=vp(vUv+vec2(0.,px.y))-p,b=p-vp(vUv-vec2(0.,px.y));
vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(b.z)?u:b));
float R=1.1+min(-p.z*.02,1.2),sr=clamp(R*.9/-p.z,.004,.22),a0=ign(gl_FragCoord.xy)*6.2832,o=0.;
for(int i=0;i<${n};i++){float k=(float(i)+.5)/${n}.,a=a0+float(i)*2.39996;vec2 q=vUv+vec2(cos(a),sin(a)*px.y/px.x)*sr*k;
vec3 v=vp(q)-p;float d=length(v);o+=max(0.,dot(N,v)/(d+1e-3)-.12)*(1.-smoothstep(R*.4,R,d));}
float ao=1.-clamp(o/${n}.*2.1,0.,.85);gl_FragColor=vec4(mix(ao,1.,smoothstep(70.,140.,-p.z)));}`;
const SMOOTH = `${COMMON}
uniform sampler2D tAO;void main(){float z=vz(vUv),s=0.,w=0.;for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){vec2 q=vUv+(vec2(x,y)-.5)*px;float k=exp(-abs(vz(q)-z)*(3./max(1.,-z*.12)));s+=textureLod(tAO,q,0.).r*k;w+=k;}
gl_FragColor=vec4(w>.001?s/w:1.);}`;
const LOOK = (shaft, ssr) => `${COMMON}
${NOISE}
uniform mat4 cw,pm;uniform float wet;uniform sampler2D tScene,tAO,tBloom;uniform float t0,ex,uT;uniform vec2 apx,sp;uniform vec3 sc,sv,dof;uniform float sk,haze;uniform vec4 wv;
float coc(float m){return clamp((abs(m-dof.x)-dof.z)/max(dof.x*.55,.8),0.,1.)*dof.y;}
void main(){vec2 v0=vUv;if(wv.w!=0.){vec2 a=(vUv-wv.xy)*vec2(px.y/px.x,1.);float l=length(a),k=(l-wv.z)/(.03+wv.z*.3);v0-=a/max(l,1e-3)*vec2(px.x/px.y,1.)*exp(-k*k)*wv.w;}
vec4 c=texture2D(tScene,v0);float d=textureLod(tDepth,vUv,0.).r,z=vz(vUv);
if(dof.y>0.){float c0=coc(-z);if(c0>.6){vec3 acc=c.rgb;float ws=1.;
for(int i=1;i<=20;i++){float fi=float(i),an=fi*2.39996,rr=sqrt(fi/20.)*c0;vec2 u=v0+vec2(cos(an),sin(an))*rr*px;float zs=-vz(u),wg=zs>.25-z?1.:clamp(coc(zs)/max(rr,.5),0.,1.);
acc+=min(texture2D(tScene,u).rgb,vec3(24.))*wg;ws+=wg;}c.rgb=acc/ws;}}
float s=0.,w=0.;for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec2 q=vUv+(vec2(x,y)-.5)*apx;float k=exp(-abs(vz(q)-z)*(3./max(1.,-z*.12)));s+=textureLod(tAO,q,0.).r*k;w+=k;}
float ao=w>.001?s/w:1.;vec3 col=c.rgb*mix(vec3(1.),mix(vec3(.16,.13,.22),vec3(1.),ao),d<1.?1.:0.);
${
  ssr
    ? `if(d<1.&&z>-260.){vec3 p=vp(vUv),W=(cw*vec4(p,1.)).xyz,up=(vec4(0.,1.,0.,0.)*cw).xyz;
bool sea=abs(W.y-(${SEA.toFixed(1)}))<.12-z*.004;if(sea||wet>.03&&z>-70.&&abs(W.y-.0365)<.0965){float pud=sea?1.:smoothstep(.62-wet*.12,.72-wet*.1,fb(vec3(W.xz*.17,9.)));vec3 I=normalize(p),R=reflect(I,normalize(up+(n3(vec3(W.xz*3.,1.))-.5)*.05*(1.-pud)
+(sea?(vec4((n3(vec3(W.xz*vec2(.5,1.1),uT*.35))-.5)*.07,0.,(n3(vec3(W.zx*vec2(.6,1.3),uT*.35+9.))-.5)*.07,0.)*cw).xyz:vec3(0.))));
float f=pow(1.-max(0.,dot(-I,up)),sea?2.:3.),t=(sea?1.6:.25)+ign(gl_FragCoord.xy)*(sea?1.5:.3),st=sea?1.6:.35;vec3 hit=vec3(0.);float ok=0.;
for(int i=0;i<${ssr};i++){vec3 q=p+R*t;vec4 cl=pm*vec4(q,1.);vec2 u=cl.xy/cl.w*.5+.5;if(cl.w<=0.||u.x<0.||u.x>1.||u.y<0.||u.y>1.)break;float zz=vz(u);
if(zz>q.z&&zz-q.z<st*2.5+.3){float a=t-st/1.22,b=t;for(int j=0;j<5;j++){float mt=(a+b)*.5;vec3 q2=p+R*mt;vec4 c2=pm*vec4(q2,1.);vec2 u2=c2.xy/c2.w*.5+.5;if(vz(u2)>q2.z){b=mt;u=u2;}else a=mt;}hit=min(textureLod(tScene,u,0.).rgb,vec3(6.));ok=smoothstep(0.,.12,min(min(u.x,1.-u.x),min(u.y,1.-u.y)));break;}
t+=st;st*=1.22;}
col=mix(col,hit,ok*(sea?.9:wet)*(.12+.88*pud)*(.1+.8*f));}}`
    : ''
}
vec4 r=ip*vec4(vUv*2.-1.,.5,1.);float m=max(0.,dot(normalize(r.xyz),sv));
if(d<1.)col+=sc*(pow(m,9.)*.16+pow(m,3.)*.035)*haze*smoothstep(15.,260.,-z);
${
  shaft
    ? `if(sk>.001){vec2 dl=(sp-vUv)/${shaft}.;float j=ign(gl_FragCoord.xy),g=0.;vec2 q=vUv+dl*j;
for(int i=0;i<${shaft};i++){g+=step(.99999,textureLod(tDepth,q,0.).r)*(1.-float(i)/${shaft}.);q+=dl;}
col+=sc*g/${shaft}.*sk*(.12+.55*pow(m,6.))*(d<1.?smoothstep(1.,70.,-z):1.);}`
    : ''
}
col=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*((col+textureLod(tBloom,v0,0.).rgb)*ex/.6);
col=(col*(col+.0245786)-.000090537)/(col*(.983729*col+.432951)+.238081);
col=clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*col,0.,1.);
col=mix(1.055*pow(col,vec3(.41666))-.055,col*12.92,step(col,vec3(.0031308)));
float l=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(l),col,1.1);
col=mix(col,col*col*(3.-2.*col),.22);col+=vec3(-.002,0.,.006)*(1.-l)*(1.-l)+vec3(.012,.005,-.01)*l*l;
vec2 q2=vUv-.5;col*=1.-dot(q2,q2)*.42;
col=clamp(col+(fract(sin(dot(gl_FragCoord.xy+t0,vec2(12.9898,78.233)))*43758.5453)-.5)/160.,0.,1.);
gl_FragColor=vec4(col,dot(col,vec3(.299,.587,.114)));}`;
// 선명화. aa 면 계단도 지운다
const FINAL = (aa) => `varying vec2 vUv;uniform sampler2D tDiffuse;uniform vec2 px;
void main(){vec4 c=textureLod(tDiffuse,vUv,0.),n=textureLodOffset(tDiffuse,vUv,0.,ivec2(0,1)),s=textureLodOffset(tDiffuse,vUv,0.,ivec2(0,-1)),e=textureLodOffset(tDiffuse,vUv,0.,ivec2(1,0)),w=textureLodOffset(tDiffuse,vUv,0.,ivec2(-1,0));
float a=min(c.a,min(min(n.a,s.a),min(e.a,w.a))),b=max(c.a,max(max(n.a,s.a),max(e.a,w.a)));
${
  aa
    ? `if(b-a>max(.035,b*.12)){vec2 d=vec2(s.a-n.a,e.a-w.a);
d/=min(abs(d.x),abs(d.y))+max((n.a+s.a+e.a+w.a)*.03,.008);d=clamp(d,-6.,6.)*px;
vec4 p=.5*(textureLod(tDiffuse,vUv-d*.16667,0.)+textureLod(tDiffuse,vUv+d*.16667,0.)),q=p*.5+.25*(textureLod(tDiffuse,vUv-d*.5,0.)+textureLod(tDiffuse,vUv+d*.5,0.));gl_FragColor=vec4(q.a<a||q.a>b?p.rgb:q.rgb,1.);return;}`
    : ''
}
float k=(c.a*4.-n.a-s.a-e.a-w.a)*.13;gl_FragColor=vec4(c.rgb+clamp(k,a-c.a-.03,b-c.a+.03),1.);}`;
const sh = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
const _p = new THREE.Vector3();
export function makePost(renderer, scene, camera, Q) {
  const H = THREE.HalfFloatType,
    main = new THREE.WebGLRenderTarget(4, 4, { type: H, samples: Q.msaa, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }),
    half = () => new THREE.WebGLRenderTarget(4, 4, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false }),
    raw = half(),
    ao = half(),
    mid = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }),
    base = { tDepth: { value: main.depthTexture }, px: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 900 }, ip: { value: new THREE.Matrix4() } },
    U = {
      ...base,
      tScene: { value: main.texture },
      tAO: { value: ao.texture },
      apx: { value: new THREE.Vector2() },
      sp: { value: new THREE.Vector2() },
      sc: { value: new THREE.Color() },
      sv: { value: new THREE.Vector3() },
      sk: { value: 0 },
      haze: { value: 1 },
      wv: { value: new THREE.Vector4() },
      dof: { value: new THREE.Vector3() }, // 초점 거리(m), 가장 큰 흐림(픽셀), 또렷한 폭(m)
      cw: { value: camera.matrixWorld },
      pm: { value: camera.projectionMatrix },
      wet: SURF.uWet,
      uN: SURF.uN,
      tBloom: { value: null },
      t0: { value: 0 },
      uT: SURF.uT,
      ex: { value: 1 },
    },
    aoU = { ...base, px: { value: new THREE.Vector2() } },
    aoQ = new FullScreenQuad(sh(AO([6, 6, 10, 16][Q.post]), aoU)),
    soft = new FullScreenQuad(sh(SMOOTH, { ...aoU, tAO: { value: raw.texture } })),
    look = new FullScreenQuad(sh(LOOK([0, 0, 14, 26][Q.post], [0, 10, 16, 26][Q.post]), U)),
    bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.6, 1.5),
    out = new FullScreenQuad(sh(FINAL(!Q.msaa), { tDiffuse: { value: mid.texture }, px: U.px }));
  bloom.blendMaterial.visible = false; // 화면 전체에 더해 칠하는 대신 LOOK 이 함께 읽는다
  U.tBloom.value = bloom.renderTargetsHorizontal[0].texture;
  // 코팅에 비친 해처럼 끝없이 밝은 점이 번져 화면을 덮지 않게 한다
  bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace('65504.0', '9.0');
  const api = {
    resize() {
      const r = renderer.getPixelRatio(),
        w = Math.max(2, Math.floor(innerWidth * r)),
        h = Math.max(2, Math.floor(innerHeight * r));
      main.setSize(w, h);
      raw.setSize(w >> 1, h >> 1);
      ao.setSize(w >> 1, h >> 1);
      mid.setSize(w, h);
      bloom.setSize(w >> 1, h >> 1);
      U.px.value.set(1 / w, 1 / h);
      aoU.px.value.set(1 / (w >> 1), 1 / (h >> 1));
      U.apx.value.copy(aoU.px.value);
    },
    // 그리는 곳이 같아야 실제로 쓰일 셰이더가 준비된다
    warm(o) {
      renderer.setRenderTarget(main);
      const p = renderer.compileAsync(o, camera, scene);
      renderer.setRenderTarget(null);
      return p;
    },
    render() {
      renderer.setRenderTarget(main);
      renderer.render(scene, camera);
      base.near.value = camera.near;
      base.far.value = camera.far;
      base.ip.value.copy(camera.projectionMatrixInverse);
      U.sv.value.copy(SUN).transformDirection(camera.matrixWorldInverse);
      _p.copy(camera.position).addScaledVector(SUN, 500).project(camera);
      const front = U.sv.value.z < 0 ? Math.min(1, -U.sv.value.z * 1.6) : 0;
      U.sp.value.set(_p.x * 0.5 + 0.5, _p.y * 0.5 + 0.5);
      U.sc.value.copy(sun.color).multiplyScalar(Math.min(1.4, sun.intensity * 0.42));
      U.sk.value = front;
      const w = G.warp; // 큰 기술의 충격파가 지나는 자리만 아주 조금 굴절시킨다
      U.wv.value.w = 0;
      if (w?.a) {
        _p.copy(w.p).project(camera);
        const d = camera.position.distanceTo(w.p);
        if (_p.z < 1) U.wv.value.set(_p.x * 0.5 + 0.5, _p.y * 0.5 + 0.5, (w.r * camera.projectionMatrix.elements[5] * 0.5) / Math.max(1.5, d), w.a * 0.011);
      }
      U.t0.value = (U.t0.value + 1.7) % 97;
      const f = G.dof; // [초점 거리, 흐림(화면 높이의 비율), 또렷한 폭]
      U.dof.value.set(f ? f[0] : 0, f ? f[1] / U.px.value.y : 0, f ? f[2] : 0);
      U.ex.value = renderer.toneMappingExposure;
      bloom.render(renderer, null, main);
      for (const [rt, q] of [[raw, aoQ], [ao, soft], [mid, look]]) {
        renderer.setRenderTarget(rt);
        q.render(renderer);
      }
      renderer.setRenderTarget(null);
      out.render(renderer);
    },
    free() {
      main.depthTexture.dispose();
      for (const o of [main, raw, ao, mid, bloom]) o.dispose();
      for (const q of [aoQ, soft, look, out]) {
        q.material.dispose();
        q.dispose();
      }
    },
  };
  api.resize();
  return api;
}
