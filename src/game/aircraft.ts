/* Enemy aircraft. */
import type { Path } from './paths';
import { type Game } from './state';
import type { Aircraft, AircraftType } from './things';

const TYPES: Record<AircraftType, { hp: number; r: number; score: number }> = {
  zero: { hp: 4, r: 3.4, score: 100 },
  green: { hp: 7, r: 3.4, score: 160 },
  ace: { hp: 36, r: 3.6, score: 900 },
  bomber: { hp: 52, r: 7, score: 800 },
};

export function addAircraft(game: Game, type: AircraftType, path: Path): Aircraft {
  const aircraft: Aircraft = { kind: 'aircraft', type, ...TYPES[type], path, x: 0, y: 0, z: -999, t: 0, flash: 0 };
  game.things.push(aircraft);
  return aircraft;
}

export function stepAircraft(_game: Game, e: Aircraft, dt: number) {
  e.t += dt;
  const place = e.path(e.t);
  if (!place) {
    e.gone = true;
    return;
  }
  [e.x, e.y, e.z] = place;
}
