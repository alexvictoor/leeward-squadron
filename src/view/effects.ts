/* Particles, bullets, wakes and rain. */
import * as THREE from 'three';
import type { Bullet, Round } from '../game/state';
import { between } from '../math';

const R = Math.random,
  rr = (a: number, b: number) => between(R, a, b);

const PV = `attribute vec4 tint;attribute vec2 info;varying vec4 vC;varying float vR;uniform float uH;void main(){vC=tint;vR=info.y;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(info.x*uH/max(-m.z,1.),uH*.4);vC.a*=smoothstep(6.,14.,-m.z)*mix(1.,smoothstep(10.,60.,-m.z),smoothstep(3.,6.,info.x));gl_Position=projectionMatrix*m;}`;
export const screenH = { value: 800 };
export class Particles {
  private i = 0;
  private readonly c = new THREE.Color();
  private readonly geo = new THREE.BufferGeometry();
  private readonly pos;
  private readonly vel;
  private readonly tint;
  private readonly info;
  private readonly life;
  private readonly max;
  private readonly s0;
  private readonly s1;
  private readonly a0;
  private readonly g;
  constructor(
    scene: THREE.Scene,
    private readonly n: number,
    private readonly smoke: boolean,
    order = 0,
  ) {
    const a = (k: number) => new Float32Array(n * k);
    this.pos = a(3);
    this.vel = a(3);
    this.tint = a(4);
    this.info = a(2);
    this.life = a(1);
    this.max = a(1);
    this.s0 = a(1);
    this.s1 = a(1);
    this.a0 = a(1);
    this.g = a(1);
    const g = this.geo;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 4));
    g.setAttribute('info', new THREE.BufferAttribute(this.info, 2));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uH: screenH },
      blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending,
      vertexShader: PV,
      fragmentShader: smoke
        ? `varying vec4 vC;varying float vR;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float v(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 p=gl_PointCoord-.5;float r=length(p)*2.;float n=v(p*5.+vR*40.)*.6+v(p*11.+vR*70.)*.4;float a=smoothstep(1.,.25,r+(n-.5)*.9);gl_FragColor=vec4(vC.rgb*(.7+.6*n+.35*(-p.y-p.x)),vC.a*a);}`
        : `varying vec4 vC;varying float vR;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,r);gl_FragColor=vec4(vC.rgb*a*a*vC.a,1.);}`,
    });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.renderOrder = order;
    scene.add(p);
  }
  /** Add one particle, which grows from size `s0` to `s1` during its `life` in seconds. */
  put(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: string,
    s0: number,
    s1: number,
    life: number,
    alpha = 1,
    gravity = 0,
  ) {
    const i = (this.i = (this.i + 1) % this.n),
      j = i * 3;
    this.pos[j] = x;
    this.pos[j + 1] = y;
    this.pos[j + 2] = z;
    this.vel[j] = vx;
    this.vel[j + 1] = vy;
    this.vel[j + 2] = vz;
    this.c.set(color);
    this.tint[i * 4] = this.c.r;
    this.tint[i * 4 + 1] = this.c.g;
    this.tint[i * 4 + 2] = this.c.b;
    this.s0[i] = s0;
    this.s1[i] = s1;
    this.life[i] = this.max[i] = life;
    this.a0[i] = alpha;
    this.g[i] = gravity;
    this.info[i * 2 + 1] = R();
  }
  update(dt: number, drift: number) {
    const d = Math.exp(-1.6 * dt);
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) {
        this.info[i * 2] = 0;
        continue;
      }
      this.life[i] -= dt;
      const j = i * 3,
        q = Math.max(this.life[i] / this.max[i], 0);
      this.vel[j + 1] -= this.g[i] * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += (this.vel[j + 2] + drift) * dt;
      this.vel[j] *= d;
      this.vel[j + 1] *= d;
      this.vel[j + 2] *= d;
      this.info[i * 2] = this.s0[i] + (this.s1[i] - this.s0[i]) * (1 - q * q);
      this.tint[i * 4 + 3] = this.a0[i] * (this.smoke ? Math.min(1, q * 1.6) : q);
    }
    for (const k of ['position', 'tint', 'info']) this.geo.attributes[k].needsUpdate = true;
  }
}

/* Enemy rounds: a dark rim and a white-hot core keep them readable over sea, cloud and surf alike */
export class RoundsView {
  private readonly places;
  private readonly sizes;
  private readonly geometry = new THREE.BufferGeometry();

  constructor(scene: THREE.Scene, most = 420) {
    this.places = new THREE.BufferAttribute(new Float32Array(most * 3), 3);
    this.sizes = new THREE.BufferAttribute(new Float32Array(most), 1);
    this.geometry.setAttribute('position', this.places);
    this.geometry.setAttribute('size', this.sizes);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uH: screenH },
      vertexShader:
        'attribute float size;uniform float uH;void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(size*uH/max(-m.z,1.),uH*.011,uH*.11);gl_Position=projectionMatrix*m;}',
      fragmentShader:
        'void main(){float r=length(gl_PointCoord-.5)*2.;vec3 c=mix(vec3(1.5,1.3,.8),vec3(1.5,.1,.015),smoothstep(.18,.42,r));c=mix(c,vec3(.12,.0,.015),smoothstep(.68,.76,r));gl_FragColor=vec4(c,smoothstep(1.,.9,r));}',
    });
    const points = new THREE.Points(this.geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 20;
    scene.add(points);
  }

  draw(rounds: readonly Round[]) {
    rounds.forEach(({ x, y, z, size }, i) => {
      this.places.setXYZ(i, x, y, z);
      this.sizes.setX(i, size);
    });
    this.geometry.setDrawRange(0, rounds.length);
    this.places.needsUpdate = this.sizes.needsUpdate = true;
  }
}

