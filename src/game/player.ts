/* The player's aircraft. */
import { clamp, damp } from '../math';
import { type Command, type Game, SEA, surface } from './state';

export function fly(game: Game, dt: number, stick: Command) {
  const { plane, area } = game;
  plane.vx = damp(plane.vx, stick.x * 52, 6.5, dt);
  plane.vy = damp(plane.vy, stick.y * 40, 6.5, dt);
  plane.x += plane.vx * dt;
  plane.y += plane.vy * dt;
  const x = clamp(plane.x, -area.X, area.X), y = clamp(plane.y, area.LOW, area.HIGH);
  if (x !== plane.x) plane.vx *= 0.4;
  if (y !== plane.y) plane.vy *= 0.4;
  plane.x = x;
  plane.y = y;
  followGround(game, dt);
}

function followGround(game: Game, dt: number) {
  const { plane } = game;
  const ahead = Math.max(surface(game, plane.x, -14), surface(game, plane.x, -28));
  if (ahead > SEA + 1 && plane.y < ahead + 7) plane.y += Math.min(ahead + 7 - plane.y, 24 * dt);
  const floor = surface(game, plane.x, 0) + 2.2;
  if (plane.y >= floor) return;
  hurt(game);
  plane.y = floor;
  plane.vy = Math.max(plane.vy, 22);
}

/** Take one hit. */
export function hurt({ run }: Game) {
  if (run.safe > 0) return;
  run.armor--;
  run.safe = 1.8;
  run.chain = 0;
}
