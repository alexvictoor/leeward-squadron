import { expect, test } from 'vitest';
import { play, quietGame } from './helpers';

test('the aircraft goes where the stick points and stays inside its limits', () => {
  const game = quietGame();
  const { plane, area } = game;
  play(game, 0.3, { x: 1, y: 1 });
  expect(plane.x).toBeGreaterThan(5);
  expect(plane.y).toBeGreaterThan(-15);
  play(game, 4, { x: 1, y: 1 });
  expect(plane).toMatchObject({ x: area.X, y: area.HIGH });
  play(game, 6, { x: -1, y: -1 });
  expect(plane).toMatchObject({ x: -area.X, y: area.LOW });
});
