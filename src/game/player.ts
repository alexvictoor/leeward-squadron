/* The player's aircraft. */
import { clamp, damp } from '../math';
import type { Command, Game } from './state';

export function fly({ plane, area }: Game, dt: number, stick: Command) {
  plane.vx = damp(plane.vx, stick.x * 52, 6.5, dt);
  plane.vy = damp(plane.vy, stick.y * 40, 6.5, dt);
  plane.x += plane.vx * dt;
  plane.y += plane.vy * dt;
  const x = clamp(plane.x, -area.X, area.X), y = clamp(plane.y, area.LOW, area.HIGH);
  if (x !== plane.x) plane.vx *= 0.4;
  if (y !== plane.y) plane.vy *= 0.4;
  plane.x = x;
  plane.y = y;
}
