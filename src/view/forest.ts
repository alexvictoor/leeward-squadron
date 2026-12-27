/* Trees, bushes and rocks all over the plain and the lower slopes. They are used again further ahead once they are behind. */
import * as THREE from 'three';
import type { Land } from '../game/missions';
import { SEA } from '../game/state';
import type { Archipelago } from '../land/archipelago';
import { between, TAU } from '../math';
import { Kit } from './models';

const FAR = -880;
const BEHIND = 40;
const WIDE = 340;
const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
/** A round clump of leaves with a rough outline. */
const clump = (radius: number, flat: number) => {
  const shape = new THREE.IcosahedronGeometry(radius, 1),
    { position } = shape.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i),
      k = 0.86 + 0.22 * Math.abs(Math.sin(x * 5.1 + y * 3.7 + z * 4.3));
    position.setXYZ(i, x * k, y * k * flat, z * k);
  }
  shape.computeVertexNormals();
  return shape;
};
const shaded = (dark: string, light: string, height: number) => {
  const a = new THREE.Color(dark),
    b = new THREE.Color(light);
  return (_x: number, y: number) => a.clone().lerp(b, Math.min(Math.max(y / height, 0), 1));
};

/** Broad crowns that stand out of the closed canopy that the ground shader paints. */
function jungleTree() {
  const kit = new Kit(),
    leaf = shaded('#1c4219', '#5f9440', 7);
  kit.tube(0.25, 0.5, 3, 0, 1.5, 0, '#4d4435', 'y', 6);
  kit.add(clump(3.1, 0.8), leaf, at(0, 4.2, 0));
  kit.add(clump(2.3, 0.8), leaf, at(2.4, 2.9, 0.9));
  kit.add(clump(2.2, 0.8), leaf, at(-2.1, 2.7, -1.2));
  kit.add(clump(1.9, 0.8), leaf, at(0.3, 2.3, 2.3));
  return kit.done();
}
/** Low thorn bushes. */
function bush() {
  const kit = new Kit(),
    leaf = shaded('#3d3a1e', '#8c8a52', 2);
  kit.add(clump(1.1, 0.62), leaf, at(0, 0.6, 0));
  kit.add(clump(0.7, 0.6), leaf, at(1.1, 0.4, 0.3));
  return kit.done();
}
/** Boulders of red stone, half in the sand. */
function rocks() {
  const kit = new Kit(),
    stone = shaded('#5a2415', '#b5633c', 2.6);
  const boulder = (size: number, x: number, z: number) => {
    const shape = new THREE.DodecahedronGeometry(size, 1),
      { position } = shape.attributes;
    for (let i = 0; i < position.count; i++) {
      const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
      const k = 0.8 + 0.35 * Math.abs(Math.sin(px * 2.3 + pz * 1.7 + x) * Math.cos(py * 2.9 + z));
      position.setXYZ(i, px * k, py * k * 0.85, pz * k);
    }
    shape.computeVertexNormals();
    kit.add(shape, stone, at(x, size * 0.35, z));
  };
  boulder(2.2, 0, 0);
  boulder(1.3, 2.7, 0.8);
  boulder(0.8, -1.9, 1.9);
  return kit.done();
}
/** Firs with snow on their branches. */
function fir() {
  const kit = new Kit();
  kit.tube(0.14, 0.24, 1.4, 0, 0.7, 0, '#3a2c20', 'y', 6);
  for (let i = 0; i < 4; i++) {
    const radius = 2 - i * 0.42,
      y = 2 + i * 1.45;
    kit.add(new THREE.ConeGeometry(radius, 2.4, 8), shaded('#22372f', '#4d6a64', 8), at(0, y, 0));
    kit.add(new THREE.ConeGeometry(radius * 0.66, 1.45, 8), '#aebbc4', at(0, y + 0.5, 0));
  }
  return kit.done();
}

