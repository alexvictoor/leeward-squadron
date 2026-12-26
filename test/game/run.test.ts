import { expect, test } from 'vitest';
import { quietGame } from './helpers';

test('a new run starts with full armor and three bombs in the first sector', () => {
  const { run } = quietGame();
  expect(run).toMatchObject({ mode: 'play', stage: 0, loop: 0, score: 0, armor: 5, bombs: 3, power: 1 });
});
