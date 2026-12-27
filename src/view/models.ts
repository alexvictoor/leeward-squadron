/* Aircraft and ships, built from lofted sections. Aircraft are in metres with the nose towards -z. */
import * as THREE from 'three';
import { HULLS } from '../game/ships';
import type { Theatre } from '../game/missions';
import type { AircraftType, ShipType } from '../game/things';

type RGB = { r: number; g: number; b: number };
type Paint = (x: number, y: number, z: number, ny: number) => RGB;
type Color = string | Paint;
type Point = [number, number, number];
type Quad = [number, number, number, number];
type Transform = THREE.Matrix4;

/** A shape, and what the game needs to know to draw it. */
interface Plan {
  geo: THREE.BufferGeometry;
  scale: number;
  /** Aircraft only: propellers as x, y, z and radius, insignia as x, z, radius and kind, and wingspan. */
  props?: Quad[];
  decal?: Quad[];
  span?: number;
  /** Red disc on a flight deck. */
  sun?: Quad;
}
export type ModelName =
  | 'player'
  | AircraftType
  | ShipType
  | 'messerschmitt'
  | 'yellownose'
  | 'focke'
  | 'heinkel'
  | 'condor'
  | 'panzer'
  | 'lorry';

/** Who plays each part in Europe. The rules only know the parts, which are named after the Pacific. */
const EUROPE: Partial<Record<AircraftType | ShipType, ModelName>> = {
  zero: 'messerschmitt',
  green: 'focke',
  ace: 'yellownose',
  bomber: 'heinkel',
  heavy: 'condor',
  tank: 'panzer',
  truck: 'lorry',
};
export const modelFor = (type: AircraftType | ShipType, theatre: Theatre): ModelName =>
  (theatre === 'Europe' && EUROPE[type]) || type;

