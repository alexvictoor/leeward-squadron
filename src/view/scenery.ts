/* The world around the aircraft: sky, sea, islands, volumetric clouds and fog. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { Land, Look, Mission } from '../game/missions';
import { SEA } from '../game/state';
import { type Archipelago, type Isle, SLOTS } from '../land/archipelago';
import { VALLEY } from '../land/hills';
import { createIsland, heightAt, type Island, type IslandKind } from '../land/island';
import { layered } from '../land/noise';
import { lerp, seeded } from '../math';
import { Buildings } from './buildings';
import { Forest } from './forest';
import {
  CLOUD_FS,
  COAST_VS,
  FOOT,
  HILLS_VS,
  LAND_FS,
  MIX_FS,
  QUAD_VS,
  SEA_FS,
  SKY_FS,
  WORLD_VS,
} from './shaders';
import { heightTexture, noiseTexture, volumeTexture, waveTexture } from './textures';

const vector = () => ({ value: new THREE.Vector3() });
const color = () => ({ value: new THREE.Color() });
const number = (value = 0) => ({ value });
const texture = () => ({ value: null as THREE.Texture | null });

/** Shared by all shaders of the scenery. `ground()` in the shaders and `Archipelago.groundAt` must agree. */
export const U = {
  uTime: number(),
  uDist: number(),
  uSunDir: vector(),
  uSun: color(),
  uTop: color(),
  uLow: color(),
  uDeep: color(),
  uShal: color(),
  uCover: number(0.4),
  uDens: number(1),
  uFog: number(),
  uHaze: number(),
  uChop: number(),
  uFlash: number(),
  uLand: number(),
  uDry: number(),
  uRidge: number(),
  uAurora: number(),
  uIce: number(),
  uShore: color(),
  uCoast: { value: new THREE.Vector2() },
  uWay: number(),
  uHills: number(),
  uWave: texture(),
  uNoise: texture(),
  uVol: texture(),
  uIs: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4()) },
  uIsH: { value: Array.from({ length: SLOTS }, () => 0) },
  uH0: texture(),
  uH1: texture(),
  uH2: texture(),
};
const HEIGHT_MAPS = [U.uH0, U.uH1, U.uH2];

const ISLANDS: readonly [IslandKind, seed: number][] = [
  ['volcano', 1.3],
  ['volcano', 4.1],
  ['range', 2.2],
  ['range', 7.7],
  ['twin', 3.4],
  ['twin', 9.2],
  ['atoll', 5.5],
  ['atoll', 1.9],
  ['islets', 6.6],
  ['islets', 2.8],
  ['mesa', 8.1],
  ['mesa', 3.3],
  ['towers', 5.2],
  ['towers', 1.7],
  ['peaks', 6.4],
  ['peaks', 2.9],
  ['dunes', 8.1],
  ['dunes', 4.4],
  ['stacks', 3.7],
  ['stacks', 8.6],
  ['hills', 2.3],
  ['hills', 6.1],
];

const LANDS: readonly Land[] = ['tropic', 'jungle', 'desert', 'snow', 'coast', 'fields', 'town'];
const BEACHES: Record<Land, string> = {
  tropic: '#ffffff',
  jungle: '#d6cdb8',
  desert: '#ffcf9a',
  snow: '#8b929c',
  coast: '#f4ead2',
  fields: '#d9c9a6',
  town: '#c9c0ae',
};

type Palm = [x: number, height: number, z: number, scale: number, turn: number];
interface ShapeView {
  geometry: THREE.BufferGeometry;
  heights: THREE.Texture;
  palms: Palm[];
}
/** What is drawn for one island slot, and which island it was made for. */
interface SlotView {
  mesh: THREE.Mesh;
  palms: THREE.InstancedMesh;
  ash: { value: number };
  made: Pick<Isle, 'shape' | 'size' | 'height' | 'turn'> | null;
}

/** Let the page paint between slow steps. */
const breathe = () => new Promise<void>((done) => setTimeout(done));

