import { describe, expect, test } from 'vitest';
import { Archipelago } from '../src/land/archipelago';
import { coastHeight } from '../src/land/coast';
import { createIsland } from '../src/land/island';
import { seeded } from '../src/math';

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

test('cliffs rise steeply behind the beach, and a coast without cliffs stays low', () => {
  const steepest = (cliffs: number) =>
    Math.max(
      ...along.flatMap((y) =>
        Array.from({ length: 160 }, (_, i) => {
          const x = 60 + i;
          return coastHeight({ shore: 80, cliffs }, x + 1, y) - coastHeight({ shore: 80, cliffs }, x, y);
        }),
      ),
    );
  expect(steepest(1)).toBeGreaterThan(5);
  expect(steepest(0)).toBeLessThan(1);
  const highest = Math.max(...along.map((y) => coastHeight({ shore: 80, cliffs: 0 }, 200, y)));
  expect(highest).toBeLessThan(18);
});

test('the coast comes towards the player at the speed of the flight, on the side the mission asks for', () => {
  const land = new Archipelago([createIsland('volcano', 1.3, 32, 0)], seeded(3));
  for (const shore of [80, -80]) {
    const mission = { kinds: [], gap: [0, 0], coast: { shore, cliffs: 1 } } as const;
    land.arrange(mission);
    land.clear();
    land.next = Infinity;
    const side = Math.sign(shore);
    expect(land.groundAt(side * 190, -300)).toBeGreaterThan(3);
    expect(land.groundAt(side * -100, -300)).toBe(-1);
    const ahead = land.groundAt(side * 190, -300);
    land.update(1, 80, mission);
    expect(land.groundAt(side * 190, -220)).toBeCloseTo(ahead, 6);
  }
});

describe('cliffs', () => {
  const coast = { shore: 48, cliffs: 1 };
  /** How far to the side the ground first reaches a height. */
  const reaches = (height: number, y: number) => {
    for (let x = 0; x < 200; x += 0.25) if (coastHeight(coast, x, y) >= height) return x;
    return NaN;
  };
  const close = Array.from({ length: 1200 }, (_, i) => -i * 5);

  test('the edge rises and falls, and valleys come down to the beach', () => {
    /* Within about ten seconds of flight, anywhere */
    for (let from = 0; from + 160 < close.length; from += 80) {
      const edge = close.slice(from, from + 160).map((y) => coastHeight(coast, reaches(4, y) + 22, y));
      expect(Math.max(...edge)).toBeGreaterThan(28);
      expect(Math.min(...edge)).toBeLessThan(18);
    }
  });

  const share = (list: number[], test: (n: number) => boolean) => list.filter(test).length / list.length;

  test('a wall is steep in some places, and broken into slopes in others', () => {
    const widths = close.filter((y) => reaches(24, y) < 90).map((y) => reaches(24, y) - reaches(6, y));
    expect(share(widths, (n) => n < 5)).toBeGreaterThan(0.2);
    expect(share(widths, (n) => n > 9)).toBeGreaterThan(0.1);
  });

  test('the foot and the top of a wall do not follow the same line', () => {
    const high = close.filter((y) => reaches(24, y) < 90);
    const jumps = high.map((y) => {
      const lean = (at: number) => reaches(20, at) - reaches(8, at);
      return Math.abs(lean(y) - lean(y - 8));
    });
    expect(share(jumps, (n) => n > 1)).toBeGreaterThan(0.3);
  });

  test('no cliff stands where the player can fly', () => {
    for (const y of close) expect(coastHeight({ shore: 42, cliffs: 1 }, 36, y)).toBeLessThan(6);
  });
});