const C = (h: string) => new THREE.Color(h);
/* Collects parts into one geometry with vertex colours */
export class Kit {
  private p: number[] = [];
  private n: number[] = [];
  private c: number[] = [];
  add(g: THREE.BufferGeometry, color: Color, m?: Transform) {
    if (m) g.applyMatrix4(m);
    const q = g.index ? g.toNonIndexed() : g,
      p = q.attributes.position,
      n = q.attributes.normal,
      f = typeof color === 'function' ? color : null,
      k = typeof color === 'string' ? C(color) : null;
    for (let i = 0; i < p.count; i++) {
      this.p.push(p.getX(i), p.getY(i), p.getZ(i));
      this.n.push(n.getX(i), n.getY(i), n.getZ(i));
      const t = f ? f(p.getX(i), p.getY(i), p.getZ(i), n.getY(i)) : k!;
      this.c.push(t.r, t.g, t.b);
    }
    return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: Color, ry = 0) {
    return this.add(
      new THREE.BoxGeometry(w, h, d),
      c,
      new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z),
    );
  }
  tube(
    r1: number,
    r2: number,
    h: number,
    x: number,
    y: number,
    z: number,
    c: Color,
    ax: 'x' | 'y' | 'z' = 'y',
    seg = 14,
  ) {
    const m = new THREE.Matrix4();
    if (ax === 'z') m.makeRotationX(-Math.PI / 2);
    if (ax === 'x') m.makeRotationZ(Math.PI / 2);
    return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), c, m.setPosition(x, y, z));
  }
  done() {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of [
      ['position', this.p],
      ['normal', this.n],
      ['color', this.c],
    ] as const)
      g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
    g.computeBoundingSphere();
    return g;
  }
}
function skin(rings: Point[][], close = true) {
  const n = rings[0].length,
    p = rings.flat(2),
    ix: number[] = [];
  for (let r = 0; r < rings.length - 1; r++)
    for (let i = 0; i < n; i++) {
      const a = r * n + i,
        b = r * n + ((i + 1) % n),
        c = a + n,
        d = b + n;
      ix.push(a, b, c, b, d, c);
    }
  if (close)
    for (const [r, f] of [
      [0, true],
      [rings.length - 1, false],
    ] as const) {
      const q = rings[r],
        m = [0, 1, 2].map((k) => q.reduce((s, v) => s + v[k], 0) / n),
        o = p.length / 3;
      p.push(...m);
      for (let i = 0; i < n; i++) {
        const a = r * n + i,
          b = r * n + ((i + 1) % n);
        ix.push(o, ...(f ? [b, a] : [a, b]));
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}
/* Fuselage sections: [z, half width, half height, centre y] */
const body = (s: ([number, number, number] | Quad)[], n = 18, x0 = 0) =>
  skin(
    s.map(([z, w, h, y = 0]) =>
      Array.from({ length: n }, (_, i): Point => {
        const a = (i / n) * Math.PI * 2;
        return [x0 + Math.cos(a) * w, y + Math.sin(a) * h, z];
      }),
    ),
  );
/* Wing sections: [x, y, leading edge z, chord, thickness]; `up` turns it into a fin */
const FOIL = [
  [0, 0],
  [0.03, 0.45],
  [0.12, 0.85],
  [0.3, 1],
  [0.6, 0.68],
  [1, 0.05],
  [0.6, -0.4],
  [0.3, -0.55],
  [0.12, -0.5],
  [0.03, -0.3],
];
type Section = [x: number, y: number, z: number, chord: number, thickness: number];
function wing(s: Section[], side = 1, up = false) {
  const rings = s.map(([x, y, z, c, t]) =>
    FOIL.map(([q, h]): Point => (up ? [h * t, y, z + q * c] : [side * x, y + h * t, z + q * c])),
  );
  return skin(side < 0 || up ? rings.map((r) => [...r].reverse()) : rings);
}
const both = (k: Kit, s: Section[], c: Color) => k.add(wing(s, 1), c).add(wing(s, -1), c);
const lathe = (x: number, y: number, z: number, r: number, l: number, k: Kit, c: Color) =>
  k.add(
    body(
      [
        [z - l * 0.5, r * 0.82, r * 0.82, y],
        [z - l * 0.42, r, r, y],
        [z, r * 1.02, r * 1.02, y],
        [z + l * 0.5, r * 0.9, r * 0.9, y],
      ],
      18,
      x,
    ),
    c,
  );

/* Two-tone finish with darker leading edges of dirt and exhaust streaks added in the shader */
const tone = (top: string, belly: string): Paint => {
  const a = C(top),
    b = C(belly);
  return (_x, _y, _z, ny) => (ny < -0.25 ? b : a);
};

function corsair(): Plan {
  const k = new Kit(),
    top = tone('#4f7fb5', '#d9dfe2');
  k.add(
    body([
      [-3.9, 0.74, 0.74],
      [-3.2, 0.76, 0.78],
      [-1.5, 0.74, 0.82, 0.02],
      [0.6, 0.66, 0.8, 0.04],
      [2.4, 0.46, 0.6, 0.1],
      [4.2, 0.2, 0.34, 0.2],
      [4.9, 0.05, 0.1, 0.25],
    ]),
    top,
  );
  lathe(0, 0, -4.35, 0.82, 1.15, k, '#e9b52e');
  k.tube(0.66, 0.66, 0.05, 0, 0, -4.93, '#191c20', 'z', 18);
  k.add(
    new THREE.SphereGeometry(0.24, 12, 8),
    '#cfd3d6',
    new THREE.Matrix4().makeScale(1, 1, 1.7).setPosition(0, 0, -5.05),
  );
  const w: Section[] = [
    [0.3, -0.1, -2.5, 3, 0.2],
    [1.3, -0.5, -2.45, 2.85, 0.2],
    [2.1, -0.72, -2.35, 2.7, 0.19],
    [3.2, -0.5, -2.15, 2.4, 0.16],
    [4.6, -0.16, -1.9, 2.05, 0.12],
    [5.7, 0.1, -1.62, 1.6, 0.08],
    [6.15, 0.2, -1.3, 0.95, 0.04],
    [6.3, 0.22, -1.02, 0.3, 0.01],
  ];
  both(k, w, top);
  both(
    k,
    [
      [0.1, 0.3, 3.3, 1.25, 0.08],
      [1.6, 0.3, 3.5, 1.02, 0.06],
      [2.25, 0.3, 3.72, 0.7, 0.03],
      [2.45, 0.3, 3.95, 0.2, 0.01],
    ],
    top,
  );
  k.add(
    wing(
      [
        [0, 0.25, 2.9, 1.9, 0.07],
        [0, 1.1, 3.35, 1.35, 0.06],
        [0, 1.75, 3.8, 0.8, 0.03],
        [0, 1.95, 4.1, 0.25, 0.01],
      ],
      1,
      true,
    ),
    top,
  );
  k.add(
    body(
      [
        [-0.1, 0.1, 0.1, 0.75],
        [0.25, 0.34, 0.42, 0.84],
        [0.9, 0.38, 0.52, 0.86],
        [1.6, 0.28, 0.4, 0.8],
        [2.3, 0.06, 0.1, 0.68],
      ],
      14,
    ),
    '#0d2233',
  );
  for (const z of [0.3, 0.75, 1.2]) k.box(0.74, 0.04, 0.05, 0, 1.3 - Math.abs(z - 0.8) * 0.16, z, '#5d86ad');
  for (const x of [3, 3.35, 3.7])
    for (const s of [-1, 1]) k.tube(0.05, 0.05, 0.55, s * x, -0.43 + (x - 3) * 0.25, -2.4, '#15181b', 'z', 6);
  return {
    geo: k.done(),
    props: [[0, 0, -5.12, 1.95]],
    decal: [
      [-4.2, -1, 0.82, 1],
      [0, 2.1, 0.0, 1],
    ],
    span: 12.6,
    scale: 0.66,
  };
}
function zero(top: string, cowl = '#1b2026', flash?: string): Plan {
  const k = new Kit(),
    t = tone(top, '#c5c9bd');
  k.add(
    body([
      [-3.3, 0.56, 0.58],
      [-2, 0.58, 0.64],
      [0.2, 0.52, 0.66, 0.03],
      [2.2, 0.32, 0.42, 0.1],
      [4.1, 0.1, 0.17, 0.2],
      [4.6, 0.03, 0.05, 0.22],
    ]),
    t,
  );
  lathe(0, 0, -3.7, 0.62, 0.95, k, cowl);
  k.tube(0.48, 0.48, 0.05, 0, 0, -4.18, '#101316', 'z', 16);
  k.add(
    new THREE.SphereGeometry(0.2, 10, 8),
    '#b8bcbf',
    new THREE.Matrix4().makeScale(1, 1, 1.7).setPosition(0, 0, -4.25),
  );
  const wc: Paint = flash
    ? (x, _y, z, n) =>
        n < -0.25 ? C('#c5c9bd') : Math.abs(x) > 1.2 && Math.abs(x) < 3.6 && z < -1.35 ? C(flash) : C(top)
    : t;
  both(
    k,
    [
      [0.3, -0.2, -2, 2.6, 0.17],
      [2, -0.08, -1.86, 2.25, 0.14],
      [4, 0.1, -1.62, 1.75, 0.1],
      [5.2, 0.22, -1.35, 1.3, 0.06],
      [5.8, 0.28, -1.02, 0.8, 0.03],
      [6, 0.3, -0.75, 0.25, 0.01],
    ],
    wc,
  );
  both(
    k,
    [
      [0.1, 0.22, 3.1, 1.05, 0.06],
      [1.4, 0.22, 3.3, 0.8, 0.04],
      [2.1, 0.22, 3.6, 0.3, 0.01],
    ],
    t,
  );
  k.add(
    wing(
      [
        [0, 0.2, 2.8, 1.6, 0.05],
        [0, 1.05, 3.4, 1, 0.04],
        [0, 1.6, 3.95, 0.3, 0.01],
      ],
      1,
      true,
    ),
    t,
  );
  k.add(
    body(
      [
        [-1.1, 0.08, 0.1, 0.55],
        [-0.7, 0.29, 0.36, 0.66],
        [0.4, 0.31, 0.42, 0.7],
        [1.4, 0.22, 0.3, 0.62],
        [2, 0.05, 0.08, 0.5],
      ],
      12,
    ),
    '#10202a',
  );
  for (const z of [-0.6, -0.15, 0.3, 0.75, 1.15])
    k.box(0.6, 0.04, 0.05, 0, 1.08 - Math.abs(z - 0.3) * 0.1, z, top);
  return {
    geo: k.done(),
    props: [[0, 0, -4.35, 1.6]],
    decal: [
      [4, -0.8, 0.72, 0],
      [-4, -0.8, 0.72, 0],
      [0, 2.4, 0, 0],
    ],
    span: 12,
    scale: 0.62,
  };
}
function bomber(): Plan {
  const k = new Kit(),
    t = tone('#4d5a3a', '#b9b9a8');
  k.add(
    body(
      [
        [-9.4, 0.25, 0.3],
        [-8.8, 0.8, 0.85],
        [-7, 1.15, 1.25],
        [-2, 1.2, 1.35],
        [3, 1.1, 1.25],
        [6.5, 0.75, 0.85, 0.1],
        [9, 0.5, 0.55, 0.2],
        [9.7, 0.2, 0.22, 0.2],
      ],
      20,
    ),
    t,
  );
  both(
    k,
    [
      [0.6, 0, -3.6, 5, 0.42],
      [4.5, 0.3, -3, 4, 0.32],
      [8.5, 0.65, -2.1, 2.8, 0.2],
      [11.4, 0.92, -1.35, 1.7, 0.1],
      [12.3, 1, -0.8, 0.7, 0.03],
    ],
    t,
  );
  both(
    k,
    [
      [0.2, 0.45, 6.4, 2.2, 0.16],
      [2.7, 0.5, 6.9, 1.5, 0.1],
      [4.1, 0.5, 7.5, 0.6, 0.03],
    ],
    t,
  );
  k.add(
    wing(
      [
        [0, 0.5, 5.6, 3.2, 0.15],
        [0, 2.4, 6.7, 2.2, 0.1],
        [0, 3.6, 7.8, 0.8, 0.03],
      ],
      1,
      true,
    ),
    t,
  );
  for (const s of [-1, 1]) {
    k.add(
      body(
        [
          [-5.4, 0.72, 0.72, 0.2],
          [-3.5, 0.8, 0.82, 0.2],
          [-1, 0.7, 0.72, 0.2],
          [1.4, 0.15, 0.2, 0.25],
        ],
        14,
        s * 4.1,
      ),
      t,
    );
    lathe(s * 4.1, 0.2, -5.6, 0.82, 1.1, k, '#1c2025');
    k.tube(0.62, 0.62, 0.05, s * 4.1, 0.2, -6.16, '#0f1214', 'z');
  }
  k.add(
    body(
      [
        [-7.9, 0.1, 0.1, 1],
        [-7.3, 0.55, 0.5, 1.05],
        [-5.7, 0.6, 0.55, 1.1],
        [-4.9, 0.15, 0.15, 1],
      ],
      12,
    ),
    '#152831',
  );
  k.add(new THREE.SphereGeometry(0.62, 14, 8), '#152831', new THREE.Matrix4().setPosition(0, 1.05, 1.2));
  k.tube(0.06, 0.06, 1.6, 0, 1.6, 2, '#0f1214', 'z', 6);
  k.add(new THREE.SphereGeometry(0.42, 12, 8), '#152831', new THREE.Matrix4().setPosition(0, 0.2, 9.5));
  return {
    geo: k.done(),
    props: [
      [4.1, 0.2, -6.3, 1.9],
      [-4.1, 0.2, -6.3, 1.9],
    ],
    decal: [
      [8.4, -0.7, 1.05, 0],
      [-8.4, -0.7, 1.05, 0],
      [0, 4.6, 0.8, 0],
    ],
    span: 25,
    scale: 0.62,
  };
}
/** Bf 109: a slim nose with a spinner, and narrow wings with square tips. */
function messerschmitt(top: string, nose?: string): Plan {
  const k = new Kit(),
    belly = '#a9b8c0',
    t = tone(top, belly);
  const hull: Paint = (x, y, z, n) => (nose && z < -2.7 ? C(nose) : t(x, y, z, n));
  k.add(
    body([
      [-3.9, 0.3, 0.33],
      [-3.4, 0.42, 0.5, -0.02],
      [-2, 0.46, 0.62, -0.02],
      [-0.4, 0.46, 0.64, 0.02],
      [1.2, 0.34, 0.5, 0.08],
      [3.2, 0.15, 0.26, 0.16],
      [4.6, 0.04, 0.09, 0.22],
    ]),
    hull,
  );
  k.add(
    new THREE.SphereGeometry(0.31, 14, 10),
    '#23282c',
    new THREE.Matrix4().makeScale(1, 1, 2.1).setPosition(0, 0, -3.95),
  );
  both(
    k,
    [
      [0.3, -0.36, -1.75, 2.15, 0.16],
      [2, -0.18, -1.6, 1.85, 0.13],
      [4, 0.04, -1.4, 1.5, 0.09],
      [5.1, 0.16, -1.26, 1.24, 0.06],
      [5.35, 0.19, -1.05, 0.8, 0.02],
    ],
    t,
  );
  both(
    k,
    [
      [0.05, 0.62, 3.35, 0.95, 0.05],
      [1.5, 0.62, 3.5, 0.7, 0.04],
      [1.75, 0.62, 3.65, 0.4, 0.01],
    ],
    t,
  );
  k.add(
    wing(
      [
        [0, 0.15, 2.9, 1.5, 0.05],
        [0, 1.05, 3.45, 1.15, 0.04],
        [0, 1.5, 3.85, 0.6, 0.01],
      ],
      1,
      true,
    ),
    (_x, y, z) => C(nose && y > 0.4 && z > 4.05 ? nose : top),
  );
  /* An angular canopy that runs into the spine */
  k.add(
    body(
      [
        [-0.95, 0.1, 0.08, 0.55],
        [-0.45, 0.3, 0.32, 0.64],
        [0.7, 0.3, 0.34, 0.66],
        [1.3, 0.18, 0.2, 0.55],
      ],
      8,
    ),
    '#12222c',
  );
  for (const z of [-0.4, 0.1, 0.65]) k.box(0.6, 0.04, 0.05, 0, 0.98, z, top);
  for (const s of [-1, 1]) {
    k.box(0.75, 0.16, 0.9, s * 1.5, -0.42, 0.1, belly);
    k.tube(0.04, 0.04, 0.6, s * 0.16, 0.5, -3, '#15181b', 'z', 6);
  }
  return {
    geo: k.done(),
    props: [[0, 0, -4.1, 1.55]],
    decal: [
      [3.9, -0.65, 0.62, 2],
      [-3.9, -0.65, 0.62, 2],
      [0, 2.3, 0, 2],
    ],
    span: 10.8,
    scale: 0.68,
  };
}
/** Fw 190: a broad radial engine and a small bubble canopy. */
function focke(): Plan {
  const k = new Kit(),
    top = '#5a6464',
    t = tone(top, '#aebbc0');
  const mottled: Paint = (x, y, z, n) =>
    n > -0.25 && Math.sin(x * 2.1 + z * 1.3) * Math.sin(z * 1.9 - x) > 0.25 ? C('#454f4c') : t(x, y, z, n);
  k.add(
    body([
      [-3, 0.62, 0.64],
      [-1.8, 0.6, 0.68],
      [0, 0.5, 0.68, 0.04],
      [2, 0.3, 0.46, 0.1],
      [4, 0.1, 0.22, 0.18],
      [4.6, 0.03, 0.07, 0.22],
    ]),
    t,
  );
  lathe(0, 0, -3.35, 0.66, 1, k, '#d9a92c');
  k.tube(0.5, 0.5, 0.05, 0, 0, -3.86, '#101316', 'z', 16);
  k.add(
    new THREE.SphereGeometry(0.3, 12, 8),
    '#1f2427',
    new THREE.Matrix4().makeScale(1, 1, 1.5).setPosition(0, 0, -3.95),
  );
  both(
    k,
    [
      [0.3, -0.3, -1.95, 2.4, 0.18],
      [2.2, -0.12, -1.75, 2.05, 0.14],
      [4.2, 0.08, -1.45, 1.55, 0.09],
      [5.2, 0.18, -1.22, 1.15, 0.05],
      [5.5, 0.21, -0.95, 0.6, 0.01],
    ],
    mottled,
  );
  both(
    k,
    [
      [0.1, 0.25, 3.2, 1.05, 0.06],
      [1.6, 0.25, 3.35, 0.8, 0.04],
      [1.85, 0.25, 3.5, 0.45, 0.01],
    ],
    t,
  );
  k.add(
    wing(
      [
        [0, 0.2, 2.7, 1.75, 0.06],
        [0, 1.2, 3.4, 1.2, 0.05],
        [0, 1.65, 3.8, 0.7, 0.01],
      ],
      1,
      true,
    ),
    t,
  );
  k.add(
    body(
      [
        [-1, 0.1, 0.1, 0.58],
        [-0.5, 0.3, 0.36, 0.68],
        [0.3, 0.3, 0.38, 0.7],
        [1.4, 0.06, 0.1, 0.55],
      ],
      12,
    ),
    '#12222c',
  );
  for (const x of [1, 2.1])
    for (const s of [-1, 1]) k.tube(0.05, 0.05, 1, s * x, -0.2, -2.2, '#15181b', 'z', 6);
  return {
    geo: k.done(),
    props: [[0, 0, -4.05, 1.7]],
    decal: [
      [3.9, -0.7, 0.66, 2],
      [-3.9, -0.7, 0.66, 2],
      [0, 2.2, 0, 2],
    ],
    span: 11.1,
    scale: 0.68,
  };
}
/** He 111: a glass nose, two slim engines and broad wings that curve at the back. */
function heinkel(): Plan {
  const k = new Kit(),
    top = '#4a5648',
    t = tone(top, '#9fb0ba');
  const glazed: Paint = (x, y, z, n) =>
    z < -6.9 ? C(Math.sin(z * 9) > 0.75 ? top : '#1b3440') : t(x, y, z, n);
  k.add(
    body(
      [
        [-9, 0.2, 0.2],
        [-8.5, 0.72, 0.75],
        [-7.6, 1, 1.05],
        [-6.9, 1.1, 1.18],
        [-5, 1.12, 1.25],
        [1, 1.05, 1.2, 0.05],
        [5.5, 0.6, 0.72, 0.2],
        [8.6, 0.12, 0.2, 0.3],
      ],
      20,
    ),
    glazed,
  );
  both(
    k,
    [
      [0.6, -0.35, -3.6, 5.4, 0.42],
      [3.6, -0.1, -3.4, 5.1, 0.36],
      [6.5, 0.25, -2.6, 3.9, 0.25],
      [9.2, 0.6, -1.7, 2.5, 0.14],
      [11, 0.82, -0.9, 1.2, 0.06],
      [11.5, 0.88, -0.4, 0.4, 0.01],
    ],
    t,
  );
  both(
    k,
    [
      [0.2, 0.5, 5.6, 2.4, 0.14],
      [2.2, 0.5, 5.9, 2, 0.1],
      [3.6, 0.5, 6.5, 1.1, 0.05],
      [4, 0.5, 7, 0.3, 0.01],
    ],
    t,
  );
  k.add(
    wing(
      [
        [0, 0.6, 5.4, 2.9, 0.12],
        [0, 2.1, 6, 2.3, 0.08],
        [0, 2.9, 6.8, 1.2, 0.02],
      ],
      1,
      true,
    ),
    t,
  );
  for (const s of [-1, 1]) {
    k.add(
      body(
        [
          [-6.2, 0.38, 0.42, 0],
          [-5.4, 0.6, 0.72, -0.08],
          [-3.5, 0.66, 0.84, -0.12],
          [-1, 0.5, 0.6, 0],
          [1.6, 0.08, 0.1, 0.1],
        ],
        14,
        s * 3.7,
      ),
      t,
    );
    k.add(
      new THREE.SphereGeometry(0.38, 12, 8),
      '#20262a',
      new THREE.Matrix4().makeScale(1, 1, 1.7).setPosition(s * 3.7, 0, -6.25),
    );
  }
  k.add(new THREE.SphereGeometry(0.6, 14, 8), '#152831', new THREE.Matrix4().setPosition(0, 1.1, 0.2));
  k.tube(0.06, 0.06, 1.5, 0, 1.6, 1, '#0f1214', 'z', 6);
  return {
    geo: k.done(),
    props: [
      [3.7, 0, -6.6, 1.85],
      [-3.7, 0, -6.6, 1.85],
    ],
    decal: [
      [7.7, -0.6, 1.05, 2],
      [-7.7, -0.6, 1.05, 2],
      [0, 3.4, 0, 2],
    ],
    span: 23.4,
    scale: 0.64,
  };
}
function flyingboat(): Plan {
  const k = new Kit(),
    t = tone('#41543c', '#aab0a2'),
    E = [3.9, 8.3];
  k.add(
    body(
      [
        [-13, 0.3, 0.5, -0.2],
        [-12.2, 1.1, 1.3],
        [-9, 1.55, 2],
        [-2, 1.6, 2.2],
        [4, 1.35, 1.8, 0.2],
        [9, 0.85, 1.1, 0.7],
        [13.6, 0.4, 0.6, 1.1],
        [14.4, 0.15, 0.2, 1.2],
      ],
      22,
    ),
    t,
  );
  both(
    k,
    [
      [0.8, 2, -5, 6, 0.6],
      [6, 2.25, -4.4, 5.2, 0.5],
      [12, 2.6, -3.2, 3.7, 0.3],
      [17, 2.9, -2, 2.2, 0.14],
      [18.8, 3, -1.2, 0.8, 0.04],
    ],
    t,
  );
  both(
    k,
    [
      [0.2, 1.6, 9.8, 3, 0.2],
      [4, 1.75, 10.5, 2.1, 0.13],
      [6, 1.8, 11.4, 0.7, 0.04],
    ],
    t,
  );
  k.add(
    wing(
      [
        [0, 1.3, 8.6, 4.6, 0.2],
        [0, 4, 10.2, 3, 0.14],
        [0, 6, 11.8, 1.1, 0.04],
      ],
      1,
      true,
    ),
    t,
  );
  for (const s of [-1, 1]) {
    for (const x of E) {
      k.add(
        body(
          [
            [-7.3, 0.75, 0.75, 2.3],
            [-5, 0.85, 0.85, 2.3],
            [-2, 0.6, 0.6, 2.4],
            [0, 0.1, 0.1, 2.5],
          ],
          14,
          s * x,
        ),
        t,
      );
      lathe(s * x, 2.3, -7.4, 0.9, 1.2, k, '#1c2025');
      k.tube(0.7, 0.7, 0.05, s * x, 2.3, -8, '#0f1214', 'z');
    }
    k.add(
      body(
        [
          [-3, 0.1, 0.1, 0.6],
          [-2, 0.4, 0.45, 0.5],
          [0, 0.42, 0.45, 0.5],
          [1.6, 0.05, 0.05, 0.7],
        ],
        10,
        s * 14,
      ),
      t,
    );
    k.box(0.12, 2, 0.5, s * 14, 1.6, -1, '#41543c');
  }
  k.add(
    body(
      [
        [-10.6, 0.1, 0.1, 1.7],
        [-9.9, 0.8, 0.6, 1.8],
        [-7.6, 0.85, 0.65, 1.9],
        [-6.6, 0.1, 0.1, 1.8],
      ],
      12,
    ),
    '#152831',
  );
  for (const [z, y] of [
    [-11.9, 1.2],
    [1.4, 2.1],
    [6, 1.9],
  ]) {
    k.add(new THREE.SphereGeometry(0.75, 14, 8), '#152831', new THREE.Matrix4().setPosition(0, y, z));
    k.tube(0.09, 0.09, 2, 0, y + 0.5, z + (z < 0 ? -1 : 1), '#0f1214', 'z', 6);
  }
  return {
    geo: k.done(),
    props: [...E, ...E.map((x) => -x)].map((x): Quad => [x, 2.3, -8.15, 2]),
    decal: [
      [13.4, -1.3, 1.35, 0],
      [-13.4, -1.3, 1.35, 0],
      [0, 7, 0, 0],
    ],
    span: 38,
    scale: 1.15,
  };
}

/* ---------- Ships: bow towards -z, waterline at y = 0 ---------- */
const hull = (k: Kit, L: number, B: number, D: number, c: string, deck: string, sharp = 0.55) => {
  const s: Point[][] = [];
  for (let i = 0; i <= 14; i++) {
    const q = i / 14,
      w = (Math.pow(Math.min(1, q / sharp), 0.62) * (q > 0.86 ? 1 - (q - 0.86) * 2.6 : 1) * B) / 2 + 0.02,
      y = D * (1 + 0.45 * Math.pow(Math.max(0, 1 - q * 2.4), 2)),
      z = (q - 0.5) * L;
    s.push([
      [-w, y, z],
      [-w * 0.82, -1, z],
      [w * 0.82, -1, z],
      [w, y, z],
    ]);
  }
  const dk = C(deck),
    hc = C(c);
  k.add(skin(s).toNonIndexed(), (_x, _y, _z, n) => (n > 0.7 ? dk : hc));
};
const turret = (k: Kit, z: number, y: number, s: number, dir: number, n = 2, x = 0) => {
  k.box(1.9 * s, 0.8 * s, 2.2 * s, x, y + 0.4 * s, z, '#6f7a80');
  k.tube(0.95 * s, 1.05 * s, 0.5 * s, x, y, z, '#586268');
  for (let i = 0; i < n; i++)
    k.tube(
      0.11 * s,
      0.14 * s,
      2.6 * s,
      x + (i - (n - 1) / 2) * 0.55 * s,
      y + 0.5 * s,
      z + dir * 2.2 * s,
      '#3b4348',
      'z',
      7,
    );
};
function destroyer(): Plan {
  const k = new Kit();
  hull(k, 34, 4.4, 1.7, '#7c878c', '#7a6550');
  turret(k, -10.6, 2.1, 0.85, -1);
  turret(k, 8.4, 1.8, 0.85, 1);
  turret(k, 11.8, 1.8, 0.85, 1);
  k.box(2.4, 1.6, 3.6, 0, 2.6, -6.4, '#8d989d');
  k.box(2, 1.2, 2, 0, 3.9, -6.8, '#98a3a7');
  k.box(2.2, 0.3, 1.2, 0, 4.6, -7, '#4a5358');
  k.tube(0.14, 0.2, 5, 0, 5.4, -4.6, '#4a5358');
  k.box(2.2, 0.1, 0.1, 0, 6.6, -4.6, '#4a5358');
  for (const z of [-2.2, 2.4]) {
    k.tube(0.62, 0.72, 2.6, 0, 3, z, '#87929a');
    k.tube(0.63, 0.63, 0.4, 0, 4.4, z, '#1b1e20');
  }
  k.box(1.7, 0.7, 3, 0, 2, 0.2, '#59646a');
  k.box(1.7, 0.7, 3, 0, 2, 5, '#59646a');
  return { geo: k.done(), scale: HULLS.destroyer.scale };
}
function carrier(): Plan {
  const k = new Kit();
  hull(k, 84, 9.5, 3.4, '#6f7a80', '#6f7a80', 0.4);
  k.box(13, 2.4, 70, 0, 4.4, 2, '#77828a');
  const wood: Paint = (x, _y, z, n) => {
    if (n < 0.5) return C('#59636a');
    const st =
      (Math.abs(x) < 0.35 && Math.floor((z + 60) / 3) % 2 === 0) || Math.abs(Math.abs(x) - 5.4) < 0.16;
    return C(
      st
        ? '#eee9da'
        : z < -31 && Math.floor((x + 20) / 1.4) % 2
          ? '#e6e1d2'
          : Math.floor(x * 2 + 50) % 2
            ? '#a88b63'
            : '#9a7d57',
    );
  };
  const deck = new THREE.BoxGeometry(14.5, 0.5, 78, 58, 1, 104);
  k.add(deck, wood, new THREE.Matrix4().setPosition(0, 6, 1));
  for (const z of [-20, 4, 26]) k.box(5, 0.05, 5, 0, 6.29, z, '#7d6546');
  k.box(2.6, 4, 7, 6.4, 8, -8, '#8d989d');
  k.box(2.2, 2, 3.4, 6.4, 10.6, -9, '#98a3a7');
  k.tube(0.18, 0.25, 7, 6.4, 13, -7, '#434c51');
  k.box(3, 0.12, 0.12, 6.4, 15, -7, '#434c51');
  k.tube(1.1, 1.2, 3.4, 8, 5.4, 2, '#7a858b');
  k.tube(1.12, 1.12, 0.3, 8, 7.2, 2, '#17191b');
  for (const z of [-26, -14, 12, 24]) for (const s of [-1, 1]) turret(k, z, 5, 0.6, s > 0 ? 1 : -1, 2, s * 8);
  const z0 = zero('#5a6b45');
  for (const [x, z] of [
    [-3.4, 14],
    [3.2, 18],
    [-3.4, 22.5],
    [3.2, 27],
    [-3.4, 31],
  ]) {
    const g = z0.geo.clone().scale(0.42, 0.42, 0.42).translate(x, 6.7, z);
    const col = g.attributes.color;
    let i = 0;
    k.add(g, () => ({ r: col.getX(i), g: col.getY(i), b: col.getZ(i++) }));
  }
  return { geo: k.done(), scale: HULLS.carrier.scale, sun: [0, 6.27, -27, 3] };
}
function battleship(): Plan {
  const k = new Kit();
  hull(k, 88, 13.5, 3.4, '#6b767c', '#a08660', 0.5);
  k.box(8, 1.8, 40, 0, 4, 4, '#7f8a90');
  turret(k, -25, 3.8, 2, -1, 3);
  turret(k, -17, 5.4, 2, -1, 3);
  turret(k, 27, 4, 2, 1, 3);
  k.box(6, 3, 9, 0, 6.2, -7, '#8b969b');
  k.box(4.6, 4, 5, 0, 9.4, -7, '#949fa4');
  k.box(3.6, 3.4, 3.6, 0, 13, -7, '#9ca7ab');
  k.box(5.6, 0.9, 1.1, 0, 15, -7, '#535d62');
  k.tube(0.2, 0.3, 6, 0, 17.5, -5.6, '#3f484d');
  k.tube(1.9, 2.2, 5.4, 0, 7.6, 3, '#828d93');
  k.tube(1.95, 1.95, 0.5, 0, 10.5, 3, '#141618');
  k.box(4, 3, 5, 0, 6.2, 13, '#8b969b');
  k.tube(0.2, 0.3, 7, 0, 10, 11, '#3f484d');
  for (const z of [-8, -2, 4, 10, 16])
    for (const s of [-1, 1]) {
      turret(k, z, 4.3, 0.72, s, 2, s * 5.2);
    }
  return { geo: k.done(), scale: HULLS.battleship.scale };
}

/* ---------- Vehicles: front towards -z, ground at y = 0 ---------- */
function tank(green = '#59623c', dark = '#3f4630'): Plan {
  const k = new Kit();
  for (const s of [-1, 1]) {
    k.box(0.75, 0.9, 5.4, s * 1.35, 0.55, 0, '#23211d');
    for (let i = 0; i < 5; i++) k.tube(0.4, 0.4, 0.82, s * 1.35, 0.48, -2 + i, '#4a4638', 'x', 10);
  }
  k.box(2.1, 0.8, 5, 0, 0.95, 0, green);
  k.box(3.3, 0.18, 5.2, 0, 1.2, 0, dark);
  k.box(2.3, 0.35, 2, 0, 1.4, 1.2, green);
  k.tube(0.95, 1.12, 0.8, 0, 1.75, -0.2, green, 'y', 12);
  k.tube(0.42, 0.42, 0.25, 0.25, 2.25, 0.1, dark, 'y', 10);
  k.tube(0.09, 0.12, 2.8, 0, 1.8, -2.4, '#2c2f26', 'z', 8);
  return { geo: k.done(), scale: HULLS.tank.scale };
}
function truck(cab = '#59623c', bed = '#4d5536'): Plan {
  const k = new Kit(),
    cloth: Paint = (_x, y) => C(y > 2.4 ? '#8a8460' : '#6d6a4c');
  for (const s of [-1, 1])
    for (const z of [-2, 1.1, 2.3]) k.tube(0.45, 0.45, 0.35, s * 1.05, 0.45, z, '#1f1d1a', 'x', 12);
  k.box(1.9, 0.25, 6.2, 0, 0.85, 0, '#33352a');
  k.box(1.5, 0.75, 1.5, 0, 1.3, -2.4, cab);
  k.box(1.9, 1.35, 1.2, 0, 1.6, -1.15, cab);
  k.box(1.7, 0.5, 0.06, 0, 1.95, -1.77, '#152831');
  k.box(2.1, 0.7, 3.5, 0, 1.3, 1.35, bed);
  k.add(
    new THREE.CylinderGeometry(1.05, 1.05, 3.4, 14, 1, false, 0, Math.PI),
    cloth,
    new THREE.Matrix4()
      .makeRotationZ(Math.PI / 2)
      .premultiply(new THREE.Matrix4().makeRotationY(Math.PI / 2))
      .setPosition(0, 1.7, 1.35),
  );
  return { geo: k.done(), scale: HULLS.truck.scale };
}
/** An engine, armored wagons with guns, and the rails it runs on. */
function train(): Plan {
  const k = new Kit(),
    steel = '#8d979a',
    dark = '#5c666a';
  k.box(5, 0.16, 1400, 0, 0.06, 0, '#6d5c49');
  for (const s of [-1, 1]) k.box(0.14, 0.24, 1400, s * 1.15, 0.24, 0, '#8d8478');
  k.tube(1.35, 1.35, 9, 0, 2.6, -28, '#4a5256', 'z', 18);
  k.tube(0.45, 0.6, 1.5, 0, 4.5, -31.5, '#1c1f21');
  k.tube(0.6, 0.6, 0.8, 0, 4.1, -27.5, '#1c1f21');
  k.box(3.3, 1.2, 12, 0, 1.2, -27.5, dark);
  k.box(3.4, 3.2, 3.2, 0, 3.3, -22.4, steel);
  for (let i = 0; i < 4; i++) {
    const z = -13.5 + i * 13;
    k.box(3.5, 2.7, 12, 0, 2.3, z, i % 2 ? steel : '#97a08c');
    k.box(3.7, 0.25, 12.2, 0, 3.75, z, dark);
    for (const s of [-1, 1])
      for (let w = -4; w <= 4; w += 2) k.box(0.08, 0.35, 0.9, s * 1.77, 2.7, z + w, '#14181a');
    turret(k, z - 3, 3.9, 0.85, -1);
    turret(k, z + 3, 3.9, 0.85, 1);
    for (const s of [-1, 1])
      for (const w of [-4.4, -2.9, 2.9, 4.4]) k.tube(0.5, 0.5, 0.3, s * 1.2, 0.75, z + w, '#1b1d1e', 'x', 12);
  }
  return { geo: k.done(), scale: HULLS.train.scale };
}
/** Four engines and a long, pale body. */
function heavy(top = '#6c6f52', belly = '#b9bcae', cowl = '#8f2a1c', mark = 0): Plan {
  const k = new Kit(),
    t = tone(top, belly);
  k.add(
    body(
      [
        [-13.4, 0.5, 0.5],
        [-12.6, 1.15, 1.2],
        [-9, 1.35, 1.45],
        [2, 1.35, 1.45],
        [8, 0.95, 1.05, 0.2],
        [13, 0.45, 0.55, 0.5],
        [14.2, 0.15, 0.2, 0.6],
      ],
      22,
    ),
    t,
  );
  both(
    k,
    [
      [0.7, -0.4, -5, 5.6, 0.55],
      [6, 0, -4, 4.6, 0.42],
      [12, 0.5, -2.7, 3.2, 0.26],
      [17, 0.95, -1.4, 1.8, 0.12],
      [18.6, 1.1, -0.7, 0.7, 0.04],
    ],
    t,
  );
  both(
    k,
    [
      [0.2, 0.7, 9.8, 2.8, 0.2],
      [3.6, 0.8, 10.5, 1.9, 0.13],
      [5.6, 0.85, 11.2, 0.7, 0.04],
    ],
    t,
  );
  k.add(
    wing(
      [
        [0, 0.8, 8.6, 4.6, 0.2],
        [0, 3.6, 10.2, 2.9, 0.14],
        [0, 5.4, 11.6, 1.1, 0.04],
      ],
      1,
      true,
    ),
    t,
  );
  const engines = [4.4, 9.2];
  for (const s of [-1, 1])
    for (const x of engines) {
      const y = x > 5 ? 0.25 : -0.1;
      k.add(
        body(
          [
            [-7, 0.8, 0.8, y],
            [-4.5, 0.85, 0.85, y],
            [-1.5, 0.4, 0.45, y],
            [0, 0.1, 0.1, y],
          ],
          14,
          s * x,
        ),
        t,
      );
      lathe(s * x, y, -7.1, 0.9, 1.2, k, cowl);
      k.tube(0.7, 0.7, 0.05, s * x, y, -7.72, '#0f1214', 'z');
    }
  for (const [y, z] of [
    [1.35, -6.5],
    [1.35, 3.5],
    [0.55, 13.6],
  ])
    k.add(new THREE.SphereGeometry(0.8, 14, 8), '#152831', at(0, y, z));
  k.add(new THREE.SphereGeometry(1.05, 16, 10), '#152831', at(0, 0.1, -12.6));
  return {
    geo: k.done(),
    props: engines.flatMap((x) => [-x, x]).map((x): Quad => [x, Math.abs(x) > 5 ? 0.25 : -0.1, -7.85, 2]),
    decal: [
      [13, -1, 1.25, mark],
      [-13, -1, 1.25, mark],
      [0, 6, 1, mark],
    ],
    span: 37.5,
    scale: 1.15,
  };
}
const at = (x: number, y: number, z: number) => new THREE.Matrix4().setPosition(x, y, z);

/* ---------- Materials ---------- */
/* Insignia, panel lines, oil and exhaust are drawn in model space, so they stay sharp at any size */
function paint(decal: Quad[], env: number, flash: { value: number }) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.18,
    envMapIntensity: env,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uDec = {
      value: Array.from({ length: 3 }, (_, i) => new THREE.Vector4(...(decal[i] ?? [0, 0, 0, 0]))),
    };
    s.uniforms.uHitF = flash;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO;varying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vUp=normal.y;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vO;varying float vUp;uniform vec4 uDec[3];uniform float uHitF;
float h2(vec2 p){p=fract(p*vec2(.3183,.3678)+.1);p*=17.;return fract(p.x*p.y*(p.x+p.y));}
float v2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float star5(vec2 p,float r){const vec2 k1=vec2(.809016994,-.587785252),k2=vec2(-.809016994,-.587785252);p.x=abs(p.x);p-=2.*max(dot(k1,p),0.)*k1;p-=2.*max(dot(k2,p),0.)*k2;p.x=abs(p.x);p.y-=r;vec2 ba=.382*vec2(-k1.y,k1.x)-vec2(0,1);float h=clamp(dot(p,ba)/dot(ba,ba),0.,r);return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y);}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
 vec2 g=vO.xz;float n=v2(g*1.3)*.6+v2(g*5.)*.4;float top=smoothstep(.35,.6,vUp);
 vec2 ln=abs(fract(g*vec2(1.1,.95)+.5)-.5)/vec2(1.1,.95);float px=max(fwidth(g.x),fwidth(g.y));float line=1.-smoothstep(.012+px*.3,.03+px,min(ln.x,ln.y));
 diffuseColor.rgb*=(.86+.26*n)*(1.-.24*line*step(px,.09));
 for(int i=0;i<3;i++){vec4 d=uDec[i];if(d.z<=0.)continue;vec2 q=(g-d.xy)/d.z;float r=length(q),aa=max(fwidth(r),.001);
  if(d.w<.5){diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.85,.8),smoothstep(1.12+aa,1.12-aa,r)*top);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.025,.02),smoothstep(1.+aa,1.-aa,r)*top);}
  else if(d.w>1.5){/* A straight black cross with white edges, as on German wings */
   vec2 p=abs(q);if(p.y>p.x)p=p.yx;float edge=max(p.x-1.,p.y-.34),core=max(p.x-1.,p.y-.2);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86),smoothstep(aa,-aa,edge)*top);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.015),smoothstep(aa,-aa,core)*top);}
  else{float bar=max(abs(q.x)-1.95,abs(q.y)-.27),blue=min(r-1.13,bar-.13);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.035,.11),smoothstep(aa,-aa,blue)*top);
   float w=min(star5(vec2(q.x,-q.y),1.),max(bar,1.-r));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92),smoothstep(aa,-aa,w)*top);}}
 diffuseColor.rgb*=1.-.4*smoothstep(.35,.0,abs(abs(g.x)-.62))*smoothstep(-3.4,-2.6,g.y)*smoothstep(1.6,-2.6,g.y)*(.5+n);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.8,.6),uHitF*.22);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(.5,.26,.12)*uHitF;',
      );
  };
  return m;
}
const propMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  uniforms: { uT: { value: 0 } },
  vertexShader:
    'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 vP;uniform float uT;void main(){float r=length(vP),a=atan(vP.y,vP.x);float b=pow(.5+.5*cos(a*3.-uT*23.),7.);float e=smoothstep(1.,.965,r);vec3 c=mix(vec3(.08,.09,.1),vec3(.95,.72,.15),smoothstep(.86,.89,r));gl_FragColor=vec4(c*(1.+b),e*(.2+.42*b)*smoothstep(.08,.16,r));}`,
});
const propGeo = new THREE.CircleGeometry(1, 40);
export const spin = (t: number) => {
  propMat.uniforms.uT.value = t;
};

