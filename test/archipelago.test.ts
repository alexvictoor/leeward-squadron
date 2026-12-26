import { expect, test } from 'vitest';
import { Archipelago } from '../src/land/archipelago';
import { createIsland, heightAt } from '../src/land/island';
import { seeded } from '../src/math';

const volcano = createIsland('volcano', 1.3, 64, 0);
const range = createIsland('range', 2.2, 64, 0);
const atoll = createIsland('atoll', 5.5, 64, 0);
const mountains = { kinds: ['volcano', 'range'] as const, gap: [0, 90] as const };
const create = (seed = 5) => new Archipelago([volcano, range, atoll], seeded(seed));

test('there is open sea where there is no island', () => {
  expect(create().groundAt(0, -200)).toBeLessThan(0);
});
