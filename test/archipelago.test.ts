import { expect, test } from 'vitest';
import { Archipelago } from '../src/land/archipelago';
import { createIsland, heightAt } from '../src/land/island';
import { seeded } from '../src/math';

const volcano = createIsland('volcano', 1.3, 64, 0);
const range = createIsland('range', 2.2, 64, 0);
const atoll = createIsland('atoll', 5.5, 64, 0);
const mountains = { kinds: ['volcano', 'range'] as const, gap: [0, 90] as const };
const create = (seed = 5) => new Archipelago([volcano, range, atoll], seeded(seed));

test('there is open sea where there is no island', () => {
  expect(create().groundAt(0, -200)).toBeLessThan(0);
});

test('an island is solid where it stands, including when it is turned and stretched', () => {
  const sea = create();
  const isle = sea.isles[0];
  sea.place(isle, { kinds: ['volcano'] }, -300);
  Object.assign(isle, { x: 40, z: -400, size: 100, height: 50, turn: Math.PI / 2 });
  expect(sea.groundAt(40, -400)).toBeCloseTo(heightAt(volcano, 0, 0) * 50);
  /* A quarter turn: what was 30 units to the right of the middle is now 30 units further ahead */
  expect(sea.groundAt(40, -430)).toBeCloseTo(heightAt(volcano, 0.3, 0) * 50);
  expect(sea.groundAt(40 + 101, -400)).toBeLessThan(0);
});

test('only the island types of the current mission appear', () => {
  const sea = create();
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) {
    sea.place(sea.isles[0], mountains, -300);
    seen.add(sea.isles[0].shape.kind);
  }
  expect([...seen].sort()).toEqual(['range', 'volcano']);
});

test('a mountain in the flight path is low enough to climb over, and taller ones stand clear of it', () => {
  const sea = create();
  const heights: number[] = [];
  const highestFlight = 72;
  for (let i = 0; i < 200; i++) {
    const isle = sea.isles[0];
    sea.place(isle, mountains, -300);
    heights.push(isle.height);
    if (Math.abs(isle.x) < isle.size * 0.8) expect(isle.height).toBeLessThan(highestFlight);
  }
  expect(Math.max(...heights)).toBeGreaterThan(highestFlight);
});

test('islands come towards the player and are reused once they are behind', () => {
  const sea = create();
  sea.update(1, 1000, mountains);
  const isle = sea.isles.find((i) => i.on)!;
  const start = isle.z;
  sea.update(1, 80, mountains);
  expect(isle.z).toBe(start + 80);
  isle.z = 65 + isle.size;
  sea.update(0.01, 80, mountains);
  expect(isle.on).toBe(true);
  sea.update(0.1, 80, mountains);
  expect(isle.on).toBe(false);
});

test('at most three islands exist at once, however long the flight', () => {
  const sea = create();
  let most = 0;
  for (let i = 0; i < 4000; i++) {
    sea.update(0.1, 80, mountains);
    most = Math.max(most, sea.isles.filter((isle) => isle.on).length);
  }
  expect(most).toBe(3);
});

test('no island appears while the sea ahead is kept clear', () => {
  const sea = create();
  for (let i = 0; i < 200; i++) {
    sea.keepClear(200);
    sea.update(0.1, 80, mountains);
  }
  expect(sea.isles.some((isle) => isle.on)).toBe(false);
});

test('a place that has just been chosen already has land in sight, but none on top of the player', () => {
  const sea = create();
  sea.arrange(mountains);
  expect(sea.isles.filter((isle) => isle.on).length).toBeGreaterThan(1);
  for (const { z, size } of sea.isles) expect(z + size).toBeLessThan(-150);
  expect(Math.max(...sea.isles.map(({ z, size }) => z + size))).toBeGreaterThan(-400);
});

test('sea stacks stand in the water off a coast, and hills leave the way in the middle free', () => {
  const shapes = (['stacks', 'hills'] as const).map((kind) => createIsland(kind, 2.2, 64, 0));
  for (const shore of [90, -90]) {
    const land = new Archipelago(shapes, seeded(9)),
      [isle] = land.isles;
    land.arrange({ kinds: ['stacks'], gap: [0, 90], coast: { shore, cliffs: 1 } });
    for (let i = 0; i < 100; i++) {
      land.place(isle, { kinds: ['stacks'] }, -300);
      expect(isle.x * Math.sign(shore)).toBeLessThan(46);
      expect(isle.height).toBeLessThan(50);
    }
    land.clear();
    for (let i = 0; i < 100; i++) {
      land.place(isle, { kinds: ['hills'] }, -300);
      expect(Math.abs(isle.x) - isle.size * 0.9).toBeGreaterThan(20);
    }
  }
});

test('mountains are low, and islands in the sea are wider than mountains on land', () => {
  const sizes = (sea: boolean, kinds: readonly ('volcano' | 'atoll')[]) => {
    const land = create(),
      [isle] = land.isles;
    return Array.from({ length: 200 }, () => {
      land.place(isle, { kinds, sea }, -300);
      expect(isle.height).toBeLessThan(78);
      return isle.size;
    });
  };
  const mean = (list: number[]) => list.reduce((a, b) => a + b) / list.length;
  expect(mean(sizes(true, ['volcano']))).toBeGreaterThan(1.4 * mean(sizes(false, ['volcano'])));
  expect(mean(sizes(true, ['atoll']))).toBeGreaterThan(150);
});
