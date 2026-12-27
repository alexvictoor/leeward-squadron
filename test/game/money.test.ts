import { expect, test } from 'vitest';
import { addAircraft } from '../../src/game/aircraft';
import { damage } from '../../src/game/scoring';
import type { Game } from '../../src/game/state';
import { quietGame } from './helpers';

const shootDown = (game: Game, type: 'zero' | 'ace' = 'zero') =>
  damage(game, addAircraft(game, type, () => [0, 0, -100]), 999);

test('destroyed enemies earn money, and dangerous ones earn more', () => {
  const game = quietGame();
  shootDown(game);
  expect(game.run.cash).toBe(10);
  shootDown(game, 'ace');
  expect(game.run.cash).toBe(10 + 90);
  expect(game.career.money).toBe(0);
});
