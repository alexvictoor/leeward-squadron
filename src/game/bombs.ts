/* The player's bombs. */
import { lerp } from '../math';
import { fitting } from './career';
import { damage } from './scoring';
import { hullDistance, nearestOnDeck } from './ships';
import { type Game, isLand, surface } from './state';
import { alive, type Bomb, type Ship } from './things';

export const SECONDS_TO_FALL = 1.15;
/* Bombs load faster while attacking a large ship */
const BOSS_HURRY = 2.4;

const DAMAGE = 46;
const BLAST = 9;

/** Where a bomb released now would land. A ship close to that spot draws it in. */
export function bombSight(game: Game): { x: number; z: number; ship: Ship | null } {
  const x = game.plane.x,
    z = -(150 + game.run.speed * SECONDS_TO_FALL);
  let sight: ReturnType<typeof bombSight> = { x, z, ship: null },
    best = 1;
  for (const thing of game.things) {
    if (thing.kind !== 'ship' || !alive(thing)) continue;
    const spot = nearestOnDeck(thing, x, z),
      away = Math.hypot((spot.x - x) / 15, (spot.z - z) / 34);
    if (away >= best) continue;
    best = away;
    sight = { ...spot, ship: thing };
  }
  return sight;
}

export function dropBomb(game: Game) {
  const { run, plane, things, events } = game;
  if (run.mode !== 'play' || run.bombWait > 0) return;
  if (run.bombs < 1) {
    events.push({ type: 'notice', title: 'Reloading bombs', seconds: 0.9 });
    return;
  }
  run.bombs--;
  run.bombWait = 0.35;
  const { x, y } = plane,
    { ship, ...to } = bombSight(game);
  const offset = ship ? { x: to.x - ship.x, z: to.z - ship.z } : { x: 0, z: 0 };
  things.push({ kind: 'bomb', x, y, z: -1, t: 0, from: { x, y: y - 1 }, to, ship, offset });
  events.push({ type: 'dropped' });
}

export function loadBombs({ run, career }: Game, dt: number) {
  const { bombs, loading } = fitting(career);
  run.bombWait -= dt;
  if (run.bombs >= bombs) return;
  run.loading += (dt * (run.boss?.kind === 'ship' ? BOSS_HURRY : 1)) / loading;
  if (run.loading < 1) return;
  run.loading = 0;
  run.bombs++;
}

export function stepBomb(game: Game, bomb: Bomb, dt: number) {
  const { from, to, ship, offset } = bomb;
  bomb.t += dt;
  if (ship && !ship.gone) {
    to.x = ship.x + offset.x;
    to.z = ship.z + offset.z;
  } else to.z += game.run.speed * dt; /* The spot below drifts past with the sea */
  const fallen = Math.min(bomb.t / SECONDS_TO_FALL, 1),
    ground = surface(game, to.x, to.z);
  bomb.x = lerp(from.x, to.x, fallen);
  bomb.y = lerp(from.y, ground, fallen * fallen);
  bomb.z = lerp(-1, to.z, fallen);
  if (fallen < 1) return;
  bomb.gone = true;
  game.events.push({ type: 'bombed', x: to.x, y: ground, z: to.z, land: isLand(game, to.x, to.z) });
  for (const thing of game.things) {
    if (thing.kind !== 'ship' || !alive(thing) || hullDistance(thing, to.x, to.z) >= BLAST) continue;
    damage(game, thing, DAMAGE);
    game.run.score += 100;
  }
}
