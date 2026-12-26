/* The player's guns. */
import { HULLS } from './ships';
import { type Bullet, type Command, type Game, SEA } from './state';
import { alive, type Enemy, isEnemy } from './things';

const MUZZLE_SPEED = 380;
const SECONDS_BETWEEN_SHOTS = 0.105;
const MOST_TRACERS = 300;

/* Distance of each barrel from the middle, on both wings, for power 1 to 4 */
const BARRELS = [[1.95], [1.95, 2.35], [1.7, 2.1, 2.5], [1.5, 1.95, 2.4]];

/** Choose the enemy nearest to the line of fire, with a small preference for close ones. */
export function findTarget(game: Game) {
  game.target = null;
  let best = 1;
  for (const thing of game.things) {
    if (!isEnemy(thing) || !alive(thing) || thing.z > -26 || thing.z < -400) continue;
    const away = offLine(game, thing) + -thing.z * 0.0007;
    if (away >= best) continue;
    best = away;
    game.target = thing;
  }
}

const DECK = SEA + 5;

/** How far off the line of fire an enemy is, where 1 is as far as the guns can turn. */
function offLine({ plane }: Game, e: Enemy) {
  if (e.kind === 'ship') {
    /* The guns reach a wide way down to ships, but aircraft come first */
    const down = Math.max(0, (plane.y - DECK) / -e.z - 0.1);
    return Math.hypot((e.x - plane.x) / (13 + HULLS[e.type].length * 0.25), down * 2.6) + 0.35;
  }
  return Math.hypot(e.x - plane.x, e.y - plane.y) / (e.r + 6 + -e.z * 0.06);
}

/** Sideways speed that makes a bullet meet the target where it will be. */
function lead({ plane, run }: Game, e: Enemy) {
  if (e.kind === 'ship') {
    const time = -e.z / (MUZZLE_SPEED + e.vz + (e.boss ? 0 : run.speed));
    return { vx: (e.x + e.vx * time - plane.x) / time, vy: (DECK - plane.y) / time };
  }
  const time = -e.z / (MUZZLE_SPEED + (e.vz ?? 0));
  return { vx: (e.x + e.vx * time - plane.x) / time, vy: (e.y + e.vy * time - plane.y) / time };
}

export function fireGuns(game: Game, dt: number, { fire }: Command) {
  const { run, events } = game;
  run.reload -= dt;
  if (!fire || run.mode !== 'play' || run.roll > 0 || run.reload > 0) return;
  run.reload = SECONDS_BETWEEN_SHOTS;
  volley(game);
  events.push({ type: 'guns' });
}

function volley(game: Game) {
  const { run, plane, tracers, target } = game;
  const aim = target ? lead(game, target) : { vx: plane.vx * 0.25, vy: plane.vy * 0.25 };
  const bank = -plane.vx * 0.02,
    cos = Math.cos(bank),
    sin = Math.sin(bank);
  /* Barrels point slightly inwards, unless they spread sideways at `fan` metres per second */
  const shoot = (offset: number, fan = 0) => {
    const x = plane.x + offset * cos,
      y = plane.y - 0.3 + offset * sin;
    add(tracers, { x, y, z: -3, vx: aim.vx + (fan || -offset * 1.1), vy: aim.vy, vz: -MUZZLE_SPEED });
  };
  for (const side of [1, -1]) {
    for (const offset of BARRELS[run.power - 1]) shoot(side * offset);
    if (run.power >= 3) shoot(side * 2.7, side * 24);
    if (run.power >= 4) shoot(side * 2.9, side * 48);
  }
  for (const w of game.wingmen) {
    if (!w.on) continue;
    /* Wingmen aim from where they are */
    const vx = target ? aim.vx + ((plane.x - w.x) * MUZZLE_SPEED) / -target.z : aim.vx;
    for (const side of [1, -1])
      add(tracers, { x: w.x + side * 1.2, y: w.y, z: w.z - 2, vx, vy: aim.vy, vz: -MUZZLE_SPEED });
  }
}

function add(tracers: Bullet[], bullet: Bullet) {
  if (tracers.length < MOST_TRACERS) tracers.push(bullet);
}
