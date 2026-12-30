// 후처리: 구석 음영(AO), 햇빛 줄기, 해를 향한 대기 빛, 빛 번짐, 톤매핑, 색 보정과 선명화
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { G } from './core.js';
import { SUN, sun } from './view.js';
import { NOISE, U as SURF } from './surface.js';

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
const LOOK = (shaft, ssr) => `${COMMON}
${NOISE}
uniform mat4 cw,pm;uniform float wet;uniform sampler2D tScene,tAO;uniform vec2 apx,sp;uniform vec3 sc,sv;uniform float sk,haze;uniform vec4 wv;
void main(){vec2 v0=vUv;if(wv.w!=0.){vec2 a=(vUv-wv.xy)*vec2(px.y/px.x,1.);float l=length(a),k=(l-wv.z)/(.03+wv.z*.3);v0-=a/max(l,1e-3)*vec2(px.x/px.y,1.)*exp(-k*k)*wv.w;}
vec4 c=texture2D(tScene,v0);float d=textureLod(tDepth,vUv,0.).r,z=vz(vUv);
float s=0.,w=0.;for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){vec2 q=vUv+(vec2(x,y)-.5)*apx;float k=exp(-abs(vz(q)-z)*(3./max(1.,-z*.12)));s+=textureLod(tAO,q,0.).r*k;w+=k;}
float ao=w>.001?s/w:1.;vec3 col=c.rgb*mix(vec3(1.),mix(vec3(.16,.13,.22),vec3(1.),ao),d<1.?1.:0.);
${
  ssr
    ? `if(wet>.03&&d<1.&&z>-70.){vec3 p=vp(vUv),W=(cw*vec4(p,1.)).xyz,up=(vec4(0.,1.,0.,0.)*cw).xyz;
if(abs(W.y-.0365)<.0965){float pud=smoothstep(.62-wet*.12,.72-wet*.1,fb(vec3(W.xz*.17,9.)));vec3 I=normalize(p),R=reflect(I,normalize(up+(n3(vec3(W.xz*3.,1.))-.5)*.05*(1.-pud)));
float f=pow(1.-max(0.,dot(-I,up)),3.),t=.25+ign(gl_FragCoord.xy)*.3,st=.35;vec3 hit=vec3(0.);float ok=0.;
for(int i=0;i<${ssr};i++){vec3 q=p+R*t;vec4 cl=pm*vec4(q,1.);vec2 u=cl.xy/cl.w*.5+.5;if(cl.w<=0.||u.x<0.||u.x>1.||u.y<0.||u.y>1.)break;float zz=vz(u);
if(zz>q.z&&zz-q.z<st*2.5+.3){float a=t-st/1.22,b=t;for(int j=0;j<5;j++){float mt=(a+b)*.5;vec3 q2=p+R*mt;vec4 c2=pm*vec4(q2,1.);vec2 u2=c2.xy/c2.w*.5+.5;if(vz(u2)>q2.z){b=mt;u=u2;}else a=mt;}hit=min(textureLod(tScene,u,0.).rgb,vec3(6.));ok=smoothstep(0.,.12,min(min(u.x,1.-u.x),min(u.y,1.-u.y)));break;}
t+=st;st*=1.22;}
col=mix(col,hit,ok*wet*(.12+.88*pud)*(.1+.8*f));}}`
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
// 코팅에 비친 해처럼 끝없이 밝은 점이 번져 화면을 덮지 않게 한다
gl_FragColor=vec4(min(col,vec3(9.)),1.);}`;
const GRADE = `varying vec2 vUv;uniform sampler2D tDiffuse;uniform vec2 px;uniform float t;
void main(){vec3 c=texture2D(tDiffuse,vUv).rgb,n=texture2D(tDiffuse,vUv+vec2(0.,px.y)).rgb,s=texture2D(tDiffuse,vUv-vec2(0.,px.y)).rgb,e=texture2D(tDiffuse,vUv+vec2(px.x,0.)).rgb,w=texture2D(tDiffuse,vUv-vec2(px.x,0.)).rgb;
vec3 lo=min(c,min(min(n,s),min(e,w))),hi=max(c,max(max(n,s),max(e,w)));c=clamp(c+(c*4.-n-s-e-w)*.11,lo*.92,hi*1.06);
float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.1);
c=mix(c,c*c*(3.-2.*c),.22);c+=vec3(-.002,0.,.006)*(1.-l)*(1.-l)+vec3(.012,.005,-.01)*l*l;
vec2 q=vUv-.5;c*=1.-dot(q,q)*.42;
c+=(fract(sin(dot(gl_FragCoord.xy+t,vec2(12.9898,78.233)))*43758.5453)-.5)/160.;
gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;
const sh = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
const _p = new THREE.Vector3();
export function makePost(renderer, scene, camera, Q) {
  const H = THREE.HalfFloatType,
    main = new THREE.WebGLRenderTarget(4, 4, { type: H, samples: Q.msaa, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }),
    ao = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false }),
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
      cw: { value: camera.matrixWorld },
      pm: { value: camera.projectionMatrix },
      wet: SURF.uWet,
      uN: SURF.uN,
    },
    aoU = { ...base, px: { value: new THREE.Vector2() } },
    aoQ = new FullScreenQuad(sh(AO([8, 8, 10, 16][Q.post]), aoU)),
    comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: H, depthBuffer: false })),
    look = new ShaderPass(sh(LOOK([0, 0, 14, 26][Q.post], [0, 0, 16, 26][Q.post]), U), 'none'),
    bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.6, 1.5),
    grade = new ShaderPass(sh(GRADE, { tDiffuse: { value: null }, px: { value: new THREE.Vector2() }, t: { value: 0 } }));
  for (const p of [look, bloom, new OutputPass(), grade]) comp.addPass(p);
  const api = {
    resize() {
      const r = renderer.getPixelRatio(),
        w = Math.max(2, Math.floor(innerWidth * r)),
        h = Math.max(2, Math.floor(innerHeight * r));
      main.setSize(w, h);
      ao.setSize(w >> 1, h >> 1);
      comp.setPixelRatio(r);
      comp.setSize(innerWidth, innerHeight);
      U.px.value.set(1 / w, 1 / h);
      aoU.px.value.set(1 / (w >> 1), 1 / (h >> 1));
      U.apx.value.copy(aoU.px.value);
      grade.uniforms.px.value.set(1 / w, 1 / h);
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
      grade.uniforms.t.value = (grade.uniforms.t.value + 1.7) % 97;
      renderer.setRenderTarget(ao);
      aoQ.render(renderer);
      comp.render();
      renderer.setRenderTarget(null);
    },
    free() {
      main.depthTexture.dispose();
      main.dispose();
      ao.dispose();
      aoQ.material.dispose();
      aoQ.dispose();
      bloom.dispose();
      look.dispose();
      grade.dispose();
      comp.dispose();
    },
  };
  api.resize();
  return api;
}
