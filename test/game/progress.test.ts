import { expect, test } from 'vitest';
import { SECTOR_LENGTH } from '../../src/game/director';
import { damage, difficulty } from '../../src/game/scoring';
import { begin } from '../../src/game/update';
import { play, quietGame } from './helpers';

/** A run without the quiet: waves arrive as they would for a player who cannot be hurt. */
function busyGame(sector: number, seed = 5) {
  const game = quietGame(seed);
  begin(game, sector);
  game.run.safe = Infinity;
  return game;
}

test('waves arrive one after another, and later ones join in as the sector goes on', () => {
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

test('the boss of the sector appears at the end of it', () => {
  for (const [sector, type] of ['flyingboat', 'carrier', 'flyingboat', 'battleship'].entries()) {
    const game = busyGame(sector);
    game.run.distance = SECTOR_LENGTH - 20;
    expect(game.run.boss).toBeNull();
    play(game, 0.5);
    expect(game.run.boss).toMatchObject({ type });
    expect(game.things).toContain(game.run.boss);
  }
});

test('the sea is kept clear of islands for a ship boss', () => {
  const game = busyGame(1);
  game.run.distance = SECTOR_LENGTH - 990;
  game.islands.next = 100;
  play(game, 40);
  expect(game.run.boss).toMatchObject({ kind: 'ship' });
  expect(game.islands.isles.some((isle) => isle.on)).toBe(false);
});

test('destroying the boss clears enemy fire and leads to the next sector, with some repairs', () => {
  const game = busyGame(0);
  game.run.distance = SECTOR_LENGTH;
  play(game, 1);
  game.rounds.push({ x: 0, y: 0, z: -400, vx: 0, vy: 0, vz: 1, size: 2 });
  Object.assign(game.run, { armor: 2, bombs: 1, power: 3 });
  damage(game, game.run.boss!, 99999);
  expect(game.rounds).toHaveLength(0);
  expect(game.run).toMatchObject({ boss: null, stage: 0, score: 8000 });
  play(game, 6);
  expect(game.run).toMatchObject({ stage: 1, loop: 0, armor: 3, bombs: 3, power: 3, score: 8000 });
  expect(game.run.distance).toBeLessThan(100);
});

test('after the last sector comes the first one again, harder', () => {
  const game = busyGame(3);
  const before = difficulty(game);
  game.run.distance = SECTOR_LENGTH;
  play(game, 1);
  damage(game, game.run.boss!, 99999);
  play(game, 6);
  expect(game.run).toMatchObject({ stage: 0, loop: 1 });
  expect(difficulty(busyGame(4))).toBeGreaterThan(difficulty(busyGame(0)));
  expect(difficulty(busyGame(7))).toBeGreaterThan(before);
});

test('the aircraft slows down to fight a ship boss, and bombs load faster', () => {
  const game = busyGame(1);
  play(game, 5);
  expect(game.run.speed).toBeCloseTo(82, 0);
  game.run.distance = SECTOR_LENGTH;
  play(game, 8);
  expect(game.run.speed).toBeCloseTo(34, 0);
  game.run.bombs = 0;
  play(game, 4);
  expect(game.run.bombs).toBe(2);
});

test('no new wave comes just before the boss', () => {
  const game = busyGame(0);
  game.run.distance = SECTOR_LENGTH - 250;
  play(game, 2.5);
  expect(game.run.boss).toBeNull();
  expect(game.things).toHaveLength(0);
});
