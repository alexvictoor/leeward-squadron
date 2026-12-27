import { expect, test } from 'vitest';
import { buy, newCareer, priceOf } from '../../src/game/career';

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
