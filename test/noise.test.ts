import { expect, test } from 'vitest';
import { layered, perlin, ridged } from '../src/land/noise';

test('noise is zero at whole-number points and varies smoothly between them', () => {
  expect(perlin(3, 7, 2)).toBeCloseTo(0);
  expect(perlin(3.4, 7.3, 2.6)).not.toBeCloseTo(0);
  for (let x = 0; x < 5; x += 0.01)
    expect(Math.abs(perlin(x + 0.01, 0.4, 0.7) - perlin(x, 0.4, 0.7))).toBeLessThan(0.05);
});

test('layers of noise match the version released before the move to TypeScript', () => {
  expect(perlin(1.3, 2.7, 0.4)).toBeCloseTo(0.3407457, 6);
  expect(layered(1.3, 2.7, 0.4)).toBeCloseTo(0.1676166, 6);
  expect(ridged(1.3, 2.7, 0.4)).toBeCloseTo(0.1631796, 6);
});
