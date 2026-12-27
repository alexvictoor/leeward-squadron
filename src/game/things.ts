/* Everything that comes towards the player: aircraft, ships, crates, bombs and shells. */
import type { Path } from './paths';

interface Base {
  x: number;
  y: number;
  z: number;
  /** Seconds since it appeared. Negative while it waits for its turn. */
  t: number;
  /** Set when it should be removed. */
  gone?: boolean;
}

/** Aircraft that arrive together. Shooting down all of them earns a bonus and a crate. */
export interface Team {
  size: number;
  /** Still in the air. */
  left: number;
  destroyed: number;
  drop: Item | null;
}
export const newTeam = (drop: Item | null): Team => ({ size: 0, left: 0, destroyed: 0, drop });

export interface BossState {
  /** Strength at the start. */
  full: number;
  /** Seconds before it calls for help. */
  call: number;
  bursts: number;
}

export type AircraftType = 'zero' | 'green' | 'ace' | 'bomber' | 'flyingboat' | 'heavy';

export interface Aircraft extends Base {
  kind: 'aircraft';
  type: AircraftType;
  hp: number;
  /** Set for the boss of a mission. */
  boss?: BossState;
  /** Radius. */
  r: number;
  score: number;
  path: Path;
  team?: Team;
  /** Direction of the nose, and lean to the side. */
  yaw: number;
  pitch: number;
  bank: number;
  /** Speed, measured from the path. `vz` is unknown until it has moved. */
  vx: number;
  vy: number;
  vz?: number;
  /** How far an ace has left its path to get behind the player. */
  chase: { x: number; y: number };
  /** Seconds before it shoots again, and bursts fired so far. */
  reload: number;
  bursts: number;
  /** Flashes from 1 to 0 after a hit. */
  flash: number;
  /** Once shot down: seconds since then, speed of the fall, and how fast it spins. */
  fall?: number;
  sink: number;
  spin: number;
}

/** Everything on the surface: ships, and on land what takes their place. */
export type ShipType = 'destroyer' | 'carrier' | 'battleship' | 'tank' | 'truck' | 'train';

export interface Ship extends Base {
  kind: 'ship';
  type: ShipType;
  hp: number;
  boss?: BossState;
  score: number;
  yaw: number;
  vx: number;
  vz: number;
  /** Seconds before it shoots again. */
  reload: number;
  /** Flashes from 1 to 0 after a hit. */
  flash: number;
  /** Once destroyed: seconds since then. */
  sinking?: number;
}

export type Item = 'gun' | 'fix' | 'bomb' | 'wing';

export interface Crate extends Base {
  kind: 'crate';
  item: Item;
}

/** A heavy shell. A ring shows where it is about to burst. */
export interface Shell extends Base {
  kind: 'shell';
}

/** A bomb that the player dropped, on its way from where it was released to where it will land. */
export interface Bomb extends Base {
  kind: 'bomb';
  from: { x: number; y: number };
  to: { x: number; z: number };
  /** The ship it is guided to, and where on that ship. */
  ship: Ship | null;
  offset: { x: number; z: number };
}

export type Enemy = Aircraft | Ship;
export type Thing = Enemy | Crate | Shell | Bomb;

/** Shot down, and on its way to the surface. */
export const goingDown = (e: Enemy) => (e.kind === 'ship' ? e.sinking : e.fall) !== undefined;
/** Still fighting: in view, and not already going down. */
export const alive = (e: Enemy) => !e.gone && e.t >= 0 && !goingDown(e);
export const isEnemy = (thing: Thing): thing is Enemy => thing.kind === 'aircraft' || thing.kind === 'ship';
