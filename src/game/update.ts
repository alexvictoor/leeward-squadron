/* The course of a run, one frame at a time. */
import { moveRounds } from './bullets';
import { fly, goDown, restoreRoll } from './player';
import type { Command, Game } from './state';

/** Start in a sector, counted from 0 across all tours. */
export function begin(game: Game, _sector: number) {
  Object.assign(game.run, { mode: 'play', armor: 5, bombs: 3 });
}

export function update(game: Game, dt: number, command: Command) {
  const { run } = game;
  if (run.mode === 'dying') goDown(game, dt);
  else fly(game, dt, command);
  run.safe = Math.max(0, run.safe - dt);
  restoreRoll(game, dt);
  moveRounds(game, dt);
}
