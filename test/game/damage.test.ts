import { expect, test } from 'vitest';
import { roll } from '../../src/game/player';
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

test('a round that passes beside the aircraft does no harm', () => {
  const game = quietGame();
  incoming(game, 4);
  play(game, 0.4);
  expect(game.run.armor).toBe(5);
});

test('a barrel roll dodges everything and costs half the bar', () => {
  const game = quietGame();
  roll(game);
  incoming(game);
  play(game, 0.4);
  expect(game.run.armor).toBe(5);
  expect(game.run.stunt).toBeLessThan(60);
  play(game, 0.8);
  incoming(game);
  play(game, 0.4);
  expect(game.run.armor).toBe(4);
});

test('a barrel roll needs half a bar and cannot start during another one', () => {
  const game = quietGame();
  roll(game);
  roll(game);
  expect(game.run.stunt).toBe(50);
  game.run.roll = 0;
  game.run.stunt = 49;
  roll(game);
  expect(game.run).toMatchObject({ roll: 0, stunt: 49 });
  expect(game.events).toContainEqual({ type: 'notice', title: 'Roll needs half a bar', seconds: 1 });
});
