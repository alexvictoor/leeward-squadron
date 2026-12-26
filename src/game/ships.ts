/* Enemy ships. */
import { between, clamp, lerp } from '../math';
import { difficulty } from './scoring';
import { type Game, SEA } from './state';
import type { Ship, ShipType } from './things';

export function addShip(game: Game, type: ShipType, place: Pick<Ship, 'x' | 'z' | 'yaw' | 'hp' | 'score'>): Ship {
  const ship: Ship = { kind: 'ship', type, y: SEA + 4, vx: 0, vz: 0, t: 0, flash: 0, ...place };
  game.things.push(ship);
  return ship;
}

const SPAWN = -720;
const KNOTS = 7;

/** Send a destroyer, if there is a stretch of open sea for it. */
export function launchDestroyer(game: Game): boolean {
  const { random, plane, area } = game;
  for (let attempt = 0; attempt < 10; attempt++) {
    const x = clamp(plane.x + between(random, -34, 34), -area.X, area.X);
    const yaw = between(random, -0.6, 0.6) + (random() < 0.5 ? Math.PI : 0);
    if (!openSea(game, x, SPAWN)) continue;
    const ship = addShip(game, 'destroyer', { x, z: SPAWN, yaw, hp: 46 * lerp(1, difficulty(game), 0.5), score: 1200 });
    ship.vx = -Math.sin(yaw) * KNOTS;
    ship.vz = -Math.cos(yaw) * KNOTS;
    return true;
  }
  return false;
}

function openSea({ islands }: Game, x: number, z: number) {
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (islands.groundAt(x + i * 14, z + j * 16) > -0.9) return false;
  return true;
}

const BEHIND = 60;

export function stepShip(game: Game, e: Ship, dt: number) {
  e.t += dt;
  e.x += e.vx * dt;
  e.z += (e.vz + game.run.speed) * dt;
  if (e.z > BEHIND) e.gone = true;
}
