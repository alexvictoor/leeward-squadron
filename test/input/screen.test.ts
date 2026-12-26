import { expect, test } from 'vitest';
import { pictureTurn } from '../../src/input/screen';

const upright = { touch: true, want: 'landscape', width: 390, height: 780, angle: 0, side: 0, turn: 0 } as const;

test('the picture is turned only when a touch device has the wrong shape for the chosen direction', () => {
  expect(pictureTurn(upright)).toBe(90);
  expect(pictureTurn({ ...upright, want: 'portrait' })).toBe(0);
  expect(pictureTurn({ ...upright, want: 'auto' })).toBe(0);
  expect(pictureTurn({ ...upright, touch: false })).toBe(0);
  expect(pictureTurn({ ...upright, width: 780, height: 390, angle: 90 })).toBe(0);
});
