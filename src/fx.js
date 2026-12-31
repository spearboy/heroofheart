// 효과: 판 한 묶음(연기, 획, 불꽃, 조각, 섬광, 번개, 기둥, 껍질, 바닥)과 활 한 묶음(충격파, 베기)을 두 번에 그린다
import * as THREE from 'three';
import { CALM, FWD, G, PI, UP, V, cos, sin } from './core.js';
import { camera, hemi, renderer, scene, sun, SUN } from './view.js';
import { NOISE, U as SURF } from './surface.js';

/* 종류. emit 은 k 가 없으면 넣은 값으로 고른다 */
export const K = { smoke: 0, streak: 1, flame: 2, shard: 3, star: 4, drop: 5, line: 6, column: 7, shell: 8, field: 9, mark: 10 };
const PN = 4200,
  BN = 72, // 오래 남는 큰 면은 알갱이에 밀려 사라지지 않게 자리를 따로 둔다
  AN = 64;
const lamp = new THREE.PointLight(0xffffff, 0, 26, 1.6);
scene.add(lamp);
const uni = {
  uN: SURF.uN,
  uH: { value: 1 },
  uT: { value: 0 },
  uSun: { value: new THREE.Color() },
  uSky: { value: new THREE.Color() },
  uSd: { value: SUN },
  uL: { value: lamp.position },
  uLc: { value: new THREE.Color() },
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
  vertexShader: `attribute vec4 aP,aQ,aC,aM;uniform float uH;uniform vec3 uSky,uL,uLc;
varying vec2 q,e;varying vec3 nn;varying float wy;flat varying vec4 c,m;flat varying vec3 l;flat varying float k;
void main(){k=aP.w;c=aC;m=aM;q=position.xy;e=q;nn=vec3(0.,1.,0.);vec3 p=aP.xyz,F=cameraPosition-p,R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),T=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
float s=m.x*.5,d=length(F),u=m.y,ln=length(aQ.xyz),px=1.1*d/(projectionMatrix[1][1]*uH);
l=uSky+uLc/(pow(distance(p,uL),1.6)+1.5);
// 눈앞에서 화면을 덮지 않게 가까우면 옅어진다
if(k==2.)c.a*=smoothstep(1.,3.4,d);
if(k<8.5)c.a*=k<.5||k>6.5||(k==4.&&s>.5)?smoothstep(.4+s*.4,1.+s*1.6,d):smoothstep(.25,.9,d);
if(c.a<.004){gl_Position=vec4(2.,2.,2.,1.);return;}
if(k<.5||k==4.||k==8.){if(k==4.)s*=mix(.5,1.,min(1.,u*7.))*(1.-u*.3);float a=k==8.?0.:m.z*6.283+(k<.5?u*(m.z-.5)*1.4:0.);vec2 r=mat2(cos(a),sin(a),-sin(a),cos(a))*q;e=r;p+=(R*r.x+T*r.y)*s;}
else if(k==3.){vec3 w=normalize(vec3(fract(m.z*7.1),fract(m.z*13.7),fract(m.z*29.3))-.5);float a=m.z*40.+m.w;vec3 v=vec3(q*s,0.),z=vec3(0.,0.,1.);p+=v*cos(a)+cross(w,v)*sin(a)+w*dot(w,v)*(1.-cos(a));nn=z*cos(a)+cross(w,z)*sin(a)+w*w.z*(1.-cos(a));}
else if(k>8.5){vec4 r=aQ;vec3 v=vec3(q*s,0.);p+=v+2.*cross(r.xyz,cross(r.xyz,v)+r.w*v);}
else{vec3 ax=ln>1e-4?aQ.xyz/ln:T,sd=normalize(cross(ax,F)+R*1e-4);
float hl=k==7.?ln*.5:k==6.?ln*.5+s*.12:k==2.?s*1.45:s+ln*.5;if(k==7.)p+=ax*ln*.5;if(k==2.)p+=ax*hl*.42;
if(k==1.||k==5.){m.w=hl/s;float w=max(s,px);c.a*=s/w;s=w;}
p+=sd*q.x*s+ax*q.y*hl;}
if(k==7.)e=vec2(ln,m.x*.5);wy=p.y;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader: `varying vec2 q,e;varying vec3 nn;varying float wy;flat varying vec4 c,m;flat varying vec3 l;flat varying float k;
${LIB}
void main(){float u=m.y,s=m.z*50.,r=length(q),a=0.,cov=0.,h;vec3 o=c.rgb;
if(k<.5){if(r>1.)discard;float n=n3(vec3(q*1.5,s+u*.9))*.6+n3(vec3(q*4.,s+u*1.6))*.4;h=(1.-r)*1.25+(n-.5)*1.7;
a=smoothstep(u*.75,u*.75+.55,h)*min(1.,u*10.)*(1.-u*u)*smoothstep(-.02,.45,wy);
vec3 N=normalize(vec3(e+(n-.5)*1.3,.7)),S=(viewMatrix*vec4(uSd,0.)).xyz;o*=l+uSun*(.22+.78*max(0.,dot(N,S)*.7+.3));o*=.72+.5*n;cov=1.;}
else if(k==1.){float y=q.y*.5+.5,w=smoothstep(0.,.8,y)*(1.-smoothstep(.86,1.,y));h=mix((1.-r)*1.2,(1.-abs(q.x)/max(w,.04))*(.3+.75*y),smoothstep(1.2,2.4,m.w));
a=smoothstep(0.,.3,h)*(1.-u*u);o=rmp(c.rgb,h*(1.35-u*.8));cov=.4;}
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
float n=n3(vec3(d*.8,s+uT*.22)),n2=n3(vec3(d*2.3,s-uT*.35)),f=min(1.,u*14.)*(1.-smoothstep(.75,1.,u)),x=(1.-r)*R,lava=step(m.w,.01);
float v=fil(n,.014)*.95+fil(n2,.012)*.5*smoothstep(.35,.7,n),b=exp(-abs(x-.14)*24.)*.85+exp(-abs(x-.42)*34.)*.4+exp(-x*2.2)*.16,pu=exp(-pow((r-fract(uT*.45+s))*7.,2.))*.35;
h=(v*(.35+.5*r+pu)+b+pu*.25+max(0.,n-.55)*lava)*f;a=clamp(h*.95+.1*(1.-r)*f+lava*.42*f*smoothstep(1.,.8,r),0.,1.)*smoothstep(1.,.985,r);o=rm2(c.rgb,h*1.05)*mix(1.,smoothstep(.0,.25,h),lava);cov=mix(.16,.75,lava);}
else{if(r>1.)discard;float R=m.x*.5,n=n3(vec3(q*R*1.1,s))*.6+n3(vec3(q*R*3.4,s+5.))*.4;h=1.-r+(n-.5)*1.1;a=smoothstep(.08,.6,h)*.8*(1.-smoothstep(.55,1.,u));
float w=n3(vec3(q*R*1.5+3.,s+20.)),w2=n3(vec3(q*R*3.6,s+30.)),g=(fil(w,.012)+fil(w2,.008)*.45)*smoothstep(.05,.7,h)*pow(max(0.,1.-u*2.2),1.6);
o=vec3(.012,.01,.012)+rm2(c.rgb,g*1.1)*g*1.5;a=max(a,clamp(g*1.2,0.,1.));cov=1.-min(1.,g*1.4)*.7;}
a*=c.a;if(a<.003)discard;${END}`,
});
// 활: 고리는 한 바퀴, 베기는 일부. 세로 단 두 줄뿐이라 빈 화소를 거의 칠하지 않는다
const arcs = batch(new THREE.PlaneGeometry(1, 1, 56, 1).translate(0.5, 0.5, 0), ['aP', 'aQ', 'aC', 'aM', 'aW'], AN, {
  vertexShader: `attribute vec4 aP,aQ,aC,aM,aW;varying vec2 v,d;varying float F;flat varying vec4 c,m;flat varying float R;
void main(){v=position.xy;c=aC;m=aM;R=m.x;float full=step(6.2,abs(m.w)),g=(v.x-.5)*m.w,hd=min(1.,m.y*4.2),w=aW.x*mix(pow(max(0.,sin(min(1.,v.x/hd*.94)*3.14159)),.55),1.,full);
d=vec2(sin(g),cos(g));float rr=max(0.,R-w*(1.-v.y));vec3 o=vec3(d*rr,aW.y*v.y*v.y),p=aP.xyz,z=vec3(0.,0.,1.);vec4 r=aQ;p+=o+2.*cross(r.xyz,cross(r.xyz,o)+r.w*o);z+=2.*cross(r.xyz,cross(r.xyz,z)+r.w*z);
// 옆에서 보이는 면은 판으로 드러나지 않게 지우고 날의 빛만 남긴다
F=abs(dot(normalize(cameraPosition-p),z));c.a*=smoothstep(.3,1.3,distance(p,cameraPosition));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader: `varying vec2 v,d;varying float F;flat varying vec4 c,m;flat varying float R;
${LIB}
void main(){float u=m.y,s=m.z*50.,y=v.y,h,a,f=max(fwidth(y),.004),cov;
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
void main(){float w=max(v.r,max(v.g,v.b));if(w<.004)discard;float y=t.x,n=n3(vec3(t.y*3.-uT*3.,y*9.,1.))*.6+n3(vec3(t.y*7.-uT*5.,y*21.,7.))*.4,k=clamp(1.-t.y,0.,1.);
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
const slot = () => ({ p: V(), v: V(), x: V(), q: new THREE.Quaternion(), c: new THREE.Color(), t: 1, life: 1, on: null }),
  pt = Array.from({ length: PN }, slot),
  big = Array.from({ length: BN }, slot),
  arc = Array.from({ length: AN }, slot);
let pi = 0,
  bi = 0,
  ai = 0;
const _e = V(),
  _f = V(),
  _c = new THREE.Color(),
  _q = new THREE.Quaternion(),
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
export const star = (p, size, c, life = 0.16) => emit(p, _f.set(0, 0, 0), { k: 4, c, size: size * 2, life, drag: 0, a: CALM ? 0.45 : 1, swirl: 0 });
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
export function dust(p, n, sp, size, c = 0xd9c2b4) {
  const m = Math.min(n, 26);
  size *= 1 + (n - m) * 0.012;
  for (let i = 0; i < m; i++) {
    const a = Math.random() * 2 * PI,
      k = sp * (0.4 + Math.random() * 0.6);
    _f.copy(p);
    _f.x += sin(a) * 0.3;
    _f.z += cos(a) * 0.3;
    emit(_f, _e.set(sin(a) * k, Math.random() * sp * 0.25 + 0.3, cos(a) * k), { c, size: size * 1.25, life: 0.95, grow: 2.4, drag: 3.2, a: 0.5 });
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
  lamp.intensity = lamp.intensity < 0.05 ? 0 : lamp.intensity * Math.exp(-10 * dt);
  uni.uH.value = renderer.domElement.height * 0.5;
  uni.uT.value = (uni.uT.value + dt) % 600;
  uni.uSun.value.copy(sun.color).multiplyScalar(sun.intensity * 0.28);
  uni.uSky.value.copy(hemi.color).lerp(hemi.groundColor, 0.3).multiplyScalar(hemi.intensity * 0.3).add(_c.setScalar(0.02));
  uni.uLc.value.copy(lamp.color).multiplyScalar(lamp.intensity * 0.3);
  const A = quads.a;
  let n = 0;
  const put = (q, u) => {
    const i = n++ * 16,
      f = q.k > 8;
    A[i] = q.p.x;
    A[i + 1] = q.p.y;
    A[i + 2] = q.p.z;
    if (q.on) {
      A[i] += q.on.x;
      A[i + 1] += q.on.y;
      A[i + 2] += q.on.z;
    }
    A[i + 3] = q.k;
    A[i + 4] = f ? q.q.x : q.x.x;
    A[i + 5] = f ? q.q.y : q.x.y;
    A[i + 6] = f ? q.q.z : q.x.z;
    A[i + 7] = f ? q.q.w : 0;
    A[i + 8] = q.c.r;
    A[i + 9] = q.c.g;
    A[i + 10] = q.c.b;
    A[i + 11] = q.a;
    A[i + 12] = q.size * (1 + q.grow * u);
    A[i + 13] = u;
    A[i + 14] = q.r;
    A[i + 15] = q.k === 3 ? q.t * (6 + q.r * 9) : q.ex;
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
      else if (q.k === FLOW[0]) q.x.set(v.x * 0.16, 1, v.z * 0.16);
    }
    put(q, Math.min(1, q.t / q.life));
  }
  quads.up(n);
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
export function flash(p, c, k) {
  // 1인칭에서 손이 하얗게 타지 않게 눈앞의 빛은 줄인다
  const I = k * 60 * Math.min(1, 0.3 + k * 0.15) * (camera.position.distanceToSquared(p) < 4 ? 0.25 : 1);
  if (I < lamp.intensity) return;
  lamp.position.copy(p);
  lamp.position.y += 0.8;
  lamp.color.set(c);
  lamp.distance = Math.min(60, 7 + k * 8);
  lamp.intensity = I;
}
export function fire(p, n, sp, size = 0.5, up = 2.5) {
  for (let i = 0; i < n; i++) {
    emit(p, _e.set(rv() * sp, up * (0.5 + Math.random()), rv() * sp), { k: 2, c: 0xff8a2a, size, life: 0.55, grow: 0.45, drag: 1.8, a: 0.85, swirl: 1.6 });
    if (i % 2) emit(p, _e.set(rv() * sp * 1.4, up * (1 + Math.random()), rv() * sp * 1.4), { k: 1, c: 0xff7a22, size: 0.05, life: 0.8, drag: 1.2, a: 1, swirl: 6 }); // 불티
  }
}
export function smokeUp(p, n, c = 0x4a4650, size = 0.8) {
  for (let i = 0; i < n; i++) emit(p, _e.set(rv() * 0.8, 1 + Math.random() * 1.4, rv() * 0.8), { k: 0, c, size: size * 1.2, life: 1.8, grow: 2.2, drag: 1, a: 0.5, swirl: 0.9 });
}
