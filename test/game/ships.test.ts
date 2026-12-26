import { expect, test } from 'vitest';
import { launchDestroyer } from '../../src/game/ships';
import { mountainAhead, play, quietGame } from './helpers';

test('ships appear only where there is sea room', () => {
  const open = quietGame();
  expect(launchDestroyer(open)).toBe(true);
  expect(open.things).toHaveLength(1);
  const blocked = quietGame();
  mountainAhead(blocked, 720, 60);
  Object.assign(blocked.islands.isles[0], { size: 400 });
  expect(launchDestroyer(blocked)).toBe(false);
  expect(blocked.things).toHaveLength(0);
});
