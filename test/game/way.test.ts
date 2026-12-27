import { expect, test } from 'vitest';
import { BOSS_DISTANCE, win } from '../../src/game/goals';
import { MISSIONS } from '../../src/game/missions';
import { HULLS } from '../../src/game/ships';
import { begin, flyAgain } from '../../src/game/update';
import { play, quietGame } from './helpers';

const LARGE = MISSIONS.flatMap(({ goal }, stage) =>
  goal.type === 'boss' && goal.boss in HULLS ? [stage] : [],
);

/** The highest ground along the middle of the map, from the aircraft to beyond the boss. */
function highestAhead(seed: number, stage: number, from: 'start' | 'safe point') {
  const game = quietGame(seed);
  begin(game, stage);
  const near = {
    distance: BOSS_DISTANCE * (from === 'start' ? 0.6 : 0.95),
    done: 0,
    power: 1,
    score: 0,
    hits: 0,
  };
  if (from === 'start') Object.assign(game.run, near);
  else {
    game.career.safe = { mission: MISSIONS[stage].id, point: 2, ...near };
    game.run.mode = 'over';
    flyAgain(game);
  }
  for (let i = 0; i < 400 && !game.run.boss; i++) {
    Object.assign(game.run, { wave: Infinity, safe: 9 });
    play(game, 0.1);
  }
  expect(game.run.boss).not.toBeNull();
  let highest = -Infinity;
  for (let z = 0; z > -1100; z -= 12)
    for (const x of [-20, 0, 20]) highest = Math.max(highest, game.islands.groundAt(x, z));
  return highest;
}

test('the way of a large ship or a train is free of mountains', () => {
  expect(LARGE).toHaveLength(5);
  for (const stage of LARGE)
    for (let seed = 1; seed <= 12; seed++) expect(highestAhead(seed, stage, 'start')).toBeLessThan(0);
});

test('the way is free after a safe point just before the boss, too', () => {
  for (const stage of LARGE)
    for (let seed = 1; seed <= 12; seed++) expect(highestAhead(seed, stage, 'safe point')).toBeLessThan(0);
});

test('a mission cannot be won while going down', () => {
  const game = quietGame();
  game.run.mode = 'dying';
  win(game);
  expect(game.run.won).toBe(false);
});

test('a battleship never runs aground on the coast', () => {
  const stage = MISSIONS.findIndex(({ coast, goal }) => coast && goal.type === 'boss');
  for (let seed = 1; seed <= 4; seed++) {
    const game = quietGame(seed);
    begin(game, stage);
    game.run.distance = BOSS_DISTANCE - 20;
    game.islands.way = seed * 1700;
    let highest = -Infinity;
    for (let i = 0; i < 400; i++) {
      Object.assign(game.run, { safe: 9, wave: Infinity });
      play(game, 0.1);
      const { boss } = game.run;
      if (boss?.kind !== 'ship') continue;
      const { length, beam } = HULLS[boss.type],
        [cos, sin] = [Math.cos(boss.yaw), Math.sin(boss.yaw)];
      for (const across of [-beam / 2, beam / 2])
        for (let along = -length / 2; along <= length / 2; along += length / 8) {
          const x = boss.x + across * cos + along * sin,
            z = boss.z - across * sin + along * cos;
          highest = Math.max(highest, game.islands.groundAt(x, z));
        }
    }
    expect(highest).toBeLessThan(-0.5);
  }
});
