/* Islands are grids of heights, where 0 is the waterline and 1 about the height of the tallest peak. */
import { clamp, lerp, seeded, smooth } from '../math';
import { layered, perlin, ridged } from './noise';

export const ISLAND_KINDS = [
  'volcano',
  'range',
  'twin',
  'atoll',
  'islets',
  'mesa',
  'towers',
  'peaks',
  'dunes',
  'stacks',
  'hills',
] as const;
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
  /* Pillars that the sea has cut off from the cliffs, on a shelf just under water */
  stacks(x, y, s) {
    const inland = 1 - (Math.hypot(x, y * 1.4) + layered(x * 2 + s, y * 2, s, 3) * 0.3) / 0.7;
    if (inland < 0) return inland * 0.8;
    const place = perlin(x * 3.6 + s, y * 3.6, s) + perlin(x * 11, y * 11, s) * 0.12;
    const pillar = smooth(0.14, 0.24, place) * smooth(0.02, 0.2, inland);
    return -0.05 + pillar * (0.6 + perlin(x * 2.3, y * 2.3 + s, 7) * 0.7);
  },
  hills(x, y, s) {
    const inland = 1 - (Math.hypot(x, y) + layered(x * 1.6 + s, y * 1.6, s, 3) * 0.35) / 0.85;
    if (inland < 0) return inland * 0.8;
    return 0.01 + smooth(0, 1, inland) * (0.8 + layered(x * 2.4, y * 2.4 + s, s, 3) * 0.7);
  },
  dunes(x, y, s) {
    const inland = 1 - (Math.hypot(x, y) + layered(x * 2 + s, y * 2, s, 3) * 0.3) / 0.85;
    if (inland < 0) return inland * 0.8;
    const across = (y + x * 0.35) * 2.3 + layered(x * 1.3 + s, y * 1.3, s, 2) * 0.9;
    const along = across - Math.floor(across);
    /* The wind pushes sand up a gentle slope, and it slides down a steep one */
    const crest = along < 0.74 ? smooth(-0.35, 0.8, along) : (1 - along) / 0.26;
    return 0.01 + smooth(0, 0.4, inland) * crest * (0.33 + perlin(x * 2.5, y * 2.5 + s, 5) * 0.2);
  },
  peaks(x, y, s) {
    const wobble = layered(x * 2.2 + s, y * 2.2, s, 4) * 0.4;
    const inland = 1 - (Math.hypot(x, y * 1.15) + wobble) / 0.85;
    if (inland < 0) return inland * 0.8;
    const crest = ridged(x * 2.3 + s, y * 2.3, s);
    return (
      0.02 + Math.pow(inland, 1.1) * (0.35 + crest * crest * 1.9) + ridged(x * 6, y * 6, s) * inland * 0.12
    );
  },
  towers(x, y, s) {
    const inland = 1 - (Math.hypot(x, y) + layered(x * 2 + s, y * 2, s, 4) * 0.4) / 0.82;
    if (inland < 0) return inland * 0.8;
    const place = perlin(x * 5.5 + s, y * 5.5, s) + perlin(x * 13, y * 13, s) * 0.16;
    const tower = smooth(0.12, 0.27, place) * smooth(0.05, 0.25, inland);
    const tall = 0.62 + perlin(x * 2.1, y * 2.1 + s, 3) * 0.6;
    return 0.03 + inland * 0.12 + tower * tall + ridged(x * 6, y * 6, s) * 0.05;
  },
  mesa(x, y, s) {
    const wobble = layered(x * 2 + s, y * 2, s, 4) * 0.3;
    const inland = 1 - (Math.hypot(x, y) + wobble) / 0.75;
    if (inland < 0) return inland * 0.8;
    const cliff = smooth(0.1, 0.2, inland + perlin(x * 9, y * 9, s) * 0.05);
    return 0.02 + inland * 0.12 + cliff * 0.62 + ridged(x * 3, y * 3, s) * inland * 0.12;
  },
  volcano(x, y, s) {
    const wobble = layered(x * 2.2 + s, y * 2.2, s, 4) * 0.34;
    const r = Math.hypot(x, y) + wobble;
    const angle = Math.atan2(y, x);
    const inland = 1 - r / 0.8;
    if (inland < 0) return inland * 0.9;
    const cone = Math.pow(inland, 1.75);
    const gully =
      1 - 0.3 * Math.abs(perlin(Math.cos(angle) * 4 + s, Math.sin(angle) * 4, r * 1.5)) * (1 - inland) * 2.4;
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
    const high = peak(-0.3, -0.16, 0.55),
      low = peak(0.36, 0.26, 0.42);
    const inland = Math.max(high, low);
    if (inland < 0) return inland * 0.7;
    const cones = Math.pow(Math.max(high, 0), 1.2) * 0.5 + Math.pow(Math.max(low, 0), 1.2) * 0.36;
    return 0.02 + cones + ridged(x * 3.4, y * 3.4, s) * Math.pow(inland, 0.9) * 0.72;
  },
  atoll(x, y, s) {
    const r = Math.hypot(x, y * 1.15) + layered(x * 2 + s, y * 2, s, 5) * 0.34;
    const ring = 0.13 - Math.abs(r - 0.56),
      gaps = perlin(x * 2.3 + s, y * 2.3, 5) * 0.12;
    const sand = Math.min((ring + gaps) * 0.55, 0.07);
    return r > 0.56 ? sand - (r > 0.75 ? (r - 0.75) * 1.6 : 0) : Math.max(sand, -0.075);
  },
  islets(x, y, s) {
    const r = Math.hypot(x, y);
    const bump =
      layered(x * 3.1 + s * 3, y * 3.1, s, 6) * 1.5 - 0.1 + (1 - r) * 0.16 - Math.max(0, r - 0.62) * 2;
    return bump < 0 ? bump * 0.55 : bump * 0.9 + ridged(x * 5, y * 5, s) * bump * 0.8;
  },
};

