import { expect, test } from 'vitest';
import { addAircraft } from '../../src/game/aircraft';
import { win } from '../../src/game/goals';
import { hurt } from '../../src/game/player';
import { flyAgain, pause, resume } from '../../src/game/update';
import { play, quietGame } from './helpers';

test('a new run starts with full armor and three bombs in the first mission', () => {
  const { run } = quietGame();
  expect(run).toMatchObject({ mode: 'play', stage: 0, loop: 0, score: 0, armor: 5, bombs: 3, power: 1 });
});

test('losing the last armor ends the run and keeps the best score', () => {
  const game = quietGame();
  Object.assign(game.run, { armor: 1, score: 1500, best: 900 });
  hurt(game);
  expect(game.run.mode).toBe('dying');
  play(game, 3);
  expect(game.run).toMatchObject({ mode: 'over', best: 1500 });
  expect(game.events).toContainEqual({ type: 'ended' });
});

test('flying again without a safe point starts the same mission over', () => {
  const game = quietGame();
  Object.assign(game.run, { mode: 'over', stage: 2, score: 1500, armor: 0, power: 3, distance: 900 });
  flyAgain(game);
  expect(game.run).toMatchObject({ mode: 'play', stage: 2, score: 0, armor: 5, power: 1, distance: 0 });
});

test('pausing freezes everything', () => {
  const game = quietGame();
  hurt(game);
  play(game, 0.2, { x: 1 });
  pause(game);
  const before = structuredClone({ run: game.run, plane: game.plane, rounds: game.rounds });
  play(game, 2, { x: 1 });
  expect({ run: game.run, plane: game.plane, rounds: game.rounds }).toEqual(before);
  resume(game);
  play(game, 0.2, { x: 1 });
  expect(game.plane.x).toBeGreaterThan(before.plane.x);
});

test('the sky is empty once a run is over', () => {
  const game = quietGame();
  addAircraft(game, 'zero', () => [30, 0, -100]);
  game.rounds.push({ x: 0, y: 0, z: -400, vx: 0, vy: 0, vz: 1, size: 2 });
  game.run.armor = 1;
  hurt(game);
  play(game, 1);
  expect(game.things).toHaveLength(1);
  play(game, 2);
  expect(game.things.length + game.rounds.length + game.tracers.length).toBe(0);
});

test('the best score counts when a mission is won, too', () => {
  const game = quietGame();
  Object.assign(game.run, { score: 1500, best: 900 });
  win(game);
  play(game, 6);
  expect(game.run.best).toBe(1500);
});
