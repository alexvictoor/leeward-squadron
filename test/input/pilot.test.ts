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

test('the mouse position sets where the aircraft goes', () => {
  const pilot = new Pilot(area);
  pilot.pointAt(0.5, 0.5);
  expect(pilot.target).toEqual({ x: 0, y: -17 });
  /* The edge of the flying area is reached before the edge of the picture */
  pilot.pointAt(0.95, 0.05);
  expect(pilot.target).toEqual({ x: 36, y: 12 });
  expect(pilot.command(plane())).toMatchObject({ x: 1, y: 1 });
  expect(pilot.command(plane(36, 12))).toMatchObject({ x: 0, y: 0 });
  pilot.press('ArrowLeft');
  expect(pilot.command(plane())).toMatchObject({ x: -1, y: 0 });
});

test('dragging a finger moves the aircraft by the same distance on every screen shape', () => {
  const pilot = new Pilot(area);
  pilot.grab(plane(5, -20));
  /* A tenth of the shorter side of the screen */
  pilot.drag(39, -39, 390);
  expect(pilot.target.x).toBeCloseTo(5 + 8.8);
  expect(pilot.target.y).toBeCloseTo(-20 + 8.8);
  pilot.drag(9999, 9999, 390);
  expect(pilot.target).toEqual({ x: 36, y: -46 });
});

test('pitch can be inverted for keys, mouse and dragging', () => {
  const pilot = new Pilot(area);
  pilot.inverted = true;
  pilot.press('ArrowUp');
  expect(pilot.command(plane()).y).toBe(-1);
  pilot.pointAt(0.5, 0);
  expect(pilot.target.y).toBe(-46);
  pilot.grab(plane(0, -20));
  pilot.drag(0, -39, 390);
  expect(pilot.target.y).toBeCloseTo(-28.8);
});

test('guns fire on Space or a mouse button, and by themselves on a phone', () => {
  const pilot = holding('Space');
  expect(pilot.command(plane()).fire).toBe(true);
  pilot.release('Space');
  expect(pilot.command(plane()).fire).toBe(false);
  pilot.trigger = true;
  expect(pilot.command(plane()).fire).toBe(true);
  pilot.letGo();
  expect(pilot.command(plane()).fire).toBe(false);
  pilot.grab(plane());
  expect(pilot.command(plane()).fire).toBe(true);
});

test('moving the stick of a gamepad takes over until something else is used', () => {
  const pilot = new Pilot(area);
  pilot.pointAt(1, 1);
  expect(pilot.command(plane(), { x: 0, y: 0, fire: true })).toMatchObject({ x: 1, fire: true });
  expect(pilot.command(plane(), { x: -0.5, y: 0.7, fire: false })).toMatchObject({ x: -0.5, y: 0.7 });
  expect(pilot.command(plane(), { x: 0, y: 0, fire: false })).toMatchObject({ x: 0, y: 0 });
  pilot.inverted = true;
  expect(pilot.command(plane(), { x: 0, y: 0.7, fire: false }).y).toBe(-0.7);
});

test('tilting moves the aircraft across the whole flying area, and pitch can be inverted', () => {
  const pilot = new Pilot(area);
  const settle = (x: number, y: number) => {
    for (let i = 0; i < 60; i++) pilot.tilt({ x, y }, 1 / 60);
    return pilot.target;
  };
  pilot.steering = 'tilt';
  expect(settle(1, 1).x).toBeCloseTo(36);
  expect(settle(1, 1).y).toBeCloseTo(12);
  expect(settle(0, 0).y).toBeCloseTo(-20);
  expect(settle(0, -1).y).toBeCloseTo(-46);
  expect(pilot.command(plane()).fire).toBe(true);
  pilot.inverted = true;
  expect(settle(0, -1).y).toBeCloseTo(12);
});
