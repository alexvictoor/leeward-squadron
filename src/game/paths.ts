/* Flight paths of enemy aircraft: a place for every moment, or nothing once the path is finished. */
import { HORIZON } from './state';

export type Path = (t: number) => readonly [x: number, y: number, z: number] | null;

const PAST_THE_PLAYER = 30;

/** Straight at the player from the horizon, weaving a little. */
export const headOn = (x: number, y: number, weave: number, speed: number, phase = 0): Path => (t) => {
  const z = HORIZON + t * speed;
  if (z > PAST_THE_PLAYER) return null;
  return [x + Math.sin(t * 1.5 + phase) * weave, y + Math.cos(t * 1.1 + phase) * weave * 0.4, z];
};

/** Slices across the view, from the right if `side` is 1 and from the left if it is -1. */
export const cross = (side: number, y: number, seconds: number): Path => (t) => {
  const q = t / seconds, p = 1 - q;
  if (q > 1) return null;
  const from = p * p, middle = 2 * p * q, to = q * q;
  return [side * 210 * (from - to), from * (y + 34) + middle * (y - 8) + to * (y + 26), -(from * 330 + middle * 10 + to * 260)];
};
