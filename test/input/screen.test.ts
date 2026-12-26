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

test('the picture is turned so that its top is up', () => {
  /* The window has been turned by the system, so turn back to the natural top of the phone */
  const lying = { ...upright, want: 'portrait', width: 780, height: 390 } as const;
  expect(pictureTurn({ ...lying, angle: 90 })).toBe(-90);
  expect(pictureTurn({ ...lying, angle: 270 })).toBe(90);
  /* The phone itself lies on one side */
  expect(pictureTurn({ ...upright, side: 0.8 })).toBe(90);
  expect(pictureTurn({ ...upright, side: -0.8 })).toBe(-90);
  expect(pictureTurn({ ...upright, angle: 180, side: 0.8 })).toBe(-90);
  /* Held nearly flat, it stays as it was */
  expect(pictureTurn({ ...upright, turn: -90, side: 0.1 })).toBe(-90);
});
