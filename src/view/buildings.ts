/* Houses and churches, set down in rows where `settlement.ts` says. Rows are used again further ahead. */
import * as THREE from 'three';
import type { Land } from '../game/missions';
import { SEA } from '../game/state';
import type { Archipelago } from '../land/archipelago';
import type { Coast } from '../land/coast';
import { type Building, type BuildingKind, buildingsIn, ROW, type Settled } from '../land/settlement';
import { Kit } from './models';

/** How far inland the road and villages of a coast are. The ground shader paints the road there. */
const INLAND = 95;
const BEHIND = 60;

const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);

/** A roof with its ridge along z, from height `low` to `top`. With `hip`, its ends slope as well. */
function roof(width: number, depth: number, low: number, top: number, hip = 0) {
  const w = width / 2,
    d = depth / 2;
  const corners = {
    a: [-w, low, -d],
    b: [w, low, -d],
    c: [w, low, d],
    e: [-w, low, d],
    f: [0, top, -d * (1 - hip)],
    g: [0, top, d * (1 - hip)],
  };
  const faces = ['afg', 'age', 'bcg', 'bgf', 'abf', 'ceg'];
  const places = faces.flatMap((face) => {
    const [p, q, r] = [...face].map((k) => corners[k as keyof typeof corners]);
    /* Seen from outside: gables need the other order at the front */
    return face === 'abf'
      ? [...p, ...r, ...q]
      : face === 'afg' || face === 'age'
        ? [...p, ...r, ...q]
        : [...p, ...r, ...q];
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  shape.computeVertexNormals();
  return shape;
}

/** Windows on the four walls of a box that is 1 wide and 1 deep. */
function windows(kit: Kit, floors: readonly number[], size: number, glass: string) {
  for (const y of floors)
    for (const along of [-0.3, 0, 0.3])
      for (const side of [-1, 1]) {
        kit.box(0.02, size, 0.12, side * 0.5, y, along, glass);
        kit.box(0.12, size, 0.02, along, y, side * 0.5, glass);
      }
}

/* Every model is 1 wide, 1 deep and 1 high, and stretched to size */
function house(walls: string, tiles: string, eaves: number, floors: readonly number[]) {
  const kit = new Kit();
  kit.box(1, eaves + 0.1, 1, 0, (eaves - 0.1) / 2, 0, walls);
  kit.add(roof(1, 1, eaves, 0.94), walls);
  kit.add(roof(1.16, 1.1, eaves - 0.05, 0.97), tiles);
  kit.box(0.1, 0.3, 0.09, 0.2, 0.88, 0.28, '#7a5a4a');
  windows(kit, floors, 0.11, '#2c3036');
  return kit;
}

/** A town house with a roof that slopes on all sides, and a porch. */
function villa() {
  const kit = new Kit();
  kit.box(1, 0.7, 1, 0, 0.3, 0, '#e2d6bd');
  kit.box(1.05, 0.03, 1.05, 0, 0.34, 0, '#b7a88c');
  kit.add(roof(1.16, 1.14, 0.62, 0.96, 0.5), '#5d5f68');
  for (const z of [-0.2, 0.24]) kit.box(0.08, 0.2, 0.07, 0.16, 0.88, z, '#7a5a4a');
  windows(kit, [0.18, 0.5], 0.13, '#2c3036');
  for (const side of [-1, 1]) kit.box(0.1, 0.24, 0.2, side * 0.53, 0.12, 0, '#a08d70');
  return kit.done();
}

/** Long and tall, of brick: a school, a town hall or a warehouse. */
function hall() {
  const kit = new Kit(),
    trim = '#cdb898';
  kit.box(1, 0.72, 1, 0, 0.31, 0, '#a8674a');
  for (const y of [0.24, 0.45, 0.65]) kit.box(1.03, 0.018, 1.02, 0, y, 0, trim);
  kit.add(roof(1.14, 1.06, 0.66, 0.92, 0.25), '#74402f');
  for (const y of [0.14, 0.35, 0.55])
    for (let i = 0; i < 6; i++)
      for (const side of [-1, 1]) kit.box(0.02, 0.11, 0.06, side * 0.5, y, -0.4 + i * 0.16, '#2c3036');
  kit.box(0.24, 0.2, 0.12, 0, 0.88, 0, trim);
  kit.add(new THREE.ConeGeometry(0.16, 0.1, 4).rotateY(Math.PI / 4).scale(1, 1, 0.5), '#5f9583', at(0, 1, 0));
  return kit.done();
}

/** A stone deck level with the street, between two walls with lamps. */
function bridge() {
  const kit = new Kit(),
    stone = '#a89d88';
  kit.box(1, 0.1, 1, 0, 0, 0, '#8b8780');
  for (const side of [-1, 1]) {
    kit.box(0.09, 0.42, 1, side * 0.46, 0.2, 0, stone);
    kit.box(0.13, 0.06, 1.01, side * 0.46, 0.43, 0, '#c4baa4');
    for (const z of [-0.47, -0.16, 0.16, 0.47]) kit.box(0.17, 0.75, 0.05, side * 0.47, 0.37, z, '#c4baa4');
  }
  return kit.done();
}

function timberHouse() {
  const beam = '#4a3223',
    kit = house('#e6dcc6', '#93492f', 0.6, [0.17, 0.42]);
  for (const y of [0.29, 0.57]) kit.box(1.03, 0.025, 1.03, 0, y, 0, beam);
  for (const x of [-0.49, -0.16, 0.16, 0.49])
    for (const side of [-1, 1]) {
      kit.box(0.045, 0.6, 0.03, x, 0.3, side * 0.5, beam);
      kit.box(0.03, 0.6, 0.045, side * 0.5, 0.3, x, beam);
    }
  return kit.done();
}

/** A nave with a square tower at one end. */
function church() {
  const stone = '#b9b09a',
    slate = '#646c77',
    kit = new Kit();
  kit.box(0.8, 0.34, 0.76, 0, 0.17, 0.12, stone);
  kit.add(roof(0.92, 0.8, 0.33, 0.52), slate, at(0, 0, 0.12));
  kit.box(1.15, 0.28, 0.2, 0, 0.14, 0.2, stone);
  kit.box(0.56, 0.62, 0.27, 0, 0.31, -0.36, stone);
  kit.add(
    new THREE.ConeGeometry(0.44, 0.38, 4).rotateY(Math.PI / 4).scale(1, 1, 0.5),
    slate,
    at(0, 0.8, -0.36),
  );
  for (const side of [-1, 1]) {
    for (const z of [-0.08, 0.1, 0.32]) kit.box(0.02, 0.16, 0.05, side * 0.4, 0.18, z, '#2b2f38');
    kit.box(0.02, 0.11, 0.08, side * 0.28, 0.52, -0.36, '#23262c');
  }
  kit.box(0.14, 0.11, 0.02, 0, 0.52, -0.5, '#23262c');
  kit.box(0.16, 0.15, 0.02, 0, 0.075, -0.5, '#4a3223');
  return kit.done();
}

/** Brick, with a steep roof and a slim spire of green copper. */
function cathedral() {
  const brick = '#9c6a50',
    trim = '#c4a98c',
    copper = '#5f9583',
    tiles = '#8d4028',
    kit = new Kit();
  kit.box(0.72, 0.36, 0.76, 0, 0.18, 0.12, brick);
  kit.add(roof(0.8, 0.78, 0.35, 0.56), tiles, at(0, 0, 0.12));
  for (const side of [-1, 1]) {
    kit.box(0.2, 0.2, 0.7, side * 0.45, 0.1, 0.14, brick);
    for (let i = 0; i < 5; i++) {
      const z = -0.16 + i * 0.14;
      kit.box(0.07, 0.34, 0.03, side * 0.4, 0.17, z, trim);
      kit.box(0.02, 0.13, 0.045, side * 0.365, 0.28, z + 0.07, '#262a33');
    }
  }
  kit.box(0.56, 0.58, 0.25, 0, 0.29, -0.37, brick);
  for (const y of [0.3, 0.57]) kit.box(0.6, 0.02, 0.27, 0, y, -0.37, trim);
  kit.add(new THREE.ConeGeometry(0.32, 0.42, 8).scale(1, 1, 0.43), copper, at(0, 0.79, -0.37));
  for (const x of [-0.22, 0.22])
    for (const z of [-0.47, -0.27])
      kit.add(new THREE.ConeGeometry(0.06, 0.12, 5).scale(1, 1, 0.5), copper, at(x, 0.63, z));
  kit.box(0.16, 0.12, 0.02, 0, 0.45, -0.5, '#262a33');
  kit.box(0.18, 0.14, 0.02, 0, 0.07, -0.5, '#3a2a20');
  return kit.done();
}

const SHAPES: Record<BuildingKind, () => THREE.BufferGeometry> = {
  house: () => house('#cbbfa4', '#6a727c', 0.52, [0.25]).done(),
  farm: () => house('#b3a283', '#7d5038', 0.46, [0.22]).done(),
  tall: () => house('#ddd0b2', '#96503a', 0.6, [0.17, 0.42]).done(),
  cottage: () => house('#d8c9a8', '#7b4a34', 0.45, [0.22]).done(),
  villa,
  hall,
  bridge,
  timber: timberHouse,
  church,
  cathedral,
};
/** The most of each kind in one row of a town or of fields. */
const MOST: Record<BuildingKind, number> = {
  house: 17,
  farm: 2,
  tall: 60,
  cottage: 60,
  villa: 40,
  hall: 25,
  bridge: 12,
  timber: 60,
  church: 1,
  cathedral: 2,
};

const TINTS = ['#ffffff', '#ffe9c8', '#f3d9c4', '#e3e6df', '#f6e3a8', '#d8d3c8'].map(
  (c) => new THREE.Color(c),
);

export class Buildings {
  readonly meshes: THREE.InstancedMesh[];
  private readonly group = new THREE.Group();
  private readonly byKind = {} as Record<BuildingKind, THREE.InstancedMesh>;
  private readonly rows: number;
  private readonly wide: number;
  private land: Settled | null = null;
  private coast: Coast | undefined;
  private first = NaN;

  constructor(
    scene: THREE.Scene,
    private readonly islands: Archipelago,
    phone: boolean,
  ) {
    this.rows = phone ? 9 : 13;
    this.wide = phone ? 170 : 290;
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    /* The sun is always ahead, so what faces the player lies in shade. Pale walls make up for that */
    material.color.setScalar(1.75);
    for (const kind of Object.keys(SHAPES) as BuildingKind[]) {
      const mesh = new THREE.InstancedMesh(SHAPES[kind](), material, MOST[kind] * this.rows);
      mesh.frustumCulled = mesh.visible = false;
      mesh.setColorAt(0, TINTS[0]);
      this.byKind[kind] = mesh;
      this.group.add(mesh);
    }
    this.meshes = Object.values(this.byKind);
    scene.add(this.group);
  }

  settle(land: Land, coast: Coast | undefined, distance: number) {
    this.coast = coast;
    this.land = coast ? 'fields' : land === 'fields' || land === 'town' ? land : null;
    this.first = NaN;
    for (const mesh of this.meshes) mesh.visible = false;
    this.move(distance);
  }

  /** Follow the flight, after flying `distance` in all. */
  move(distance: number) {
    if (!this.land) return;
    const last = Math.floor((BEHIND - distance) / ROW),
      first = last - this.rows + 1;
    this.group.position.z = distance + first * ROW;
    if (first === this.first) return;
    this.first = first;
    this.build(this.land, first, distance);
  }

  private build(land: Settled, first: number, distance: number) {
    for (const mesh of this.meshes) mesh.count = 0;
    for (let row = first; row < first + this.rows; row++)
      for (const building of buildingsIn(land, row)) this.put(building, first, distance);
    for (const mesh of this.meshes) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    }
  }

  private put({ kind, x, y, turn, width, depth, height, tint }: Building, first: number, distance: number) {
    const { coast, islands } = this,
      mesh = this.byKind[kind];
    if (Math.abs(x) > this.wide || mesh.count >= mesh.instanceMatrix.count) return;
    const side = coast ? Math.sign(coast.shore) * (Math.abs(coast.shore) + INLAND) + x : x;
    /* Built into the slope, at the height of the lowest corner */
    const reach = Math.max(width, depth) * 0.4;
    const corners = [-reach, reach].flatMap((dx) =>
      [-reach, reach].map((dz) => Math.max(islands.groundAt(side + dx, y + distance + dz), 0)),
    );
    const ground = Math.min(...corners);
    /* No houses on steep ground, or on the edge of a cliff */
    if (
      coast
        ? ground < 5 ||
          Math.abs(islands.groundAt(side + 12, y + distance) - islands.groundAt(side - 12, y + distance)) > 5
        : Math.max(...corners) - ground > (islands.hills ? 3.5 : 0.6)
    )
      return;
    const matrix = new THREE.Matrix4()
      .makeRotationY(turn)
      .scale(new THREE.Vector3(width, height, depth))
      .setPosition(side, SEA + ground, y - first * ROW);
    mesh.setMatrixAt(mesh.count, matrix);
    mesh.setColorAt(mesh.count, TINTS[Math.floor(tint * TINTS.length)]);
    mesh.count++;
  }
}
