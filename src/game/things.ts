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

export type AircraftType = 'zero' | 'green' | 'ace' | 'bomber';

export interface Aircraft extends Base {
  kind: 'aircraft';
  type: AircraftType;
  hp: number;
  /** Radius. */
  r: number;
  score: number;
  path: Path;
  /** Speed, measured from the path. `vz` is unknown until it has moved. */
  vx: number;
  vy: number;
  vz?: number;
  /** Flashes from 1 to 0 after a hit. */
  flash: number;
}

export type Enemy = Aircraft;
export type Thing = Enemy;

/** Still fighting: in view, and not already going down. */
export const alive = (e: Enemy) => !e.gone && e.t >= 0 && e.hp > 0;
export const isEnemy = (thing: Thing): thing is Enemy => thing.kind === 'aircraft';
