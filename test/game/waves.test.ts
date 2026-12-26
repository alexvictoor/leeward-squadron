import { expect, test } from 'vitest';
import { launchWave, WAVES } from '../../src/game/waves';
import { play, quietGame } from './helpers';

test('every kind of wave brings enemies that come into view within a few seconds', () => {
  for (const name of WAVES) {
    const game = quietGame();
    game.run.safe = Infinity;
    const pause = launchWave(game, name, 'gun');
    expect(game.things.length, name).toBeGreaterThan(0);
    expect(pause, name).toBeGreaterThan(2);
    play(game, 3);
    expect(
      game.things.some((t) => t.z > -500 && t.z < 40),
      name,
    ).toBe(true);
  }
});
