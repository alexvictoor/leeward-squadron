import { expect, test } from 'vitest';
import { addShip, launchDestroyer } from '../../src/game/ships';
import { SEA } from '../../src/game/state';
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

test('bullets hit the hull of a ship, whichever way it lies', () => {
  const game = quietGame();
  const ship = addShip(game, 'destroyer', { x: 0, z: -200, yaw: Math.PI / 2, hp: 46, score: 1200 });
  const shootAt = (x: number) => {
    game.tracers.push({ x, y: SEA + 5, z: ship.z + 1, vx: 0, vy: 0, vz: -60 });
    play(game, 1 / 60);
  };
  /* Broadside on, it is about 58 metres long from left to right */
  shootAt(25);
  shootAt(-25);
  expect(ship.hp).toBe(44);
  shootAt(34);
  expect(ship.hp).toBe(44);
});
