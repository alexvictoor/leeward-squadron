/* Flight paths of enemy aircraft: a place for every moment, or nothing once the path is finished. */
import { lerp } from '../math';
import { HORIZON } from './state';

export type Path = (t: number) => readonly [x: number, y: number, z: number] | null;

const PAST_THE_PLAYER = 30;

/** Straight at the player from the horizon, weaving a little. */
export const headOn =
  (x: number, y: number, weave: number, speed: number, phase = 0): Path =>
  (t) => {
    const z = HORIZON + t * speed;
    if (z > PAST_THE_PLAYER) return null;
    return [x + Math.sin(t * 1.5 + phase) * weave, y + Math.cos(t * 1.1 + phase) * weave * 0.4, z];
  };

/** Slices across the view, from the right if `side` is 1 and from the left if it is -1. */
export const cross =
  (side: number, y: number, seconds: number): Path =>
  (t) => {
    const q = t / seconds,
      p = 1 - q;
    if (q > 1) return null;
    const from = p * p,
      middle = 2 * p * q,
      to = q * q;
    return [
      side * 210 * (from - to),
      from * (y + 34) + middle * (y - 8) + to * (y + 26),
      -(from * 330 + middle * 10 + to * 260),
    ];
  };

/** Overtakes low over the player, runs ahead, then wheels round and comes back. */
export const overtake =
  (x: number, side: number, y: number, times = 1): Path =>
  (t) => {
    const OUT = 2.4,
      TURN = 1,
      BACK = 3.2,
      RADIUS = 24;
    const round = OUT + TURN + BACK,
      u = t % round;
    if (t >= times * round) return null;
    if (u < OUT) return [x, y + 9 * (1 - u / OUT), 34 - u * 139];
    if (u < OUT + TURN) {
      const angle = (u - OUT) * Math.PI;
      return [
        x + side * RADIUS * (1 - Math.cos(angle)),
        y + Math.sin(angle) * 10,
        -300 - Math.sin(angle) * RADIUS,
      ];
    }
    const q = (u - OUT - TURN) / BACK;
    return [x + side * 2 * RADIUS * (1 - q), y, -300 + q * 345];
  };

/** Dives past the player from behind and weaves `ahead` metres in front, then pulls up and away. */
export const dive =
  (x: number, y: number, ahead: number, seconds: number, phase: number): Path =>
  (t) => {
    const arrived = 1 - Math.exp(-t * 1.5),
      leaving = Math.max(0, t - seconds);
    if (leaving > 2.4) return null;
    return [
      x + Math.sin(t * 1.25 + phase) * 13 * arrived,
      lerp(y + 26, y, arrived) + Math.sin(t * 1.9 + phase) * 5 + leaving * leaving * 26,
      lerp(36, -ahead, arrived) - leaving * 40,
    ];
  };

/** Lets the player catch up, stays in front for a while, then climbs away. */
export const heavy =
  (x: number, y: number, seconds: number): Path =>
  (t) => {
    const leaving = Math.max(0, t - seconds);
    if (leaving > 3.2) return null;
    return [
      x + Math.sin(t * 0.5) * 12,
      y + Math.sin(t * 0.7) * 4 + leaving * leaving * 14,
      -125 - 330 * Math.exp(-t * 0.9) - leaving * 25,
    ];
  };
