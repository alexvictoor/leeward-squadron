import { expect, test } from 'vitest';
import { startBoss } from '../../src/game/bosses';
import type { BossType } from '../../src/game/sectors';
import { play, quietGame } from './helpers';

const meet = (type: BossType) => {
  const game = quietGame();
  game.run.safe = Infinity;
  startBoss(game, type);
  return { game, boss: game.run.boss! };
};

test('a boss comes close, stays in front, and sweeps from side to side', () => {
  for (const type of ['flyingboat', 'carrier', 'battleship'] as const) {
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
