import { expect, test } from 'vitest';
import { BOSS_DISTANCE } from '../../src/game/goals';
import { MISSIONS } from '../../src/game/missions';
import { difficulty } from '../../src/game/scoring';
import { begin } from '../../src/game/update';
import { play, quietGame } from './helpers';

const CARRIER = MISSIONS.findIndex(({ goal }) => goal.type === 'boss' && goal.boss === 'carrier');

/** A run without the quiet: waves arrive as they would for a player who cannot be hurt. */
function busyGame(mission: number, seed = 5) {
  const game = quietGame(seed);
  begin(game, mission);
  game.run.safe = Infinity;
  return game;
}

test('waves arrive one after another, and later ones join in as the mission goes on', () => {
  const types = (seconds: number) => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 8; seed++) {
      const game = busyGame(0, seed);
      for (let s = 0; s < seconds * 2; s++) {
        play(game, 0.5);
        for (const t of game.things) if ('type' in t) seen.add(t.type);
      }
    }
    return seen;
  };
  expect([...types(4)]).toEqual(['zero']);
  expect([...types(40)]).toEqual(expect.arrayContaining(['zero', 'green', 'destroyer', 'bomber']));
});

test('the boss of a mission appears at the end of it', () => {
  for (const [index, { goal }] of MISSIONS.entries()) {
    if (goal.type !== 'boss') continue;
    const game = busyGame(index);
    game.run.distance = BOSS_DISTANCE - 20;
    expect(game.run.boss).toBeNull();
    play(game, 0.5);
    expect(game.run.boss).toMatchObject({ type: goal.boss });
    expect(game.things).toContain(game.run.boss);
  }
});

test('the sea is kept clear of islands for a ship boss', () => {
  const game = busyGame(CARRIER);
  game.run.distance = BOSS_DISTANCE - 990;
  game.islands.next = 100;
  play(game, 40);
  expect(game.run.boss).toMatchObject({ kind: 'ship' });
  expect(game.islands.isles.some((isle) => isle.on)).toBe(false);
});

test('the aircraft slows down to fight a ship boss, and bombs load faster', () => {
  const game = busyGame(CARRIER);
  play(game, 5);
  expect(game.run.speed).toBeCloseTo(82, 0);
  game.run.distance = BOSS_DISTANCE;
  play(game, 8);
  expect(game.run.speed).toBeCloseTo(34, 0);
  game.run.bombs = 0;
  play(game, 4);
  expect(game.run.bombs).toBe(2);
});

test('no new wave comes just before the boss', () => {
  const game = busyGame(CARRIER);
  game.run.distance = BOSS_DISTANCE - 250;
  play(game, 2.5);
  expect(game.run.boss).toBeNull();
  expect(game.things).toHaveLength(0);
});

test('within a theatre, each campaign, each mission in it, and each tour is harder than the one before', () => {
  const at = (stage: number, tour = 0) => {
    const game = quietGame();
    game.career.tour = tour;
    begin(game, stage);
    return difficulty(game);
  };
  expect(at(0)).toBe(1);
  expect(at(1)).toBeGreaterThan(at(0));
  expect(at(4)).toBeGreaterThan(at(0));
  /* A new campaign starts a little easier than the last one ended */
  expect(at(4)).toBeLessThan(at(3));
  expect(at(15)).toBeGreaterThan(at(11));
  expect(at(0, 1)).toBeGreaterThan(at(0));
  /* Europe starts between the first two campaigns of the Pacific, and ends about where the Pacific does */
  expect(at(16)).toBeGreaterThan(at(0));
  expect(at(16)).toBeLessThan(at(4));
  expect(at(20)).toBeGreaterThan(at(16));
  expect(at(24)).toBeGreaterThan(at(20));
  expect(at(27)).toBeLessThan(at(15));
});
