/* Trees, bushes and rocks all over the plain and the lower slopes. They are used again further ahead once they are behind. */
import * as THREE from 'three';
import type { Land } from '../game/missions';
import { SEA } from '../game/state';
import type { Archipelago } from '../land/archipelago';
import { cliffFoot, waterline } from '../land/coast';
import { roadAt, ROW, VILLAGE } from '../land/settlement';
import {
  blockAt,
  inPark,
  inTown,
  isSquare,
  RIVER,
  riverAt,
  street,
  streetSide,
  WATERWAY,
} from '../land/town';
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
/** A stretch of hedge with a tree in it. */
function hedge() {
  const kit = new Kit(),
    leaf = shaded('#22401a', '#6d8a3c', 6);
  for (const [z, size] of [
    [-4, 1.5],
    [-1.4, 1.8],
    [1.6, 1.6],
    [4.2, 1.4],
  ])
    kit.add(clump(size, 0.9), leaf, at(0, 0.8, z));
  kit.tube(0.16, 0.26, 2.6, 0, 1.6, 0.4, '#4d4030', 'y', 5);
  kit.add(clump(2.1, 1), leaf, at(0, 4.4, 0.4));
  return kit.done();
}
/** The slim trees along French roads. */
function poplar() {
  const kit = new Kit();
  kit.tube(0.15, 0.22, 2, 0, 1, 0, '#5a4c3a', 'y', 5);
  kit.add(clump(1.15, 3.3), shaded('#26451c', '#7a9a48', 10), at(0, 5, 0));
  return kit.done();
}
function gardenTree() {
  const kit = new Kit(),
    leaf = shaded('#24431b', '#6f8f3e', 6);
  kit.tube(0.14, 0.22, 2.4, 0, 1.2, 0, '#4d4030', 'y', 5);
  kit.add(clump(1.7, 1.05), leaf, at(0, 3.7, 0));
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
/** Boulders, half in the sand. */
function rocks(dark: string, light: string) {
  const kit = new Kit(),
    stone = shaded(dark, light, 2.6);
  const boulder = (size: number, x: number, z: number) => {
    const shape = new THREE.IcosahedronGeometry(size, 3),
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
  const k = floor(y / 620),
    middle = (mod(k, 2) * 2 - 1) * (132 + 24 * sin(k * 2.4));
  const lake = hypot((x - middle) * 0.75, y - (k + 0.5) * 620) - 52 - 12 * sin(k * 1.7);
  return Math.min(right, left, across, lake);
}

export class Forest {
  private readonly shapes: Partial<Record<Land, THREE.BufferGeometry>> = {
    jungle: jungleTree(),
    desert: bush(),
    snow: fir(),
    fields: hedge(),
    coast: hedge(),
    town: gardenTree(),
  };
  private readonly trees: THREE.InstancedMesh;
  /** What stands in every third place: rocks in the desert, poplars along the road in the fields. */
  private readonly others: Partial<Record<Land, THREE.BufferGeometry>> = {
    desert: rocks('#8a452c', '#d59a6c'),
    coast: rocks('#a39e8e', '#f4efe0'),
    fields: poplar(),
  };
  private readonly rocks: THREE.InstancedMesh;
  private land: Land | null = null;
  private wet = false;
  private readonly places: { x: number; z: number }[];

  constructor(
    scene: THREE.Scene,
    private readonly islands: Archipelago,
    phone: boolean,
  ) {
    const count = phone ? 260 : 700;
    this.trees = new THREE.InstancedMesh(
      this.shapes.jungle,
      new THREE.MeshLambertMaterial({ vertexColors: true }),
      count,
    );
    this.trees.frustumCulled = this.trees.visible = false;
    this.rocks = new THREE.InstancedMesh(this.others.desert, this.trees.material, count);
    this.rocks.frustumCulled = this.rocks.visible = false;
    this.places = Array.from({ length: count }, () => ({ x: 0, z: 0 }));
    scene.add(this.trees, this.rocks);
  }

  /** Cover the land in view with whatever grows there. */
  plant(land: Land | null, distance: number) {
    const shape = land && this.shapes[land];
    this.trees.visible = !!shape;
    const other = land && this.others[land];
    /* On a coast they have fallen from the cliffs */
    const { coast } = this.islands;
    this.rocks.visible = !!other && (!coast || coast.cliffs > 0.5);
    if (other) this.rocks.geometry = other;
    this.land = land;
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

  /** A place beside a road, in a hedge or in a garden, or none if it would be in the way. `y` runs along the flight. */
  private spot(i: number, y: number): { x: number; y: number; turn: number; size: number } | null {
    const { land, islands } = this,
      { sin, abs, floor, round } = Math,
      row = floor(y / ROW),
      village = land === 'fields' && [3, 4].includes(((row % VILLAGE) + VILLAGE) % VILLAGE);
    if (land === 'fields' && i % 3 === 0)
      return village ? null : { x: i % 2 ? 7.6 : -7.6, y: round(y / 13) * 13, turn: 0, size: 1 };
    if (land === 'town' && inTown(0, y) > 0 && i % 6) return this.inTown(i, y);
    const place = { x: between(Math.random, -WIDE, WIDE) * 0.8, y, turn: 0, size: 1 };
    if (islands.coast) {
      const { shore } = islands.coast;
      place.x = Math.sign(shore) * (abs(shore) + between(Math.random, 55, 330));
    }
    /* The borders of the fields that the ground shader paints */
    if (i % 5 < 3) {
      place.x = round((place.x + 9 * sin(y * 0.013)) / 58 - 0.5) * 58 + 29 - 9 * sin(y * 0.013);
    } else {
      place.y = round((y + 11 * sin(place.x * 0.017)) / 76) * 76 - 11 * sin(place.x * 0.017);
      place.turn = Math.PI / 2;
    }
    const road = islands.coast ? abs(place.x) - abs(islands.coast.shore) - 95 : place.x;
    const lane = land === 'town' ? roadAt(land, place.y) : 0;
    if (abs(road - lane) < 9 || (village && abs(place.x) < 70)) return null;
    if (land === 'town' && (riverAt(place.x, place.y) < 5 || inTown(place.x, place.y) > -25)) return null;
    return place;
  }

  /** Along the river, in a park or in a back garden. */
  private inTown(i: number, y: number) {
    const tree = (x: number, size: number) => ({ x, y, turn: i, size });
    if (i % 6 === 1) {
      const x = street(WATERWAY, y) + (i % 4 < 2 ? 1 : -1) * (RIVER + 4.5);
      return riverAt(x, y) > 3 && streetSide(x, y) > 6 ? tree(x, 1) : null;
    }
    if (i % 6 < 4) {
      const parks = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4].filter((k) =>
        inPark((street(k, y) + street(k + 1, y)) / 2, y),
      );
      for (const k of parks.slice(i % Math.max(parks.length, 1))) {
        const x = between(Math.random, street(k, y) + 6.5, street(k + 1, y) - 6.5),
          side = streetSide(x, y);
        if (inTown(x, y) > 5 && riverAt(x, y) > 5 && side > 6.5 && side < 11) return tree(x, 1.15);
      }
    }
    for (let attempt = 0; attempt < 14; attempt++) {
      const x = between(Math.random, -215, 215),
        { k, j } = blockAt(x, y);
      if (inTown(x, y) < 5 || riverAt(x, y) < 5 || isSquare(k, j)) continue;
      const side = streetSide(x, y);
      if (inPark(x, y)) {
        if (side > 6.5 && side < 11) return tree(x, 1.15);
      } else if (attempt > 6 || i % 2) {
        const [left, right] = [street(k, y), street(k + 1, y)];
        if (right - left > 36 && side > 6)
          return tree((left + right) / 2 + between(Math.random, -2, 2), between(Math.random, 0.6, 0.95));
      }
    }
    return null;
  }

  /** On the beach, close to the foot of the cliffs. */
  private putBoulder(place: { x: number; z: number }, i: number, z: number, distance: number) {
    const { shore } = this.islands.coast!,
      y = z - distance,
      x = Math.sign(shore) * (waterline(shore, y) + cliffFoot(y) - 1 - 12 * Math.random() ** 2);
    Object.assign(place, { x, z });
    /* None on the walls */
    const ground = this.islands.groundAt(x, z);
    const size = ground > 6 ? 0 : between(Math.random, 0.3, 0.8) * (i % 5 ? 1 : 1.9);
    this.rocks.setMatrixAt(
      i,
      new THREE.Matrix4()
        .makeRotationY(between(Math.random, 0, TAU))
        .scale(new THREE.Vector3(size, size, size))
        .setPosition(x, SEA + ground - 0.2, z),
    );
    this.trees.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0).setPosition(x, SEA, z));
  }

  private put(place: { x: number; z: number }, i: number, z: number, distance: number) {
    if (this.land === 'coast' && this.rocks.visible && i % 3 === 0)
      return this.putBoulder(place, i, z, distance);
    const { islands, land } = this,
      european = land === 'fields' || land === 'coast' || land === 'town';
    const spot = european ? this.spot(i, z - distance) : null,
      x = spot ? spot.x : between(Math.random, -WIDE, WIDE);
    if (spot) z = spot.y + distance;
    Object.assign(place, { x, z });
    const height = Math.max(islands.groundAt(x, z), 0);
    const steep = Math.abs(Math.max(islands.groundAt(x + 4, z), 0) - height) > 3.2 || height > 45;
    const matrix = new THREE.Matrix4().makeRotationY(spot ? spot.turn : between(Math.random, 0, TAU));
    /* On cliffs there is no hold */
    const none =
      (european && (!spot || (land === 'coast' && height < 5))) ||
      steep ||
      (this.wet && height === 0 && water(x, z - distance) < 6);
    const size = none ? 0 : between(Math.random, 0.7, 1.35) * (spot?.size ?? 1),
      isRock = this.rocks.visible && i % 3 === 0;
    const sized = (scale: number) =>
      matrix
        .clone()
        .scale(new THREE.Vector3().setScalar(scale))
        .setPosition(x, SEA + height - 0.2, z);
    this.trees.setMatrixAt(i, sized(isRock ? 0 : size));
    /* A few of the rocks are large */
    this.rocks.setMatrixAt(i, sized(!isRock ? 0 : european ? size : size * (i % 5 ? 0.8 : 2.2)));
  }
}
