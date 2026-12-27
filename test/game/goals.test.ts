import { expect, test } from 'vitest';
import { addAircraft } from '../../src/game/aircraft';
import { BOSS_DISTANCE, win } from '../../src/game/goals';
import { MISSIONS, type Goal } from '../../src/game/missions';
import { hurt } from '../../src/game/player';
import { damage } from '../../src/game/scoring';
import type { Game } from '../../src/game/state';
import { begin } from '../../src/game/update';
import { play, quietGame } from './helpers';

/** The first mission with a certain kind of goal, without waves unless they are asked for. */
function fly(type: Goal['type'], seed = 5) {
  const game = quietGame(seed);
  const stage = MISSIONS.findIndex(({ goal }) => goal.type === type);
  begin(game, stage);
  Object.assign(game.run, { wave: Infinity, safe: Infinity });
  return { game, goal: MISSIONS[stage].goal };
}
const shootDown = (game: Game) =>
  damage(
    game,
    addAircraft(game, 'zero', () => [0, 0, -100]),
    99,
  );

test('a mission that asks for a number of aircraft is won once that many are shot down', () => {
  const { game, goal } = fly('down');
  if (goal.type !== 'down') throw new Error();
  for (let i = 1; i < goal.count; i++) shootDown(game);
  expect(game.run.won).toBe(false);
  shootDown(game);
  expect(game.run.won).toBe(true);
});

test('a mission that asks for targets keeps sending them, and is won once enough are destroyed', () => {
  const { game, goal } = fly('strike');
  if (goal.type !== 'strike') throw new Error();
  game.run.wave = 1;
  const met = new Set<object>();
  for (let s = 0; s < 45 * 4 && !game.run.won; s++) {
    game.islands.clear();
    play(game, 0.25);
    for (const thing of game.things) {
      if (thing.kind !== 'ship' || met.has(thing)) continue;
      met.add(thing);
      damage(game, thing, 9999);
    }
  }
  expect(game.run.won).toBe(true);
  expect(met.size).toBe(goal.count);
});

test('a mission that asks for a place to be reached is won there', () => {
  const { game, goal } = fly('reach');
  if (goal.type !== 'reach') throw new Error();
  game.run.distance = goal.distance - 60;
  play(game, 0.5);
  expect(game.run.won).toBe(false);
  play(game, 0.5);
  expect(game.run.won).toBe(true);
});

test('a mission with a boss is won by destroying it, which clears enemy fire', () => {
  const { game } = fly('boss');
  game.run.distance = BOSS_DISTANCE;
  play(game, 1);
  game.rounds.push({ x: 0, y: 0, z: -400, vx: 0, vy: 0, vz: 1, size: 2 });
  shootDown(game);
  expect(game.run.won).toBe(false);
  damage(game, game.run.boss!, 99999);
  expect(game.run).toMatchObject({ won: true, boss: null });
  expect(game.rounds).toHaveLength(0);
});

test('nothing can hurt the player once the mission is won', () => {
  const { game } = fly('down');
  game.run.safe = 0;
  win(game);
  hurt(game);
  expect(game.run.armor).toBe(5);
});

test('winning ends in a debriefing, and no longer in the next sector', () => {
  const { game } = fly('down');
  shootDown(game);
  win(game);
  play(game, 3);
  expect(game.run.mode).toBe('play');
  play(game, 3);
  expect(game.run).toMatchObject({ mode: 'won', stage: 0 });
  expect(game.events).toContainEqual({ type: 'finished' });
  expect(game.things).toHaveLength(0);
});
