import { expect, test } from 'vitest';
import { createIsland, heightAt, ISLAND_KINDS, type IslandKind } from '../src/land/island';

test('the same seed always gives the same island, and another seed gives another one', () => {
  const island = createIsland('volcano', 1.3, 64, 500);
  expect(createIsland('volcano', 1.3, 64, 500).heights).toEqual(island.heights);
  expect(createIsland('volcano', 4.1, 64, 500).heights).not.toEqual(island.heights);
});

test('every kind of island ends in deep water before the edge of its map', () => {
  for (const kind of ISLAND_KINDS) {
    const { size, heights } = createIsland(kind, 2.2, 64, 0);
    for (let i = 0; i < size; i++)
      for (const edge of [i, (size - 1) * size + i, i * size, i * size + size - 1])
        expect(heights[edge]).toBe(-0.5);
  }
});

test('rain moves soil and cuts into the land without raising the highest peak', () => {
  const dry = createIsland('range', 2.2, 96, 0).heights;
  const wet = createIsland('range', 2.2, 96, 4000).heights;
  const highest = (h: Float32Array) => h.reduce((a, b) => Math.max(a, b));
  const lowered = wet.filter((h, i) => h < dry[i] - 0.01).length;
  expect(highest(wet)).toBeLessThanOrEqual(highest(dry));
  expect(lowered).toBeGreaterThan(200);
});

test('height between two grid points is a blend of both', () => {
  const island = createIsland('volcano', 1.3, 64, 0);
  const at = (i: number, j: number) => island.heights[j * 64 + i];
  const x = (30 / 63) * 2 - 1,
    y = (31 / 63) * 2 - 1,
    cell = 2 / 63;
  expect(heightAt(island, x, y)).toBeCloseTo(at(30, 31), 5);
  expect(heightAt(island, x + cell / 2, y)).toBeCloseTo((at(30, 31) + at(31, 31)) / 2, 5);
});

test('atolls stay low, with a lagoon in the middle, however much it rains', () => {
  const atoll = createIsland('atoll', 5.5, 96, 5000);
  expect(atoll.heights).toEqual(createIsland('atoll', 5.5, 96, 0).heights);
  expect(atoll.heights.reduce((a, b) => Math.max(a, b))).toBeLessThan(0.1);
  expect(heightAt(atoll, 0, 0)).toBeLessThan(0);
});

/* Heights at three points, taken from the released JavaScript version at full detail. */
test.each([
  ['volcano', 1.3, 0.97472, 0.49024, 0.21481],
  ['volcano', 4.1, 0.9028, 0.35096, 0.25758],
  ['range', 2.2, 0.368, 0.23375, 0.0986],
  ['range', 7.7, 0.26254, 0.17507, 0.25829],
  ['twin', 3.4, 0.19962, -0.15621, 0.41473],
  ['twin', 9.2, 0.38331, -0.1266, 0.37729],
  ['atoll', 5.5, -0.075, -0.01482, 0.07],
  ['atoll', 1.9, -0.075, -0.0601, 0.00072],
  ['islets', 6.6, 0.34661, 0.30354, 0.11146],
  ['islets', 2.8, -0.06998, 0.44067, 0.18015],
] as const)('%s %d is the same island as before the move to TypeScript', (kind, seed, middle, east, west) => {
  const island = createIsland(kind, seed, 256, 34000);
  expect(heightAt(island, 0, 0)).toBeCloseTo(middle, 2);
  expect(heightAt(island, 0.3, -0.2)).toBeCloseTo(east, 2);
  expect(heightAt(island, -0.45, 0.1)).toBeCloseTo(west, 2);
});

/** Share of the land that lies between two heights, where 1 is the highest point. */
const share = (kind: IslandKind, from: number, to: number) => {
  const { heights } = createIsland(kind, 8.1, 96, 0);
  const top = heights.reduce((a, b) => Math.max(a, b)),
    land = heights.filter((h) => h > 0.02);
  return land.filter((h) => h / top >= from && h / top <= to).length / land.length;
};

test('a table mountain is mostly flat top, with steep sides', () => {
  expect(share('mesa', 0.75, 1)).toBeGreaterThan(0.4);
  expect(share('mesa', 0.3, 0.6)).toBeLessThan(0.2);
});

test('towers of rock rise out of low ground', () => {
  expect(share('towers', 0, 0.3)).toBeGreaterThan(0.45);
  expect(share('towers', 0.5, 1)).toBeGreaterThan(0.12);
});

test('sharp peaks reach higher than a mountain range, and little of them is near the top', () => {
  const highest = (kind: IslandKind) =>
    createIsland(kind, 8.1, 96, 0).heights.reduce((a, b) => Math.max(a, b));
  expect(highest('peaks')).toBeGreaterThan(highest('range') * 1.15);
  expect(share('peaks', 0.8, 1)).toBeLessThan(0.05);
});

test('dunes are low ridges with one gentle and one steep side', () => {
  const dunes = createIsland('dunes', 8.1, 128, 5000);
  const steps = { up: 0, down: 0 };
  let highest = 0;
  for (let x = -0.4; x <= 0.4; x += 0.1)
    for (let y = -0.5; y < 0.5; y += 0.01) {
      const here = heightAt(dunes, x, y),
        next = heightAt(dunes, x, y + 0.01);
      highest = Math.max(highest, here);
      if (next > here) steps.up++;
      else steps.down++;
    }
  expect(highest).toBeGreaterThan(0.2);
  expect(highest).toBeLessThan(0.5);
  expect(steps.up).toBeGreaterThan(steps.down * 1.6);
});
