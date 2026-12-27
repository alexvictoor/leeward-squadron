import { expect, test } from 'vitest';
import { MISSIONS } from '../../src/game/missions';
import { damage } from '../../src/game/scoring';
import { addShip, launchTargets } from '../../src/game/ships';
import { SEA } from '../../src/game/state';
import { begin } from '../../src/game/update';
import { roadAt } from '../../src/land/settlement';
import { mountainAhead, play, quietGame } from './helpers';

test('ships appear only where there is sea room', () => {
  const open = quietGame();
  expect(launchTargets(open)).toBe(true);
  expect(open.things).toHaveLength(1);
  const blocked = quietGame();
  mountainAhead(blocked, 720, 60);
  Object.assign(blocked.islands.isles[0], { size: 400 });
  expect(launchTargets(blocked)).toBe(false);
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

test('a destroyed ship sinks, scores once, and sometimes leaves a crate', () => {
  let crates = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const game = quietGame(seed);
    const ship = addShip(game, 'destroyer', { x: 0, z: -300, yaw: 0, hp: 5, score: 1200 });
    play(game, 1 / 60);
    damage(game, ship, 5);
    damage(game, ship, 5);
    expect(game.run.score).toBe(1200);
    crates += game.things.filter((t) => t.kind === 'crate').length;
    play(game, 5);
    expect(game.things).toHaveLength(0);
  }
  expect(crates).toBeGreaterThan(4);
  expect(crates).toBeLessThan(18);
});

test('guns are led down on to a ship ahead', () => {
  const game = quietGame();
  game.plane.y = -35;
  const ship = addShip(game, 'destroyer', { x: 8, z: -330, yaw: 0, hp: 46, score: 1200 });
  play(game, 2, { fire: true });
  expect(ship.hp).toBeLessThan(40);
});

test('a destroyer shoots at the player with rounds and shells', () => {
  const seen = new Set<string>();
  for (let seed = 1; seed <= 6; seed++) {
    const game = quietGame(seed);
    addShip(game, 'destroyer', { x: 0, z: -420, yaw: 0, hp: 46, score: 1200 });
    play(game, 1.5);
    if (game.rounds.length) seen.add('rounds');
    if (game.things.some((t) => t.kind === 'shell')) seen.add('shell');
  }
  expect([...seen].sort()).toEqual(['rounds', 'shell']);
});

test('vehicles drive on the roads, where there are any', () => {
  for (const land of ['fields', 'town'] as const) {
    const stage = MISSIONS.findIndex((mission) => mission.land === land);
    let sent = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const game = quietGame(seed);
      begin(game, stage);
      game.run.wave = Infinity;
      if (!launchTargets(game)) continue;
      sent++;
      const winding = new Set<string>();
      for (let i = 0; i < 40; i++) {
        play(game, 0.1);
        for (const e of game.things) {
          if (e.kind !== 'ship') continue;
          expect(e.x).toBeCloseTo(roadAt(land, e.z - game.islands.way), 1);
          winding.add(e.yaw.toFixed(2));
        }
      }
      expect(winding.size > 5).toBe(land === 'town');
    }
    expect(sent).toBeGreaterThan(15);
  }
});
