import { expect, test } from 'vitest';
import { buy, isOpen, newCareer, nextMission, nextTour, priceOf, readCareer } from '../../src/game/career';
import { MISSIONS } from '../../src/game/missions';

/** The first mission in Europe. */
const EUROPE = 16;

test('an upgrade costs money, gets dearer with each level, and stops at the last one', () => {
  const career = newCareer();
  career.money = 100_000;
  const paid: number[] = [];
  while (priceOf(career, 'armor') !== null) {
    const before = career.money;
    expect(buy(career, 'armor')).toBe(true);
    paid.push(before - career.money);
  }
  expect(paid.length).toBeGreaterThan(1);
  expect(paid).toEqual([...paid].sort((a, b) => a - b));
  expect(new Set(paid).size).toBe(paid.length);
  expect(career.upgrades.armor).toBe(paid.length);
  expect(buy(career, 'armor')).toBe(false);
});

test('nothing can be bought without enough money', () => {
  const career = newCareer();
  career.money = priceOf(career, 'guns')! - 1;
  const before = structuredClone(career);
  expect(buy(career, 'guns')).toBe(false);
  expect(career).toEqual(before);
});

test('missions open one after another, and the next campaign opens after two missions', () => {
  const career = newCareer();
  const open = () => MISSIONS.flatMap((_, i) => (isOpen(career, i) ? [i] : []));
  expect(open()).toEqual([0, EUROPE]);
  career.medals[MISSIONS[0].id] = 'bronze';
  expect(open()).toEqual([0, 1, EUROPE]);
  career.medals[MISSIONS[1].id] = 'gold';
  expect(open()).toEqual([0, 1, 2, 4, EUROPE]);
  career.medals[MISSIONS[4].id] = 'silver';
  expect(open()).toEqual([0, 1, 2, 4, 5, EUROPE]);
});

test('the next mission to fly is the one with a safe point, or else the first that is not won', () => {
  const career = newCareer();
  expect(nextMission(career)).toBe(0);
  career.medals = { [MISSIONS[0].id]: 'gold', [MISSIONS[1].id]: 'gold' };
  expect(nextMission(career)).toBe(2);
  career.safe = { mission: MISSIONS[4].id, point: 1, distance: 2000, done: 9, power: 2, score: 900, hits: 1 };
  expect(nextMission(career)).toBe(4);
  career.safe = null;
  for (const { id } of MISSIONS) career.medals[id] = 'bronze';
  expect(nextMission(career)).toBe(0);
});

test('after the last mission a harder tour can begin, which keeps the money and the upgrades', () => {
  const career = newCareer();
  Object.assign(career, { money: 700 });
  career.upgrades.guns = 2;
  expect(nextTour(career)).toBe(false);
  for (const { id } of MISSIONS) career.medals[id] = 'bronze';
  expect(nextTour(career)).toBe(true);
  expect(career).toMatchObject({ tour: 1, medals: {}, safe: null, money: 700, upgrades: { guns: 2 } });
});

test('a saved career is read back as it was', () => {
  const career = newCareer();
  Object.assign(career, { money: 1234, tour: 1 });
  career.upgrades.bombs = 2;
  career.medals[MISSIONS[0].id] = 'silver';
  career.safe = {
    mission: MISSIONS[1].id,
    point: 2,
    distance: 3000,
    done: 3,
    power: 4,
    score: 5000,
    hits: 2,
  };
  expect(readCareer(JSON.parse(JSON.stringify(career)))).toEqual(career);
});

test('damaged or missing values in a saved career fall back to a new start', () => {
  for (const nothing of [null, undefined, 7, 'x', [], {}]) expect(readCareer(nothing)).toEqual(newCareer());
  const damaged = {
    money: -5,
    tour: 'two',
    upgrades: { armor: 99, guns: 1.5, engine: 'x', bombs: 1, other: 3 },
    medals: { [MISSIONS[0].id]: 'wood', [MISSIONS[1].id]: 'gold', nowhere: 'gold' },
    safe: { mission: 'nowhere', point: 1 },
  };
  expect(readCareer(damaged)).toEqual({
    money: 0,
    tour: 0,
    upgrades: { armor: 3, guns: 0, engine: 0, bombs: 1, roll: 0, wingmen: 0 },
    medals: { [MISSIONS[1].id]: 'gold' },
    safe: null,
  });
  const safe = { mission: MISSIONS[0].id, point: 1, distance: null, done: 3, power: 9 };
  expect(readCareer({ safe }).safe).toEqual({
    mission: MISSIONS[0].id,
    point: 1,
    distance: 0,
    done: 3,
    power: 4,
    score: 0,
    hits: 0,
  });
});

test('Europe is open from the start, and its campaigns open one after another', () => {
  const career = newCareer(),
    [coast, normandy] = [EUROPE, EUROPE + 4];
  expect(isOpen(career, coast)).toBe(true);
  expect(isOpen(career, coast + 1)).toBe(false);
  expect(isOpen(career, normandy)).toBe(false);
  career.medals = { [MISSIONS[coast].id]: 'bronze', [MISSIONS[coast + 1].id]: 'bronze' };
  expect(isOpen(career, normandy)).toBe(true);
  expect(nextMission(career)).toBe(0);
});
