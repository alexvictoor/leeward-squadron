import { expect, test } from 'vitest';
import { addAircraft } from '../../src/game/aircraft';
import { SEA } from '../../src/game/state';
import { mountainAhead, play, quietGame } from './helpers';

test('enemy aircraft climb over mountains instead of flying through them', () => {
  const game = quietGame();
  mountainAhead(game, 200, 60);
  const enemy = addAircraft(game, 'zero', () => [0, -40, -200]);
  play(game, 1 / 60);
  expect(enemy.y).toBeGreaterThan(SEA + game.islands.groundAt(0, -200) + 6);
});

test('a fighter coming at the player shoots, and its rounds reach a player who stays put', () => {
  const game = quietGame();
  addAircraft(game, 'zero', (t) => [0, -20, -460 + t * 110]);
  play(game, 2.5);
  expect(game.rounds.length).toBeGreaterThan(0);
  play(game, 1);
  expect(game.run.armor).toBe(4);
});

test('a bomber defends itself with fans of rounds and is worth more', () => {
  const game = quietGame();
  const bomber = addAircraft(game, 'bomber', () => [10, -10, -130]);
  play(game, 1.3);
  expect(game.rounds.length).toBeGreaterThanOrEqual(2);
  expect(bomber.score).toBe(800);
});

test('an ace follows the player around and fires quick pairs', () => {
  const chase = (playerX: number) => {
    const game = quietGame();
    game.plane.x = playerX;
    game.run.safe = Infinity;
    const ace = addAircraft(game, 'ace', (t) => [0, -20, -330 + t * 50]);
    play(game, 3);
    return { ace, rounds: game.rounds.length };
  };
  expect(chase(30).ace.x).toBeGreaterThan(10);
  expect(chase(-30).ace.x).toBeLessThan(-10);
  expect(chase(0).ace.bursts).toBeGreaterThan(3);
});
