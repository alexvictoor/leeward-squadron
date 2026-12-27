import { expect, test } from 'vitest';
import { addAircraft } from '../../src/game/aircraft';
import type { Upgrade } from '../../src/game/career';
import { addCrate } from '../../src/game/crates';
import { MISSIONS } from '../../src/game/missions';
import { begin } from '../../src/game/update';
import { play, quietGame } from './helpers';

/** A flight with an upgrade at some level. */
function withUpgrade(upgrade: Upgrade, level: number) {
  const game = quietGame();
  game.career.upgrades[upgrade] = level;
  begin(game, 0);
  Object.assign(game.run, { wave: Infinity, safe: 0 });
  game.islands.clear();
  game.islands.next = Infinity;
  return game;
}

test('stronger armor takes more hits, and repairs fill it up', () => {
  const game = withUpgrade('armor', 2);
  expect(game.run.armor).toBe(7);
  game.run.armor = 6;
  addCrate(game, 'fix', game.plane.x, game.plane.y, -90);
  play(game, 2);
  expect(game.run.armor).toBe(7);
});

test('heavier guns do more damage with every bullet', () => {
  const damageDone = (level: number) => {
    const game = withUpgrade('guns', level);
    const enemy = addAircraft(game, 'bomber', () => [game.plane.x, game.plane.y, -100]);
    play(game, 1, { fire: true });
    return 52 - enemy.hp;
  };
  expect(damageDone(0)).toBeGreaterThan(5);
  expect(damageDone(3) / damageDone(0)).toBeCloseTo(1.9);
});

test('a better engine steers faster', () => {
  const reach = (level: number) => {
    const game = withUpgrade('engine', level);
    play(game, 0.4, { x: 1, y: 1 });
    return [game.plane.x, game.plane.y + 20];
  };
  const [x, y] = reach(0),
    [x3, y3] = reach(3);
  expect(x3 / x).toBeCloseTo(1.3);
  expect(y3 / y).toBeCloseTo(1.3);
});

test('bigger bomb racks carry more, and load faster', () => {
  const game = withUpgrade('bombs', 3);
  expect(game.run.bombs).toBe(6);
  const secondsFor = (level: number) => {
    const { run } = withUpgrade('bombs', level),
      g = withUpgrade('bombs', level);
    g.run.bombs = run.bombs - 1;
    let frames = 0;
    while (g.run.bombs < run.bombs && frames++ < 999) play(g, 1 / 60);
    return frames / 60;
  };
  expect(secondsFor(0)).toBeCloseTo(4.5, 1);
  expect(secondsFor(3)).toBeLessThan(2.8);
  addCrate(game, 'bomb', game.plane.x, game.plane.y, -90);
  play(game, 2);
  expect(game.run.bombs).toBe(8);
});

test('a stunt upgrade refills the bar for rolls faster', () => {
  const after = (level: number) => {
    const game = withUpgrade('roll', level);
    game.run.stunt = 0;
    play(game, 2);
    return game.run.stunt;
  };
  expect(after(0)).toBeCloseTo(18);
  expect(after(3)).toBeGreaterThan(35);
});

test('hired wingmen are there from take-off', () => {
  const flying = (level: number) => withUpgrade('wingmen', level).wingmen.filter((w) => w.on).length;
  expect(flying(0)).toBe(0);
  expect(flying(1)).toBe(2);
});

test('hired wingmen come back at safe points, and others do not', () => {
  const after = (level: number) => {
    const game = withUpgrade('wingmen', level);
    for (const w of game.wingmen) w.on = false;
    const { goal } = MISSIONS[0];
    game.run.done = 'count' in goal ? Math.ceil(goal.count / 3) : 0;
    play(game, 0.1);
    expect(game.run.point).toBe(1);
    return game.wingmen.filter((w) => w.on).length;
  };
  expect(after(0)).toBe(0);
  expect(after(1)).toBe(2);
});
