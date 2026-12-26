import { expect, test } from 'vitest';
import { perlin } from '../src/land/noise';

test('noise is zero at whole-number points and varies smoothly between them', () => {
  expect(perlin(3, 7, 2)).toBeCloseTo(0);
  expect(perlin(3.4, 7.3, 2.6)).not.toBeCloseTo(0);
  for (let x = 0; x < 5; x += 0.01) expect(Math.abs(perlin(x + 0.01, 0.4, 0.7) - perlin(x, 0.4, 0.7))).toBeLessThan(0.05);
});