type Plans = Record<ModelName, Plan>;
const drawPlans = (): Plans => ({
  player: corsair(),
  zero: zero('#c3c9ae'),
  green: zero('#4c6644', '#1b2026', '#e2a52a'),
  ace: zero('#2f4a3c', '#b3261c', '#e2a52a'),
  bomber: bomber(),
  flyingboat: flyingboat(),
  destroyer: destroyer(),
  carrier: carrier(),
  battleship: battleship(),
  heavy: heavy(),
  tank: tank(),
  truck: truck(),
  train: train(),
  messerschmitt: messerschmitt('#6d7a78'),
  yellownose: messerschmitt('#4b5a4c', '#e3b21f'),
  focke: focke(),
  heinkel: heinkel(),
  condor: heavy('#4d5a5c', '#a3b2ba', '#23292c', 2),
  panzer: tank('#6f6a4e', '#4f4c3c'),
  lorry: truck('#5b6163', '#4c5153'),
});

export interface Model {
  /** Placed and turned in the world. */
  root: THREE.Group;
  /** Leans to the side inside `root`. */
  inner: THREE.Group;
  /** How brightly an aircraft flashes after a hit. */
  flash?: { value: number };
  /** The material of a ship. */
  hull?: THREE.MeshStandardMaterial;
}
export interface Silhouette {
  size: number;
  material: THREE.Material;
}

