import { expect, test } from 'vitest';
import { SEA } from '../src/game/state';
import { buildingsIn, isTown, LANES, QUARTER, riverSide, ROW, VILLAGE } from '../src/land/settlement';
import { quietGame } from './game/helpers';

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

test('whatever stands where the player can fly is lower than the lowest flying height', () => {
  const { area } = quietGame();
  for (const land of LANDS)
    for (const { x, width, depth, height, kind } of rows.flatMap((row) => buildingsIn(land, row)))
      /* Half a wingspan of room */
      if (Math.abs(x) - Math.max(width, depth) / 2 < area.X + 4)
        expect(height, kind).toBeLessThan(area.LOW - SEA - 1.5);
});

test('every village has one church, and so has every quarter of a town', () => {
  const churches = (land: 'fields' | 'town', from: number, count: number) =>
    Array.from({ length: count }, (_, i) => buildingsIn(land, from + i))
      .flat()
      .filter(({ kind }) => kind === 'church' || kind === 'cathedral').length;
  for (let n = -6; n < 6; n++) {
    expect(churches('fields', n * VILLAGE, VILLAGE)).toBe(1);
    if (isTown(n * QUARTER)) expect(churches('town', n * QUARTER, QUARTER)).toBe(1);
  }
});

test('there is open country between two towns', () => {
  const town = rows.filter(isTown),
    country = rows.filter((row) => !isTown(row));
  expect(town.length).toBeGreaterThan(country.length * 2);
  expect(country.length).toBeGreaterThan(8);
  const crowd = (list: number[]) => list.flatMap((row) => buildingsIn('town', row)).length / list.length;
  expect(crowd(town)).toBeGreaterThan(100);
  expect(crowd(country)).toBeLessThan(5);
});
