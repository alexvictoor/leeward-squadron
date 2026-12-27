/* Everything the rules know. The rules only change these values and announce events; drawing and sound follow. */
import { type Career, type Medal, newCareer } from './career';
import type { Archipelago } from '../land/archipelago';
import type { Random } from '../math';
import { missionOf } from './missions';
import type { Enemy, Thing } from './things';

/* Distances are in metres. The aircraft stays at z = 0 and the world comes towards it, from negative z. */
export const SEA = -60;
export const CENTRE = -20;
/** Enemies come from this far ahead. */
export const HORIZON = -460;

export type Mode = 'title' | 'play' | 'pause' | 'dying' | 'over' | 'won';

export interface Run {
  mode: Mode;
  /** Sector, from 0, and how many times all sectors have been flown. */
  stage: number;
  loop: number;
  /** Aircraft shot down or targets destroyed, whichever the mission asks for. */
  done: number;
  /** Safe points passed in this mission. */
  point: number;
  /** Hits taken in this mission. */
  hits: number;
  /** What the last mission brought in. */
  result: { medal: Medal; cash: number; pay: number } | null;
  /** Money earned since the last safe point. */
  cash: number;
  /** Money that went down with the aircraft. */
  lost: number;
  /** The goal has been reached. */
  won: boolean;
  /** Distance flown in this mission. */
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
  /** Seconds before another bomb can be dropped, and how far the next one is loaded, from 0 to 1. */
  bombWait: number;
  loading: number;
  /** What is left in the bar for barrel rolls, up to 100. */
  stunt: number;
  /** Counts down from 1 to 0 during a barrel roll, which turns towards `rollDir`. */
  roll: number;
  rollDir: 1 | -1;

  /** Seconds before the guns can fire again. */
  reload: number;
  /** Seconds left of the fall after the last hit. */
  over: number;
  /** The boss of the sector, while it fights. */
  boss: Enemy | null;
  /** Seconds before the next sector, once the boss is destroyed. */
  leaving: number;
  /** Waves so far. */
  waves: number;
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
  /** Seconds since it was shot down. */
  fall?: number;
}

export interface Wingman {
  side: -1 | 1;
  /** Flying along, as opposed to leaving or away. */
  on: boolean;
  x: number;
  y: number;
  z: number;
  bank: number;
}

export interface Bullet {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}
/** An enemy round. They are larger and slower than the player's, so that they can be seen and dodged. */
export interface Round extends Bullet {
  size: number;
}

/** What the pilot asks for: stick positions from -1 to 1, and the trigger. */
export interface Command {
  x: number;
  y: number;
  fire: boolean;
}
export const IDLE: Command = { x: 0, y: 0, fire: false };

/** Where the aircraft can fly: up to X on both sides, and from LOW to HIGH. */
export interface Area {
  portrait: boolean;
  X: number;
  LOW: number;
  HIGH: number;
}

/** Things worth showing or hearing. They are collected in `game.events`, which whoever draws the game empties. */
export type GameEvent =
  | { type: 'notice'; title: string; detail?: string; seconds?: number }
  | { type: 'rolled' }
  /** The player's guns fired. */
  | { type: 'guns' }
  /** A bullet hit the ground or the sea. */
  | { type: 'dirt'; x: number; y: number; z: number; land: boolean }
  /** The player caught a crate. */
  | { type: 'collected' }
  /** The gun of a ship fired. */
  | { type: 'muzzle'; x: number; y: number; z: number }
  /** The player released a bomb. */
  | { type: 'dropped' }
  /** A bomb landed. */
  | { type: 'bombed'; x: number; y: number; z: number; land: boolean }
  /** A shell burst. */
  | { type: 'burst'; x: number; y: number; z: number }
  /** An enemy was destroyed. */
  | { type: 'destroyed'; x: number; y: number; z: number; ship: boolean; size: 'small' | 'large' | 'boss' }
  /** An aircraft that had been shot down reached the ground or the sea. */
  | { type: 'crashed'; x: number; y: number; z: number; land: boolean; large: boolean }
  /** A bullet hit an enemy. */
  | { type: 'spark'; x: number; y: number; z: number; ship: boolean }
  /** The player flew into a mountain. */
  | { type: 'scraped'; x: number; y: number }
  /** The player was hit. */
  | { type: 'hurt' }
  /** The player was shot down. */
  | { type: 'downed' }
  /** Another mission begins, or is shown behind the menu. */
  | { type: 'mission' }
  /** Something worth saving has changed in the career. */
  | { type: 'saved' }
  /** The mission is won, and it is time for the debriefing. */
  | { type: 'finished' }
  /** The run is over, and the best score is up to date. */
  | { type: 'ended' };

export interface Game {
  /** Seconds since the page was opened. */
  time: number;
  events: GameEvent[];
  run: Run;
  career: Career;
  plane: Plane;
  area: Area;
  wingmen: Wingman[];
  things: Thing[];
  /** The enemy that the guns are led on to. */
  target: Enemy | null;
  rounds: Round[];
  /** The player's bullets. */
  tracers: Bullet[];
  islands: Archipelago;
  random: Random;
}

/** Height of whatever is under a point: land, or the surface of the sea. */
export const surface = (game: Game, x: number, z: number) => SEA + Math.max(game.islands.groundAt(x, z), 0);

/** Whether a point is dry: on a mountain, or anywhere in a mission over land. */
export const isLand = ({ islands, run }: Game, x: number, z: number) =>
  !missionOf(run).sea || islands.groundAt(x, z) > 0;

/** Remove everything but the player and the islands. */
export function clearSky(game: Game) {
  game.things.length = game.rounds.length = game.tracers.length = 0;
  game.target = game.run.boss = null;
}

/** Tell the rules which shape the picture has. */
export function setPortrait({ area }: Game, portrait: boolean) {
  area.portrait = portrait;
  area.X = portrait ? 28 : 36;
}

export function createGame({
  random,
  islands,
  best = 0,
  career = newCareer(),
}: {
  random: Random;
  islands: Archipelago;
  best?: number;
  career?: Career;
}): Game {
  return {
    time: 0,
    events: [],
    career,
    run: {
      mode: 'title',
      stage: 0,
      loop: 0,
      done: 0,
      cash: 0,
      lost: 0,
      point: 0,
      hits: 0,
      result: null,
      won: false,
      distance: 0,
      speed: 80,
      score: 0,
      best,
      chain: 0,
      armor: 5,
      power: 1,
      bombs: 3,
      bombWait: 0,
      loading: 0,
      stunt: 100,
      roll: 0,
      rollDir: 1,
      reload: 0,
      over: 0,
      boss: null,
      leaving: 0,
      waves: 0,
      wave: 0,
      safe: 0,
    },
    plane: { x: 0, y: CENTRE, vx: 0, vy: 0 },
    area: { portrait: false, X: 36, LOW: -46, HIGH: 12 },
    wingmen: ([-1, 1] as const).map((side) => ({ side, on: false, x: side * 90, y: 0, z: 60, bank: 0 })),
    things: [],
    target: null,
    rounds: [],
    tracers: [],
    islands,
    random,
  };
}
