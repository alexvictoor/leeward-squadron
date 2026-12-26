import { expect, test } from 'vitest';
import { cross, dive, headOn, heavy, overtake } from '../../src/game/paths';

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

test('crossing: from one side to the other, closest in the middle', () => {
  const path = cross(1, -20, 5.4);
  near(path(0), [210, 14, -330]);
  near(path(2.7), [0, -9, -152.5]);
  near(path(5.4), [-210, 6, -260]);
  expect(path(5.5)).toBeNull();
});

test('overtaking: over the player from behind, round, and back at the player', () => {
  const path = overtake(0, 1, -20);
  near(path(0), [0, -11, 34]);
  near(path(2.4), [0, -20, -300]);
  near(path(2.9), [24, -10, -324]);
  near(path(3.4), [48, -20, -300]);
  near(path(6.5), [1.5, -20, 34.219]);
  expect(path(6.7)).toBeNull();
  expect(overtake(0, 1, -20, 2)(6.7)).not.toBeNull();
});

test('diving: past the player from behind, weaving just ahead, then up and away', () => {
  const path = dive(0, -20, 74, 6.5, 0);
  near(path(0), [0, 6, 36]);
  near(path(3), [-7.348, -22.465, -72.778]);
  near(path(8), [-7.072, 40.932, -133.999]);
  expect(path(9)).toBeNull();
});

test('bombers: slow, straight ahead for a while, then up and away', () => {
  const path = heavy(0, -20, 12);
  near(path(0), [0, -20, -455]);
  near(path(6), [1.693, -23.486, -126.49]);
  near(path(14), [7.884, 34.534, -175.001]);
  expect(path(15.3)).toBeNull();
});
