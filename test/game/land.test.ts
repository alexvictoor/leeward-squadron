import { expect, test } from 'vitest';
import { addAircraft } from '../../src/game/aircraft';
import { dropBomb } from '../../src/game/bombs';
import { MISSIONS } from '../../src/game/missions';
import { damage } from '../../src/game/scoring';
import { addShip } from '../../src/game/ships';
import type { Ship } from '../../src/game/things';
import { begin } from '../../src/game/update';
import { launchWave } from '../../src/game/waves';
import { play, quietGame } from './helpers';

const TRAIL = MISSIONS.findIndex(({ id }) => id === 'trail');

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

test('what falls on land raises dust and no splash', () => {
  const game = overLand();
  dropBomb(game);
  game.tracers.push({ x: 0, y: -59, z: -100, vx: 0, vy: -90, vz: -100 });
  damage(
    game,
    addAircraft(game, 'zero', () => [20, -40, -200]),
    99,
  );
  const landings = [];
  for (let i = 0; i < 20; i++) {
    play(game, 0.1);
    for (const e of game.events) if ('land' in e) landings.push(e);
    game.events.length = 0;
  }
  expect(landings.map((e) => e.type).sort()).toEqual(['bombed', 'crashed', 'dirt']);
  for (const { land } of landings) expect(land).toBe(true);
});

test('columns of vehicles stay clear of mountains', () => {
  let sent = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const game = quietGame(seed);
    begin(game, TRAIL);
    Object.assign(game.run, { wave: Infinity, safe: Infinity });
    game.islands.next = Infinity;
    play(game, 1 + (seed % 5));
    launchWave(game, 'target', null);
    for (let i = 0; i < 90; i++) {
      for (const v of game.things)
        if (v.kind === 'ship') {
          sent++;
          expect(game.islands.groundAt(v.x, v.z)).toBeLessThan(0);
        }
      Object.assign(game.run, { wave: Infinity });
      play(game, 0.1);
    }
  }
  expect(sent).toBeGreaterThan(500);
});
