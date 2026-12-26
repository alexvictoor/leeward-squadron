/* Islands are grids of heights, where 0 is the waterline and 1 about the height of the tallest peak. */
import { lerp, smooth } from '../math';
import { layered, perlin, ridged } from './noise';

export const ISLAND_KINDS = ['volcano', 'range', 'twin', 'atoll', 'islets'] as const;
export type IslandKind = (typeof ISLAND_KINDS)[number];
const DEEP = -0.5;

export interface Island {
  kind: IslandKind;
  /** Points along each side of the grid. */
  size: number;
  heights: Float32Array;
}

/* Each shape gives a height for x and y from -1 to 1. Negative heights are under water. `s` is the seed. */
type Shape = (x: number, y: number, s: number) => number;
const SHAPES: Record<IslandKind, Shape> = {
  volcano(x, y, s) {
    const wobble = layered(x * 2.2 + s, y * 2.2, s, 4) * 0.34;
    const r = Math.hypot(x, y) + wobble;
    const angle = Math.atan2(y, x);
    const inland = 1 - r / 0.8;
    if (inland < 0) return inland * 0.9;
    const cone = Math.pow(inland, 1.75);
    const gully = 1 - 0.3 * Math.abs(perlin(Math.cos(angle) * 4 + s, Math.sin(angle) * 4, r * 1.5)) * (1 - inland) * 2.4;
    const crater = smooth(0.17, 0.03, Math.hypot(x, y) + wobble * 0.4) * 0.34;
    return 0.035 + cone * 1.15 * gully + ridged(x * 3, y * 3, s) * inland * 0.22 - crater;
  },
  range(x, y, s) {
    const wobble = layered(x * 2 + s, y * 2, s, 4);
    const r = Math.hypot(x * 0.82, y * 1.75 + Math.sin(x * 2.6 + s) * 0.42) + wobble * 0.4;
    const inland = 1 - r / 0.8;
    if (inland < 0) return inland * 0.8;
    return 0.02 + Math.pow(inland, 0.85) * ridged(x * 2.7 + s, y * 2.7, s) * 1.3;
  },
  twin(x, y, s) {
    const wobble = layered(x * 2.4 + s, y * 2.4, s, 4) * 0.36;
    const peak = (cx: number, cy: number, reach: number) => 1 - (Math.hypot(x - cx, y - cy) + wobble) / reach;
    const high = peak(-0.3, -0.16, 0.55), low = peak(0.36, 0.26, 0.42);
    const inland = Math.max(high, low);
    if (inland < 0) return inland * 0.7;
    const cones = Math.pow(Math.max(high, 0), 1.2) * 0.5 + Math.pow(Math.max(low, 0), 1.2) * 0.36;
    return 0.02 + cones + ridged(x * 3.4, y * 3.4, s) * Math.pow(inland, 0.9) * 0.72;
  },
  atoll(x, y, s) {
    const r = Math.hypot(x, y * 1.15) + layered(x * 2 + s, y * 2, s, 5) * 0.34;
    const ring = 0.13 - Math.abs(r - 0.56), gaps = perlin(x * 2.3 + s, y * 2.3, 5) * 0.12;
    const sand = Math.min((ring + gaps) * 0.55, 0.07);
    return r > 0.56 ? sand - (r > 0.75 ? (r - 0.75) * 1.6 : 0) : Math.max(sand, -0.075);
  },
  islets(x, y, s) {
    const r = Math.hypot(x, y);
    const bump = layered(x * 3.1 + s * 3, y * 3.1, s, 6) * 1.5 - 0.1 + (1 - r) * 0.16 - Math.max(0, r - 0.62) * 2;
    return bump < 0 ? bump * 0.55 : bump * 0.9 + ridged(x * 5, y * 5, s) * bump * 0.8;
  },
};

export function createIsland(kind: IslandKind, seed: number, size: number, _raindrops: number): Island {
  const heights = new Float32Array(size * size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i / (size - 1)) * 2 - 1;
      const y = (j / (size - 1)) * 2 - 1;
      const edge = smooth(0.82, 0.99, Math.max(Math.abs(x), Math.abs(y)));
      heights[j * size + i] = Math.max(lerp(SHAPES[kind](x, y, seed), DEEP, edge), DEEP);
    }
  return { kind, size, heights };
}
