import { expect, test } from 'vitest';
import { createIsland } from '../src/land/island';

test('the same seed always gives the same island, and another seed gives another one', () => {
  const island = createIsland('volcano', 1.3, 64, 500);
  expect(createIsland('volcano', 1.3, 64, 500).heights).toEqual(island.heights);
  expect(createIsland('volcano', 4.1, 64, 500).heights).not.toEqual(island.heights);
});
