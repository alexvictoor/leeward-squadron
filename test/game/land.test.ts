import { expect, test } from 'vitest';
import { MISSIONS } from '../../src/game/missions';
import type { Ship } from '../../src/game/things';
import { begin } from '../../src/game/update';
import { launchWave } from '../../src/game/waves';
import { quietGame } from './helpers';

/** A quiet flight over solid ground, without mountains. */
function overLand(seed = 5) {
  const game = quietGame(seed);
  begin(
    game,
    MISSIONS.findIndex(({ sea }) => !sea),
  );
  Object.assign(game.run, { wave: Infinity, safe: Infinity });
  game.islands.clear();
  game.islands.next = Infinity;
  return game;
}

test('over land there are vehicles instead of ships, led by a tank', () => {
  const game = overLand();
  launchWave(game, 'target', null);
  const column = game.things as Ship[];
  expect(column.map((v) => v.type)).toEqual(['tank', 'truck', 'truck']);
  /* One behind the other */
  for (const vehicle of column) expect(vehicle.x).toBeCloseTo(column[0].x);
  expect(new Set(column.map((v) => v.z)).size).toBe(3);
});
