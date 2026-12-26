import { expect, test } from 'vitest';
import { play, quietGame } from './helpers';

test('guns fire at a steady rate while the trigger is held, with more barrels at higher power', () => {
  const shotsIn = (seconds: number, power: number) => {
    const game = quietGame();
    game.run.power = power;
    play(game, seconds, { fire: true });
    return game.tracers.length;
  };
  expect(shotsIn(0.05, 1)).toBe(2);
  expect(shotsIn(0.05, 2)).toBe(4);
  expect(shotsIn(0.05, 4)).toBe(10);
  expect(shotsIn(1, 1)).toBeGreaterThanOrEqual(16);
  expect(shotsIn(1, 1)).toBeLessThanOrEqual(20);
});
