/* Islands are grids of heights, where 0 is the waterline and 1 about the height of the tallest peak. */
import { smooth } from '../math';
import { layered, perlin, ridged } from './noise';

export type IslandKind = 'volcano';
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
};

export function createIsland(kind: IslandKind, seed: number, size: number, _raindrops: number): Island {
  const heights = new Float32Array(size * size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i / (size - 1)) * 2 - 1;
      const y = (j / (size - 1)) * 2 - 1;
      heights[j * size + i] = SHAPES[kind](x, y, seed);
    }
  return { kind, size, heights };
}