const LONGEST_PATH = 44;

/* Water runs downhill, digging where it is fast and dropping silt where it slows. That is what makes slopes look real. */
function erode(h: Float32Array, size: number, drops: number, seed: number) {
  const random = seeded(seed);
  for (let n = 0; n < drops; n++) {
    let x = 2 + random() * (size - 5),
      y = 2 + random() * (size - 5);
    let dx = 0,
      dy = 0,
      speed = 1,
      water = 1,
      silt = 0;
    if (h[(y | 0) * size + (x | 0)] < 0.03) continue;
    for (let i = 0; i < LONGEST_PATH; i++) {
      const X = x | 0,
        Y = y | 0,
        u = x - X,
        w = y - Y,
        o = Y * size + X;
      const a = h[o],
        b = h[o + 1],
        c = h[o + size],
        d = h[o + size + 1];
      const slopeX = (b - a) * (1 - w) + (d - c) * w;
      const slopeY = (c - a) * (1 - u) + (d - b) * u;
      const here = a * (1 - u) * (1 - w) + b * u * (1 - w) + c * (1 - u) * w + d * u * w;
      dx = dx * 0.12 - slopeX * 0.88;
      dy = dy * 0.12 - slopeY * 0.88;
      const length = Math.hypot(dx, dy);
      if (length < 1e-7) break;
      dx /= length;
      dy /= length;
      x += dx;
      y += dy;
      if (x < 2 || y < 2 || x > size - 4 || y > size - 4) break;
      const P = x | 0,
        Q = y | 0,
        f = x - P,
        g = y - Q,
        q = Q * size + P;
      const next =
        h[q] * (1 - f) * (1 - g) +
        h[q + 1] * f * (1 - g) +
        h[q + size] * (1 - f) * g +
        h[q + size + 1] * f * g;
      const climb = next - here;
      const capacity = Math.max(-climb, 0.0008) * speed * water * 5;
      let change: number;
      if (silt > capacity || climb > 0) change = climb > 0 ? Math.min(climb, silt) : (silt - capacity) * 0.3;
      else change = -Math.min((capacity - silt) * 0.3, -climb);
      silt -= change;
      h[o] += change * (1 - u) * (1 - w);
      h[o + 1] += change * u * (1 - w);
      h[o + size] += change * (1 - u) * w;
      h[o + size + 1] += change * u * w;
      speed = Math.sqrt(Math.max(0, speed * speed - climb * 9));
      water *= 0.97;
      if (next < -0.01) break;
    }
  }
}

export function createIsland(kind: IslandKind, seed: number, size: number, raindrops: number): Island {
  const heights = new Float32Array(size * size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i / (size - 1)) * 2 - 1;
      const y = (j / (size - 1)) * 2 - 1;
      const edge = smooth(0.82, 0.99, Math.max(Math.abs(x), Math.abs(y)));
      heights[j * size + i] = Math.max(lerp(SHAPES[kind](x, y, seed), DEEP, edge), DEEP);
    }
  /* Atolls are too flat for water to carve, dunes swallow it, and grass and woods protect the hills */
  if (kind !== 'atoll' && kind !== 'dunes' && kind !== 'hills')
    erode(heights, size, raindrops, seed * 1000 + 7);
  return { kind, size, heights };
}

/** Height at any point of the map, with x and y from -1 to 1. */
export function heightAt({ heights: h, size }: Island, x: number, y: number): number {
  const u = clamp((x * 0.5 + 0.5) * (size - 1), 0, size - 1.001);
  const v = clamp((y * 0.5 + 0.5) * (size - 1), 0, size - 1.001);
  const X = u | 0,
    Y = v | 0,
    o = Y * size + X;
  return lerp(lerp(h[o], h[o + 1], u - X), lerp(h[o + size], h[o + size + 1], u - X), v - Y);
}
