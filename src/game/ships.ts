/* Enemy ships. */
import { between, clamp, lerp } from '../math';
import { difficulty } from './scoring';
import { type Game, SEA } from './state';
import type { Ship, ShipType } from './things';

type Point = readonly [x: number, y: number, z: number];
interface Hull {
  length: number;
  beam: number;
  scale: number;
  /** Gun positions, before scaling, with the bow towards negative z. */
  guns: readonly Point[];
}

const SECONDARY_GUNS = [-8, -2, 4, 10, 16].flatMap((z) => [-1, 1].map((side): Point => [side * 5.2, 5.4, z]));
const CARRIER_GUNS = [-26, -14, 12, 24].flatMap((z) => [-8, 8].map((x): Point => [x, 6, z]));

/** Sizes of the ships, which their models share. */
export const HULLS: Record<ShipType, Hull> = {
  destroyer: { length: 34 * 1.7, beam: 4.4 * 1.7, scale: 1.7, guns: [[0, 2.4, -10.6], [0, 2.4, 8.4], [0, 2.4, 11.8]] },
  carrier: { length: 84 * 2, beam: 15 * 2, scale: 2, guns: CARRIER_GUNS },
  battleship: { length: 88 * 2, beam: 13.5 * 2, scale: 2, guns: [[0, 5, -25], [0, 6.6, -17], [0, 5, 27], ...SECONDARY_GUNS] },
};

/** Distance from a point on the water to the hull, negative on board. */
export function hullDistance(ship: Ship, x: number, z: number): number {
  const { length, beam } = HULLS[ship.type];
  const cos = Math.cos(ship.yaw), sin = Math.sin(ship.yaw), dx = x - ship.x, dz = z - ship.z;
  return Math.max(Math.abs(dx * cos - dz * sin) - beam / 2, Math.abs(dx * sin + dz * cos) - length / 2);
}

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
