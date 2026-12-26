/* Bullets in flight. They are fast, so a hit is looked for along the whole stretch covered since the last frame. */
import { clamp } from '../math';
import { hurt } from './player';
import { type Bullet, type Game, HORIZON, SEA } from './state';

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
  advance(game.tracers, dt, (tracer) => tracer.z < HORIZON - 30);
}

export function moveRounds(game: Game, dt: number) {
  const { plane, run } = game;
  advance(game.rounds, dt, (round) => {
    if (round.z > 16 || round.y < SEA) return true;
    const before = round.z - round.vz * dt;
    if (round.z < -0.8 || before > 0.8 || run.roll > 0) return false;
    const ago = clamp(round.z / round.vz, 0, dt);
    const dx = (round.x - round.vx * ago - plane.x) * 0.8, dy = round.y - round.vy * ago - plane.y;
    if (Math.hypot(dx, dy) > 1.2 + round.size * 0.2) return false;
    hurt(game);
    return true;
  });
}
