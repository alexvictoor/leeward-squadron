import { expect, test } from 'vitest';
import { MISSIONS } from '../../src/game/missions';
import { addShip } from '../../src/game/ships';
import type { Ship } from '../../src/game/things';
import { begin } from '../../src/game/update';
import { launchWave } from '../../src/game/waves';
import { play, quietGame } from './helpers';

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

test('trucks are unarmed, and tanks shoot', () => {
  const fired = (type: 'tank' | 'truck') => {
    const game = overLand();
    addShip(game, type, { x: 0, z: -420, yaw: 0, hp: 40, score: 1 });
    play(game, 2);
    return game.rounds.length + game.things.filter((t) => t.kind === 'shell').length;
  };
  expect(fired('tank')).toBeGreaterThan(0);
  expect(fired('truck')).toBe(0);
});
