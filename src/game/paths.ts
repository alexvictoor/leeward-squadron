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
