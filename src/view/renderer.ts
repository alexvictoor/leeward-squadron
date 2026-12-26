/* Draws a frame: the scenery with its clouds, then everything that flies, then glow and lens effects. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { screenH } from './effects';
import { type Scenery, U } from './scenery';

const LENS = {
  uniforms: { tDiffuse: { value: null }, uHit: { value: 0 } },
  vertexShader:
    'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:
    'varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uHit;void main(){vec2 c=vUv-.5;float r=dot(c,c);vec2 o=c*r*.005;vec3 s=vec3(texture2D(tDiffuse,vUv-o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv+o).b);s*=1.-r*.62;s=mix(s,s*vec3(1.4,.4,.3)+vec3(.22,0.,0.),uHit*smoothstep(.03,.45,r));gl_FragColor=vec4(s,1.);}',
};
const REFLECTED_SKY = {
  vertexShader:
    'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:
    'varying vec3 d;uniform vec3 uTop,uLow,uSun,uSunDir,uDeep;void main(){vec3 n=normalize(d);vec3 c=n.y>0.?mix(uLow,uTop,smoothstep(0.,.7,n.y)):mix(uLow*.6,uDeep,smoothstep(0.,.3,-n.y));c+=uSun*pow(max(dot(n,uSunDir),0.),40.)*1.6;gl_FragColor=vec4(c,1.);}',
};

/** The scenery first, with its depth, then aircraft, gunfire and smoke, which mountains can hide. */
class ScenePass extends Pass {
  constructor(
    private readonly scenery: Scenery,
    private readonly air: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
  ) {
    super();
    this.needsSwap = false;
  }

  override render(
    renderer: THREE.WebGLRenderer,
    _write: THREE.WebGLRenderTarget,
    read: THREE.WebGLRenderTarget,
  ) {
    this.scenery.render(renderer, read, this.camera);
    renderer.setRenderTarget(read);
    renderer.render(this.air, this.camera);
  }
}

export function createRenderer(host: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.autoClear = false;
  host.appendChild(renderer.domElement);
  return renderer;
}

export class Picture {
  readonly camera = new THREE.PerspectiveCamera(58, 1, 1.5, 5000);
  /** Everything that flies. */
  readonly air = new THREE.Scene();
  /** Pixels per point. It goes down when the machine cannot keep up. */
  ratio: number;

  private readonly fog = new THREE.FogExp2(0xffffff, 0.001);
  private readonly sun = new THREE.DirectionalLight(0xffffff, 2.6);
  private readonly fill = new THREE.HemisphereLight(0xffffff, 0x35506a, 0.9);
  private readonly composer: EffectComposer;
  private readonly lens = new ShaderPass(LENS);
  private readonly skyScene = new THREE.Scene();
  private readonly skyFilter: THREE.PMREMGenerator;
  private reflections: THREE.WebGLRenderTarget | null = null;

  constructor(
    readonly renderer: THREE.WebGLRenderer,
    private readonly scenery: Scenery,
    private readonly host: HTMLElement,
    phone: boolean,
  ) {
    this.ratio = Math.min(devicePixelRatio || 1, phone ? 1.5 : 1.75);
    this.air.add(this.sun, this.fill);
    this.air.fog = this.fog;
    this.skyFilter = new THREE.PMREMGenerator(renderer);
    this.skyScene.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(60, 24, 16),
        new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: U, ...REFLECTED_SKY }),
      ),
    );
    this.composer = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: phone ? 2 : 4 }),
    );
    this.composer.addPass(new ScenePass(scenery, this.air, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.34, 0.5, 1.05));
    this.composer.addPass(this.lens);
    this.composer.addPass(new OutputPass());
  }

  /** Fit the window. Returns whether the picture is upright. */
  resize(): boolean {
    const width = Math.max(this.host.clientWidth, 1),
      height = Math.max(this.host.clientHeight, 1);
    const portrait = width < height,
      { ratio, camera } = this;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    this.scenery.resize(Math.round(width * ratio), Math.round(height * ratio));
    camera.aspect = width / height;
    camera.fov = portrait ? 72 : 58;
    camera.updateProjectionMatrix();
    screenH.value = (height * ratio) / (2 * Math.tan(camera.fov / 114.59));
    return portrait;
  }

  /** Make aircraft reflect the sky as it is now. */
  refreshReflections() {
    const next = this.skyFilter.fromScene(this.skyScene, 0.02, 0.1, 100);
    this.air.environment = next.texture;
    this.reflections?.dispose();
    this.reflections = next;
  }

  /** Light aircraft with the sun and sky of the scenery. */
  matchLight() {
    const white = new THREE.Color(1, 1, 1).multiplyScalar(Math.max(U.uSun.value.r, 0.6));
    this.sun.color.copy(U.uSun.value).lerp(white, 0.35);
    this.sun.intensity = 0.85;
    this.sun.position
      .copy(U.uSunDir.value)
      .multiplyScalar(40)
      .add(new THREE.Vector3(0, 16, 26));
    this.fill.color.copy(U.uTop.value).lerp(U.uLow.value, 0.6);
    this.fill.groundColor.copy(U.uDeep.value).lerp(U.uLow.value, 0.25);
    this.fill.intensity = 1.7;
  }

  /** Draw. `hit` reddens the edges, from 0 to 1. */
  render(dt: number, hit: number) {
    this.fog.color.copy(U.uLow.value);
    this.fog.density = U.uHaze.value / 1050;
    this.lens.uniforms.uHit.value = hit;
    this.composer.render(dt);
  }
}
