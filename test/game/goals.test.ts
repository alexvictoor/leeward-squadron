import { expect, test } from 'vitest';
import { addAircraft } from '../../src/game/aircraft';
import { MISSIONS, type Goal } from '../../src/game/missions';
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
