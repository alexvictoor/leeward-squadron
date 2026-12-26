import { expect, test } from 'vitest';
import { hurt } from '../../src/game/player';
import { play, quietGame } from './helpers';

test('a new run starts with full armor and three bombs in the first sector', () => {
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