/** Builds every model once, and hands out copies. */
export class ModelShop {
  private readonly plans = drawPlans();
  private readonly shipPaint = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.75,
    metalness: 0.1,
  });

  make(name: ModelName): Model {
    const { geo, scale, props, decal, sun } = this.plans[name];
    const root = new THREE.Group(),
      inner = new THREE.Group();
    root.rotation.order = 'YXZ';
    root.add(inner);
    inner.scale.setScalar(scale);
    if (props) {
      const flash = { value: 0 };
      inner.add(new THREE.Mesh(geo, paint(decal ?? [], 0.8, flash)));
      for (const [x, y, z, radius] of props) {
        const propeller = new THREE.Mesh(propGeo, propMat);
        propeller.position.set(x, y, z);
        propeller.scale.setScalar(radius);
        inner.add(propeller);
      }
      return { root, inner, flash };
    }
    const hull = this.shipPaint.clone();
    inner.add(new THREE.Mesh(geo, hull));
    if (sun) {
      const [x, y, z, radius] = sun;
      const disc = new THREE.CircleGeometry(radius, 32).rotateX(-Math.PI / 2);
      const mark = new THREE.Mesh(disc, new THREE.MeshStandardMaterial({ color: '#a8140f', roughness: 0.8 }));
      mark.position.set(x, y, z);
      inner.add(mark);
    }
    return { root, inner, hull };
  }

  /** Aircraft seen from above, used as soft shadows on the sea and land. */
  silhouettes(renderer: THREE.WebGLRenderer): Map<ModelName, Silhouette> {
    const found = new Map<ModelName, Silhouette>();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200),
      scene = new THREE.Scene();
    camera.position.set(0, 100, 0);
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const color = renderer.getClearColor(new THREE.Color()),
      alpha = renderer.getClearAlpha();
    renderer.setClearColor(0, 0);
    for (const [name, { geo, span, scale }] of Object.entries(this.plans) as [ModelName, Plan][]) {
      if (!span) continue;
      const half = span * 0.56;
      Object.assign(camera, { left: -half, right: half, top: half, bottom: -half });
      camera.updateProjectionMatrix();
      const mesh = new THREE.Mesh(geo, white);
      const target = new THREE.WebGLRenderTarget(128, 128, {
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      });
      scene.add(mesh);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      scene.remove(mesh);
      found.set(name, { size: half * 2 * scale, material: shadowMaterial(target.texture) });
    }
    renderer.setRenderTarget(null);
    renderer.setClearColor(color, alpha);
    return found;
  }
}

const shadowMaterial = (texture: THREE.Texture) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -40,
    uniforms: { t: { value: texture }, k: { value: 0.5 } },
    vertexShader:
      'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      'varying vec2 vUv;uniform sampler2D t;uniform float k;void main(){float a=texture2D(t,vUv,2.2).r*.6+texture2D(t,vUv,3.4).r*.4;gl_FragColor=vec4(0.,.01,.03,a*k);}',
  });
