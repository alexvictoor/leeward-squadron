/* How enemies shoot. */
import { between, clamp, TAU } from '../math';
import type { Game, Round } from './state';

export type Point = readonly [x: number, y: number, z: number];
const MOST_ROUNDS = 420;

function add({ rounds }: Game, round: Round) {
  if (rounds.length < MOST_ROUNDS) rounds.push(round);
}

/** Rounds side by side, `spread` radians apart, towards where the player will be. */
export function fan(
  game: Game,
  [x, y, z]: Point,
  { rounds, spread, speed, size = 1.9 }: { rounds: number; spread: number; speed: number; size?: number },
) {
  const { plane, area, random } = game;
  const dz = Math.max(-z, 20);
  /* Enemies lead their target by a different amount each time, so flying steadily is risky but not always fatal */
  const ahead = (between(random, 0, 0.75) * dz) / speed;
  const dx = clamp(plane.x + plane.vx * ahead, -area.X, area.X) - x;
  const dy = clamp(plane.y + plane.vy * ahead, area.LOW, area.HIGH) - y;
  const length = Math.hypot(dx, dy, dz),
    level = (Math.hypot(dx, dz) / length) * speed,
    towards = Math.atan2(dx, dz);
  for (let i = 0; i < rounds; i++) {
    const angle = towards + (i - (rounds - 1) / 2) * spread;
    add(game, {
      x,
      y,
      z,
      vx: Math.sin(angle) * level,
      vy: (dy / length) * speed,
      vz: Math.cos(angle) * level,
      size,
    });
  }
}

/** Rounds that open into a ring around where the player is now. */
export function ring(
  game: Game,
  [x, y, z]: Point,
  { rounds, radius, speed, turn }: { rounds: number; radius: number; speed: number; turn: number },
) {
  const { plane } = game,
    dz = Math.max(-z, 20),
    time = Math.hypot(plane.x - x, plane.y - y, dz) / speed;
  for (let i = 0; i < rounds; i++) {
    const angle = (i / rounds) * TAU + turn;
    const vx = (plane.x + Math.cos(angle) * radius - x) / time,
      vy = (plane.y + Math.sin(angle) * radius - y) / time;
    add(game, { x, y, z, vx, vy, vz: dz / time, size: 1.8 });
  }
}
