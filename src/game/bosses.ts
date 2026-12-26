/* The boss at the end of each sector. */
import { clamp, damp } from '../math';
import { addAircraft } from './aircraft';
import { difficulty } from './scoring';
import type { BossType } from './sectors';
import { addShip } from './ships';
import type { Game } from './state';
import type { Aircraft, Enemy, Ship } from './things';

export const BOSS_NAMES: Record<BossType, string> = {
  flyingboat: 'Flying boat', carrier: 'Carrier', battleship: 'Battleship',
};
const GREETING: Record<BossType, string> = {
  flyingboat: 'Flying boat ahead', carrier: 'Enemy carrier', battleship: 'Enemy battleship',
};

export function startBoss(game: Game, type: BossType) {
  const boss = create(game, type);
  boss.boss = { full: boss.hp, call: 6, bursts: 0 };
  boss.reload = 2.5;
  game.run.boss = boss;
  const detail = boss.kind === 'ship' ? 'Bombs do the most damage' : 'Watch its turrets';
  game.events.push({ type: 'notice', title: GREETING[type], detail, seconds: 3 });
}

function create(game: Game, type: BossType): Enemy {
  const hard = difficulty(game);
  if (type !== 'flyingboat') {
    const hp = (type === 'carrier' ? 1300 : 1550) * hard;
    return addShip(game, type, { x: 0, z: -900, yaw: 0.3, hp, score: 12000 });
  }
  const boat = addAircraft(game, type, () => [0, -8, -520]);
  boat.hp *= hard;
  return Object.assign(boat, { x: 0, y: -8, z: -520 });
}

export function stepBoss(game: Game, boss: Enemy, dt: number) {
  if (boss.kind === 'ship') sail(game, boss, dt);
  else hover(game, boss, dt);
}

function hover({ area }: Game, boat: Aircraft, dt: number) {
  const { x, y, t } = boat;
  boat.x = Math.sin(t * 0.55) * area.X * 0.75;
  boat.y = damp(y, -14 + Math.sin(t * 0.8) * 13, 1.6, dt);
  boat.z = damp(boat.z, -100 + Math.sin(t * 0.4) * 12, 1.2, dt);
  boat.vx = (boat.x - x) / dt;
  boat.vy = (boat.y - y) / dt;
  boat.vz = 0;
  boat.bank = clamp(-boat.vx * 0.02, -0.4, 0.4);
  boat.yaw = -boat.vx * 0.008;
  boat.pitch = boat.vy * 0.008;
}

function sail({ area }: Game, ship: Ship, dt: number) {
  const { x, t } = ship;
  ship.x = damp(x, Math.sin(t * 0.3) * area.X * 0.55, 0.6, dt);
  ship.z = damp(ship.z, -205 + Math.sin(t * 0.23) * 40, 0.75, dt);
  ship.vx = (ship.x - x) / dt;
  ship.yaw = 0.2 + Math.sin(t * 0.3 + 1.2) * 0.28;
}
