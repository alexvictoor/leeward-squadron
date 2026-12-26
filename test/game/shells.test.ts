import { expect, test } from 'vitest';
import { addShell } from '../../src/game/shells';
import { play, quietGame } from './helpers';

test('a shell bursts where its ring was shown, a second later', () => {
  const game = quietGame();
  addShell(game, game.plane.x + 4, game.plane.y, 0);
  play(game, 0.9);
  expect(game.run.armor).toBe(5);
  play(game, 0.3);
  expect(game.run.armor).toBe(4);
  expect(game.things).toHaveLength(0);
  expect(game.events).toContainEqual(expect.objectContaining({ type: 'burst', x: 4 }));
});
