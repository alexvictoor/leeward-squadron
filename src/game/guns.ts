/* The player's guns. */
import type { Command, Game } from './state';

const MUZZLE_SPEED = 380;
const SECONDS_BETWEEN_SHOTS = 0.105;
const MOST_TRACERS = 300;

/* Distance of each barrel from the middle, on both wings, for power 1 to 4 */
const BARRELS = [[1.95], [1.95, 2.35], [1.7, 2.1, 2.5], [1.5, 1.95, 2.4]];

export function fireGuns(game: Game, dt: number, { fire }: Command) {
  const { run, events } = game;
  run.reload -= dt;
  if (!fire || run.mode !== 'play' || run.roll > 0 || run.reload > 0) return;
  run.reload = SECONDS_BETWEEN_SHOTS;
  volley(game);
  events.push({ type: 'guns' });
}

function volley({ run, plane, tracers }: Game) {
  const aim = { vx: plane.vx * 0.25, vy: plane.vy * 0.25 };
  const bank = -plane.vx * 0.02, cos = Math.cos(bank), sin = Math.sin(bank);
  /* Barrels point slightly inwards, unless they spread sideways at `fan` metres per second */
  const shoot = (offset: number, fan = 0) => {
    if (tracers.length >= MOST_TRACERS) return;
    const x = plane.x + offset * cos, y = plane.y - 0.3 + offset * sin;
    tracers.push({ x, y, z: -3, vx: aim.vx + (fan || -offset * 1.1), vy: aim.vy, vz: -MUZZLE_SPEED });
  };
  for (const side of [1, -1]) {
    for (const offset of BARRELS[run.power - 1]) shoot(side * offset);
    if (run.power >= 3) shoot(side * 2.7, side * 24);
    if (run.power >= 4) shoot(side * 2.9, side * 48);
  }
}