/** Distance to the nearest water of the jungle, as `water` in the shaders. `y` is measured along the whole flight. */
function water(x: number, y: number): number {
  const { sin, abs, floor, hypot } = Math,
    mod = (a: number, b: number) => a - b * floor(a / b);
  const right = abs(x - 108 - 34 * sin(y * 0.0061) - 16 * sin(y * 0.0173)) - 16;
  const left = abs(x + 205 + 45 * sin(y * 0.0047) + 18 * sin(y * 0.0131)) - 11;
  const across = abs(mod(y + 46 * sin(x * 0.011) + 14 * sin(x * 0.037), 1500) - 750) - 8;
  const k = floor(y / 900),
    middle = (mod(k, 2) * 2 - 1) * (150 + 28 * sin(k * 2.4));
  const lake = hypot((x - middle) * 0.75, y - (k + 0.5) * 900) - 44 - 12 * sin(k * 1.7);
  return Math.min(right, left, across, lake);
}

export class Forest {
  private readonly shapes: Partial<Record<Land, THREE.BufferGeometry>> = {
    jungle: jungleTree(),
    desert: bush(),
    snow: fir(),
  };
  private readonly trees: THREE.InstancedMesh;
  private readonly rocks: THREE.InstancedMesh;
  private wet = false;
  private readonly places: { x: number; z: number }[];

  constructor(
    scene: THREE.Scene,
    private readonly islands: Archipelago,
    phone: boolean,
  ) {
    const count = phone ? 170 : 460;
    this.trees = new THREE.InstancedMesh(
      this.shapes.jungle,
      new THREE.MeshLambertMaterial({ vertexColors: true }),
      count,
    );
    this.trees.frustumCulled = this.trees.visible = false;
    /* In the desert, every third place has rocks instead of a bush */
    this.rocks = new THREE.InstancedMesh(rocks(), this.trees.material, count);
    this.rocks.frustumCulled = this.rocks.visible = false;
    this.places = Array.from({ length: count }, () => ({ x: 0, z: 0 }));
    scene.add(this.trees, this.rocks);
  }

  /** Cover the land in view with whatever grows there. */
  plant(land: Land | null, distance: number) {
    const shape = land && this.shapes[land];
    this.trees.visible = !!shape;
    this.rocks.visible = land === 'desert';
    this.wet = land === 'jungle';
    if (!shape) return;
    this.trees.geometry = shape;
    this.places.forEach((place, i) => this.put(place, i, between(Math.random, FAR, BEHIND), distance));
    this.trees.instanceMatrix.needsUpdate = this.rocks.instanceMatrix.needsUpdate = true;
  }

  /** Bring everything closer by `step`, after flying `distance` in all. */
  move(step: number, distance: number) {
    if (!this.trees.visible) return;
    const { array } = this.trees.instanceMatrix,
      stones = this.rocks.instanceMatrix.array;
    this.places.forEach((place, i) => {
      place.z += step;
      if (place.z > BEHIND) this.put(place, i, place.z - (BEHIND - FAR), distance);
      array[i * 16 + 14] = stones[i * 16 + 14] = place.z;
    });
    this.trees.instanceMatrix.needsUpdate = this.rocks.instanceMatrix.needsUpdate = true;
  }

  private put(place: { x: number; z: number }, i: number, z: number, distance: number) {
    const { islands } = this,
      x = between(Math.random, -WIDE, WIDE);
    Object.assign(place, { x, z });
    const height = Math.max(islands.groundAt(x, z), 0);
    const steep = Math.abs(Math.max(islands.groundAt(x + 4, z), 0) - height) > 3.2 || height > 45;
    const matrix = new THREE.Matrix4().makeRotationY(between(Math.random, 0, TAU));
    /* On cliffs there is no hold */
    const none = steep || (this.wet && height === 0 && water(x, z - distance) < 6);
    const size = none ? 0 : between(Math.random, 0.7, 1.35),
      isRock = this.rocks.visible && i % 3 === 0;
    const sized = (scale: number) =>
      matrix
        .clone()
        .scale(new THREE.Vector3().setScalar(scale))
        .setPosition(x, SEA + height - 0.2, z);
    this.trees.setMatrixAt(i, sized(isRock ? 0 : size));
    /* A few of the rocks are large */
    this.rocks.setMatrixAt(i, sized(isRock ? size * (i % 5 ? 0.8 : 2.2) : 0));
  }
}
