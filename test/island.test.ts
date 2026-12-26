import { expect, test } from 'vitest';
import { createIsland, heightAt, ISLAND_KINDS } from '../src/land/island';

test('the same seed always gives the same island, and another seed gives another one', () => {
  const island = createIsland('volcano', 1.3, 64, 500);
  expect(createIsland('volcano', 1.3, 64, 500).heights).toEqual(island.heights);
  expect(createIsland('volcano', 4.1, 64, 500).heights).not.toEqual(island.heights);
});

test('every kind of island ends in deep water before the edge of its map', () => {
  for (const kind of ISLAND_KINDS) {
    const { size, heights } = createIsland(kind, 2.2, 64, 0);
    for (let i = 0; i < size; i++)
      for (const edge of [i, (size - 1) * size + i, i * size, i * size + size - 1]) expect(heights[edge]).toBe(-0.5);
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
  const x = (30 / 63) * 2 - 1, y = (31 / 63) * 2 - 1, cell = 2 / 63;
  expect(heightAt(island, x, y)).toBeCloseTo(at(30, 31), 5);
  expect(heightAt(island, x + cell / 2, y)).toBeCloseTo((at(30, 31) + at(31, 31)) / 2, 5);
});

test('atolls stay low, with a lagoon in the middle, however much it rains', () => {
  const atoll = createIsland('atoll', 5.5, 96, 5000);
  expect(atoll.heights).toEqual(createIsland('atoll', 5.5, 96, 0).heights);
  expect(atoll.heights.reduce((a, b) => Math.max(a, b))).toBeLessThan(0.1);
  expect(heightAt(atoll, 0, 0)).toBeLessThan(0);
});
