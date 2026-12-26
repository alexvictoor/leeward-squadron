/* Heavy shells. A ring marks the spot for a second before the burst, so that the player can get out of it. */
import { clamp } from '../math';
import { hurt } from './player';
import type { Game } from './state';
import type { Shell } from './things';

export const SHELL_SECONDS = 1.05;
export const SHELL_RADIUS = 5.4;

export function addShell({ things, area }: Game, x: number, y: number, delay: number) {
  things.push({
    kind: 'shell',
    x: clamp(x, -area.X, area.X),
    y: clamp(y, area.LOW, area.HIGH),
    z: -1,
    t: -delay,
  });
}

export function stepShell(game: Game, shell: Shell, dt: number) {
  const { plane, events } = game;
  shell.t += dt;
  if (shell.t <= SHELL_SECONDS) return;
  shell.gone = true;
  events.push({ type: 'burst', x: shell.x, y: shell.y, z: shell.z });
  if (Math.hypot(plane.x - shell.x, plane.y - shell.y) < SHELL_RADIUS) hurt(game);
}
