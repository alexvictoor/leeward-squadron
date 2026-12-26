export const TAU = Math.PI * 2;
export const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Move `a` towards `b` at rate `k`, by the same amount per second at any frame rate. */
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
/** 0 at `a`, 1 at `b`, with a soft start and end. */
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Gives a number from 0 up to 1 on each call. `Math.random` is one. */
export type Random = () => number;
/** A repeatable random generator: the same seed gives the same numbers. */
export const seeded = (seed: number): Random => {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
};
export const between = (random: Random, low: number, high: number) => low + random() * (high - low);