/* The player's bullets are glowing streaks */
export class TracersView {
  private readonly mesh;
  private readonly streak = new THREE.Object3D();

  constructor(scene: THREE.Scene, most = 300) {
    const shape = new THREE.CylinderGeometry(0.05, 0.13, 9, 6).rotateX(-Math.PI / 2);
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.7, 0.75), fog: false });
    this.mesh = new THREE.InstancedMesh(shape, glow, most);
    this.mesh.frustumCulled = false;
    this.streak.rotation.order = 'YXZ';
    scene.add(this.mesh);
  }

  draw(tracers: readonly Bullet[]) {
    tracers.forEach(({ x, y, z, vx, vy, vz }, i) => {
      this.streak.position.set(x, y, z);
      this.streak.rotation.set(Math.atan2(vy, Math.hypot(vx, vz)), Math.atan2(-vx, -vz), 0);
      this.streak.updateMatrix();
      this.mesh.setMatrixAt(i, this.streak.matrix);
    });
    this.mesh.count = tracers.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const wakeMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uT: { value: 0 }, uK: { value: 1 } },
  vertexShader:
    'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 vUv;uniform float uT,uK;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float v(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){float x=abs(vUv.x-.5)*2.,q=1.-vUv.y;float n=v(vec2(vUv.x*16.,q*34.-uT*3.))*.6+v(vec2(vUv.x*40.,q*80.-uT*7.))*.4;float edge=.22+q*.72;float arm=smoothstep(.13,.0,abs(x-edge))*smoothstep(1.,.25,q);float core=smoothstep(.3,.0,x)*smoothstep(1.,.3,q)*smoothstep(.1,.35,q);float a=(arm*.9+core*.95)*smoothstep(.28,.7,n+.15)*smoothstep(0.,.04,q);gl_FragColor=vec4(vec3(.82,.9,.93)*uK,a*.42);}`,
});
export const wakeTick = (t: number, k: number) => {
  wakeMat.uniforms.uT.value = t;
  wakeMat.uniforms.uK.value = k;
};
/** Foam behind a ship of length L and beam B. */
export function wake(L: number, B: number) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(B * 4.2, L * (L > 50 ? 1.3 : 2.1)).rotateX(-Math.PI / 2),
    wakeMat,
  );
  m.position.set(0, 0.15, L * (L > 50 ? 0.16 : 0.55));
  m.renderOrder = 1;
  return m;
}

/* Rain falls in a box carried along with the camera */
export function rain(scene: THREE.Scene, n = 520) {
  const p = new Float32Array(n * 6),
    d = Array.from({ length: n }, () => [rr(-45, 45), rr(-32, 32), rr(-95, 0)]),
    g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.LineBasicMaterial({
      color: '#c6dbe6',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    }),
    o = new THREE.LineSegments(g, m);
  o.frustumCulled = false;
  scene.add(o);
  return (dt: number, k: number, at: THREE.Vector3) => {
    m.opacity = k * 0.26;
    o.visible = k > 0.02;
    if (!o.visible) return;
    o.position.copy(at);
    d.forEach((q, i) => {
      q[1] -= 75 * dt;
      q[2] += 120 * dt;
      q[0] += 8 * dt;
      if (q[1] < -32) q[1] += 64;
      if (q[2] > 0) {
        q[2] = -95;
        q[0] = rr(-45, 45);
      }
      p.set([q[0], q[1], q[2], q[0] + 0.1, q[1] - 1.9, q[2] + 3.1], i * 6);
    });
    g.attributes.position.needsUpdate = true;
  };
}

/* Snow and blown sand drift through a box around the camera */
export class Flakes {
  private readonly points;
  private readonly places;
  private readonly color = { value: new THREE.Color() };
  private readonly size = { value: 1 };
  private readonly alpha = { value: 0 };

  constructor(scene: THREE.Scene, most = 900) {
    this.places = new THREE.BufferAttribute(
      Float32Array.from({ length: most * 3 }, (_, i) => (i % 3 === 2 ? rr(-110, 0) : rr(-45, 45))),
      3,
    );
    const geometry = new THREE.BufferGeometry().setAttribute('position', this.places);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uH: screenH, uColor: this.color, uSize: this.size, uAlpha: this.alpha },
      vertexShader:
        'uniform float uH,uSize;varying float vA;void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(uSize*uH/max(-m.z,1.),1.5,uH*.03);vA=smoothstep(2.,10.,-m.z)*smoothstep(110.,60.,-m.z);gl_Position=projectionMatrix*m;}',
      fragmentShader:
        'uniform vec3 uColor;uniform float uAlpha;varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(uColor,smoothstep(1.,.2,r)*vA*uAlpha);}',
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(dt: number, snow: number, dust: number, at: THREE.Vector3) {
    const amount = Math.max(snow, dust);
    this.points.visible = amount > 0;
    if (!amount) return;
    const sand = dust > snow;
    this.color.value.set(sand ? '#d99a62' : '#ffffff');
    this.size.value = sand ? 0.16 : 0.24;
    this.alpha.value = 0.35 + 0.5 * amount;
    this.points.position.copy(at);
    const { array } = this.places;
    this.points.geometry.setDrawRange(0, Math.round((array.length / 3) * amount));
    const wrap = (value: number, low: number, high: number) =>
      value < low ? value + high - low : value > high ? value - high + low : value;
    for (let i = 0; i < array.length; i += 3) {
      array[i] = wrap(array[i] + (sand ? 34 : 7) * dt, -45, 45);
      array[i + 1] = wrap(array[i + 1] - (sand ? 2 : 11) * dt, -45, 45);
      array[i + 2] = wrap(array[i + 2] + 70 * dt, -110, 0);
    }
    this.places.needsUpdate = true;
  }
}
