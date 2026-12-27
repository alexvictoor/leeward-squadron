import { expect, test } from 'vitest';
import { coastHeight } from '../src/land/coast';

/** Places along the flight. */
const along = Array.from({ length: 300 }, (_, i) => -i * 37);

test('a coast has deep water on one side, then a beach, then higher ground, all along the flight', () => {
  const coast = { shore: 80, cliffs: 1 };
  for (const y of along) {
    expect(coastHeight(coast, -60, y)).toBeLessThan(-3);
    expect(coastHeight(coast, 0, y)).toBeLessThan(-1);
    const profile = Array.from({ length: 200 }, (_, x) => coastHeight(coast, x, y));
    const beach = profile.filter((h) => h > 0 && h < 3).length;
    expect(beach).toBeGreaterThan(12);
    expect(profile[199]).toBeGreaterThan(3);
  }
});
