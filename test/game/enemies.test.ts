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

test('the nose points along the way through the air, and aircraft bank into turns', () => {
  const game = quietGame();
  const incoming = addAircraft(game, 'zero', (t) => [0, 0, -460 + t * 110]);
  const crossing = addAircraft(game, 'zero', (t) => [-100 + t * 90, 0, -300]);
  play(game, 1);
  /* Turned right round, towards the player */
  expect(Math.abs(incoming.yaw)).toBeCloseTo(Math.PI, 1);
  /* Flying to the right while keeping up with the player */
  expect(crossing.yaw).toBeLessThan(-0.5);
  expect(crossing.yaw).toBeGreaterThan(-1.2);
});

test('aircraft get tougher in later missions and tours, except the basic Zero', () => {
  const strength = (type: 'zero' | 'green' | 'bomber', stage: number, loop: number) => {
    const game = quietGame();
    Object.assign(game.run, { stage, loop });
    return addAircraft(game, type, () => null).hp;
  };
  expect(strength('bomber', 0, 0)).toBe(52);
  /* Half of the extra difficulty, which is 0.28 in the third mission and 0.8 in the third tour */
  expect(strength('bomber', 2, 0)).toBeCloseTo(52 * 1.14);
  expect(strength('green', 0, 2)).toBeCloseTo(7 * 1.4);
  expect(strength('zero', 3, 3)).toBe(4);
});
