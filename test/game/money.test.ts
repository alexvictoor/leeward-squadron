import { expect, test } from 'vitest';
import { addAircraft } from '../../src/game/aircraft';
import { win } from '../../src/game/goals';
import { MISSIONS } from '../../src/game/missions';
import { damage } from '../../src/game/scoring';
import type { Game } from '../../src/game/state';
import { begin } from '../../src/game/update';
import { play, quietGame } from './helpers';

const shootDown = (game: Game, type: 'zero' | 'ace' = 'zero') =>
  damage(
    game,
    addAircraft(game, type, () => [0, 0, -100]),
    999,
  );

test('destroyed enemies earn money, and dangerous ones earn more', () => {
  const game = quietGame();
  shootDown(game);
  expect(game.run.cash).toBe(10);
  shootDown(game, 'ace');
  expect(game.run.cash).toBe(10 + 90);
  expect(game.career.money).toBe(0);
});

/** Win a mission after taking some hits. */
function winWith(hits: number, game = quietGame()) {
  begin(game, 0);
  shootDown(game);
  game.run.hits = hits;
  win(game);
  play(game, 6);
  return game;
}
const { id, pay } = MISSIONS[0];

test('a won mission pays, and pays more for taking fewer hits', () => {
  const gold = winWith(0),
    silver = winWith(3),
    bronze = winWith(4);
  expect([gold, silver, bronze].map((game) => game.career.medals[id])).toEqual(['gold', 'silver', 'bronze']);
  expect(gold.career.money).toBe(10 + pay * 1.5);
  expect(silver.career.money).toBe(10 + pay * 1.25);
  expect(bronze.career.money).toBe(10 + pay);
  expect(gold.run.result).toEqual({ medal: 'gold', cash: 10, pay: pay * 1.5 });
});

test('flying a mission again pays a third, and keeps the better medal', () => {
  const game = winWith(0);
  const before = game.career.money;
  winWith(5, game);
  expect(game.career.medals[id]).toBe('gold');
  expect(game.career.money - before).toBe(10 + Math.round(pay / 3));
  const other = winWith(5);
  winWith(0, other);
  expect(other.career.medals[id]).toBe('gold');
});
