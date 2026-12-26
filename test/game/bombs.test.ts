import { expect, test } from 'vitest';
import { bombSight, dropBomb } from '../../src/game/bombs';
import { addShip } from '../../src/game/ships';
import { play, quietGame } from './helpers';

test('a bomb needs a bomb in stock, and stock refills slowly up to three', () => {
  const game = quietGame();
  for (let i = 0; i < 3; i++) {
    dropBomb(game);
    play(game, 0.4);
  }
  expect(game.run.bombs).toBe(0);
  const falling = game.things.length;
  dropBomb(game);
  expect(game.things).toHaveLength(falling);
  expect(game.events).toContainEqual({ type: 'notice', title: 'Reloading bombs', seconds: 0.9 });
  play(game, 5);
  expect(game.run.bombs).toBe(1);
  play(game, 30);
  expect(game.run.bombs).toBe(3);
});

test('a bomb near a ship is guided to it and damages it', () => {
  const game = quietGame();
  play(game, 1);
  const ship = addShip(game, 'destroyer', { x: 12, z: -250, yaw: 0.4, hp: 60, score: 1200 });
  expect(bombSight(game).ship).toBe(ship);
  dropBomb(game);
  play(game, 1.3);
  expect(ship.hp).toBe(14);
  expect(game.run.score).toBe(100);
});

test('a bomb on open water damages nothing', () => {
  const game = quietGame();
  const ship = addShip(game, 'destroyer', { x: 34, z: -330, yaw: 0, hp: 60, score: 1200 });
  game.plane.x = -20;
  expect(bombSight(game).ship).toBeNull();
  dropBomb(game);
  play(game, 1.3);
  expect(ship.hp).toBe(60);
  expect(game.events).toContainEqual(expect.objectContaining({ type: 'bombed', land: false }));
});