/** Make the islands and the textures. Progress runs from 0 to 1. */
export async function growIslands(phone: boolean, progress: (done: number) => void): Promise<Island[]> {
  U.uWave.value = waveTexture();
  U.uNoise.value = noiseTexture();
  U.uWave.value.anisotropy = U.uNoise.value.anisotropy = phone ? 4 : 8;
  await breathe();
  progress(0.25);
  U.uVol.value = volumeTexture(phone ? 40 : 56);
  progress(0.45);
  await breathe();
  const islands: Island[] = [];
  for (const [kind, seed] of ISLANDS) {
    islands.push(createIsland(kind, seed, phone ? 176 : 256, phone ? 14000 : 34000));
    progress(0.45 + (0.55 * islands.length) / ISLANDS.length);
    await breathe();
  }
  return islands;
}

export class Scenery {
  onLightning: () => void = () => {};

  private readonly scene = new THREE.Scene();
  private readonly sun = new THREE.DirectionalLight(0xffffff, 2.6);
  private readonly fill = new THREE.HemisphereLight(0xffffff, 0x334455, 1);
  private readonly sea: THREE.Mesh;
  private readonly plain: THREE.Mesh;
  private readonly dome: THREE.Mesh;
  private readonly shore: THREE.Mesh;
  private readonly hills: THREE.Mesh;
  private readonly forest: Forest;
  private readonly buildings: Buildings;
  private palmsGrow = true;
  private readonly slots: SlotView[];
  private readonly shapes = new Map<Island, ShapeView>();
  private readonly clouds;
  private readonly mix;
  private readonly cloudUniforms = {
    ...U,
    tDepth: texture(),
    uInv: { value: new THREE.Matrix4() },
    uCam: vector(),
    uFrame: number(),
  };
  private readonly mixUniforms = {
    tWorld: texture(),
    tCloud: texture(),
    tDepth: texture(),
    uPx: { value: new THREE.Vector2() },
  };
  private readonly target;
  private readonly cloudTarget;

