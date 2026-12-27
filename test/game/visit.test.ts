import { expect, test } from 'vitest';
import { MISSIONS } from '../../src/game/missions';
import { begin, visit } from '../../src/game/update';
import { quietGame } from './helpers';

test('choosing a mission shows its land behind the menu', () => {
  const game = quietGame();
  visit(game, 9);
  expect(game.run).toMatchObject({ mode: 'title', stage: 9 });
  const inSight = game.islands.isles.filter((isle) => isle.on);
  expect(inSight.length).toBeGreaterThan(0);
  for (const { shape } of inSight) expect(MISSIONS[9].kinds).toContain(shape.kind);
  expect(game.events).toContainEqual({ type: 'mission' });
});

test('taking off in another land lays it out at once, and in the land behind the menu changes nothing', () => {
  const game = quietGame();
  begin(game, 9);
  const kinds = game.islands.isles.filter((isle) => isle.on).map((isle) => isle.shape.kind);
  expect(kinds.length).toBeGreaterThan(0);
  for (const kind of kinds) expect(MISSIONS[9].kinds).toContain(kind);
  visit(game, 10);
  const before = structuredClone(game.islands.isles);
  begin(game, 10);
  expect(game.islands.isles).toEqual(before);
});
