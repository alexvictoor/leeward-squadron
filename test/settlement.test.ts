import { expect, test } from 'vitest';
import { SEA } from '../src/game/state';
import { buildingsIn, roadAt, ROW, VILLAGE } from '../src/land/settlement';
import { inTown } from '../src/land/town';
import { quietGame } from './game/helpers';

const LANDS = ['fields', 'town'] as const;
const rows = Array.from({ length: 120 }, (_, i) => i - 60);

test('buildings always stand in the same places, off the road', () => {
  for (const land of LANDS) {
    const all = rows.flatMap((row) => buildingsIn(land, row));
    expect(all.length).toBeGreaterThan(100);
    expect(rows.flatMap((row) => buildingsIn(land, row))).toEqual(all);
  }
  /* Tanks are 7.5 wide */
  for (const { x, y, width, depth } of rows.flatMap((row) => buildingsIn('fields', row)))
    expect(Math.abs(x - roadAt('fields', y)) - Math.max(width, depth) / 2).toBeGreaterThan(3.7);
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

test('every village has one church', () => {
  for (let n = -6; n < 6; n++) {
    const village = Array.from({ length: VILLAGE }, (_, i) => buildingsIn('fields', n * VILLAGE + i)).flat();
    expect(village.filter(({ kind }) => kind === 'church')).toHaveLength(1);
  }
});

test('there is open country between two towns', () => {
  const town = rows.filter((row) => inTown(0, (row + 0.5) * ROW) > 80),
    country = rows.filter((row) => inTown(0, (row + 0.5) * ROW) < -60);
  expect(town.length).toBeGreaterThan(country.length * 2);
  expect(country.length).toBeGreaterThan(8);
  const crowd = (list: number[]) => list.flatMap((row) => buildingsIn('town', row)).length / list.length;
  expect(crowd(town)).toBeGreaterThan(30);
  expect(crowd(country)).toBeLessThan(5);
});