  constructor(
    private readonly islands: Archipelago,
    shapes: readonly Island[],
    private readonly phone: boolean,
  ) {
    this.scene.add(this.sun, this.fill);
    shapes.forEach((shape, i) => this.shapes.set(shape, drawShape(shape, ISLANDS[i][1], phone ? 110 : 190)));
    const defines = { HILL: phone ? 5 : 9, HILLK: phone ? '1.75' : '1.42', DETAIL: phone ? 0 : 1 };
    const material = (fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) =>
      new THREE.ShaderMaterial({ uniforms: U, defines, vertexShader: WORLD_VS, fragmentShader, ...more });

    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 6400).rotateX(-Math.PI / 2), material(SEA_FS));
    this.plain = new THREE.Mesh(
      this.sea.geometry,
      material(LAND_FS, { uniforms: { ...U, uAsh: number() }, defines: { ...defines, FLOOR: 1 } }),
    );
    /* It reaches far behind as well, because the camera looks to the side at take-off */
    this.sea.position.set(0, SEA, -1300);
    this.plain.position.copy(this.sea.position);
    const strip = (geometry: THREE.BufferGeometry, vertexShader: string) =>
      new THREE.Mesh(
        geometry,
        material(LAND_FS, {
          uniforms: { ...U, uAsh: number() },
          defines: { ...defines, FLOOR: 0 },
          vertexShader,
          side: THREE.DoubleSide,
        }),
      );
    this.shore = strip(shoreGeometry(phone), COAST_VS);
    this.hills = strip(hillGeometry(phone), HILLS_VS);
    this.forest = new Forest(this.scene, islands, phone);
    this.buildings = new Buildings(this.scene, islands, phone);
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(4000, 32, 20),
      material(SKY_FS, { side: THREE.BackSide, depthWrite: false }),
    );
    this.dome.renderOrder = -10;
    for (const mesh of [this.sea, this.plain, this.shore, this.hills, this.dome]) {
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    }

    const palm = palmGeometry(),
      palmMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.slots = islands.isles.map((_, i) => {
      const ash = number();
      const mesh = new THREE.Mesh(
        new THREE.BufferGeometry(),
        material(LAND_FS, { uniforms: { ...U, uAsh: ash }, defines: { ...defines, FLOOR: 0 } }),
      );
      const palms = new THREE.InstancedMesh(palm, palmMaterial, phone ? 90 : 240);
      for (const object of [mesh, palms]) {
        object.visible = object.frustumCulled = false;
        this.scene.add(object);
      }
      HEIGHT_MAPS[i].value = this.shapes.get(shapes[0])!.heights;
      return { mesh, palms, ash, made: null };
    });

    this.clouds = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: this.cloudUniforms,
        defines: { ...defines, STEPS: phone ? 13 : 24, LSTEPS: phone ? 2 : 3, LLEN: phone ? '13.' : '9.' },
        vertexShader: QUAD_VS,
        fragmentShader: CLOUD_FS,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.mix = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: this.mixUniforms,
        vertexShader: QUAD_VS,
        fragmentShader: MIX_FS,
        depthFunc: THREE.AlwaysDepth,
      }),
    );
    const depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      samples: phone ? 0 : 4,
      depthTexture,
    });
    this.cloudTarget = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  }

  /** Clouds are drawn at a fraction of the size, because they are soft anyway. */
  resize(width: number, height: number) {
    this.target.setSize(width, height);
    const scale = this.phone ? 0.4 : 0.5;
    const w = Math.max(2, Math.round(width * scale)),
      h = Math.max(2, Math.round(height * scale));
    this.cloudTarget.setSize(w, h);
    this.mixUniforms.uPx.value.set(0.9 / w, 0.9 / h);
  }

  update(dt: number, look: Look) {
    U.uTime.value += dt;
    const step = this.islands.way - U.uDist.value;
    U.uDist.value = this.islands.way;
    U.uFlash.value = Math.max(0, U.uFlash.value - dt * 2.6);
    if (look.rain && Math.random() < dt * 0.22) {
      U.uFlash.value = 0.8;
      this.onLightning();
    }
    this.followIslands();
    this.forest.move(step, U.uDist.value);
    this.buildings.move(U.uDist.value);
  }

  /** Another mission: change what the land is made of, and what grows on it. */
  settle({ land, sea, coast, hills, look }: Mission) {
    /* Vehicles follow bends that are painted on the ground, so both must count from the same place */
    U.uDist.value = this.islands.way;
    U.uLand.value = LANDS.indexOf(land);
    U.uDry.value = sea ? 0 : 1;
    U.uShore.value.set(BEACHES[land]);
    U.uRidge.value = look.ridge ?? 0;
    U.uAurora.value = look.aurora ?? 0;
    U.uIce.value = look.ice ?? 0;
    this.sea.visible = sea;
    this.plain.visible = !sea;
    this.shore.visible = !!coast;
    this.hills.visible = !!hills;
    U.uHills.value = hills ?? 0;
    U.uCoast.value.set(coast?.shore ?? 0, coast?.cliffs ?? 0);
    this.palmsGrow = sea && (land === 'tropic' || land === 'jungle');
    this.followIslands();
    this.forest.plant(sea && !coast ? null : land, U.uDist.value);
    this.buildings.settle(land, coast, U.uDist.value);
  }

  followIslands() {
    U.uWay.value = this.islands.way;
    this.islands.isles.forEach((isle, i) => {
      const { mesh, palms } = this.slots[i];
      if (isle.on) this.reshape(isle, i);
      mesh.visible = isle.on;
      palms.visible = isle.on && this.palmsGrow;
      mesh.position.set(isle.x, SEA, isle.z);
      palms.position.copy(mesh.position);
      U.uIs.value[i].set(isle.x, isle.z, isle.turn, isle.size);
      U.uIsH.value[i] = isle.on ? isle.height : 0;
    });
  }

  private reshape({ shape, size, height, turn }: Isle, i: number) {
    const slot = this.slots[i],
      { made, mesh, palms } = slot;
    if (made && made.shape === shape && made.size === size && made.height === height && made.turn === turn)
      return;
    slot.made = { shape, size, height, turn };
    const view = this.shapes.get(shape)!;
    HEIGHT_MAPS[i].value = view.heights;
    slot.ash.value = shape.kind === 'volcano' ? 0.85 : shape.kind === 'range' ? 0.15 : 0;
    mesh.geometry = view.geometry;
    mesh.scale.set(size, height, size);
    mesh.rotation.y = palms.rotation.y = turn;
    const palm = new THREE.Object3D();
    palms.count = Math.min(view.palms.length, palms.instanceMatrix.count);
    for (let n = 0; n < palms.count; n++) {
      const [x, y, z, scale, angle] = view.palms[n];
      palm.position.set(x * size, y * height, z * size);
      palm.rotation.set(0, angle, 0);
      palm.scale.setScalar(scale * 1.5);
      palm.updateMatrix();
      palms.setMatrixAt(n, palm.matrix);
    }
    palms.instanceMatrix.needsUpdate = true;
  }

  /** Blend all colours towards a look; `k` = 1 jumps straight there. `clear` thins cloud and fog, to see a ship boss. */
  blendTo(look: Look, k: number, clear: number) {
    const c = new THREE.Color();
    U.uDeep.value.lerp(c.set(look.deep), k);
    U.uShal.value.lerp(c.set(look.shallow), k);
    U.uTop.value.lerp(c.set(look.skyTop), k);
    U.uLow.value.lerp(c.set(look.skyLow), k);
    U.uSun.value.lerp(c.set(look.sun).multiplyScalar(look.sunPower), k);
    U.uSunDir.value.lerp(new THREE.Vector3(...look.sunDirection).normalize(), k).normalize();
    const blend = (uniform: { value: number }, to: number) => (uniform.value = lerp(uniform.value, to, k));
    blend(U.uCover, look.cloud * (1 - 0.3 * clear));
    blend(U.uDens, look.cloudDensity);
    blend(U.uFog, look.fog * (1 - 0.7 * clear));
    blend(U.uHaze, look.haze);
    blend(U.uChop, look.chop);
    this.sun.position.copy(U.uSunDir.value).multiplyScalar(50);
    this.sun.color.copy(U.uSun.value);
    this.sun.intensity = 0.95;
    this.fill.color.copy(U.uTop.value).lerp(U.uLow.value, 0.5);
    this.fill.intensity = 1.3;
  }

  render(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, camera: THREE.PerspectiveCamera) {
    this.dome.position.copy(camera.position);
    this.sea.position.x = this.plain.position.x = camera.position.x;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, camera);
    const { cloudUniforms: clouds, mixUniforms: mix } = this;
    clouds.tDepth.value = mix.tDepth.value = this.target.depthTexture;
    clouds.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    clouds.uCam.value.copy(camera.position);
    renderer.setRenderTarget(this.cloudTarget);
    this.clouds.render(renderer);
    mix.tWorld.value = this.target.texture;
    mix.tCloud.value = this.cloudTarget.texture;
    renderer.setRenderTarget(target);
    this.mix.render(renderer);
  }

  /** Prepare the shaders of the plain, coast and houses while loading, because three.js skips whatever is hidden. */
  warmUp(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    const hidden = [this.plain, this.shore, this.hills, ...this.buildings.meshes].filter(
      ({ visible }) => !visible,
    );
    for (const mesh of hidden) mesh.visible = true;
    renderer.compile(this.scene, camera);
    for (const mesh of hidden) mesh.visible = false;
  }

  /** Add something that floats on the sea. */
  add(object: THREE.Object3D) {
    this.scene.add(object);
  }
}

