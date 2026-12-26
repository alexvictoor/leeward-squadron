import { expect, test } from 'vitest';
import type { Game } from '../../src/game/state';
import { play, quietGame } from './helpers';

/** An enemy round about to pass the aircraft, `aside` metres to its right. */
const incoming = (game: Game, aside = 0) =>
  game.rounds.push({ x: game.plane.x + aside, y: game.plane.y, z: -20, vx: 0, vy: 0, vz: 100, size: 1.9 });

test('an enemy round takes one armor, resets the chain and gives a moment of safety', () => {
  const game = quietGame();
  game.run.chain = 25;
  incoming(game);
  play(game, 0.4);
  expect(game.run).toMatchObject({ armor: 4, chain: 0 });
  incoming(game);
  play(game, 0.4);
  expect(game.run.armor).toBe(4);
  play(game, 2);
  incoming(game);
  play(game, 0.4);
  expect(game.run.armor).toBe(3);
});
