/* Two friends who fly along and shoot at the same target. */
import { clamp, damp } from '../math';
import { type Game, surface } from './state';

export function callWingmen({ wingmen, plane }: Game) {
  for (const w of wingmen)
    if (!w.on) Object.assign(w, { on: true, x: plane.x + w.side * 40, y: plane.y + 14, z: 26 });
}

export function loseWingman({ wingmen }: Game) {
  const w = wingmen.find((one) => one.on);
  if (w) w.on = false;
}

export function moveWingmen(game: Game, dt: number) {
  const { plane, area, wingmen } = game;
  for (const w of wingmen) {
    const station = area.portrait ? { x: 7, y: 5, z: -20 } : { x: 15, y: 1.5, z: -17 };
    const to = w.on ? station : { x: 80, y: 30, z: 60 };
    const before = w.x;
    w.x = damp(w.x, plane.x + w.side * to.x, w.on ? 4 : 1, dt);
    w.y = Math.max(damp(w.y, plane.y + to.y, w.on ? 4 : 1, dt), surface(game, w.x, w.z) + 4);
    w.z = damp(w.z, to.z, w.on ? 2 : 0.8, dt);
    w.bank = damp(w.bank, clamp((-(w.x - before) / dt) * 0.02, -0.8, 0.8), 7, dt);
  }
}