/** A long grid along the flight, with x for the distance inland. It is finest where the beach meets the cliff. */
function shoreGeometry(phone: boolean) {
  const across = [-6, 0, 8, 15, 20];
  for (let d = -7; d < 28; d += (phone ? 1.6 : 0.8) * (d < 11 ? 1 : 1.8)) across.push(FOOT + d);
  across.push(60, 65, 72, 82, 95, 112, 135, 165, 210, 280, 390, 600, 1100, 2400);
  /* Steps that divide 18, because the shader moves the grid by up to that much */
  const ahead: number[] = [];
  for (let z = 720; z > 72; z -= 18) ahead.push(z);
  for (
    let z = 72;
    z > -2300;
    z -= z > -350 ? (phone ? 3 : 1.5) : z > -700 ? (phone ? 4.5 : 3) : z > -1000 ? 9 : 18
  )
    ahead.push(z);
  return stripGeometry(across, ahead);
}

/** Two strips along the flight, with a gap for the valley between them. */
function hillGeometry(phone: boolean) {
  const right: number[] = [],
    ahead: number[] = [];
  for (let x = VALLEY; x < 1500; x *= 1 + (x < 400 ? 1 : 2) * (phone ? 0.09 : 0.055)) right.push(x);
  for (let z = 720; z > 72; z -= 18) ahead.push(z);
  for (let z = 72; z > -1300; z -= phone || z < -500 ? 9 : 6) ahead.push(z);
  return stripGeometry([...right.map((x) => -x).reverse(), ...right], ahead, right.length);
}

