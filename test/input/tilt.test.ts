import { expect, test } from 'vitest';
import { Tilt } from '../../src/input/tilt';

const DEG = Math.PI / 180;

/** What the motion sensor reports when the phone is held turned by `angle`, leaning right by `lean` and tipped back by `pitch`. */
function pose(lean: number, pitch: number, angle = 0) {
  const right = -Math.sin(lean * DEG),
    level = Math.cos(lean * DEG);
  const top = level * Math.sin(pitch * DEG),
    face = level * Math.cos(pitch * DEG);
  const cos = Math.cos(angle * DEG),
    sin = Math.sin(angle * DEG);
  const x = right * cos + top * sin,
    y = top * cos - right * sin;
  return { beta: Math.asin(y) / DEG, gamma: Math.atan2(-x, face) / DEG };
}

/** Hold a pose for half a second and see how far it steers, from -1 to 1. */
function hold(tilt: Tilt, lean: number, pitch: number, angle = 0) {
  let stick = { x: 0, y: 0 };
  for (let i = 0; i < 30; i++) {
    tilt.feel(pose(lean, pitch, angle), angle);
    stick = tilt.read(1 / 60) ?? stick;
  }
  return stick;
}

test('the way the phone is held at take-off is the centre', () => {
  const tilt = new Tilt();
  expect(hold(tilt, 3, 45)).toEqual({ x: 0, y: 0 });
  expect(hold(tilt, 3, 46)).toEqual({ x: 0, y: 0 });
  tilt.recenter();
  expect(hold(tilt, -10, 70)).toEqual({ x: 0, y: 0 });
  expect(hold(tilt, 3, 45).x).toBeGreaterThan(0.3);
});

test('leaning and tipping the phone steer the same way whichever way round it is held', () => {
  for (const angle of [0, 90, 180, 270]) {
    const tilt = new Tilt();
    hold(tilt, 0, 45, angle);
    expect(hold(tilt, 30, 45, angle).x, `${angle}`).toBe(1);
    expect(hold(tilt, -12, 45, angle).x, `${angle}`).toBeCloseTo(-10.8 / 22, 1);
    expect(hold(tilt, 0, 65, angle).y, `${angle}`).toBe(1);
    expect(hold(tilt, 0, 20, angle).y, `${angle}`).toBe(-1);
  }
});

test('light tilt needs smaller movements', () => {
  const normal = new Tilt(),
    light = new Tilt();
  light.light = true;
  for (const tilt of [normal, light]) hold(tilt, 0, 45);
  expect(hold(light, 10, 45).x).toBeGreaterThan(hold(normal, 10, 45).x * 1.5);
});

test('tilt gives up when no motion sensor answers', () => {
  const silent = new Tilt();
  expect(silent.read(1)).toBeNull();
  expect(silent.missing).toBe(false);
  silent.read(1);
  expect(silent.missing).toBe(true);
  const working = new Tilt();
  hold(working, 0, 45);
  working.read(5);
  expect(working.missing).toBe(false);
});

test('it knows which side of the phone is up, to turn the picture', () => {
  const tilt = new Tilt();
  tilt.feel(pose(0, 45), 0);
  expect(tilt.side).toBeCloseTo(0);
  tilt.feel(pose(0, 60, 90), 90);
  expect(tilt.side).toBeGreaterThan(0.8);
  tilt.feel(pose(0, 60, 270), 270);
  expect(tilt.side).toBeLessThan(-0.8);
});
