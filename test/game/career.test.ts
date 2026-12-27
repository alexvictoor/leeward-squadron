import { expect, test } from 'vitest';
import { buy, isOpen, newCareer, priceOf } from '../../src/game/career';
import { MISSIONS } from '../../src/game/missions';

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
  expect(open()).toEqual([0]);
  career.medals[MISSIONS[0].id] = 'bronze';
  expect(open()).toEqual([0, 1]);
  career.medals[MISSIONS[1].id] = 'gold';
  expect(open()).toEqual([0, 1, 2, 4]);
  career.medals[MISSIONS[4].id] = 'silver';
  expect(open()).toEqual([0, 1, 2, 4, 5]);
});