/** A flat grid that a shader lifts into shape. No land is drawn before column `gap`. */
function stripGeometry(across: readonly number[], ahead: readonly number[], gap = 0) {
  const places: number[] = [],
    triangles: number[] = [],
    n = across.length;
  ahead.forEach((z, j) => {
    for (const x of across) places.push(x, 0, z);
    if (j)
      for (let i = 1; i < n; i++) {
        if (i === gap) continue;
        const a = j * n + i;
        triangles.push(a, a - 1, a - n, a - 1, a - n - 1, a - n);
      }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  geometry.setIndex(triangles);
  return geometry;
}

function drawShape(island: Island, seed: number, segments: number): ShapeView {
  return {
    geometry: landGeometry(island, segments),
    heights: heightTexture(island),
    palms: palmSpots(island, seed),
  };
}

/** A mesh over the height map, without the parts that lie deep under water. */
function landGeometry(island: Island, segments: number) {
  const n = segments + 1,
    places = new Float32Array(n * n * 3),
    triangles: number[] = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i / segments) * 2 - 1,
        z = (j / segments) * 2 - 1;
      places.set([x, heightAt(island, x, z), z], (j * n + i) * 3);
    }
  const height = (k: number) => places[k * 3 + 1];
  for (let j = 0; j < segments; j++)
    for (let i = 0; i < segments; i++) {
      const a = j * n + i,
        b = a + 1,
        c = a + n,
        d = c + 1;
      if (Math.max(height(a), height(b), height(c), height(d)) > -0.03) triangles.push(a, c, b, b, c, d);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
  geometry.setIndex(triangles);
  return geometry;
}

/** Palms grow just above the beach, in groves. */
function palmSpots(island: Island, seed: number): Palm[] {
  const random = seeded(Math.floor(seed * 999) + 3),
    palms: Palm[] = [];
  for (let k = 0; k < 9000 && palms.length < 240; k++) {
    const x = random() * 1.7 - 0.85,
      z = random() * 1.7 - 0.85,
      height = heightAt(island, x, z);
    if (height > 0.036 && height < 0.085 && layered(x * 6, z * 6, seed, 2) > -0.12)
      palms.push([x, height, z, 0.8 + random() * 0.6, random() * 6.28]);
  }
  return palms;
}

/** A small coconut palm: leaning trunk and drooping fronds. */
function palmGeometry() {
  type Triple = [number, number, number];
  const places: number[] = [],
    colors: number[] = [];
  const triangle = (a: Triple, b: Triple, c: Triple, tint: Triple) => {
    places.push(...a, ...b, ...c);
    colors.push(...tint, ...tint, ...tint);
  };
  const top: Triple = [0.35, 2.6, 0];
  for (let i = 0; i < 4; i++) {
    const foot = (angle: number): Triple => [Math.cos(angle) * 0.13, 0, Math.sin(angle) * 0.13];
    triangle(foot(i * 1.571), top, foot((i + 1) * 1.571), [0.3, 0.22, 0.14]);
  }
  for (let i = 0; i < 8; i++) {
    const angle = i * 0.785 + (i % 2) * 0.2,
      x = Math.cos(angle),
      z = Math.sin(angle),
      width = 0.26;
    const green: Triple = i % 2 ? [0.13, 0.3, 0.05] : [0.2, 0.4, 0.08];
    const middle: Triple = [top[0] + x * 0.95, 2.85, z * 0.95],
      end: Triple = [top[0] + x * 1.75, 2.15, z * 1.75];
    const left: Triple = [middle[0] - z * width, 2.7, middle[2] + x * width];
    const right: Triple = [middle[0] + z * width, 2.7, middle[2] - x * width];
    triangle(top, left, middle, green);
    triangle(top, middle, right, green);
    triangle(left, end, middle, green);
    triangle(middle, end, right, green);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
