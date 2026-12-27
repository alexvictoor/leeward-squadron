import { expect, test } from 'vitest';
import { MISSIONS } from '../../src/game/missions';
import { hurt } from '../../src/game/player';
import type { Game } from '../../src/game/state';
import { begin, flyAgain } from '../../src/game/update';
import { play, quietGame } from './helpers';

const REACH = MISSIONS.findIndex(({ goal }) => goal.type === 'reach');
const { goal } = MISSIONS[REACH];
const length = goal.type === 'reach' ? goal.distance : 0;

/** A mission without waves, some way along. */
function along(share: number, game: Game = quietGame()) {
  begin(game, REACH);
  Object.assign(game.run, { wave: Infinity, distance: length * share - 20 });
  game.islands.clear();
  game.islands.next = Infinity;
  return game;
}

test('a mission has two safe points on the way, announced as they are passed', () => {
  const game = along(1 / 3);
  expect(game.career.safe).toBeNull();
  play(game, 0.5);
  expect(game.career.safe).toMatchObject({ mission: MISSIONS[REACH].id, point: 1 });
  expect(game.events).toContainEqual(expect.objectContaining({ type: 'notice', title: 'Safe point' }));
  game.run.distance = length * (2 / 3) + 1;
  play(game, 0.1);
  expect(game.career.safe).toMatchObject({ point: 2 });
  game.events.length = 0;
  play(game, 5);
  expect(game.events.filter((e) => e.type === 'saved')).toHaveLength(0);
});

const crash = (game: Game) => {
  Object.assign(game.run, { armor: 1, safe: 0, roll: 0 });
  hurt(game);
  play(game, 3);
};

test('money is kept at a safe point, and lost when shot down before one', () => {
  const game = along(1 / 3);
  game.run.cash = 120;
  play(game, 0.5);
  expect(game.career.money).toBe(120);
  game.run.cash = 80;
  crash(game);
  expect(game.run).toMatchObject({ mode: 'over', cash: 0, lost: 80 });
  expect(game.career.money).toBe(120);
});

test('flying again starts from the last safe point, with full armor and the guns and progress of that moment', () => {
  const game = along(1 / 3);
  Object.assign(game.run, { power: 3, score: 700, hits: 2, armor: 2, bombs: 0 });
  play(game, 0.5);
  const passed = game.run.distance;
  game.run.distance += 900;
  game.run.power = 4;
  crash(game);
  flyAgain(game);
  expect(game.run).toMatchObject({ mode: 'play', stage: REACH, point: 1, power: 3, score: 700, hits: 2 });
  expect(game.run).toMatchObject({ armor: 5, bombs: 3, won: false });
  expect(Math.abs(game.run.distance - passed)).toBeLessThan(30);
});

test('starting a mission from the beginning forgets its safe point', () => {
  const game = along(1 / 3);
  play(game, 0.5);
  begin(game, REACH);
  expect(game.run).toMatchObject({ point: 0, distance: 0 });
  expect(game.career.safe).toBeNull();
});

test('winning a mission forgets its safe point, so that the next one is up', () => {
  const game = along(1 / 3);
  play(game, 0.5);
  game.run.distance = length;
  play(game, 6);
  expect(game.run.mode).toBe('won');
  expect(game.career.safe).toBeNull();
});
