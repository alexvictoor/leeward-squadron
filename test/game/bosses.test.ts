import { expect, test } from 'vitest';
import { startBoss } from '../../src/game/bosses';
import type { BossType } from '../../src/game/missions';
import { play, quietGame } from './helpers';

const meet = (type: BossType) => {
  const game = quietGame();
  game.run.safe = Infinity;
  startBoss(game, type);
  return { game, boss: game.run.boss! };
};

test('a boss comes close, stays in front, and sweeps from side to side', () => {
  for (const type of ['flyingboat', 'heavy', 'carrier', 'battleship'] as const) {
    const { game, boss } = meet(type);
    play(game, 8);
    const seen: number[] = [];
    for (let i = 0; i < 30; i++) {
      play(game, 1);
      seen.push(boss.x);
      expect(boss.z, type).toBeGreaterThan(-300);
      expect(boss.z, type).toBeLessThan(-80);
    }
    expect(Math.max(...seen), type).toBeGreaterThan(10);
    expect(Math.min(...seen), type).toBeLessThan(-10);
  }
});

test('every boss shoots, more often in later tours, and ship bosses also send shells', () => {
  const fire = (type: BossType, loop: number) => {
    const { game } = meet(type);
    game.run.loop = loop;
    let rounds = 0,
      shells = 0;
    const known = new Set<object>();
    for (let i = 0; i < 20 * 60; i++) {
      play(game, 1 / 60);
      for (const item of [...game.rounds, ...game.things.filter((t) => t.kind === 'shell')]) {
        if (known.has(item)) continue;
        known.add(item);
        if ('kind' in item) shells++;
        else rounds++;
      }
    }
    return { rounds, shells };
  };
  expect(fire('flyingboat', 0).rounds).toBeGreaterThan(40);
  expect(fire('flyingboat', 2).rounds).toBeGreaterThan(fire('flyingboat', 0).rounds);
  expect(fire('carrier', 0).shells).toBeGreaterThan(0);
  expect(fire('battleship', 0).shells).toBeGreaterThan(fire('carrier', 0).shells);
});

test('a boss calls for help from time to time', () => {
  for (const type of ['flyingboat', 'heavy', 'carrier', 'battleship', 'train'] as const) {
    const { game } = meet(type);
    play(game, 5);
    expect(
      game.things.some((t) => 'type' in t && t.type === 'zero'),
      type,
    ).toBe(false);
    play(game, 2);
    expect(
      game.things.some((t) => 'type' in t && t.type === 'zero'),
      type,
    ).toBe(true);
  }
});

test('a train keeps to its rails, straight ahead', () => {
  const { game, boss } = meet('train');
  play(game, 8);
  for (let i = 0; i < 20; i++) {
    play(game, 1);
    expect(boss.x).toBe(0);
    expect(boss).toMatchObject({ yaw: 0 });
    expect(boss.z).toBeGreaterThan(-300);
    expect(boss.z).toBeLessThan(-80);
  }
});
