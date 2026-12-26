import { expect, test } from 'vitest';
import type { Area, Plane } from '../../src/game/state';
import { Pilot } from '../../src/input/pilot';

const area: Area = { portrait: false, X: 36, LOW: -46, HIGH: 12 };
const plane = (x = 0, y = -20): Plane => ({ x, y, vx: 0, vy: 0 });
const holding = (...keys: string[]) => {
  const pilot = new Pilot(area);
  keys.forEach((key) => pilot.press(key));
  return pilot;
};

test('arrows and WASD steer, and diagonals are not faster', () => {
  expect(holding('ArrowRight').command(plane())).toMatchObject({ x: 1, y: 0 });
  expect(holding('KeyW').command(plane())).toMatchObject({ x: 0, y: 1 });
  expect(holding('KeyA', 'KeyD').command(plane())).toMatchObject({ x: 0 });
  const { x, y } = holding('ArrowLeft', 'ArrowDown').command(plane());
  expect(Math.hypot(x, y)).toBeLessThan(1.2);
  expect(x).toBeLessThan(-0.7);
  const released = holding('ArrowRight');
  released.release('ArrowRight');
  expect(released.command(plane())).toMatchObject({ x: 0, y: 0 });
});
