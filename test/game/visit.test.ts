import { expect, test } from 'vitest';
import { MISSIONS } from '../../src/game/missions';
import { visit } from '../../src/game/update';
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
