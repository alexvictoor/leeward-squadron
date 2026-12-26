/* The course of a run, one frame at a time. */
import type { Command, Game } from './state';

/** Start in a sector, counted from 0 across all tours. */
export function begin(game: Game, _sector: number) {
  Object.assign(game.run, { mode: 'play', armor: 5, bombs: 3 });
}

export function update(_game: Game, _dt: number, _command: Command) {}
