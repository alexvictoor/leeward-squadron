import { expect, test } from 'vitest';
import { addAircraft } from '../../src/game/aircraft';
import { damage, multiplier } from '../../src/game/scoring';
import type { Game } from '../../src/game/state';
import { alive, newTeam } from '../../src/game/things';
import { play, quietGame } from './helpers';

const fighter = (game: Game) => {
  const enemy = addAircraft(game, 'zero', () => [0, 0, -100]);
  play(game, 1 / 60);
  return enemy;
};

test('destroying an enemy scores, and every ten in a row raise the multiplier', () => {
  const game = quietGame();
  damage(game, fighter(game), 4);
  expect(game.run.score).toBe(100);
  for (let i = 0; i < 9; i++) damage(game, fighter(game), 4);
  expect(game.run.score).toBe(900 + 200);
  expect(multiplier(game)).toBe(2);
  for (let i = 0; i < 200; i++) damage(game, fighter(game), 4);
  expect(multiplier(game)).toBe(10);
});

test('an enemy that has been shot down cannot be hit again, and falls into the sea', () => {
  const game = quietGame();
  const enemy = fighter(game);
  damage(game, enemy, 4);
  damage(game, enemy, 4);
  expect(game.run.score).toBe(100);
  play(game, 1);
  expect(enemy.y).toBeLessThan(-5);
  play(game, 3);
  expect(game.things).toHaveLength(0);
  expect(game.events).toContainEqual(expect.objectContaining({ type: 'crashed', land: false }));
});

test('colliding with an enemy hurts both', () => {
  const game = quietGame();
  const ace = addAircraft(game, 'ace', () => [game.plane.x, game.plane.y, 0]);
  play(game, 1 / 60);
  expect(game.run.armor).toBe(4);
  expect(ace.hp).toBe(22);
  play(game, 0.5);
  expect(ace.hp).toBe(22);
});

test('destroying a whole wave gives a bonus and drops its crate', () => {
  const game = quietGame();
  const wave = newTeam('gun');
  const [a, b] = [-8, 8].map((x) => addAircraft(game, 'zero', () => [x, 0, -100], { team: wave }));
  play(game, 1 / 60);
  damage(game, a, 4);
  expect(game.things.some((thing) => thing.kind === 'crate')).toBe(false);
  damage(game, b, 4);
  expect(game.run.score).toBe(100 + 100 + 500);
  expect(game.things).toContainEqual(expect.objectContaining({ kind: 'crate', item: 'gun' }));
});

test('a wave that loses an aircraft to the horizon gives nothing extra', () => {
  const game = quietGame();
  const wave = newTeam('gun');
  const enemy = addAircraft(game, 'zero', () => [0, 0, -100], { team: wave });
  addAircraft(game, 'zero', (t) => (t > 0.5 ? null : [0, 0, -100]), { team: wave });
  play(game, 1);
  damage(game, enemy, 4);
  expect(game.run.score).toBe(100);
  expect(game.things.some((thing) => thing.kind === 'crate')).toBe(false);
});

test('an aircraft that comes later waits out of sight until its turn', () => {
  const game = quietGame();
  const enemy = addAircraft(game, 'zero', () => [0, 0, -100], { delay: 1 });
  play(game, 0.9);
  expect(alive(enemy)).toBe(false);
  play(game, 0.2);
  expect(alive(enemy)).toBe(true);
});

test('a hit makes an enemy flash for a moment', () => {
  const game = quietGame();
  const enemy = fighter(game);
  damage(game, enemy, 1);
  expect(enemy.flash).toBe(1);
  play(game, 0.2);
  expect(enemy.flash).toBe(0);
});
