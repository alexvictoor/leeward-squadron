import { expect, test } from 'vitest';
import { type Building, buildingsIn, ROW } from '../src/land/settlement';
import { crossStreet, inPark, inTown, riverAt, street, TOWN, WATERWAY } from '../src/land/town';

const along = Array.from({ length: 700 }, (_, i) => -i * 11);

test('streets wind, and never touch each other', () => {
  for (let k = -5; k <= 5; k++) {
    const places = along.map((y) => street(k, y));
    expect(Math.max(...places) - Math.min(...places)).toBeGreaterThan(25);
    for (const y of along) expect(street(k + 1, y) - street(k, y)).toBeGreaterThan(22);
  }
  for (let j = 0; j > -60; j--)
    for (let x = -240; x <= 240; x += 12)
      expect(crossStreet(j + 1, x) - crossStreet(j, x)).toBeGreaterThan(30);
});

const town = Array.from({ length: 150 }, (_, i) => buildingsIn('town', -i)).flat();
const houses = town.filter(({ kind, y }) => kind !== 'bridge' && kind !== 'cathedral' && inTown(0, y) > 0);

test('houses follow their street, and differ a lot in size', () => {
  const area = houses.map(({ width, depth }) => width * depth);
  expect(Math.max(...area)).toBeGreaterThan(5 * Math.min(...area));
  expect(new Set(houses.map(({ kind }) => kind)).size).toBeGreaterThanOrEqual(5);
  /* No two directions the same, as in a street that bends */
  expect(new Set(houses.map(({ turn }) => turn.toFixed(2))).size).toBeGreaterThan(40);
});

/** Corners and middles of the sides of a building. */
const outline = ({ x, y, width, depth, turn }: Building) =>
  [-0.5, 0, 0.5].flatMap((a) =>
    [-0.5, 0, 0.5].map((b) => ({
      x: x + a * width * Math.cos(turn) + b * depth * Math.sin(turn),
      y: y - a * width * Math.sin(turn) + b * depth * Math.cos(turn),
    })),
  );

test('houses stay off the streets, out of the rivers and parks, and do not overlap', () => {
  for (const house of houses)
    for (const { x, y } of outline(house)) {
      for (let k = -6; k <= 6; k++)
        if (k !== WATERWAY) expect(Math.abs(x - street(k, y))).toBeGreaterThan(3.7);
      expect(riverAt(x, y)).toBeGreaterThan(0);
      expect(inPark(house.x, house.y)).toBe(false);
    }
  const inside = (p: { x: number; y: number }, b: Building) => {
    const dx = p.x - b.x,
      dy = p.y - b.y;
    return (
      Math.abs(dx * Math.cos(b.turn) - dy * Math.sin(b.turn)) < b.width / 2 - 0.8 &&
      Math.abs(dx * Math.sin(b.turn) + dy * Math.cos(b.turn)) < b.depth / 2 - 0.8
    );
  };
  const clashes = houses.filter((a) =>
    houses.some(
      (b) => a !== b && Math.hypot(a.x - b.x, a.y - b.y) < 26 && outline(a).some((p) => inside(p, b)),
    ),
  );
  expect(clashes).toEqual([]);
});

test('there are parks, and a church in every town', () => {
  let green = 0,
    all = 0;
  for (const y of along)
    for (let x = -150; x <= 150; x += 10)
      if (inTown(x, y) > 0) {
        all++;
        if (inPark(x, y)) green++;
      }
  expect(green / all).toBeGreaterThan(0.04);
  expect(green / all).toBeLessThan(0.2);
  for (let n = 1; n <= 4; n++) {
    const churches = town.filter(({ kind, y }) => kind === 'cathedral' && Math.floor(y / TOWN) === -n);
    expect(churches.length).toBeGreaterThanOrEqual(1);
  }
});

test('rivers cross the way, and every street crosses them on a bridge', () => {
  const bridges = town.filter(({ kind }) => kind === 'bridge');
  expect(bridges.length).toBeGreaterThan(20);
  let crossings = 0;
  for (let y = 0; y > -150 * ROW; y -= 2)
    for (let k = -4; k <= 4; k++) {
      if (k === WATERWAY) continue;
      const x = street(k, y);
      if (riverAt(x, y) > -1 || (k !== 0 && inTown(x, y) < 15)) continue;
      crossings++;
      const near = Math.min(...bridges.map((b) => Math.hypot(b.x - x, b.y - y)));
      expect(near, `street ${k} at ${y}`).toBeLessThan(26);
    }
  expect(crossings).toBeGreaterThan(50);
});
