import { expect, test } from 'vitest';
import { setPortrait } from '../../src/game/state';
import { mountainAhead, play, quietGame } from './helpers';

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

test('rising ground ahead pushes the aircraft up', () => {
  const game = quietGame();
  game.plane.y = -46;
  mountainAhead(game, 110, 25);
  play(game, 1);
  expect(game.plane.y).toBeGreaterThan(-40);
  expect(game.run.armor).toBe(5);
});

test('flying into a mountain costs armor and throws the aircraft clear', () => {
  const game = quietGame();
  game.plane.y = -46;
  mountainAhead(game, 0, 60);
  play(game, 1 / 60);
  expect(game.run.armor).toBe(4);
  expect(game.plane.y).toBeGreaterThan(-60 + game.islands.groundAt(0, 0));
  expect(game.plane.vy).toBeGreaterThan(20);
  expect(game.events).toContainEqual(expect.objectContaining({ type: 'scraped' }));
});

test('before a run and after losing, the aircraft flies by itself over any mountain', () => {
  const game = quietGame();
  game.run.mode = 'title';
  for (let i = 0; i < 8; i++) {
    mountainAhead(game, 200, 58);
    play(game, 5, { x: 1, y: -1 });
  }
  expect(Math.abs(game.plane.x)).toBeLessThan(14);
  expect(game.run.armor).toBe(5);
});

test('held upright, a phone shows a narrower stretch of sky to fly in', () => {
  const game = quietGame();
  setPortrait(game, true);
  play(game, 4, { x: 1 });
  expect(game.plane.x).toBe(28);
  setPortrait(game, false);
  play(game, 4, { x: 1 });
  expect(game.plane.x).toBe(36);
});
