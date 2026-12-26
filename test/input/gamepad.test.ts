import { expect, test } from 'vitest';
import { GamepadReader } from '../../src/input/gamepad';

const pad = (axes: number[], ...pressed: number[]) => ({
  axes,
  buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })),
});

test('a gamepad steers and ignores small stick movements', () => {
  const reader = new GamepadReader();
  expect(reader.read(pad([0.5, -0.8]))).toMatchObject({ x: 0.5, y: 0.8 });
  expect(reader.read(pad([0.1, -0.15]))).toMatchObject({ x: 0, y: 0 });
  expect(reader.read(pad([0, 0], 7)).fire).toBe(true);
});

test('gamepad buttons act once per press', () => {
  const reader = new GamepadReader();
  expect(reader.read(pad([0, 0], 1)).actions).toEqual(['roll']);
  expect(reader.read(pad([0, 0], 1)).actions).toEqual([]);
  expect(reader.read(pad([0, 0])).actions).toEqual([]);
  expect(reader.read(pad([0, 0], 1, 2, 9)).actions).toEqual(['roll', 'bomb', 'pause']);
});
