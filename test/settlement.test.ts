import { expect, test } from 'vitest';
import { buildingsIn, LANES, riverSide, ROW } from '../src/land/settlement';

const LANDS = ['fields', 'town'] as const;
const rows = Array.from({ length: 120 }, (_, i) => i - 60);

test('buildings always stand in the same places, off the roads and out of the river', () => {
  for (const land of LANDS) {
    const all = rows.flatMap((row) => buildingsIn(land, row));
    expect(all.length).toBeGreaterThan(100);
    expect(rows.flatMap((row) => buildingsIn(land, row))).toEqual(all);
    for (const { x, y, width, depth } of all) {
      const reach = Math.max(width, depth) / 2;
      /* Tanks are 7.5 wide */
      for (const lane of LANES[land]) expect(Math.abs(x - lane) - reach).toBeGreaterThan(3.7);
      if (land === 'town') expect(riverSide(x, y)).toBeGreaterThan(reach);
    }
  }
  expect(buildingsIn('fields', 3).every(({ y }) => y >= 3 * ROW && y < 4 * ROW)).toBe(true);
});
