/* Everything the rules know. The rules only change these values and announce events; drawing and sound follow. */
import type { Archipelago } from '../land/archipelago';
import type { Random } from '../math';

/* Distances are in metres. The aircraft stays at z = 0 and the world comes towards it, from negative z. */
export const SEA = -60;
export const CENTRE = -20;

export type Mode = 'title' | 'play' | 'pause' | 'dying' | 'over';

export interface Run {
  mode: Mode;
  /** Sector, from 0, and how many times all sectors have been flown. */
  stage: number;
  loop: number;
  /** Distance flown in this sector. */
  distance: number;
  speed: number;
  score: number;
  best: number;
  /** Enemies destroyed since the last hit taken. */
  chain: number;
  armor: number;
  /** Gun power, 1 to 4. */
  power: number;
  bombs: number;
  /** Seconds before the next wave. */
  wave: number;
  /** Seconds during which nothing can hurt the player. */
  safe: number;
}

export interface Plane {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** What the pilot asks for: stick positions from -1 to 1, and the trigger. */
export interface Command {
  x: number;
  y: number;
  fire: boolean;
}
export const IDLE: Command = { x: 0, y: 0, fire: false };

export interface Game {
  run: Run;
  plane: Plane;
  islands: Archipelago;
  random: Random;
}

export function createGame({ random, islands, best = 0 }: { random: Random; islands: Archipelago; best?: number }): Game {
  return {
    run: {
      mode: 'title', stage: 0, loop: 0, distance: 0, speed: 80, score: 0, best, chain: 0,
      armor: 5, power: 1, bombs: 3, wave: 0, safe: 0,
    },
    plane: { x: 0, y: CENTRE, vx: 0, vy: 0 },
    islands,
    random,
  };
}
