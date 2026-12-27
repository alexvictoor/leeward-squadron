/* Enemy ships. */
import { roadAt } from '../land/settlement';
import { between, clamp, lerp } from '../math';
import { fan, type Point } from './gunnery';
import { missionOf } from './missions';
import { difficulty } from './scoring';
import { addShell } from './shells';
import { type Game, SEA } from './state';
import type { Ship, ShipType } from './things';

interface Hull {
  length: number;
  beam: number;
  scale: number;
  /** Gun positions, before scaling, with the bow towards negative z. */
  guns: readonly Point[];
}

const SECONDARY_GUNS = [-8, -2, 4, 10, 16].flatMap((z) => [-1, 1].map((side): Point => [side * 5.2, 5.4, z]));
const CARRIER_GUNS = [-26, -14, 12, 24].flatMap((z) => [-8, 8].map((x): Point => [x, 6, z]));

const TRAIN_GUNS = [-22, -8, 6, 20].flatMap((z) => [z, z + 5].map((at): Point => [0, 5, at]));

/** Sizes of the ships, which their models share. */
export const HULLS: Record<ShipType, Hull> = {
  destroyer: {
    length: 34 * 1.7,
    beam: 4.4 * 1.7,
    scale: 1.7,
    guns: [
      [0, 2.4, -10.6],
      [0, 2.4, 8.4],
      [0, 2.4, 11.8],
    ],
  },
  carrier: { length: 84 * 2, beam: 15 * 2, scale: 2, guns: CARRIER_GUNS },
  battleship: {
    length: 88 * 2,
    beam: 13.5 * 2,
    scale: 2,
    guns: [[0, 5, -25], [0, 6.6, -17], [0, 5, 27], ...SECONDARY_GUNS],
  },
  tank: { length: 14, beam: 7.5, scale: 1.9, guns: [[0, 1.6, -2.5]] },
  truck: { length: 14, beam: 6, scale: 1.9, guns: [] },
  train: { length: 66 * 1.9, beam: 5 * 1.9, scale: 1.9, guns: TRAIN_GUNS },
};

/** Distance from a point on the water to the hull, negative on board. */
export function hullDistance(ship: Ship, x: number, z: number): number {
  const { length, beam } = HULLS[ship.type];
  const cos = Math.cos(ship.yaw),
    sin = Math.sin(ship.yaw),
    dx = x - ship.x,
    dz = z - ship.z;
  return Math.max(Math.abs(dx * cos - dz * sin) - beam / 2, Math.abs(dx * sin + dz * cos) - length / 2);
}

/** The spot on board, away from the edges, that is closest to a point on the water. */
export function nearestOnDeck(ship: Ship, x: number, z: number) {
  const { length, beam } = HULLS[ship.type];
  const cos = Math.cos(ship.yaw),
    sin = Math.sin(ship.yaw),
    dx = x - ship.x,
    dz = z - ship.z;
  const across = clamp(dx * cos - dz * sin, -beam / 4, beam / 4);
  const along = clamp(dx * sin + dz * cos, 4 - length / 2, length / 2 - 4);
  return { x: ship.x + across * cos + along * sin, z: ship.z - across * sin + along * cos };
}

export function addShip(
  game: Game,
  type: ShipType,
  place: Pick<Ship, 'x' | 'z' | 'yaw' | 'hp' | 'score'>,
): Ship {
  const ship: Ship = { kind: 'ship', type, y: SEA + 4, vx: 0, vz: 0, t: 0, reload: 1.2, flash: 0, ...place };
  game.things.push(ship);
  return ship;
}

const SPAWN = -720;
const KNOTS = 7;

/** Send a destroyer, or a column of vehicles over land, if there is a stretch without mountains for it. */
export function launchTargets(game: Game): boolean {
  const { random, plane, area } = game,
    { sea, land } = missionOf(game.run);
  for (let attempt = 0; attempt < 10; attempt++) {
    const near = clamp(plane.x + between(random, -34, 34), -area.X, area.X);
    const onRoad = land === 'fields' || land === 'town';
    const x = onRoad ? roadAt(land, SPAWN - game.islands.way) : near;
    const yaw = between(random, -0.6, 0.6) + (random() < 0.5 ? Math.PI : 0);
    /* A column drives on for a while, and its last truck is far behind */
    if (!isClear(game, x, SPAWN - (sea ? 32 : 120), SPAWN + (sea ? 32 : 80))) continue;
    if (sea) send(game, 'destroyer', x, SPAWN, yaw);
    else COLUMN.forEach((type, i) => send(game, type, x, SPAWN + i * 27, 0));
    return true;
  }
  return false;
}

const COLUMN = ['tank', 'truck', 'truck'] as const;
const TARGETS = {
  destroyer: { hp: 46, score: 1200 },
  tank: { hp: 34, score: 700 },
  truck: { hp: 12, score: 300 },
};

function send(game: Game, type: keyof typeof TARGETS, x: number, z: number, yaw: number) {
  const { hp, score } = TARGETS[type];
  const target = addShip(game, type, { x, z, yaw, hp: hp * lerp(1, difficulty(game), 0.5), score });
  target.vx = -Math.sin(yaw) * KNOTS;
  target.vz = -Math.cos(yaw) * KNOTS;
}

function isClear({ islands }: Game, x: number, from: number, to: number) {
  for (let i = -2; i <= 2; i++)
    for (let z = from; z <= to; z += 16) if (islands.groundAt(x + i * 14, z) > -0.9) return false;
  return true;
}

/** Where a gun of a ship is in the world. */
export function gunPlace(ship: Ship, [gx, gy, gz]: Point): Point {
  const { scale } = HULLS[ship.type],
    cos = Math.cos(ship.yaw),
    sin = Math.sin(ship.yaw);
  return [
    ship.x + (gx * cos + gz * sin) * scale,
    SEA + gy * scale + 1,
    ship.z + (gz * cos - gx * sin) * scale,
  ];
}

function shoot(game: Game, e: Ship, dt: number) {
  const { plane, random, events } = game;
  e.reload -= dt;
  if (e.reload > 0 || e.z <= -430 || e.z >= -90) return;
  const { guns } = HULLS[e.type];
  if (!guns.length) return;
  const [x, y, z] = gunPlace(e, guns[Math.floor(random() * guns.length)]);
  events.push({ type: 'muzzle', x, y, z });
  if (random() < 0.4) addShell(game, plane.x + plane.vx * 0.4, plane.y + plane.vy * 0.4, 0);
  else fan(game, [x, y, z], { rounds: 3, spread: 0.06, speed: 105 });
  e.reload = 1.5 / Math.sqrt(difficulty(game));
}

/** Keep to the bends of the main street. */
function followRoad({ islands }: Game, e: Ship) {
  const y = e.z - islands.way,
    ahead = roadAt('town', y - 5);
  e.x = roadAt('town', y);
  e.yaw = Math.atan((e.x - ahead) / 5);
}

const BEHIND = 60;

export function stepShip(game: Game, e: Ship, dt: number) {
  e.t += dt;
  if (e.boss) e.z += game.run.speed * 0.8 * dt;
  else {
    e.x += e.vx * dt;
    e.z += (e.vz + game.run.speed) * dt;
    if (missionOf(game.run).land === 'town') followRoad(game, e);
  }
  if (e.sinking !== undefined) e.sinking += dt;
  else if (game.run.mode === 'play') shoot(game, e, dt);
  if (e.z > BEHIND || (e.sinking ?? 0) > (e.boss ? 6 : 4)) e.gone = true;
}
