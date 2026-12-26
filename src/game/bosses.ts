/* The boss at the end of each sector. */
import { addAircraft } from './aircraft';
import { difficulty } from './scoring';
import type { BossType } from './sectors';
import { addShip } from './ships';
import type { Game } from './state';
import type { Enemy } from './things';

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
