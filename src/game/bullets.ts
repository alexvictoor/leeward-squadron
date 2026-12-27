/* Bullets in flight. They are fast, so a hit is looked for along the whole stretch covered since the last frame. */
import { clamp } from '../math';
import { fitting } from './career';
import { hurt } from './player';
import { damage } from './scoring';
import { HULLS, hullDistance } from './ships';
import { type Bullet, type Game, HORIZON, SEA } from './state';
import { type Aircraft, alive, isEnemy, type Ship } from './things';

/** Move bullets, and drop those for which `spent` says so. Order does not matter, which makes removal cheap. */
function advance<B extends Bullet>(bullets: B[], dt: number, spent: (bullet: B) => boolean) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (!spent(b)) continue;
    bullets[i] = bullets[bullets.length - 1];
    bullets.pop();
  }
}

export function moveTracers(game: Game, dt: number) {
  advance(
    game.tracers,
    dt,
    (tracer) => tracer.z < HORIZON - 30 || hitsEnemy(game, tracer, dt) || hitsGround(game, tracer),
  );
}

function hitsGround({ islands, events }: Game, { x, y, z }: Bullet): boolean {
  const ground = islands.groundAt(x, z);
  if (y >= SEA + Math.max(ground, 0)) return false;
  events.push({ type: 'dirt', x, y, z, land: ground > 0 });
  return true;
}

function hitsEnemy(game: Game, tracer: Bullet, dt: number): boolean {
  for (const thing of game.things) {
    if (!isEnemy(thing) || !alive(thing)) continue;
    if (thing.kind === 'ship' ? hitsShip(game, tracer, thing) : hitsAircraft(game, tracer, thing, dt))
      return true;
  }
  return false;
}

function hitsShip(game: Game, { x, y, z }: Bullet, ship: Ship): boolean {
  const deck = SEA + (7 * HULLS[ship.type].scale) / 1.7;
  if (y >= deck || hullDistance(ship, x, z) >= 1) return false;
  damage(game, ship, fitting(game.career).bullet);
  game.events.push({ type: 'spark', x, y, z, ship: true });
  return true;
}

function hitsAircraft(game: Game, tracer: Bullet, e: Aircraft, dt: number): boolean {
  const before = tracer.z - tracer.vz * dt,
    near = e.r * 0.6;
  if (e.z <= tracer.z - near || e.z >= before + near) return false;
  const ago = (e.z - tracer.z) / -tracer.vz;
  const x = tracer.x - tracer.vx * ago,
    y = tracer.y - tracer.vy * ago;
  /* Aircraft are wider than they are tall, and bombers more so */
  if (Math.hypot((x - e.x) * (e.r > 5 ? 0.62 : 0.85), (y - e.y) * 1.15) >= e.r) return false;
  damage(game, e, fitting(game.career).bullet);
  game.events.push({ type: 'spark', x, y, z: e.z + 1, ship: false });
  return true;
}

export function moveRounds(game: Game, dt: number) {
  const { plane, run } = game;
  advance(game.rounds, dt, (round) => {
    if (round.z > 16 || round.y < SEA) return true;
    const before = round.z - round.vz * dt;
    if (round.z < -0.8 || before > 0.8 || run.roll > 0) return false;
    const ago = clamp(round.z / round.vz, 0, dt);
    const dx = (round.x - round.vx * ago - plane.x) * 0.8,
      dy = round.y - round.vy * ago - plane.y;
    if (Math.hypot(dx, dy) > 1.2 + round.size * 0.2) return false;
    hurt(game);
    return true;
  });
}
