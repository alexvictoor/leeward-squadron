import { expect, test } from 'vitest';
import { addShip, launchDestroyer } from '../../src/game/ships';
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

test('a ship drifts by with the sea and is gone once it is behind', () => {
  const game = quietGame();
  const ship = addShip(game, 'destroyer', { x: 0, z: -100, yaw: 0, hp: 46, score: 1200 });
  game.run.safe = Infinity;
  play(game, 1);
  expect(ship.z).toBeGreaterThan(-30);
  play(game, 1.5);
  expect(game.things.filter((t) => t.kind === 'ship')).toHaveLength(0);
});
