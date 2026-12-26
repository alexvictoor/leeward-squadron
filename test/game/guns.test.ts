import { expect, test } from 'vitest';
import { addAircraft } from '../../src/game/aircraft';
import { type Game, IDLE } from '../../src/game/state';
import { update } from '../../src/game/update';
import { mountainAhead, play, quietGame } from './helpers';

test('guns fire at a steady rate while the trigger is held, with more barrels at higher power', () => {
  const shotsIn = (seconds: number, power: number) => {
    const game = quietGame();
    game.run.power = power;
    play(game, seconds, { fire: true });
    return game.tracers.length;
  };
  expect(shotsIn(0.05, 1)).toBe(2);
  expect(shotsIn(0.05, 2)).toBe(4);
  expect(shotsIn(0.05, 4)).toBe(10);
  expect(shotsIn(1, 1)).toBeGreaterThanOrEqual(16);
  expect(shotsIn(1, 1)).toBeLessThanOrEqual(20);
});

/** An enemy fighter that hangs still in the air, `aside` metres to the right. */
const parked = (game: Game, z: number, aside = 0) =>
  addAircraft(game, 'zero', () => [aside, game.plane.y, z]);
const bullet = (z: number, vz = -380) => ({ x: 0, y: -20, z, vx: 0, vy: 0, vz });

test('a bullet that crosses a fighter between two frames still hits it', () => {
  const game = quietGame();
  const enemy = parked(game, -100);
  play(game, 1 / 60);
  game.tracers.push(bullet(-90, -1200));
  update(game, 0.05, IDLE);
  expect(enemy.hp).toBe(3);
  expect(game.tracers).toHaveLength(0);
});

test('a bullet that passes beside a fighter misses', () => {
  const game = quietGame();
  const enemy = parked(game, -100, 6);
  play(game, 1 / 60);
  game.tracers.push(bullet(-60));
  play(game, 0.3);
  expect(enemy.hp).toBe(4);
});

test('bullets stop at the sea and at the ground', () => {
  const game = quietGame();
  game.tracers.push({ ...bullet(-3), vy: -400 });
  play(game, 0.2);
  expect(game.tracers).toHaveLength(0);
  mountainAhead(game, 250, 70);
  game.tracers.push(bullet(-3));
  play(game, 0.7);
  expect(game.tracers).toHaveLength(0);
  expect(game.events.filter((e) => e.type === 'dirt').map((e) => e.land)).toEqual([false, true]);
});

test('guns lead a target near the line of fire, even when it crosses', () => {
  const game = quietGame();
  const enemy = addAircraft(game, 'zero', (t) => [-14 + t * 20, game.plane.y + 4, -150]);
  play(game, 1.5, { fire: true });
  expect(enemy.hp).toBeLessThanOrEqual(0);
});

test('guns ignore a target far from the line of fire', () => {
  const game = quietGame();
  parked(game, -100, 34);
  play(game, 0.5, { fire: true });
  expect(game.target).toBeNull();
});
