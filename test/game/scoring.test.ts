import { expect, test } from 'vitest';
import { addAircraft } from '../../src/game/aircraft';
import { damage, multiplier } from '../../src/game/scoring';
import type { Game } from '../../src/game/state';
import { play, quietGame } from './helpers';

const fighter = (game: Game) => {
  const enemy = addAircraft(game, 'zero', () => [0, 0, -100]);
  play(game, 1 / 60);
  return enemy;
};

test('destroying an enemy scores, and every ten in a row raise the multiplier', () => {
  const game = quietGame();
  damage(game, fighter(game), 4);
  expect(game.run.score).toBe(100);
  for (let i = 0; i < 9; i++) damage(game, fighter(game), 4);
  expect(game.run.score).toBe(900 + 200);
  expect(multiplier(game)).toBe(2);
  for (let i = 0; i < 200; i++) damage(game, fighter(game), 4);
  expect(multiplier(game)).toBe(10);
});

test('an enemy that has been shot down cannot be hit again, and falls into the sea', () => {
  const game = quietGame();
  const enemy = fighter(game);
  damage(game, enemy, 4);
  damage(game, enemy, 4);
  expect(game.run.score).toBe(100);
  play(game, 1);
  expect(enemy.y).toBeLessThan(-5);
  play(game, 3);
  expect(game.things).toHaveLength(0);
  expect(game.events).toContainEqual(expect.objectContaining({ type: 'crashed', land: false }));
});
