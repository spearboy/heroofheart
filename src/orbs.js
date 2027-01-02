import * as THREE from 'three';
import { N, PITCH, land, near } from './city.js';
import { clamp } from './core.js';
import { add, mat } from './rig.js';
import { U } from './surface.js';
import { scene } from './view.js';

export const orbs = [],
  orbG = new THREE.SphereGeometry(0.9, 16, 12).scale(1, 1.2, 1),
  beamG = new THREE.CylinderGeometry(0.8, 0.8, 120, 16, 1, true);
// 빛줄기: 가장자리가 부드럽게 사라지고, 물체에서 멀어질수록 옅어지며, 결이 천천히 올라간다. 세로로 줄여 세운 기둥(먼 등불)은 그만큼 옅다
export const beamMat = (c, len) =>
  new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: { c: { value: new THREE.Color(c) }, len: { value: len }, uT: U.uT },
    vertexShader:
      'varying vec3 n,w;varying float y,s;void main(){y=position.y;s=length(modelMatrix[1].xyz)/length(modelMatrix[0].xyz);vec4 m=modelMatrix*vec4(position,1.);n=mat3(modelMatrix)*normal;w=cameraPosition-m.xyz;gl_Position=projectionMatrix*viewMatrix*m;}',
    fragmentShader: `varying vec3 n,w;varying float y,s;uniform vec3 c;uniform float len,uT;
void main(){float f=abs(dot(normalize(n),normalize(vec3(w.x,0.,w.z)))),h=abs(y)/len;
float a=pow(f,3.)*(.16+.5*exp(-h*14.))*(1.-smoothstep(.55,1.,h));a*=.8+.2*sin(y*.45-uT*2.2);a+=pow(f,22.)*.2*(1.-h);
a*=smoothstep(3.,14.,length(w))*mix(.35,1.,smoothstep(.15,.5,s));gl_FragColor=vec4(c*a*.85,1.);
#include <colorspace_fragment>
}`,
  });
export const orbMat = new THREE.MeshBasicMaterial({ color: 0xffc65c });
const orbBeam = beamMat(0xffb35a, 60);
export function placeOrb(o, at) {
  // 항상 도로 위 공중에 놓는다
  for (let k = 0; k < 30; k++) {
    const r = () => Math.floor(Math.random() * 7) - 3,
      f = Math.random() < 0.5,
      ci = Math.round((f ? at.x : at.z) / PITCH),
      cj = Math.round((f ? at.z : at.x) / PITCH),
      lim = (v) => clamp(v, -N + 1, N - 2),
      a = (lim(ci + r()) + 0.5) * PITCH,
      b = lim(cj + r()) * PITCH + (Math.random() - 0.5) * 36;
    o.position.set(f ? a : b, 11 + Math.random() * 24, f ? b : a);
    if (
      o.position.distanceTo(at) > 30 &&
      land(o.position.x, o.position.z) &&
      !near(o.position.x - 3, o.position.z - 3, o.position.x + 3, o.position.z + 3).some(
        (b) =>
          o.position.x > b.x0 - 2 &&
          o.position.x < b.x1 + 2 &&
          o.position.z > b.z0 - 2 &&
          o.position.z < b.z1 + 2 &&
          o.position.y > b.y0 - 3 &&
          o.position.y < b.y1 + 3,
      ) &&
      orbs.every((q) => q === o || q.position.distanceTo(o.position) > 24)
    )
      break;
  }
}
for (let i = 0; i < 14; i++) {
  const o = new THREE.Mesh(orbG, orbMat);
  const cap = mat(0x7a3f4e);
  add(o, new THREE.CylinderGeometry(0.4, 0.55, 0.25, 10), cap, 0, 1.05, 0);
  add(o, new THREE.CylinderGeometry(0.55, 0.4, 0.25, 10), cap, 0, -1.05, 0);
  const beam = new THREE.Mesh(beamG, orbBeam);
  beam.scale.y = 0.14; // 짧은 빛만: 하늘까지 뻗는 노란 기둥은 기지와 임무의 것이라 헷갈린다
  o.add(beam);
  orbs.push(o);
  scene.add(o);
}
