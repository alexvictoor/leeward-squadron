/* The bosses that some missions end with. */
import { between, clamp, damp } from '../math';
import { addAircraft } from './aircraft';
import { usefulItem } from './crates';
import { fan, ring } from './gunnery';
import { difficulty } from './scoring';
import type { BossType } from './missions';
import { addShell } from './shells';
import { addShip, gunPlace, HULLS } from './ships';
import type { Game } from './state';
import type { Aircraft, BossState, Enemy, Ship } from './things';
import { launchWave } from './waves';

export const BOSS_NAMES: Record<BossType, string> = {
  flyingboat: 'Flying boat',
  carrier: 'Carrier',
  battleship: 'Battleship',
  heavy: 'Heavy bomber',
  train: 'Armored train',
};
const GREETING: Record<BossType, string> = {
  flyingboat: 'Flying boat ahead',
  carrier: 'Enemy carrier',
  battleship: 'Enemy battleship',
  heavy: 'Heavy bomber ahead',
  train: 'Armored train ahead',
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
  if (type !== 'flyingboat' && type !== 'heavy') {
    const hp = (type === 'battleship' ? 1550 : 1300) * hard;
    return addShip(game, type, { x: 0, z: -900, yaw: type === 'train' ? 0 : 0.3, hp, score: 12000 });
  }
  const boat = addAircraft(game, type, () => [0, -8, -520]);
  boat.hp *= hard;
  return Object.assign(boat, { x: 0, y: -8, z: -520 });
}

export function stepBoss(game: Game, boss: Enemy, dt: number) {
  callForHelp(game, boss.boss!, boss.type === 'carrier', dt);
  boss.reload -= dt;
  if (boss.kind === 'ship') {
    sail(game, boss, dt);
    if (boss.reload <= 0 && boss.t > 4) broadside(game, boss, boss.boss!);
  } else {
    hover(game, boss, dt);
    if (boss.reload <= 0 && boss.t > 3) turrets(game, boss, boss.boss!);
  }
}

/* Fighters from a carrier come more often, and from behind as well */
function callForHelp(game: Game, state: BossState, carrier: boolean, dt: number) {
  const { random, things } = game;
  state.call -= dt;
  if (state.call > 0 || things.length >= 16) return;
  state.call = carrier ? 5 : 9;
  const drop = random() < 0.5 ? usefulItem(game) : null;
  launchWave(game, random() < 0.5 ? 'swoop' : carrier ? 'tail' : 'vee', drop);
}

/** Below half its strength, a boss shoots more. */
const enraged = (boss: Enemy) => boss.hp < boss.boss!.full / 2;

/* Three bursts straight ahead, a ring, then two crossing pairs, over and over */
function turrets(game: Game, boat: Aircraft, state: BossState) {
  const hard = difficulty(game),
    angry = enraged(boat),
    { x, y, z } = boat;
  const turn = ++state.bursts % 6;
  if (turn < 3) {
    fan(game, [x, y + 4, z + 12], { rounds: angry ? 5 : 3, spread: 0.1, speed: 82 + hard * 6 });
    boat.reload = 0.5 / Math.sqrt(hard);
  } else if (turn === 3) {
    ring(game, [x, y, z + 6], { rounds: 14, radius: 11, speed: 66, turn: boat.t });
    boat.reload = 1.1;
  } else {
    for (const side of [-1, 1])
      fan(game, [x + side * 13, y + 2, z], { rounds: 3, spread: 0.07, speed: 92, size: 1.6 });
    boat.reload = (angry ? 0.75 : 1.25) / Math.sqrt(hard);
  }
}

/* Two guns at a time, working along the ship */
function broadside(game: Game, ship: Ship, state: BossState) {
  const { plane, random, events } = game,
    { guns } = HULLS[ship.type];
  const hard = difficulty(game),
    angry = enraged(ship),
    n = ++state.bursts;
  for (const index of [n, n * 3 + 4]) {
    const from = gunPlace(ship, guns[index % guns.length]);
    if (n % 5 === 4) ring(game, from, { rounds: 12, radius: 10, speed: 78, turn: ship.t });
    else fan(game, from, { rounds: angry ? 4 : 3, spread: 0.06, speed: 88 + hard * 6 });
    events.push({ type: 'muzzle', x: from[0], y: from[1], z: from[2] });
  }
  if (ship.type === 'battleship' && n % 3 === 0)
    for (let i = 0; i < (angry ? 3 : 2); i++)
      addShell(game, plane.x + between(random, -14, 14), plane.y + between(random, -10, 10), i * 0.16);
  if (ship.type === 'carrier' && n % 4 === 0) addShell(game, plane.x, plane.y, 0);
  ship.reload = (angry ? 0.6 : 0.9) / Math.sqrt(hard);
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
  ship.z = damp(ship.z, -205 + Math.sin(t * 0.23) * 40, 0.75, dt);
  if (ship.type === 'train') return;
  ship.x = damp(x, Math.sin(t * 0.3) * area.X * 0.55, 0.6, dt);
  ship.vx = (ship.x - x) / dt;
  ship.yaw = 0.2 + Math.sin(t * 0.3 + 1.2) * 0.28;
}
