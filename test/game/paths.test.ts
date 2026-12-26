import { expect, test } from 'vitest';
import { headOn } from '../../src/game/paths';

/* Places taken from the version released before the move to TypeScript. */
const near = (place: ReturnType<ReturnType<typeof headOn>>, expected: number[]) =>
  expected.forEach((v, i) => expect(place![i]).toBeCloseTo(v, 1));

test('head-on: straight at the player from the horizon, and past', () => {
  const path = headOn(5, -20, 4, 110);
  near(path(0), [5, -18.4, -460]);
  near(path(2), [5.564, -20.942, -240]);
  near(path(4.4), [6.246, -19.796, 24]);
  expect(path(4.6)).toBeNull();
});
