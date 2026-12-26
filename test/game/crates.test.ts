import { expect, test } from 'vitest';
import { addCrate } from '../../src/game/crates';
import type { Item } from '../../src/game/things';
import { play, quietGame } from './helpers';

const collect = (item: Item, before = {}) => {
  const game = quietGame();
  Object.assign(game.run, before);
  addCrate(game, item, game.plane.x + 5, game.plane.y, -90);
  play(game, 2);
  return game;
};

test('each crate has its effect, up to its limit', () => {
  expect(collect('gun').run).toMatchObject({ power: 2, score: 250 });
  expect(collect('gun', { power: 4 }).run.power).toBe(4);
  expect(collect('fix', { armor: 2 }).run.armor).toBe(4);
  expect(collect('fix', { armor: 4 }).run.armor).toBe(5);
  expect(collect('bomb', { bombs: 1 }).run.bombs).toBe(4);
  expect(collect('bomb', { bombs: 4 }).run.bombs).toBe(5);
  expect(collect('wing').run.wing).toBe(2);
});
